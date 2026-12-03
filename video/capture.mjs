// 실제 프로그램 화면 촬영 — 가상 명단으로 사용 흐름을 따라가며 장면별 스크린샷 + 강조할 위치를 저장
// 사용: node make-roster.mjs && node capture.mjs   (DUMP=1 이면 화면 글자도 출력)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { launch, sleep } from './lib/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const appUrl = pathToFileURL(join(here, '..', '반편성 프로그램.html')).href;
const SITE = process.env.SITE_URL || 'https://group-select-guide.pages.dev/';
const helpers = readFileSync(join(here, 'lib', 'helpers.js'), 'utf8');
const xlsx = join(here, 'build', '새봄초_5학년_명단(가상).xlsx');
const outDir = join(here, 'build', 'shots');
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const DUMP = !!process.env.DUMP;
const ONLY = process.env.ONLY; // 'site' 이면 사이트만

const manifest = { viewport: { width: 1440, height: 810, scale: 2 }, shots: {} };
const page = await launch({ width: 1440, height: 810, scale: 2 });
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: helpers });

// ── 작은 도우미 ───────────────────────────────────────────
const ev = (fn, ...a) => page.eval(fn, ...a);
/** 요소가 나타날 때까지 기다렸다가 클릭 */
const click = (sel, text, nth) =>
  ev(async (s, t, n) => {
    const el = await window.__v.until(() => window.__v.find(s, t, n));
    el.scrollIntoView({ block: 'nearest' });
    el.click();
  }, sel, text, nth);
const settle = (ms = 450) => sleep(ms);
const noToasts = (on = true) =>
  ev((on) => {
    let st = document.getElementById('__notoast');
    if (!st) {
      st = document.createElement('style');
      st.id = '__notoast';
      document.head.appendChild(st);
    }
    st.textContent = on ? '.toasts{display:none!important}' : '';
  }, on);
const scrollTo = (y) => ev((y) => { window.scrollTo(0, y); document.scrollingElement.scrollTop = y; }, y);
/** 위치 표 — spec: { 이름: [선택자, 글자, 몇번째, 여백] } */
async function boxes(spec) {
  return ev((spec) => {
    const out = {};
    for (const [k, v] of Object.entries(spec)) {
      const [sel, text, nth, pad = 6] = v;
      const el = window.__v.find(sel, text, nth);
      if (el) out[k] = window.__v.box(el, pad);
      else out[k] = null;
    }
    return out;
  }, spec);
}
const COMMON = {
  step1: ['button.step', '명단 입력'],
  step2: ['button.step', '배정 설정'],
  step3: ['button.step', '결과·편집'],
  step4: ['button.step', '편집 보드'],
  step5: ['button.step', '출력'],
  step6: ['button.step', '저장·보안'],
  helpBtn: ['button.help-btn'],
};
async function shot(id, spec = {}, extra = {}) {
  await settle(extra.wait ?? 350);
  const isApp = await ev(() => !!document.querySelector('button.step'));
  const common = isApp ? await boxes(COMMON) : {};
  const b = { ...common, ...(await boxes(spec)) };
  const missing = Object.entries(b).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) console.warn(`  ⚠ ${id}: 위치를 못 찾음 → ${missing.join(', ')}`);
  for (const [k, v] of Object.entries(extra.boxes || {})) b[k] = v;
  const file = `${id}.png`;
  await page.screenshot(join(outDir, file));
  manifest.shots[id] = { file, boxes: b };
  console.log('✓', id);
  if (DUMP) console.log(await ev(() => window.__v.dump()));
}
/** 여러 요소를 묶은 영역 */
const unionOf = (list, pad = 8) =>
  ev((list, pad) => {
    const bs = list.map(([s, t, n]) => window.__v.find(s, t, n)).filter(Boolean).map((e) => window.__v.box(e));
    return bs.length ? window.__v.union(bs, pad) : null;
  }, list, pad);
const rowOf = (name, nth = 0, pad = 4) =>
  ev((name, nth, pad) => {
    const rows = Array.from(document.querySelectorAll('tbody tr')).filter(
      (r) => r.getBoundingClientRect().height > 0 && Array.from(r.querySelectorAll('input')).some((i) => i.value === name),
    );
    const r = rows[nth];
    return r ? window.__v.box(r, pad) : null;
  }, name, nth, pad);

