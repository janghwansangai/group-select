// 오류 취합 센터 신고 위젯(index.html <head> 의 script)과 연결
// ※ setContext 에는 화면 이름만 넣습니다. 학생 정보·비밀번호·토큰은 절대 넣지 않습니다.
import { APP_VERSION, BUG_APP_ID, BUG_ENDPOINT } from '../config';

interface BugReporterApi {
  open: (prefill?: { type?: string; title?: string; description?: string }) => void;
  setContext: (ctx: Record<string, string>) => void;
}
declare global {
  interface Window {
    BugReporter?: BugReporterApi;
  }
}

let currentScreen = '';

/** 화면이 바뀔 때마다 호출 — 신고에 "어느 화면에서" 정보로 함께 갑니다. */
export function setBugScreen(screen: string) {
  currentScreen = screen;
  window.BugReporter && window.BugReporter.setContext({ screen });
  fixHiddenFab();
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

// 위젯은 앱보다 늦게 불러와질 수 있으므로, 다 불러온 뒤 한 번 더 알려 줌
window.addEventListener('load', () => {
  fixHiddenFab();
  if (currentScreen) window.BugReporter && window.BugReporter.setContext({ screen: currentScreen });
});

/** 오류 신고 창 열기. 위젯이 없으면(불러오기 실패) 신고 페이지를 새 창으로 엽니다. */
export function openBugReport(): 'opened' | 'offline' {
  if (window.BugReporter) {
    window.BugReporter.setContext({ screen: currentScreen });
    window.BugReporter.open();
    return 'opened';
  }
  if (!navigator.onLine) return 'offline';
  const url =
    `${BUG_ENDPOINT}?app=${encodeURIComponent(BUG_APP_ID)}` +
    `&v=${encodeURIComponent(APP_VERSION)}&where=${encodeURIComponent(currentScreen)}`;
  window.open(url, '_blank', 'noopener');
  return 'opened';
}
