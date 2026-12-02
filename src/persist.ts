import { create } from 'zustand';
import { useStore } from './store';
import { addBackup, loadMeta, writeCurrent, writeFolderBackup, backupFolderName } from './lib/storage';
import { fileStamp } from './lib/util';

interface SaveState {
  savedAt: number | null;
  saving: boolean;
  error: string | null;
  lastBackupAt: number | null;
  backupTick: number; // 백업 목록 새로고침 트리거
}

export const useSave = create<SaveState>(() => ({ savedAt: null, saving: false, error: null, lastBackupAt: null, backupTick: 0 }));

let timer: ReturnType<typeof setTimeout> | null = null;
let enabled = false;

export function enablePersistence(on: boolean) {
  enabled = on;
  if (!on && timer) {
    clearTimeout(timer);
    timer = null;
  }
}

export async function saveNow() {
  if (!enabled) return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  useSave.setState({ saving: true });
  try {
    await writeCurrent(useStore.getState().project);
    useSave.setState({ saving: false, savedAt: Date.now(), error: null });
  } catch (e) {
    useSave.setState({ saving: false, error: (e as Error).message || '저장 실패' });
  }
}

export function scheduleSave() {
  if (!enabled) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(saveNow, 600);
}

/** 지금 상태를 백업 목록에 저장 */
export async function snapshot(label: string) {
  if (!enabled) return;
  const p = useStore.getState().project;
  if (!p.students.length) return;
  const meta = loadMeta();
  try {
    await addBackup(p, label, meta.backup.keep);
    if (backupFolderName()) await writeFolderBackup(p, `반편성_백업_${fileStamp()}.json`);
    useSave.setState((s) => ({ lastBackupAt: Date.now(), backupTick: s.backupTick + 1 }));
  } catch {
    /* 백업 실패는 작업을 막지 않음 */
  }
}