// ════════════════════════════════════════════════════════
// 소개 사이트
// ════════════════════════════════════════════════════════
async function captureSite() {
  await page.goto(SITE);
  await settle(1800);
  // 머리 메뉴가 고정이라면 스크롤할 때 위쪽 높이만큼 빼 줌
  const toSection = async (id) => {
    const y = await ev((id) => {
      const el = document.getElementById(id);
      const head = document.querySelector('header');
      const hh = head && getComputedStyle(head).position.match(/sticky|fixed/) ? head.getBoundingClientRect().height : 0;
      return el.getBoundingClientRect().top + window.scrollY - hh;
    }, id);
    await scrollTo(y);
    await settle(900);
  };
  await shot('site-hero', { title: ['h1'], cta: ['#primary-dl'], lead: ['.hero p'], shot: ['.hero img, .hero figure, .hero .mock'] }, { wait: 600 });
  for (const id of ['features', 'how', 'download', 'privacy']) {
    await toSection(id);
    const spec = { title: [`#${id} h2`] };
    if (id === 'download') Object.assign(spec, { cards: ['#download .downloads'], win: ['#download .dl', '윈도우'], mac: ['#download .dl', '맥'], html: ['#download .dl', 'HTML'] });
    if (id === 'features') Object.assign(spec, { cards: ['#features .features'] });
    if (id === 'how') Object.assign(spec, { cards: ['#how .steps'] });
    await shot(`site-${id}`, spec);
  }
}

