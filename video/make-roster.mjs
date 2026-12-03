// 영상 촬영용 가상 명단(엑셀) 만들기 — 실제 학생 정보가 아닌 지어낸 이름입니다.
// 새봄초등학교 5학년 6개 반 (반마다 25~26명)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', 'package.json'));
const ExcelJS = require('exceljs');

// 같은 결과가 나오도록 고정된 난수
let seed = 20261203;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = (a) => a[Math.floor(rand() * a.length)];

const SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '전', '홍', '유', '고', '문', '양', '손', '배', '백', '허', '남', '노'];
const BOY = ['민준', '서준', '도윤', '예준', '시우', '하준', '주원', '지호', '지후', '준우', '건우', '우진', '선우', '서진', '유준', '연우', '은우', '정우', '승현', '시윤', '준혁', '이준', '승우', '지환', '민재', '현우', '태윤', '도현', '재윤', '로운'];
const GIRL = ['서연', '서윤', '지우', '하은', '하윤', '민서', '지유', '윤서', '채원', '지민', '수아', '지아', '다은', '은서', '예은', '수빈', '소율', '예린', '지원', '시은', '유나', '서아', '하린', '아린', '나은', '가윤', '채은', '서현', '예서', '윤아'];

// 이야기에 쓰는 학생 (반, 이름, 성별, 특기사항)
const FIXED = [
  { cls: 1, name: '이서연', g: '여', note: '학급 회장 경험' },
  { cls: 5, name: '이서연', g: '여' },
  { cls: 2, name: '김하늘', g: '여', twins: '김하람' },
  { cls: 4, name: '김하람', g: '남', twins: '김하늘' },
  { cls: 3, name: '박준호', g: '남', care: 70, avoid: '최민재', note: '작년 다툼으로 분리 요청' },
  { cls: 3, name: '최민재', g: '남', care: 60 },
  { cls: 1, name: '윤도현', g: '남', care: 45, avoid: '6-8' },
  { cls: 6, name: '강태윤', g: '남', num: 8 },
  { cls: 2, name: '응우옌티안', g: '여', together: '정다은', note: '전입 5개월, 한국어 지원 필요' },
  { cls: 2, name: '정다은', g: '여', note: '응우옌티안 학생 적응 도우미' },
  { cls: 4, name: '오지환', g: '남', transfer: 'O', note: '2월 이사 예정' },
  { cls: 6, name: '문예린', g: '여', note: '피아노 반주 가능' },
];

const SIZES = [26, 25, 26, 25, 26, 25];
const used = new Set(FIXED.map((f) => f.name));
const rows = [];
for (let c = 1; c <= 6; c++) {
  const fixed = FIXED.filter((f) => f.cls === c);
  const list = [];
  const n = SIZES[c - 1];
  let boys = Math.round(n / 2) - fixed.filter((f) => f.g === '남').length;
  let girls = n - fixed.length - boys;
  for (const f of fixed) list.push({ ...f, fixed: true });
  while (boys > 0 || girls > 0) {
    const g = boys > 0 && (girls === 0 || rand() < 0.5) ? '남' : '여';
    let name;
    do name = pick(SUR) + pick(g === '남' ? BOY : GIRL);
    while (used.has(name));
    used.add(name);
    list.push({ cls: c, name, g });
    if (g === '남') boys--;
    else girls--;
  }
  // 가나다순 번호 (남학생 먼저 — 학교에서 흔한 방식)
  list.sort((a, b) => (a.g === b.g ? a.name.localeCompare(b.name, 'ko') : a.g === '남' ? -1 : 1));
  // 고정 번호가 있는 학생 자리 맞추기
  const pinned = list.filter((s) => s.num);
  for (const p of pinned) {
    list.splice(list.indexOf(p), 1);
    list.splice(p.num - 1, 0, p);
  }
  list.forEach((s, i) => (s.num = i + 1));
  for (const s of list) {
    // 학습부진 · 지도요구는 반마다 몇 명씩
    if (s.slow === undefined && !s.fixed && rand() < 0.07) s.slow = 'O';
    if (s.care === undefined && !s.fixed && rand() < 0.1) s.care = 20 + Math.floor(rand() * 7) * 10;
    rows.push(s);
  }
}

const wb = new ExcelJS.Workbook();
const ws = wb.addWorksheet('5학년 명단');
ws.columns = [
  { header: '반', key: 'cls', width: 6 },
  { header: '번호', key: 'num', width: 6 },
  { header: '이름', key: 'name', width: 12 },
  { header: '성별', key: 'g', width: 6 },
  { header: '전학예정', key: 'transfer', width: 9 },
  { header: '학습부진', key: 'slow', width: 9 },
  { header: '지도요구', key: 'care', width: 9 },
  { header: '분리학생', key: 'avoid', width: 14 },
  { header: '쌍둥이', key: 'twins', width: 10 },
  { header: '같은반배정', key: 'together', width: 12 },
  { header: '기타', key: 'note', width: 30 },
];
for (const r of rows) {
  const { fixed, ...rest } = r;
  ws.addRow({ ...rest, care: r.care ?? '' });
}
ws.getRow(1).font = { bold: true };
mkdirSync(join(here, 'build'), { recursive: true });
const out = join(here, 'build', '새봄초_5학년_명단(가상).xlsx');
await wb.xlsx.writeFile(out);
console.log(out, rows.length + '명');
