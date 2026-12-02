// 오류 취합 센터 신고 위젯과 연결
// · 위젯 스크립트는 '오류 신고'를 누를 때 처음으로 불러옵니다 (그 전에는 바깥 스크립트를 전혀 실행하지 않음).
// ※ setContext 에는 화면 이름만 넣습니다. 학생 정보·비밀번호·토큰은 절대 넣지 않습니다.
import { APP_VERSION, BUG_APP_ID, BUG_ENDPOINT } from '../config';

interface BugReporterApi {
  __ready?: boolean;
  open: (prefill?: { type?: string; title?: string; description?: string }) => void;
  setContext: (ctx: Record<string, string>) => void;
}
declare global {
  interface Window {
    BugReporter?: BugReporterApi;
  }
}

const WIDGET_SRC = `${BUG_ENDPOINT}?asset=widget.js`;
const LOAD_TIMEOUT_MS = 12000;

let currentScreen = '';

/** 신고 페이지 주소 (위젯을 불러오지 못했을 때 새 창으로 엶) */
export const bugReportPageUrl = () =>
  `${BUG_ENDPOINT}?app=${encodeURIComponent(BUG_APP_ID)}` +
  `&v=${encodeURIComponent(APP_VERSION)}&where=${encodeURIComponent(currentScreen)}`;

const widget = () => (window.BugReporter && window.BugReporter.__ready ? window.BugReporter : null);

/** 화면이 바뀔 때마다 호출 — 신고에 "어느 화면에서" 정보로 함께 갑니다. */
export function setBugScreen(screen: string) {
  currentScreen = screen;
  widget()?.setContext({ screen });
}

// ── 신고 창을 열기 전에 생긴 오류 ─────────────────────────────
// 위젯은 불러온 뒤에 생긴 오류만 기록하므로, 그 전 오류는 앱이 잠깐 모아 두었다가 위젯에 넘깁니다.
// (위젯이 원래 하던 것과 같은 범위 · 신고 창에서 '화면 정보 함께 보내기'를 켠 경우에만 전송됨)
const MAX_EARLY = 15;
let early: string[] = [];
let collecting = true;

const clip = (s: string, n = 1500) => (s.length > n ? s.slice(0, n) + '…' : s);
const stripQuery = (u: string) => u.replace(/\?[^#]*/, '');
function describe(v: unknown): string {
  if (v instanceof Error) {
    const head = `${v.name}: ${v.message}`;
    return v.stack ? (v.stack.includes(v.message) ? v.stack : `${head}\n${v.stack}`) : head;
  }
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
function keep(text: string) {
  if (!collecting) return;
  early.push(`(${new Date().toTimeString().slice(0, 8)}) ${clip(text)}`);
  if (early.length > MAX_EARLY) early.shift();
}

window.addEventListener(
  'error',
  (ev) => {
    const t = ev.target as (HTMLElement & { src?: string; href?: string }) | null;
    if (t && (t as unknown) !== window && t.tagName) {
      keep(`리소스 로드 실패: <${t.tagName.toLowerCase()}> ${stripQuery(t.src || t.href || '')}`);
      return;
    }
    const where = ev.filename ? ` @ ${stripQuery(ev.filename)}:${ev.lineno}:${ev.colno}` : '';
    keep(ev.error ? describe(ev.error) : `${ev.message}${where}`);
  },
  true,
);
window.addEventListener('unhandledrejection', (ev) => keep(`처리되지 않은 Promise 오류: ${describe(ev.reason)}`));
const originalConsoleError = console.error;
console.error = function (...args: unknown[]) {
  try {
    keep(`console.error: ${args.map(describe).join(' ')}`);
  } catch {
    /* 무시 */
  }
  return originalConsoleError.apply(console, args);
};

/** 위젯을 불러온 뒤: 모아 둔 오류를 위젯 기록으로 넘기고 수집을 멈춤 */
function handOverEarlyErrors() {
  collecting = false;
  const list = early;
  early = [];
  // 위젯은 console.error 를 기록하므로 그 경로로 넘김
  for (const e of list) console.error(`[신고 창을 열기 전] ${e}`);
}

// ── 위젯 불러오기 ─────────────────────────────────────────────
let loading: Promise<boolean> | null = null;

function loadWidget(): Promise<boolean> {
  if (widget()) return Promise.resolve(true);
  if (loading) return loading;
  loading = new Promise<boolean>((resolve) => {
    const s = document.createElement('script');
    s.src = WIDGET_SRC;
    s.async = true;
    s.dataset.app = BUG_APP_ID;
    s.dataset.version = APP_VERSION;
    s.dataset.button = 'false';
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!ok) s.remove();
      const ready = ok && !!widget();
      if (ready) {
        fixHiddenFab();
        handOverEarlyErrors();
      }
      loading = null; // 실패하면 다음에 다시 시도
      resolve(ready);
    };
    const timer = setTimeout(() => done(false), LOAD_TIMEOUT_MS);
    s.onload = () => done(true);
    s.onerror = () => done(false);
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * 신고 위젯 v1.0.0 보완: data-button="false" 여도 떠 있는 버튼이 보임
 * (위젯 CSS의 `.fab{display:flex}` 가 hidden 속성을 덮어씀). 숨김 규칙만 보충합니다.
 * 위젯이 고쳐지면 아무 영향 없음.
 */
function fixHiddenFab() {
  for (const el of Array.from(document.body.children)) {
    const root = (el as HTMLElement).shadowRoot;
    if (!root || !root.querySelector('.fab') || root.querySelector('style[data-fab-fix]')) continue;
    const st = document.createElement('style');
    st.setAttribute('data-fab-fix', '');
    st.textContent = '.fab[hidden]{display:none!important}';
    root.appendChild(st);
  }
}

/**
 * 오류 신고 창 열기. 처음 누를 때 위젯을 불러옵니다.
 * - 'opened': 신고 창을 엶
 * - 'offline': 인터넷 연결 없음
 * - 'failed': 위젯을 불러오지 못함 → 신고 페이지(bugReportPageUrl)를 새 창으로 여는 버튼을 보여 주세요
 */
export async function openBugReport(): Promise<'opened' | 'offline' | 'failed'> {
  let w = widget();
  if (!w) {
    if (!navigator.onLine) return 'offline';
    if (!(await loadWidget())) return 'failed';
    w = widget();
    if (!w) return 'failed';
  }
  w.setContext({ screen: currentScreen });
  w.open();
  return 'opened';
}
