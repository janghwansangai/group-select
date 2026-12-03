// 대본 + 화면 위치 + 음성 길이 → 영상 시간표(timeline.json), 음성 트랙(voice.wav), 자막(.srt)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { LINES, TITLE, YOUTUBE } from './script.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shots = JSON.parse(readFileSync(join(here, 'build', 'shots.json'), 'utf8')).shots;
const audio = JSON.parse(readFileSync(join(here, 'build', 'audio.json'), 'utf8'));

// ── 시간 상수 (초)
const LEAD_IN = 0.6; // 영상 시작 후 첫 말까지
const GAP = 0.42; // 문장 사이 쉼
const CHAPTER_GAP = 0.5; // 장 카드 뒤 추가 쉼
const CLICK = { move: 0.75, press: 0.18, fade: 0.35 };
const DRAG = { move: 0.55, press: 0.2, carry: 1.05, fade: 0.35 };
const XFADE = 0.45;
const CAM = 0.9;
const TAIL = 1.4;

// ── 자막 나누기: 한 화면에 두 줄, 한 줄 30자 안팎
const plain = (s) => s.replace(/\*\*/g, '');
function splitSub(text, max = 58) {
  const out = [];
  let rest = text.trim();
  while (plain(rest).length > max) {
    // max 안에서 가장 뒤쪽의 쉼표·마침표, 없으면 띄어쓰기에서 자름 (강조 표시 ** 안은 자르지 않음)
    let cut = -1;
    let n = 0;
    let bold = false;
    for (let i = 0; i < rest.length && n <= max; i++) {
      if (rest.startsWith('**', i)) {
        bold = !bold;
        i++;
        continue;
      }
      n++;
      if (!bold && /[,.?!]/.test(rest[i]) && n > max * 0.35) cut = i + 1;
      else if (!bold && rest[i] === ' ' && cut < 0 && n > max * 0.5) cut = i;
    }
    if (cut < 0) {
      // 띄어쓰기 중 가장 뒤쪽
      n = 0;
      bold = false;
      for (let i = 0; i < rest.length && n <= max; i++) {
        if (rest.startsWith('**', i)) {
          bold = !bold;
          i++;
          continue;
        }
        n++;
        if (!bold && rest[i] === ' ') cut = i;
      }
    }
    if (cut <= 0) break;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// ── 화면 위치 → 카메라
const VW = 1440,
  VH = 810;
function camFor(shotId, zoom) {
  if (!zoom) return { s: 1, cx: VW / 2, cy: VH / 2 };
  const b = typeof zoom === 'string' ? boxOf(shotId, zoom) : zoom;
  if (!b) {
    console.warn(`  ⚠ 확대 위치 없음: ${shotId}#${zoom}`);
    return { s: 1, cx: VW / 2, cy: VH / 2 };
  }
  let s = Math.min((VW * 0.82) / b.w, (VH * 0.72) / b.h, 1.9);
  s = Math.max(1, s);
  const hw = VW / 2 / s,
    hh = VH / 2 / s;
  const cx = Math.min(VW - hw, Math.max(hw, b.x + b.w / 2));
  const cy = Math.min(VH - hh, Math.max(hh, b.y + b.h / 2));
  return { s, cx, cy };
}
const boxOf = (shotId, name) => {
  if (name.includes('+')) {
    // 'a+b' → 두 위치를 감싸는 하나의 상자
    const bs = name.split('+').map((n) => boxOf(shotId, n)).filter(Boolean);
    if (!bs.length) return null;
    const x1 = Math.min(...bs.map((q) => q.x)), y1 = Math.min(...bs.map((q) => q.y));
    const x2 = Math.max(...bs.map((q) => q.x + q.w)), y2 = Math.max(...bs.map((q) => q.y + q.h));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const b = shots[shotId]?.boxes?.[name];
  if (!b) console.warn(`  ⚠ 위치 없음: ${shotId}#${name}`);
  return b || null;
};
const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

// ── 시간표 만들기
const segs = []; // 화면 구간
const subs = []; // 자막
const voice = []; // 음성 클립 위치
const chapters = [];
const ytOnly = []; // 영상 속 장 카드 없이 유튜브 챕터에만 넣는 구간
let t = LEAD_IN;
let cur = { view: null, shot: null, zoom: null, cam: { s: 1, cx: VW / 2, cy: VH / 2 } };
let cursorPos = { x: VW * 0.62, y: VH * 0.7 };

for (const [i, l] of LINES.entries()) {
  const clip = audio.clips[i];
  const start = t;
  const seg = { i, start, events: [] };
  let speakAt = start + 0.12;
  let busyUntil = start;
  if (l.ytChapter) ytOnly.push({ t: start, label: l.ytChapter });

  if (l.card || l.chapter) {
    seg.view = { type: 'card', card: l.card || 'chapter', chapter: l.chapter || null };
    if (l.chapter) chapters.push({ t: start, label: `${l.chapter.no} · ${l.chapter.title}` });
    speakAt = start + 0.55;
  } else {
    const shot = l.shot || cur.shot;
    if (!shots[shot]) throw new Error(`장면 없음: ${shot} (${i}번째 줄)`);
    let viewShot = shot;
    let camStart = start;
    if (l.action) {
      const a = l.action;
      const pre = shot;
      // 동작하는 동안은 화면 전체를 보여 줌
      seg.events.push({ type: 'cam', t: start, dur: 0.6, from: cur.cam, to: { s: 1, cx: VW / 2, cy: VH / 2 } });
      cur.cam = { s: 1, cx: VW / 2, cy: VH / 2 };
      if (a.click) {
        const b = boxOf(pre, a.click);
        const p = b ? center(b) : cursorPos;
        const t0 = start + 0.15;
        seg.events.push({ type: 'cursor', t: t0, dur: CLICK.move, from: cursorPos, to: p });
        seg.events.push({ type: 'click', t: t0 + CLICK.move, at: p });
        seg.events.push({ type: 'shot', t: t0 + CLICK.move + CLICK.press, dur: CLICK.fade, from: pre, to: a.to });
        seg.events.push({ type: 'cursorHide', t: t0 + CLICK.move + CLICK.press + 0.9 });
        cursorPos = p;
        busyUntil = t0 + CLICK.move + CLICK.press + CLICK.fade;
        speakAt = start + 0.2;
        viewShot = a.to;
      } else if (a.drag) {
        const via = a.via;
        const A = boxOf(via, a.drag[0]);
        const B = boxOf(via, a.drag[1]);
        const pa = center(A),
          pb = center(B);
        const t0 = start + 0.15;
        seg.events.push({ type: 'cursor', t: t0, dur: DRAG.move, from: cursorPos, to: pa });
        const t1 = t0 + DRAG.move;
        seg.events.push({ type: 'press', t: t1 });
        seg.events.push({ type: 'shot', t: t1 + DRAG.press, dur: 0.12, from: pre, to: via });
        seg.events.push({ type: 'ghost', t: t1 + DRAG.press, dur: DRAG.carry, shot: pre, box: A, from: pa, to: pb });
        seg.events.push({ type: 'cursor', t: t1 + DRAG.press, dur: DRAG.carry, from: pa, to: pb });
        const t2 = t1 + DRAG.press + DRAG.carry;
        seg.events.push({ type: 'release', t: t2, at: pb });
        seg.events.push({ type: 'shot', t: t2 + 0.08, dur: DRAG.fade, from: via, to: a.to });
        seg.events.push({ type: 'cursorHide', t: t2 + 0.9 });
        cursorPos = pb;
        busyUntil = t2 + 0.08 + DRAG.fade;
        speakAt = start + 0.2;
        viewShot = a.to;
      }
      camStart = busyUntil;
    } else if (shot !== cur.shot || cur.view?.type !== 'shot') {
      seg.events.push({ type: 'shot', t: start, dur: XFADE, from: cur.view?.type === 'shot' ? cur.shot : null, to: shot });
      if (cur.view?.type !== 'shot') {
        // 카드 뒤에 처음 나오는 화면은 전체 보기에서 시작
        const full = camFor(shot, null);
        seg.events.push({ type: 'cam', t: start, dur: 0, from: full, to: full });
        cur.cam = full;
      }
    }
    const zoom = l.zoom !== undefined ? l.zoom : shot !== cur.shot ? null : cur.zoom;
    const cam = camFor(viewShot, zoom);
    const same = Math.abs(cam.s - cur.cam.s) < 0.01 && Math.abs(cam.cx - cur.cam.cx) < 1 && Math.abs(cam.cy - cur.cam.cy) < 1;
    if (!same) seg.events.push({ type: 'cam', t: camStart, dur: CAM, from: cur.cam, to: cam });
    const marksAt = same ? Math.max(camStart, start) + 0.3 : camStart + CAM * 0.75;
    const marks = (l.marks || []).map((m) => boxOf(viewShot, m)).filter(Boolean);
    if (marks.length) seg.marks = { t: marksAt, boxes: marks };
    seg.view = { type: 'shot', shot: viewShot };
    cur = { ...cur, view: seg.view, shot: viewShot, zoom, cam };
  }
  if (seg.view.type === 'card') cur.view = seg.view;

  // 음성 · 자막
  const dur = clip ? clip.dur : 0;
  if (clip) {
    voice.push({ file: clip.file, t: speakAt });
    const chunks = splitSub(l.say);
    const total = chunks.reduce((a, c) => a + plain(c).length, 0);
    let ct = speakAt;
    chunks.forEach((c, k) => {
      const d = (dur * plain(c).length) / total;
      subs.push({ t: ct, end: k === chunks.length - 1 ? null : ct + d, text: c });
      ct += d;
    });
  }
  t = Math.max(speakAt + dur + GAP + (l.chapter ? CHAPTER_GAP : 0), busyUntil + 0.8, start + (l.card === 'title' ? 3.2 : l.chapter ? 2.4 : 1.6));
  if (l.pause) t += l.pause;
  seg.end = t;
  segs.push(seg);
  // 마지막 자막 조각은 줄 끝까지 (조금 앞에서 끝)
  for (let k = subs.length - 1; k >= 0 && subs[k].end === null; k--) subs[k].end = t - 0.12;
}
const total = t + TAIL;
segs[segs.length - 1].end = total;

// ── 음성 트랙 (24kHz 16bit mono)
function readPcm(file) {
  const buf = readFileSync(file);
  let p = 12;
  while (p < buf.length) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === 'data') return buf.subarray(p + 8, p + 8 + size);
    p += 8 + size + (size % 2);
  }
  throw new Error('WAV data 없음: ' + file);
}
const RATE = 24000;
const pcm = Buffer.alloc(Math.ceil(total * RATE) * 2);
for (const v of voice) {
  const d = readPcm(v.file);
  const off = Math.round(v.t * RATE) * 2;
  for (let k = 0; k + 1 < d.length && off + k + 1 < pcm.length; k += 2) {
    const s = pcm.readInt16LE(off + k) + d.readInt16LE(k);
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, s)), off + k);
  }
}
const head = Buffer.alloc(44);
head.write('RIFF', 0);
head.writeUInt32LE(36 + pcm.length, 4);
head.write('WAVEfmt ', 8);
head.writeUInt32LE(16, 16);
head.writeUInt16LE(1, 20);
head.writeUInt16LE(1, 22);
head.writeUInt32LE(RATE, 24);
head.writeUInt32LE(RATE * 2, 28);
head.writeUInt16LE(2, 32);
head.writeUInt16LE(16, 34);
head.write('data', 36);
head.writeUInt32LE(pcm.length, 40);
writeFileSync(join(here, 'build', 'voice.wav'), Buffer.concat([head, pcm]));

