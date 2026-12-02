// 새 버전 확인 — 학생 정보는 보내지 않고, 최신 버전 번호만 조회합니다.
// · 윈도우 설치판: 프로그램이 새 버전을 받아 두고 '다시 시작해 설치' 안내
// · 맥 설치판 / HTML 파일판: GitHub 릴리스를 하루 한 번 확인해 '새 버전 받기' 안내
import { create } from 'zustand';
import { APP_VERSION, UPDATE_REPO } from '../config';

export interface UpdateInfo {
  version: string;
  pageUrl: string; // 릴리스 안내 페이지
  fileUrl: string; // 이 판에 맞는 새 파일 (.html / .dmg / .exe)
  notes: string;
  publishedAt: string;
}

/** 윈도우 설치판의 자동 업데이트 상태 */
export interface DesktopStatus {
  state: 'idle' | 'checking' | 'downloading' | 'ready' | 'latest' | 'error' | 'unsupported';
  version?: string;
  percent?: number;
}

interface DesktopApi {
  info: () => Promise<{ platform: string; version: string; autoInstall: boolean }>;
  checkForUpdates: () => Promise<DesktopStatus>;
  installUpdate: () => Promise<boolean>;
  onUpdateStatus: (cb: (s: DesktopStatus) => void) => () => void;
}
declare global {
  interface Window {
    desktop?: DesktopApi;
  }
}

export type Edition = 'html' | 'mac' | 'win' | 'desktop';

const KEY = 'class-assign.update';
const DAY = 24 * 60 * 60 * 1000;

interface Saved {
  lastCheck?: number;
  dismissed?: string;
  info?: UpdateInfo | null;
}
function readSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as Saved;
  } catch {
    return {};
  }
}
function writeSaved(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 저장 못 해도 동작에는 문제없음 */
  }
}

/** a > b 이면 양수 */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/i, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

export const updateEnabled = !!UPDATE_REPO;

export const useUpdate = create<{
  info: UpdateInfo | null;
  dismissed: string | null;
  edition: Edition;
  autoInstall: boolean;
  desktop: DesktopStatus | null;
}>(() => {
  const s = readSaved();
  const info = s.info && compareVersions(s.info.version, APP_VERSION) > 0 ? s.info : null;
  return { info, dismissed: s.dismissed || null, edition: window.desktop ? 'desktop' : 'html', autoInstall: false, desktop: null };
});

// 설치판이면 어떤 운영체제인지, 자동 설치가 되는지 알아 둠
let ready: Promise<void> = Promise.resolve();
if (window.desktop) {
  const api = window.desktop;
  ready = api
    .info()
    .then((i) => {
      useUpdate.setState({ edition: i.platform === 'darwin' ? 'mac' : i.platform === 'win32' ? 'win' : 'desktop', autoInstall: i.autoInstall });
      if (i.autoInstall) api.onUpdateStatus((s) => useUpdate.setState({ desktop: s }));
    })
    .catch(() => {});
}

function pickAsset(assets: { name: string; browser_download_url: string }[], edition: Edition) {
  const ext = edition === 'mac' ? /\.dmg$/i : edition === 'win' ? /\.exe$/i : /\.html$/i;
  return assets.find((a) => ext.test(a.name));
}

async function fetchLatest(): Promise<UpdateInfo | null> {
  const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const assets: { name: string; browser_download_url: string }[] = Array.isArray(j.assets) ? j.assets : [];
  const file = pickAsset(assets, useUpdate.getState().edition);
  return {
    version: String(j.tag_name || '').replace(/^v/i, ''),
    pageUrl: String(j.html_url || `https://github.com/${UPDATE_REPO}/releases/latest`),
    fileUrl: file ? file.browser_download_url : '',
    notes: String(j.body || '').slice(0, 800),
    publishedAt: String(j.published_at || ''),
  };
}

export type CheckResult = 'new' | 'downloading' | 'latest' | 'offline' | 'error' | 'disabled';

/** manual=false 이면 하루 한 번만 조용히 확인합니다. */
export async function checkForUpdate(manual: boolean): Promise<CheckResult> {
  if (!updateEnabled) return 'disabled';
  await ready;
  const st = useUpdate.getState();

  // 윈도우 설치판: 프로그램이 직접 확인·다운로드 (자동 확인은 프로그램이 알아서 함)
  if (st.autoInstall && window.desktop) {
    if (!manual) return 'latest';
    if (!navigator.onLine) return 'offline';
    const s = await window.desktop.checkForUpdates();
    useUpdate.setState({ desktop: s, dismissed: null });
    if (s.state === 'ready') return 'new';
    if (s.state === 'downloading' || s.state === 'checking') return 'downloading';
    if (s.state === 'error') return 'error';
    return 'latest';
  }

  const saved = readSaved();
  if (!manual && saved.lastCheck && Date.now() - saved.lastCheck < DAY) return 'latest';
  if (!navigator.onLine) return 'offline';
  try {
    const latest = await fetchLatest();
    const isNew = !!latest && !!latest.version && compareVersions(latest.version, APP_VERSION) > 0;
    writeSaved({ ...saved, lastCheck: Date.now(), info: isNew ? latest : null });
    useUpdate.setState({ info: isNew ? latest : null });
    if (isNew && manual) {
      // 직접 확인했을 때는 '나중에'로 숨겼던 안내도 다시 보여 줌
      writeSaved({ ...readSaved(), dismissed: undefined });
      useUpdate.setState({ dismissed: null });
    }
    return isNew ? 'new' : 'latest';
  } catch {
    return 'error';
  }
}

export function dismissUpdate(version: string) {
  writeSaved({ ...readSaved(), dismissed: version });
  useUpdate.setState({ dismissed: version });
}

/** 윈도우 설치판: 받아 둔 새 버전을 설치하고 다시 시작 */
export function installDesktopUpdate() {
  window.desktop?.installUpdate();
}