// ════════════════════════════════════════════════════════
// 프로그램
// ════════════════════════════════════════════════════════
async function captureApp() {
  await page.goto(appUrl);
  await ev(() => window.__v.until(() => window.__v.find('h2', '현재 학년 명단')));
  await noToasts(true);

  // 학년도 · 학교 · 반 수
  await ev(async () => {
    const ins = Array.from(document.querySelectorAll('.meta-flow input'));
    const vals = ['2027', '새봄초등학교', '5', '6', '6', '6'];
    for (let i = 0; i < ins.length && i < vals.length; i++) {
      ins[i].focus();
      window.__v.setValue(ins[i], vals[i]);
      await window.__v.wait(80);
      ins[i].dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      ins[i].blur();
      await window.__v.wait(80);
    }
  });
  await shot('start', {
    meta: ['.meta-flow'],
    classes: ['.meta-arrow-box'],
    yearSchool: ['.meta-flow .meta-group', '학년도'],
    template: ['button', '입력 양식'],
    paste: ['button.btn-secondary', '붙여넣기'],
    import: ['button.btn-primary', '엑셀 불러오기'],
    cardExcel: ['button.start-card', '엑셀 파일 불러오기'],
    cardPaste: ['button.start-card', '복사·붙여넣기'],
    cardSample: ['button.start-card', '예시 데이터'],
  });

  // 엑셀 불러오기
  await click('button.btn-primary', '엑셀 불러오기');
  await shot('import-empty', {
    tabs: ['.import-tabs'],
    drop: ['.dropzone'],
    templateLink: ['button.link-btn', '입력 양식'],
    pasteTab: ['button', '복사·붙여넣기'],
  });
  await page.setFiles('input[type=file][accept*=xlsx]', [xlsx]);
  await ev(() => window.__v.until(() => window.__v.find('button.btn-primary', '명 반영하기')));
  await shot('import', {
    mapping: ['thead'],
    preview: ['.modal table'],
    summary: ['.modal', '/학생\\s*153/'],
    modes: ['button', '전체 명단 새로 바꾸기'],
    apply: ['button.btn-primary', '명 반영하기'],
  }, { boxes: { chips: await unionOf([['.modal *', '/^학생\\s*153\\s*명$/'], ['.modal *', '/^남\\s*\\d+\\s*·\\s*여/']]) } });

  await click('button.btn-primary', '명 반영하기');
  await settle(600);
  await shot('roster', {
    meta: ['.meta-flow'],
    stats: ['.meta-stats'],
    tabs: ['.ctab', '전체'],
    filters: ['button.fchip', '전학예정'],
    relHead: ['th', '관계 학생'],
    table: ['table'],
    search: ['input[placeholder="이름 검색"]'],
  }, {
    boxes: {
      tabRow: await unionOf([['.ctab', '전체'], ['.ctab', '6', 6]]),
      chipRow: await unionOf([['button.fchip', '전학예정'], ['button.fchip', '같은 반 배정']]),
    },
  });

  // 필터: 분리학생
  const filterView = async (chip, id, names, extraSpec = {}) => {
    await click('button.fchip', chip);
    await settle(300);
    // 표가 보이도록 스크롤
    const y = await ev(() => document.querySelector('table').getBoundingClientRect().top + window.scrollY - 330);
    await scrollTo(Math.max(0, y));
    const rows = {};
    for (const [k, n, nth] of names) rows[k] = await rowOf(n, nth ?? 0);
    await shot(id, { chip: ['button.fchip', chip], ...extraSpec }, { boxes: rows });
  };
  await filterView('분리학생 있음', 'roster-avoid', [['park', '박준호'], ['choi', '최민재'], ['yoon', '윤도현'], ['kang', '강태윤']], {
    parkRel: ['button.avoid-cell', '최민재'],
  });
  // 박준호 관계 학생 창
  await ev(() => {
    const tr = Array.from(document.querySelectorAll('tbody tr')).find((r) => Array.from(r.querySelectorAll('input')).some((i) => i.value === '박준호'));
    tr.querySelector('.avoid-cell').click();
  });
  await shot('rel-avoid', {
    modal: ['.modal'],
    tabs: ['.rel-tabs'],
    tabAvoid: ['.rel-tab', '같은 반 불가'],
    picked: ['.picked'],
    search: ['.modal .search-box'],
  });
  // 검색해 보기 (화면 예시)
  await ev(() => {
    const i = document.querySelector('.modal .search-box input');
    i.focus();
    window.__v.setValue(i, '최');
  });
  await shot('rel-avoid-search', { results: ['.modal .pick-results'], search: ['.modal .search-box'], picked: ['.modal .picked'] });
  await click('button', '취소');
  await click('button.fchip', '분리학생 있음'); // 끄기

  // 쌍둥이
  await filterView('쌍둥이', 'roster-twins', [['haneul', '김하늘'], ['haram', '김하람']]);
  await ev(() => {
    const tr = Array.from(document.querySelectorAll('tbody tr')).find((r) => Array.from(r.querySelectorAll('input')).some((i) => i.value === '김하늘'));
    tr.querySelector('.avoid-cell').click();
  });
  await click('.rel-tab', '쌍둥이');
  await shot('rel-twins', { modal: ['.modal'], tabTwins: ['.rel-tab', '쌍둥이'], desc: ['.rel-desc'], picked: ['.picked'] });
  await click('button', '취소');
  await click('button.fchip', '쌍둥이');

  // 동명이인
  await filterView('동명이인', 'roster-same', [['seoyeon1', '이서연', 0], ['seoyeon2', '이서연', 1]], { tag: ['.tag-same'] });
  await click('button.fchip', '동명이인');

  // 같은 반 배정
  await filterView('같은 반 배정', 'roster-together', [['anh', '응우옌티안'], ['daeun', '정다은']]);
  await ev(() => {
    const tr = Array.from(document.querySelectorAll('tbody tr')).find((r) => Array.from(r.querySelectorAll('input')).some((i) => i.value === '응우옌티안'));
    tr.querySelector('.avoid-cell').click();
  });
  await click('.rel-tab', '같은 반 배정');
  await shot('rel-together', { modal: ['.modal'], tab: ['.rel-tab', '같은 반 배정'], desc: ['.rel-desc'], picked: ['.picked'] });
  await click('button', '취소');
  await click('button.fchip', '같은 반 배정');
  await scrollTo(0);

  // ── 2단계 배정 설정
  await click('button.step', '배정 설정');
  await settle(500);
  await scrollTo(0);
  await shot('settings-top', {
    methods: ['h3', '기본 배정 방식'],
    preview: ['h3', '배정 미리보기'],
    run: ['button.btn-primary', '반 배정 실행'],
  }, {
    boxes: {
      methodCards: await unionOf([['button.method-card', '순환 배정'], ['button.method-card', '무작위 균형']]),
      previewPanel: await ev(() => window.__v.box(window.__v.find('h3', '배정 미리보기').closest('.card, section, div.panel, aside') || window.__v.find('h3', '배정 미리보기').parentElement, 6)),
    },
  });
  const secY = (title) => ev((t) => window.__v.find('h3', t).getBoundingClientRect().top + window.scrollY - 110, title);
  await scrollTo(await secY('균형 맞추기'));
  await shot('settings-balance', { title: ['h3', '균형 맞추기'] }, {
    boxes: { section: await ev(() => { const h = window.__v.find('h3', '균형 맞추기'); return window.__v.box(h.closest('section, .card') || h.parentElement.parentElement, 6); }) },
  });
  await scrollTo(await secY('꼭 지킬 조건'));
  await shot('settings-rules', { title: ['h3', '꼭 지킬 조건'], twinSeg: ['button', '다른 반으로'] }, {
    boxes: {
      section: await ev(() => { const h = window.__v.find('h3', '꼭 지킬 조건'); return window.__v.box(h.closest('section, .card') || h.parentElement.parentElement, 6); }),
      twinRow: await ev(() => { const b = window.__v.find('button', '같은 반으로'); return window.__v.box(b.closest('.rule-row, .opt-row, .row, li') || b.parentElement.parentElement.parentElement, 4); }),
      sameRow: await ev(() => { const el = window.__v.find('*', '/^동명이인 다른 반으로/'); return el ? window.__v.box(el.closest('.rule-row, .opt-row, .row, li') || el.parentElement.parentElement, 4) : null; }),
    },
  });
  await scrollTo(0);
  await settle(200);
  await noToasts(false);
  await click('button.btn-primary', '반 배정 실행');
  await settle(1500);
  await shot('settings-done', {
    rerun: ['button.btn-primary', '다시 배정하기'],
    resultBtn: ['button.btn-primary', '결과 확인·편집'],
    other: ['button', '다른 결과 보기'],
    toast: ['.toast', '배정했습니다'],
  }, {
    boxes: { resultPanel: await ev(() => { const h = window.__v.find('*', '/^배정 결과$/'); return h ? window.__v.box(h.closest('.card, section, aside') || h.parentElement.parentElement, 6) : null; }) },
  });
  await noToasts(true);

  // ── 3단계 결과·편집
  await click('button.btn-primary', '결과 확인·편집');
  await settle(700);
  await scrollTo(0);
  await shot('result', {
    title: ['h2'],
    undo: ['button', '되돌리기'],
    board: ['button', '편집 보드 열기'],
    summary: ['.summary-cards, .stat-cards, .sum-row'],
    tableLink: ['button.link-btn', '반별 균형 표 보기'],
    oldList: ['h3', '이전 반 명단'],
    newList: ['h3', '진학 반 명단'],
  }, {
    boxes: {
      sumRow: await unionOf([['*', '/^반별 인원\\s*✓?\\s*\\d/'], ['*', '/^조건 위반\\s*✓?\\s*0건/']], 10),
      oldPanel: await ev(() => { const h = window.__v.find('h3', '이전 반 명단'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }),
      newPanel: await ev(() => { const h = window.__v.find('h3', '진학 반 명단'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }),
    },
  });
  // 학생 하나 고르기 → 맞바꿀 학생 고르기
  const pickName = await ev(() => {
    const r = Array.from(document.querySelectorAll('.srow.origin')).find((r) => r.innerText.includes('강태윤'));
    r.click();
    return '강태윤';
  });
  await settle(400);
  await shot('result-select', { selRow: ['.srow.selected'], swapBtn: ['button', '맞바꿀 학생 고르기'] }, {
    boxes: { selPanel: await ev(() => { const b = window.__v.find('button', '맞바꿀 학생 고르기'); return b ? window.__v.box(b.closest('.sel-bar, .selbar, .card, section, div') , 6) : null; }) },
  });
  await click('button', '맞바꿀 학생 고르기');
  await settle(500);
  const srowBox = (name) => ev((name) => {
    const r = Array.from(document.querySelectorAll('.srow')).find((r) => r.getBoundingClientRect().height > 0 && r.innerText.split('\n').some((t) => t.trim() === name));
    return r ? window.__v.box(r, 3) : null;
  }, name);
  await shot('result-swap', { hintBad: ['.swap-hint.bad'], bar: ['*', '/^맞바꿀\\s*다른 학생/'] }, {
    boxes: { park: await srowBox('박이준'), yoon: await srowBox('윤도현'), kang: await srowBox('강태윤') },
  });
  if (DUMP) console.log('선택한 학생:', pickName);
  await page.key('Escape', 'Escape', 27);
  await settle(300);
  await ev(() => document.querySelector('.srow.selected')?.click());
  await click('button.link-btn', '반별 균형 표 보기');
  await settle(500);
  await scrollTo(0);
  await shot('result-table', { table: ['table'], close: ['button.link-btn', '반별 균형 표'] });
  await click('button.link-btn', '반별 균형 표 닫기');
  await settle(300);

  // ── 4단계 편집 보드
  await click('button.step', '편집 보드');
  await settle(700);
  await scrollTo(0);
  const SPECIAL = ['김하늘', '김하람', '이서연', '박준호', '최민재', '윤도현', '강태윤', '응우옌티안', '정다은', '오지환'];
  const cardBox = (name, nth = 0) => ev((name, nth) => {
    const cs = Array.from(document.querySelectorAll('.bcard')).filter((c) => c.querySelector('.bname')?.innerText.trim() === name);
    return cs[nth] ? window.__v.box(cs[nth], 2) : null;
  }, name, nth);
  await shot('board', {
    legend: ['.legend-item', '1'],
    marks: ['button.fchip', '학습부진'],
    sort: ['button', '번호순'],
    density: ['button', '간단히'],
  }, {
    boxes: {
      summary: await unionOf([['*', '/^반별 인원\\s*✓?\\s*\\d/'], ['*', '/^조건 위반\\s*✓?\\s*0건/']], 10),
      legendRow: await unionOf([['.legend-item', '1'], ['.legend-item', '6']], 6),
      markRow: await unionOf([['button.fchip', '학습부진'], ['button.fchip', '메모 있음']], 6),
      cols: await ev(() => { const cs = Array.from(document.querySelectorAll('.bcol')).filter((c) => c.getBoundingClientRect().height > 0); return cs.length ? window.__v.union(cs.map((c) => window.__v.box(c)), 4) : null; }),
      col1: await ev(() => { const c = document.querySelector('.bcol'); return c ? window.__v.box(c, 3) : null; }),
      cardKey: await ev(() => { const k = window.__v.find('*', '/^카드 표시/'); return k ? window.__v.box(k.parentElement, 4) : null; }),
      haneul: await cardBox('김하늘'),
      haram: await cardBox('김하람'),
      seoyeon1: await cardBox('이서연', 0),
      seoyeon2: await cardBox('이서연', 1),
    },
  });
  // 학생 강조: 쌍둥이 · 동명이인
  await click('button.fchip', '쌍둥이');
  await click('button.fchip', '동명이인');
  await shot('board-marks', { twin: ['button.fchip', '쌍둥이'], same: ['button.fchip', '동명이인'] }, {
    boxes: { haneul: await cardBox('김하늘'), haram: await cardBox('김하람'), seoyeon1: await cardBox('이서연', 0), seoyeon2: await cardBox('이서연', 1) },
  });
  await click('button.fchip', '쌍둥이');
  await click('button.fchip', '동명이인');
  await settle(300);

  // 끌어다 놓기: 서로 다른 반의 일반 남학생 둘
  const pair = await ev((SPECIAL) => {
    const cols = Array.from(document.querySelectorAll('.bcol')).filter((c) => c.getBoundingClientRect().height > 0);
    const plain = (col) => Array.from(col.querySelectorAll('.bcard')).filter((c) => {
      const n = c.querySelector('.bname');
      return n && n.classList.contains('g-M') && !SPECIAL.includes(n.innerText.trim()) && !c.querySelector('.bdots *') && !c.querySelector('.bmarks');
    });
    const vis = (c) => { const r = c.getBoundingClientRect(); return r.top > 300 && r.bottom < 760; };
    const pa = plain(cols[1]).filter(vis), pb = plain(cols[2]).filter(vis);
    const a = pa[Math.min(2, pa.length - 1)], b = pb[Math.min(3, pb.length - 1)];
    return [a.querySelector('.bname').innerText.trim(), b.querySelector('.bname').innerText.trim()];
  }, SPECIAL);
  console.log('  끌어다 놓기:', pair.join(' ⇄ '));
  const dragA = await cardBox(pair[0]);
  const dragB = await cardBox(pair[1]);
  // 끌기 시작 + 대상 위에 올림 (놓기 전 화면)
  await ev((a, b) => {
    const card = (n) => Array.from(document.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname')?.innerText.trim() === n);
    window.__dt = new DataTransfer();
    card(a).dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  }, pair[0], pair[1]);
  await settle(100);
  await ev((b) => {
    const card = Array.from(document.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname')?.innerText.trim() === b);
    card.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  }, pair[1]);
  await shot('board-drag', {}, { boxes: { a: dragA, b: dragB } });
  await noToasts(false);
  await ev((a, b) => {
    const card = (n) => Array.from(document.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname')?.innerText.trim() === n);
    card(b).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
    card(a)?.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: window.__dt }));
  }, pair[0], pair[1]);
  await settle(500);
  await shot('board-swapped', { toast: ['.toast', '교체'], undo: ['button.btn-ghost', '되돌리기'] }, {
    boxes: { a: await cardBox(pair[0]), b: await cardBox(pair[1]), summary: await unionOf([['*', '/^반별 인원\\s*✓?\\s*\\d/'], ['*', '/^조건 위반\\s*✓?\\s*\\d+건/']], 10) },
  });
  await noToasts(true);

  // 쌍둥이를 같은 반에 넣어 보기 → 조건 위반 표시
  const twinTarget = await ev(() => {
    const cards = Array.from(document.querySelectorAll('.bcard'));
    const haneul = cards.find((c) => c.querySelector('.bname')?.innerText.trim() === '김하늘');
    const col = haneul.closest('.bcol');
    const t = Array.from(col.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname.g-M') && !c.querySelector('.bdots *'));
    return t.querySelector('.bname').innerText.trim();
  });
  const haramBox = await cardBox('김하람');
  const targetBox = await cardBox(twinTarget);
  await ev((a, b) => {
    const card = (n) => Array.from(document.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname')?.innerText.trim() === n);
    const dt = new DataTransfer();
    card(a).dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    card(b).dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, '김하람', twinTarget);
  await settle(150);
  await shot('board-twin-drag', {}, { boxes: { a: haramBox, b: targetBox } });
  await ev((a, b) => {
    const card = (n) => Array.from(document.querySelectorAll('.bcard')).find((c) => c.querySelector('.bname')?.innerText.trim() === n);
    card(b).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
    card(a)?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  }, '김하람', twinTarget);
  await settle(500);
  await shot('board-conflict', {
    viol: ['.bcard.viol'],
    note: ['.conflict-note'],
    undo: ['button.btn-ghost', '되돌리기'],
  }, {
    boxes: {
      haneul: await cardBox('김하늘'),
      haram: await cardBox('김하람'),
      summary: await unionOf([['*', '/^반별 인원\\s*✓?\\s*\\d/'], ['*', '/^조건 위반\\s*\\S*\\s*\\d+건/']], 10),
      violCard: await ev(() => { const c = Array.from(document.querySelectorAll('.stat, .sum-card, div')).find((d) => /^조건 위반\s*\S*\s*[1-9]\d*건$/.test(window.__v.norm(d.innerText)) && d.children.length <= 3); return c ? window.__v.box(c, 4) : null; }),
    },
  });
  await click('button.btn-ghost', '되돌리기');
  await settle(500);
  await shot('board-undone', { undo: ['button.btn-ghost', '되돌리기'] }, { boxes: { haram: await cardBox('김하람') } });

  // ── 5단계 출력
  await click('button.step', '출력');
  await settle(1000);
  await scrollTo(0);
  await shot('output', {
    types: ['button.type-card', '진학 반 명단'],
    excel: ['button.btn-secondary', '엑셀 저장'],
    pdf: ['button.btn-secondary', 'PDF 저장'],
    print: ['button.btn-primary', '인쇄'],
  }, {
    boxes: {
      typeCards: await unionOf([['button.type-card', '진학 반 명단'], ['button.type-card', '이전 반 명단']], 6),
      classChips: await unionOf([['button.cc', '1반'], ['button.cc', '6반']], 6),
      columns: await unionOf([['label.ck', '이름'], ['label.ck', '기타']], 8),
      buttons: await unionOf([['button.btn-secondary', '엑셀 저장'], ['button.btn-primary', '인쇄']], 6),
      previewArea: await ev(() => { const p = document.querySelector('.print-preview, .preview, .sheet, .paper'); return p ? window.__v.box(p, 4) : null; }),
      options: await unionOf([['button', '한 줄 목록'], ['button', '여→남']], 8),
    },
  });
  await click('button.type-card', '이전 반 명단');
  await settle(700);
  await shot('output-old', { types: ['button.type-card', '이전 반 명단'] }, {
    boxes: { previewArea: await ev(() => { const p = document.querySelector('.print-preview, .preview, .sheet, .paper'); return p ? window.__v.box(p, 4) : null; }) },
  });
  await click('button.type-card', '진학 반 명단');

  // ── 6단계 저장 · 보안
  await click('button.step', '저장·보안');
  await settle(700);
  await scrollTo(0);
  await shot('storage', {
    fileSave: ['button.btn-primary', '작업 파일 저장'],
    fileOpen: ['button.btn-secondary', '작업 파일 열기'],
    backup: ['h3', '자동 백업'],
    lock: ['h3', '비밀번호 잠금'],
    lockBtn: ['button.btn-primary', '비밀번호 설정'],
    reset: ['h3', '새로 시작'],
  }, {
    boxes: {
      fileCard: await ev(() => { const h = window.__v.find('h3', '작업 파일'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }),
      backupCard: await ev(() => { const h = window.__v.find('h3', '자동 백업'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }),
      lockCard: await ev(() => { const h = window.__v.find('h3', '비밀번호 잠금'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }),
    },
  });
  await click('button.btn-primary', '비밀번호 설정');
  await settle(500);
  await shot('password', { form: ['*', '/^새 비밀번호$/'], ok: ['button.btn-primary', '설정하고 켜기'] }, {
    boxes: { lockCard: await ev(() => { const h = window.__v.find('h3', '비밀번호 잠금'); return window.__v.box(h.closest('.card, section') || h.parentElement.parentElement, 4); }) },
  });
  await click('button', '취소');
  await settle(300);

  // ── 도움말
  await click('button.help-btn', '도움말');
  await settle(300);
  await shot('help-menu', {
    menu: ['.menu-item', '사용 방법'],
    report: ['.menu-item', '오류 신고'],
    update: ['.menu-item', '업데이트 확인'],
    tools: ['.menu-item', '다른 유틸리티'],
  }, { boxes: { menuBox: await unionOf([['.menu-item', '사용 방법'], ['.menu-item', '다른 유틸리티']], 8) } });
  await click('.menu-item', '사용 방법');
  await settle(600);
  await shot('help-center', { modal: ['.modal'] });

  writeFileSync(join(here, 'build', 'shots.json'), JSON.stringify(manifest, null, 1));
}

try {
  if (ONLY !== 'app') await captureSite();
  if (ONLY !== 'site') await captureApp();
  writeFileSync(join(here, 'build', 'shots.json'), JSON.stringify(manifest, null, 1));
  if (page.consoleErrors.length) console.log('페이지 오류:', page.consoleErrors);
} finally {
  await page.close();
}
