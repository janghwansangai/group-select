// 내레이션 음성 만들기 — 문장마다 WAV 하나 (같은 문장은 다시 만들지 않음)
//   TTS=edge  : 마이크로소프트 SunHi(여성) 음성 — edge-tts 명령이 필요 (EDGE_TTS_CMD 로 바꿀 수 있음)
//   TTS=say   : 맥 기본 한국어 음성(Yuna) — 미리보기용 임시 음성
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { LINES } from './script.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ENGINE = process.env.TTS || 'say';
const VOICE = process.env.TTS_VOICE || (ENGINE === 'edge' ? 'ko-KR-SunHiNeural' : 'Yuna');
const RATE = process.env.TTS_RATE || (ENGINE === 'edge' ? '+0%' : '190');
const EDGE_CMD = (process.env.EDGE_TTS_CMD || 'edge-tts').split(' ');
const dir = join(here, 'build', 'audio', ENGINE);
mkdirSync(dir, { recursive: true });

export const speechText = (l) => (l.speak ?? l.say).replace(/\*\*/g, '');

const TRIM = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.06,areverse';

function make(text, out) {
  const tmp = out.replace(/\.wav$/, ENGINE === 'edge' ? '.mp3' : '.aiff');
  if (ENGINE === 'edge') {
    execFileSync(EDGE_CMD[0], [...EDGE_CMD.slice(1), '--voice', VOICE, `--rate=${RATE}`, '--text', text, '--write-media', tmp], { stdio: 'pipe' });
  } else {
    execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', tmp, '--', text], { stdio: 'pipe' });
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', TRIM, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', out]);
  rmSync(tmp, { force: true });
}

const result = [];
let made = 0;
for (const [i, l] of LINES.entries()) {
  if (!l.say) {
    result.push(null);
    continue;
  }
  const text = speechText(l);
  const h = createHash('sha1').update([ENGINE, VOICE, RATE, text].join('|')).digest('hex').slice(0, 14);
  const file = join(dir, `${h}.wav`);
  if (!existsSync(file)) {
    make(text, file);
    made++;
    process.stdout.write(`\r음성 ${i + 1}/${LINES.length}`);
  }
  const dur = (statSync(file).size - 44) / 2 / 24000;
  result.push({ file, dur });
}
writeFileSync(join(here, 'build', 'audio.json'), JSON.stringify({ engine: ENGINE, voice: VOICE, clips: result }, null, 1));
const total = result.reduce((a, c) => a + (c ? c.dur : 0), 0);
console.log(`\n음성 ${ENGINE}/${VOICE}: 새로 ${made}개, 말하는 시간 합계 ${(total / 60).toFixed(1)}분`);
