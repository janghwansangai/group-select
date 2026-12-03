// 아주 작은 Chrome 자동화 도우미 (Chrome DevTools Protocol, 추가 패키지 없음)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ width = 1440, height = 810, scale = 2, profileDir } = {}) {
  const dir = profileDir || mkdtempSync(join(process.env.VIDEO_TMP || tmpdir(), 'gs-chrome-'));
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${dir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--font-render-hinting=none',
      `--window-size=${width},${height}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let stderr = '';
  proc.stderr.on('data', (d) => (stderr += d));
  const portFile = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) throw new Error('Chrome 실행 실패\n' + stderr.slice(-2000));
  const [port] = readFileSync(portFile, 'utf8').split('\n');
  let list = [];
  for (let i = 0; i < 50; i++) {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (list.some((t) => t.type === 'page')) break;
    await sleep(100);
  }
  const target = list.find((t) => t.type === 'page');
  const page = await Page.connect(target.webSocketDebuggerUrl);
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('DOM.enable');
  await page.setViewport(width, height, scale);
  page.close = async () => {
    try {
      proc.kill('SIGTERM');
    } catch {}
    await sleep(300);
    if (!profileDir) rmSync(dir, { recursive: true, force: true });
  };
  return page;
}

export class Page {
  static connect(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.onopen = () => resolve(new Page(ws));
      ws.onerror = (e) => reject(e);
    });
  }
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    this.consoleErrors = [];
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(msg.error.message + ' ' + (msg.error.data || ''))) : resolve(msg.result);
      } else if (msg.method) {
        if (msg.method === 'Runtime.exceptionThrown') this.consoleErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error')
          this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
        for (const l of this.listeners) l(msg);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  waitEvent(method, timeout = 15000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout ' + method)), timeout);
      const l = (msg) => {
        if (msg.method === method) {
          clearTimeout(t);
          this.listeners = this.listeners.filter((x) => x !== l);
          resolve(msg.params);
        }
      };
      this.listeners.push(l);
    });
  }
  async setViewport(width, height, scale) {
    this.viewport = { width, height, scale };
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  }
  async goto(url) {
    const loaded = this.waitEvent('Page.loadEventFired', 30000);
    await this.send('Page.navigate', { url });
    await loaded;
  }
  /** 페이지 안에서 함수 실행 (fn 은 문자열로 직렬화됨) */
  async eval(fn, ...args) {
    const expr = `Promise.resolve((${fn.toString()})(...${JSON.stringify(args)})).then((v) => (v instanceof Node ? true : v))`;
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async screenshot(path, { format = 'png', quality } = {}) {
    const { data } = await this.send('Page.captureScreenshot', { format, quality, captureBeyondViewport: false, fromSurface: true });
    const buf = Buffer.from(data, 'base64');
    if (path) (await import('node:fs')).writeFileSync(path, buf);
    return buf;
  }
  async setFiles(selector, files) {
    const { root } = await this.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error('파일 입력칸을 찾지 못함: ' + selector);
    await this.send('DOM.setFileInputFiles', { nodeId, files });
  }
  async mouse(type, x, y, button = 'left', clickCount = 1) {
    await this.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount });
  }
  async clickAt(x, y) {
    await this.mouse('mouseMoved', x, y, 'none', 0);
    await this.mouse('mousePressed', x, y);
    await this.mouse('mouseReleased', x, y);
  }
  async type(text) {
    await this.send('Input.insertText', { text });
  }
  async key(key, code = key, keyCode) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  }
}

export { sleep };
