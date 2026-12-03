// 화면 구성을 글자로 훑어보기 (촬영 대본을 짜기 위한 보조 도구)
// node explore.mjs <단계까지>   예: node explore.mjs import
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { launch, sleep } from './lib/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const appUrl = pathToFileURL(join(here, '..', '반편성 프로그램.html')).href;
const helpers = readFileSync(join(here, 'lib', 'helpers.js'), 'utf8');
const xlsx = join(here, 'build', '새봄초_5학년_명단(가상).xlsx');
const shotDir = join(here, 'build', 'explore');
mkdirSync(shotDir, { recursive: true });

const page = await launch();
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: helpers });
await page.goto(appUrl);
await sleep(800);
const show = async (label) => {
  console.log(`\n===== ${label}\n` + (await page.eval(() => window.__v.dump())));
  await page.screenshot(join(shotDir, label + '.png'));
};
const click = (sel, text, nth) => page.eval(async (s, t, n) => (await window.__v.until(() => window.__v.find(s, t, n))).click(), sel, text, nth);
const steps = (process.argv[2] || 'import').split(',');

await click('button.btn-primary', '엑셀 불러오기');
await sleep(500);
await page.setFiles('input[type=file]', [xlsx]);
await sleep(900);
await show('import-dialog');
if (steps.includes('stop')) process.exit(0);
for (const s of steps) {
  if (s === 'import') continue;
  if (s.startsWith('click:')) {
    const [, sel, text] = s.split(':');
    await click(sel, text);
    await sleep(700);
    await show(s.replace(/[^\w가-힣]+/g, '_'));
  }
}
console.log('\nERRORS', page.consoleErrors);
await page.close();