// ── 자막 파일
mkdirSync(join(here, 'out'), { recursive: true });
const ts = (x) => {
  const ms = Math.round(x * 1000);
  const h = Math.floor(ms / 3600000),
    m = Math.floor((ms % 3600000) / 60000),
    s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
const srt = subs.map((s, k) => `${k + 1}\n${ts(s.t)} --> ${ts(s.end)}\n${plain(s.text)}\n`).join('\n');
writeFileSync(join(here, 'out', `${TITLE}.srt`), srt);

// ── 장(챕터) 목록 — 유튜브 설명란에 붙여 넣기용
const mmss = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
const ytChapters = [...chapters, ...ytOnly].sort((a, b) => a.t - b.t);
const chapterText = [`0:00 ${YOUTUBE.firstChapter}`, ...ytChapters.map((c) => `${mmss(c.t)} ${c.label}`)].join('\n');
writeFileSync(join(here, 'out', `${TITLE} - 챕터.txt`), chapterText + '\n');

// ── 유튜브 업로드 정보 — 제목 · 설명(챕터 포함) · 태그
const ytDesc = YOUTUBE.description(chapterText);
if (/[<>]/.test(ytDesc + YOUTUBE.title)) throw new Error('유튜브 설명·제목에는 < > 기호를 쓸 수 없어요');
const ytTags = YOUTUBE.tags.join(', ');
const ytInfo = [
  `■ 제목 (${YOUTUBE.title.length}/100자)`, YOUTUBE.title, '',
  `■ 설명 (${ytDesc.length}/5000자) — 아래 줄부터 끝까지 설명란에 붙여 넣기`, '─'.repeat(30), ytDesc, '─'.repeat(30), '',
  `■ 태그 (${ytTags.length}/500자) — 이 줄을 그대로 태그 칸에 붙여 넣기`, ytTags, '',
  '■ 자막', `"${TITLE}.srt" 를 자막(한국어)으로 올리면 검색·자동 번역에 도움이 돼요. 영상에는 자막이 이미 들어가 있어요.`,
].join('\n');
writeFileSync(join(here, 'out', `${TITLE} - 유튜브 업로드 정보.txt`), ytInfo + '\n');

const shotFiles = Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, v.file]));
writeFileSync(join(here, 'build', 'timeline.json'), JSON.stringify({ total, segs, subs, chapters, shotFiles, view: { w: VW, h: VH } }, null, 1));
console.log(`시간표: ${(total / 60).toFixed(2)}분 · 장면 ${segs.length}개 · 자막 ${subs.length}개`);
console.log(chapterText);
