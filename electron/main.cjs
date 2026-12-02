// 반편성 도우미 — 데스크톱(맥·윈도우) 실행 껍데기
// 화면은 빌드된 HTML 한 파일(electron/app/index.html)을 그대로 씁니다.
const { app, BrowserWindow, Menu, shell, ipcMain, session } = require('electron');
const path = require('node:path');

const isMac = process.platform === 'darwin';
const RELEASES_URL = 'https://github.com/janghwansangai/group-select/releases/latest';
const HOME_URL = 'https://hwansang.kr/tools';

/** @type {BrowserWindow | null} */
let win = null;

// 두 번 실행해도 창 하나만 (같은 저장 공간을 동시에 쓰지 않도록)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    hardenSession();
    buildMenu();
    createWindow();
    setupUpdater();
  });
}

app.on('window-all-closed', () => app.quit());

function isWebUrl(url) {
  return /^https?:\/\//i.test(url);
}

// ── 보안 ──────────────────────────────────────────────────────
// 이 프로그램이 쓰는 권한만 허용 (폴더 백업·클립보드 쓰기·전체 화면). 카메라·마이크·위치 등은 모두 거절
const ALLOWED_PERMISSIONS = new Set(['fileSystem', 'clipboard-sanitized-write', 'fullscreen']);
function hardenSession() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission, callback) => callback(ALLOWED_PERMISSIONS.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission));
}
app.on('web-contents-created', (_e, contents) => {
  // 웹뷰 끼워 넣기 금지, 새 창은 기본 브라우저로
  contents.on('will-attach-webview', (ev) => ev.preventDefault());
  contents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
});

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    title: '반편성 도우미',
    backgroundColor: '#f3f5f9',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.once('ready-to-show', () => win && win.show());

  // 바깥 링크(도움말·유틸리티·오류 신고 등)는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url === win.webContents.getURL()) return;
    e.preventDefault();
    if (isWebUrl(url)) shell.openExternal(url);
  });

  // 닫기 전에 마지막 변경 내용을 저장
  let closing = false;
  win.on('close', (e) => {
    if (closing || !win) return;
    e.preventDefault();
    closing = true;
    const flush = win.webContents
      .executeJavaScript('window.__flushSave ? window.__flushSave() : null', true)
      .catch(() => null);
    const timeout = new Promise((r) => setTimeout(r, 2000));
    Promise.race([flush, timeout]).finally(() => win && win.destroy());
  });
  win.on('closed', () => (win = null));
}

function buildMenu() {
  /** @type {Electron.MenuItemConstructorOptions[]} */
  const template = [
    ...(isMac
      ? [
          {
            label: '반편성 도우미',
            submenu: [
              { role: 'about', label: '반편성 도우미 정보' },
              { type: 'separator' },
              { role: 'hide', label: '가리기' },
              { role: 'hideOthers', label: '기타 가리기' },
              { role: 'unhide', label: '모두 보기' },
              { type: 'separator' },
              { role: 'quit', label: '종료' },
            ],
          },
        ]
      : [{ label: '파일', submenu: [{ role: 'quit', label: '끝내기' }] }]),
    {
      label: '편집',
      submenu: [
        // 되돌리기는 프로그램 화면이 직접 처리하므로 단축키를 시스템에 등록하지 않음
        { role: 'undo', label: '실행 취소', registerAccelerator: false },
        { role: 'redo', label: '다시 실행', registerAccelerator: false },
        { type: 'separator' },
        { role: 'cut', label: '잘라내기' },
        { role: 'copy', label: '복사' },
        { role: 'paste', label: '붙여넣기' },
        { role: 'selectAll', label: '모두 선택' },
      ],
    },
    {
      label: '보기',
      submenu: [
        { role: 'zoomIn', label: '크게' },
        { role: 'zoomOut', label: '작게' },
        { role: 'resetZoom', label: '원래 크기' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '전체 화면' },
        { role: 'reload', label: '새로 고침' },
      ],
    },
    {
      label: '도움말',
      submenu: [
        { label: '새 버전 내려받기 페이지', click: () => shell.openExternal(RELEASES_URL) },
        { label: '다른 유틸리티 (hwansang.kr/tools)', click: () => shell.openExternal(HOME_URL) },
        { type: 'separator' },
        { role: 'toggleDevTools', label: '개발자 도구' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  app.setAboutPanelOptions({ applicationName: '반편성 도우미', applicationVersion: app.getVersion(), copyright: '만든 이: 다있쌤 로디' });
}

// ── 자동 업데이트 ─────────────────────────────────────────────
// 윈도우: 새 버전을 받아 두었다가 '다시 시작해 설치' 또는 종료할 때 설치
// 맥: 애플 서명이 없으면 자동 설치가 불가능 → 화면에서 새 버전 내려받기 안내(GitHub 확인)
function send(status) {
  if (win && !win.isDestroyed()) win.webContents.send('update-status', status);
}

function setupUpdater() {
  const autoInstall = process.platform === 'win32' && app.isPackaged;
  ipcMain.handle('desktop-info', () => ({ platform: process.platform, version: app.getVersion(), autoInstall }));
  if (!autoInstall) {
    ipcMain.handle('update-check', () => ({ state: 'unsupported' }));
    ipcMain.handle('update-install', () => false);
    return;
  }
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  let last = { state: 'idle' };
  const set = (s) => {
    last = s;
    send(s);
  };
  autoUpdater.on('checking-for-update', () => set({ state: 'checking' }));
  autoUpdater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => set({ state: 'latest' }));
  autoUpdater.on('download-progress', (p) => set({ ...last, state: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version }));
  autoUpdater.on('error', () => set({ state: 'error' }));

  ipcMain.handle('update-check', async () => {
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      set({ state: 'error' });
    }
    return last;
  });
  ipcMain.handle('update-install', () => {
    // 창 닫기 저장 과정을 거친 뒤 설치
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
    return true;
  });

  // 켠 뒤 잠시 있다가, 그 뒤로는 4시간마다 확인
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => set({ state: 'error' })), 8000);
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 4 * 60 * 60 * 1000);
}
