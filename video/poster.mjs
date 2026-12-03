// 소개 사이트의 영상 미리보기 그림 — 영상 무대에서 자막·강조 없이 한 화면만 깨끗하게 찍음
//   node poster.mjs [장면이름]   (기본: board) → ../site/img/video-poster.webp
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { launch } from './lib/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tl = JSON.parse(readFileSync(join(here, 'build', 'timeline.json'), 'utf8'));
const shot = process.argv[2] || 'board';
const out = join(here, '..', 'site', 'img', 'video-poster.webp');

const page = await launch({ width: 1920, height: 1080, scale: 1 });
try {
  await page.goto(pathToFileURL(join(here, 'stage', 'stage.html')).href);
  await page.eval(async (tl, base) => window.__load(tl, base), tl, pathToFileURL(join(here, 'build', 'shots')).href + '/');
  await page.eval((t) => window.__render(t), 1);
  const ok = await page.eval((shot) => {
    const img = [...document.querySelectorAll('#shots img')].find((im) => im.src.includes(`/${shot}.`));
    if (!img) return false;
    document.querySelectorAll('#shots img').forEach((im) => { im.style.opacity = im === img ? 1 : 0; });
    const style = document.createElement('style');
    style.textContent = `#card, #subs, #progress, #ticks, #marks, #ghost, #cursor, #ripple, #addr { display: none !important; }
      #win { top: 99px !important; }
      #cam { transform: scale(${1568 / 1440}) !important; }`;
    document.head.append(style);
    return true;
  }, shot);
  if (!ok) throw new Error(`장면 없음: ${shot}`);
  await page.screenshot(out, { format: 'webp', quality: 82 });
  console.log('저장:', out);
} finally {
  await page.close();
}
