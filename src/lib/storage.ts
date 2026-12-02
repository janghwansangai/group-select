import type { Project } from '../types';
import { decryptText, deriveKey, encryptText, isEnvelope, newKeyInfo, type Envelope, type KeyInfo } from './crypto';
import { normalizeProject } from './defaults';
import { uid } from './util';

// ── 설정(암호화하지 않는 메타 정보) ──────────────────────────
export interface AppMeta {
  lock: (KeyInfo & { check: Envelope }) | null;
  autoLockMin: number; // 0 = 사용 안 함
  backup: { enabled: boolean; intervalMin: number; keep: number };
}

const META_KEY = 'class-assign.meta';
const CHECK_TEXT = 'class-assign-ok';

export function loadMeta(): AppMeta {
  const def: AppMeta = { lock: null, autoLockMin: 0, backup: { enabled: true, intervalMin: 5, keep: 30 } };
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return def;
    const m = JSON.parse(raw);
    return { ...def, ...m, backup: { ...def.backup, ...(m.backup || {}) } };
  } catch {
    return def;
  }
}

export function saveMeta(m: AppMeta) {
  localStorage.setItem(META_KEY, JSON.stringify(m));
}

// ── 키-값 저장소 (IndexedDB, 실패 시 localStorage) ───────────
let dbPromise: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open('class-assign', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

async function kvGet<T>(key: string): Promise<T | undefined> {
  const d = await db();
  if (!d) {
    const raw = localStorage.getItem('class-assign.kv.' + key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  }
  return new Promise((resolve, reject) => {
    const req = d.transaction('kv').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function kvSet(key: string, value: unknown): Promise<void> {
  const d = await db();
  if (!d) {
    localStorage.setItem('class-assign.kv.' + key, JSON.stringify(value));
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = d.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 여러 값을 한 번에(하나의 트랜잭션으로) 저장·삭제 — 중간에 꺼져도 반쯤 바뀐 상태가 남지 않음 */
async function kvBatch(puts: [string, unknown][], dels: string[] = []): Promise<void> {
  const d = await db();
  if (!d) {
    for (const [k, v] of puts) localStorage.setItem('class-assign.kv.' + k, JSON.stringify(v));
    for (const k of dels) localStorage.removeItem('class-assign.kv.' + k);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = d.transaction('kv', 'readwrite');
    const store = tx.objectStore('kv');
    for (const [k, v] of puts) store.put(v, k);
    for (const k of dels) store.delete(k);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// 저장 작업을 한 줄로 세워 차례대로 처리 (자동 저장·백업·비밀번호 변경이 서로 덮어쓰지 않게)
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => undefined);
  return run;
}

// ── 세션 키 (잠금 해제 후 메모리에만 보관) ────────────────────
let sessionKey: CryptoKey | null = null;
export const hasSessionKey = () => !!sessionKey;
export function clearSessionKey() {
  sessionKey = null;
}

async function pack(obj: unknown): Promise<unknown> {
  const text = JSON.stringify(obj);
  return sessionKey ? encryptText(sessionKey, text) : text;
}

async function unpack<T>(stored: unknown): Promise<T> {
  if (isEnvelope(stored)) {
    if (!sessionKey) throw new Error('잠금 해제가 필요합니다.');
    return JSON.parse(await decryptText(sessionKey, stored)) as T;
  }
  return (typeof stored === 'string' ? JSON.parse(stored) : stored) as T;
}

// ── 잠금(비밀번호) ─────────────────────────────────────────
export async function unlock(password: string): Promise<boolean> {
  const m = loadMeta();
  if (!m.lock) return true;
  try {
    const key = await deriveKey(password, m.lock);
    const t = await decryptText(key, m.lock.check);
    if (t !== CHECK_TEXT) return false;
    sessionKey = key;
    return true;
  } catch {
    return false;
  }
}

/**
 * 비밀번호 설정/변경/해제. newPassword=null 이면 해제.
 * 지금 작업(latest)과 모든 백업을 새 열쇠로 다시 암호화해 한 번에 저장합니다.
 */
export function changePassword(newPassword: string | null, latest: Project | null): Promise<void> {
  return serial(async () => {
    const current = latest ?? (await readCurrentRaw());
    const index = await listBackups();
    const backups: { id: string; data: Project }[] = [];
    const broken: string[] = [];
    for (const b of index) {
      try {
        backups.push({ id: b.id, data: await readBackup(b.id) });
      } catch {
        broken.push(b.id); // 읽을 수 없는 백업은 정리
      }
    }
    const m = loadMeta();
    let key: CryptoKey | null = null;
    let lock: AppMeta['lock'] = null;
    if (newPassword) {
      const info = newKeyInfo();
      key = await deriveKey(newPassword, info);
      lock = { ...info, check: await encryptText(key, CHECK_TEXT) };
    }
    // 새 열쇠로 모두 암호화한 뒤 한 트랜잭션으로 저장
    const packWith = async (obj: unknown) => (key ? encryptText(key, JSON.stringify(obj)) : JSON.stringify(obj));
    const puts: [string, unknown][] = [];
    if (current) puts.push(['current', await packWith(current)]);
    for (const b of backups) puts.push(['backup:' + b.id, await packWith(b.data)]);
    puts.push(['backupIndex', index.filter((b) => !broken.includes(b.id))]);
    await kvBatch(puts, broken.map((id) => 'backup:' + id));
    sessionKey = key;
    saveMeta({ ...m, lock });
  });
}

export async function exportEncrypted(project: Project): Promise<string> {
  const m = loadMeta();
  if (!m.lock || !sessionKey) return JSON.stringify(project);
  const env = await encryptText(sessionKey, JSON.stringify(project));
  return JSON.stringify({ format: 'class-assign-encrypted', salt: m.lock.salt, iter: m.lock.iter, ...env });
}

export function isEncryptedFile(obj: unknown): obj is KeyInfo & Envelope & { format: string } {
  return !!obj && typeof obj === 'object' && (obj as { format?: string }).format === 'class-assign-encrypted';
}

export async function decryptFile(obj: KeyInfo & Envelope, password: string): Promise<unknown> {
  // 파일에 적힌 반복 횟수가 터무니없으면(멈춤 유도 등) 열지 않음
  if (!Number.isInteger(obj.iter) || obj.iter < 100000 || obj.iter > 5000000 || typeof obj.salt !== 'string' || typeof obj.iv !== 'string') {
    throw new Error('손상되었거나 올바르지 않은 암호화 파일입니다.');
  }
  const key = await deriveKey(password, obj);
  return JSON.parse(await decryptText(key, obj));
}

// ── 현재 작업 ──────────────────────────────────────────────
async function readCurrentRaw(): Promise<Project | null> {
  const stored = await kvGet<unknown>('current');
  if (stored === undefined) return null;
  return normalizeProject(await unpack(stored));
}
export const readCurrent = () => serial(readCurrentRaw);

export function writeCurrent(p: Project): Promise<void> {
  return serial(async () => kvSet('current', await pack(p)));
}

// ── 백업 ───────────────────────────────────────────────────
export interface BackupInfo {
  id: string;
  at: number;
  label: string;
  students: number;
  assigned: boolean;
}

export async function listBackups(): Promise<BackupInfo[]> {
  return ((await kvGet<BackupInfo[]>('backupIndex')) || []).sort((a, b) => b.at - a.at);
}

export function addBackup(p: Project, label: string, keep: number): Promise<void> {
  return serial(async () => {
    const id = uid();
    const index = await listBackups();
    index.unshift({ id, at: Date.now(), label, students: p.students.length, assigned: !!p.assignment });
    const remain = index.slice(0, Math.max(1, keep));
    const drop = index.slice(remain.length).map((b) => 'backup:' + b.id);
    await kvBatch([['backup:' + id, await pack(p)], ['backupIndex', remain]], drop);
  });
}

export async function readBackup(id: string): Promise<Project> {
  const stored = await kvGet<unknown>('backup:' + id);
  if (stored === undefined) throw new Error('백업을 찾을 수 없습니다.');
  return normalizeProject(await unpack(stored));
}

export function deleteBackup(id: string): Promise<void> {
  return serial(async () => {
    const index = (await listBackups()).filter((b) => b.id !== id);
    await kvBatch([['backupIndex', index]], ['backup:' + id]);
  });
}

/** 모든 데이터 삭제 (비밀번호를 잊었을 때 초기화용) */
export function wipeAll(): Promise<void> {
  return serial(async () => {
    const index = (await kvGet<BackupInfo[]>('backupIndex')) || [];
    await kvBatch([], [...index.map((b) => 'backup:' + b.id), 'backupIndex', 'current']);
    localStorage.removeItem(META_KEY);
    sessionKey = null;
  });
}

// ── 폴더 자동 백업 (Chrome/Edge/웨일 등) ───────────────────────
type DirHandle = {
  name: string;
  getFileHandle: (n: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<{ write: (d: string) => Promise<void>; close: () => Promise<void> }> }>;
};
let backupDir: DirHandle | null = null;
export const folderBackupSupported = () => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
export const backupFolderName = () => backupDir?.name ?? null;

export async function pickBackupFolder(): Promise<string | null> {
  const w = window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> };
  backupDir = await w.showDirectoryPicker({ mode: 'readwrite' });
  return backupDir.name;
}
export function clearBackupFolder() {
  backupDir = null;
}

export async function writeFolderBackup(p: Project, filename: string): Promise<boolean> {
  if (!backupDir) return false;
  try {
    const fh = await backupDir.getFileHandle(filename, { create: true });
    const w = await fh.createWritable();
    await w.write(await exportEncrypted(p));
    await w.close();
    return true;
  } catch {
    return false;
  }
}
