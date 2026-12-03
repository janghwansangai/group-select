// 시간표대로 무대를 한 장씩 그려 ffmpeg 로 영상 만들기
//   node render.mjs                 → out/<제목>.mp4
//   node render.mjs --stills 3,20,61 → build/preview/ 에 그 시각의 정지 화면(PNG)
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { launch } from './lib/cdp.mjs';
import { TITLE } from './script.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const tl = JSON.parse(readFileSync(join(here, 'build', 'timeline.json'), 'utf8'));
const FPS = +(process.env.FPS || 30);
const args = process.argv.slice(2);
const stillsArg = args.includes('--stills') ? args[args.indexOf('--stills') + 1] : null;

const page = await launch({ width: 1920, height: 1080, scale: 1 });
try {
  await page.goto(pathToFileURL(join(here, 'stage', 'stage.html')).href);
  const base = pathToFileURL(join(here, 'build', 'shots')).href + '/';
  const n = await page.eval(async (tl, base) => window.__load(tl, base), tl, base);
  console.log(`무대 준비: 화면 ${n}장, 길이 ${(tl.total / 60).toFixed(2)}분`);
  const render = (t) => page.eval((t) => window.__render(t), t);

  if (stillsArg) {
    const dir = join(here, 'build', 'preview');
    mkdirSync(dir, { recursive: true });
    for (const s of stillsArg.split(',').map(Number)) {
      await render(s);
      await page.screenshot(join(dir, `t${String(s).replace('.', '_')}.png`));
      console.log('정지 화면', s);
    }
  } else {
    mkdirSync(join(here, 'out'), { recursive: true });
    const LIMIT = process.env.LIMIT ? +process.env.LIMIT : null; // 시험: 앞부분 몇 초만
    const out = LIMIT ? join(here, 'build', 'test.mp4') : join(here, 'out', `${TITLE}.mp4`);
    // 음성을 48kHz 로 미리 바꿔 둠. 음성 인코딩은 맥 AudioToolbox(aac_at) 사용 — ffmpeg 9.1 기본 aac 는 이 음성에서 멈춤
    const voice48 = join(here, 'build', 'voice48.wav');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(here, 'build', 'voice.wav'), '-ar', '48000', '-ac', '1', voice48]);
    // 1) 영상만 먼저 만들고 2) 음성을 따로 붙임 (ffmpeg 9.1 에서 파이프 입력 + -shortest 는 멈춤)
    const videoOnly = join(here, 'build', 'video-only.mp4');
    const ff = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'stillimage', '-pix_fmt', 'yuv420p',
      videoOnly,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const frames = Math.ceil((LIMIT ?? tl.total) * FPS);
    const logFile = join(here, 'build', 'render.log');
    writeFileSync(logFile, '');
    // ffmpeg 가 60초 넘게 프레임을 받아 가지 않으면 멈춘 것으로 보고 중단
    let lastWrite = Date.now();
    const watchdog = setInterval(() => {
      if (Date.now() - lastWrite > 60000) {
        console.error('\nffmpeg 가 응답하지 않아 중단합니다.');
        ff.kill('SIGKILL');
        process.exit(1);
      }
    }, 5000);
    let prevKey = null, prevBuf = null, shotsTaken = 0;
    const t0 = Date.now();
    for (let f = 0; f < frames; f++) {
      const key = await render(f / FPS);
      let buf = prevBuf;
      if (key !== prevKey) {
        buf = await page.screenshot(null, { format: 'jpeg', quality: 94 });
        shotsTaken++;
        prevKey = key;
        prevBuf = buf;
      }
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      lastWrite = Date.now();
      if (f % 150 === 0) {
        const el = (Date.now() - t0) / 1000;
        const eta = f ? ((frames - f) * el) / f : 0;
        const line = `프레임 ${f}/${frames} (${((f / frames) * 100).toFixed(0)}%) · 새로 찍은 화면 ${shotsTaken} · ${el.toFixed(0)}초 경과 · 남은 시간 약 ${Math.ceil(eta / 60)}분`;
        appendFileSync(logFile, line + '\n');
        process.stdout.write('\r' + line);
      }
    }
    ff.stdin.end();
    lastWrite = Date.now() + 600000; // 마무리 인코딩은 기다림
    const [code] = await once(ff, 'exit');
    clearInterval(watchdog);
    if (code === 0) {
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', videoOnly, '-i', voice48,
        '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac_at', '-b:a', '192k',
        '-t', (frames / FPS).toFixed(3), '-movflags', '+faststart', '-metadata', `title=${TITLE}`, out,
      ]);
    }
    console.log(`\n완료 (${code === 0 ? '성공' : '실패 ' + code}): ${out}`);
  }
} finally {
  await page.close();
}
