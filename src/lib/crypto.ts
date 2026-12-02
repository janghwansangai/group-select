// 비밀번호 기반 암호화 (PBKDF2-SHA256 → AES-GCM 256)
// 비밀번호 자체는 어디에도 저장하지 않습니다.

export interface Envelope {
  enc: 'aes-gcm';
  iv: string;
  data: string;
}

export interface KeyInfo {
  salt: string;
  iter: number;
}

const te = new TextEncoder();
const td = new TextDecoder();

export function toB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode(...bytes.subarray(i, i + CH));
  return btoa(s);
}

export function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function cryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}

export function newKeyInfo(): KeyInfo {
  // OWASP 권장(PBKDF2-SHA256 60만 회). 이전에 만든 잠금은 저장된 횟수를 그대로 씀
  return { salt: toB64(crypto.getRandomValues(new Uint8Array(16))), iter: 600000 };
}

export async function deriveKey(password: string, info: KeyInfo): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(info.salt), iterations: info.iter, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(key: CryptoKey, text: string): Promise<Envelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(text));
  return { enc: 'aes-gcm', iv: toB64(iv), data: toB64(data) };
}

export async function decryptText(key: CryptoKey, env: Envelope): Promise<string> {
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(env.iv) }, key, fromB64(env.data));
  return td.decode(data);
}

export function isEnvelope(x: unknown): x is Envelope {
  return !!x && typeof x === 'object' && (x as Envelope).enc === 'aes-gcm' && typeof (x as Envelope).data === 'string';
}
