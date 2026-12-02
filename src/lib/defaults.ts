import type { AssignSettings, Assignment, ColumnKey, Level, Meta, OutputSettings, Project, RunInfo, Student } from '../types';
import { mulberry32, uid } from './util';
import { cleanRelations } from './relations';

export const DEFAULT_SETTINGS: AssignSettings = {
  method: 'cycle',
  genderBalance: true,
  slow: 3,
  care: 2,
  high: 3,
  highThreshold: 50,
  mix: 2,
  avoid: true,
  together: true,
  twinMode: 'apart',
  sameNameApart: true,
  keepLocks: true,
  transferMode: 'spread',
  strength: 'normal',
  seed: 1,
};

export const DEFAULT_OUTPUT: OutputSettings = {
  listType: 'new',
  layout: 'list',
  numbering: 'name',
  title: '',
  columns: ['newNo', 'name', 'gender', 'oldClass', 'oldNo'],
  classColor: true,
  showSummary: true,
  classes: null,
};

export function newProject(): Project {
  const y = new Date().getFullYear() + 1;
  return {
    version: 1,
    meta: {
      schoolName: '',
      year: String(y),
      fromGrade: 5,
      toGrade: 6,
      oldClassCount: 15,
      newClassCount: 14,
    },
    students: [],
    settings: { ...DEFAULT_SETTINGS },
    assignment: null,
    locks: {},
    output: { ...DEFAULT_OUTPUT },
    lastRun: null,
    updatedAt: Date.now(),
  };
}

// ── 파일 검증 ────────────────────────────────────────────────
// 작업 파일·백업은 손상되었거나 다른 사람이 고친 파일일 수 있으므로,
// 모든 값을 허용 범위 안으로 맞추고 맞지 않는 값은 버립니다.
const MAX_STUDENTS = 3000;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
const validId = (id: string) => SAFE_ID.test(id) && !RESERVED.has(id);
const COLUMN_KEYS: ColumnKey[] = ['newNo', 'name', 'gender', 'oldClass', 'oldNo', 'newClass', 'transfer', 'slow', 'care', 'avoid', 'marks', 'note'];

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const int = (v: unknown, min: number, max: number, def: number) => {
  if (v == null || v === '') return def;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};
const str = (v: unknown, max: number, def = '') => (v == null ? def : String(v).slice(0, max));
const oneOf = <T,>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);
const level = (v: unknown, def: Level): Level => oneOf(v, [0, 1, 2, 3] as const, def);
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
const idList = (v: unknown): string[] => (Array.isArray(v) ? v.slice(0, 200).map((x) => String(x).slice(0, 64)) : []);

/** 저장된 파일(이전 버전 포함)을 현재 구조에 맞게 보정 */
export function normalizeProject(raw: unknown): Project {
  const base = newProject();
  if (!isObj(raw)) throw new Error('올바른 반편성 파일이 아닙니다.');
  if (!Array.isArray(raw.students)) throw new Error('학생 명단이 없는 파일입니다.');
  if (raw.students.length > MAX_STUDENTS) throw new Error(`학생이 너무 많은 파일입니다 (최대 ${MAX_STUDENTS}명).`);

  const m = isObj(raw.meta) ? raw.meta : {};
  const meta: Meta = {
    schoolName: str(m.schoolName, 60),
    year: str(m.year, 10, base.meta.year),
    fromGrade: int(m.fromGrade, 1, 12, base.meta.fromGrade),
    toGrade: int(m.toGrade, 1, 13, base.meta.toGrade),
    oldClassCount: int(m.oldClassCount, 1, 40, base.meta.oldClassCount),
    newClassCount: int(m.newClassCount, 1, 40, base.meta.newClassCount),
  };

  // 학생: id는 안전한 형식·중복 없이
  const seen = new Set<string>();
  const remap = new Map<string, string>(); // 원래 id → 새 id (형식이 잘못된 경우)
  let students: Student[] = [];
  for (const r of raw.students) {
    if (!isObj(r)) continue;
    const origId = String(r.id ?? '');
    const ok = validId(origId);
    let id = ok && !seen.has(origId) ? origId : uid();
    while (seen.has(id)) id = uid();
    seen.add(id);
    // 형식이 잘못된 id만 새 id로 연결 (중복 id의 참조는 처음 학생을 가리킴)
    if (!ok && origId && !remap.has(origId)) remap.set(origId, id);
    students.push({
      id,
      oldClass: int(r.oldClass, 1, 40, 1),
      number: int(r.number, 0, 999, 0),
      name: str(r.name, 40),
      gender: r.gender === 'M' || r.gender === 'F' ? r.gender : '',
      transfer: r.transfer === true,
      slow: r.slow === true,
      care: int(r.care, 0, 100, 0),
      avoid: idList(r.avoid),
      avoidRaw: r.avoidRaw ? str(r.avoidRaw, 300) : undefined,
      twins: idList(r.twins),
      twinsRaw: r.twinsRaw ? str(r.twinsRaw, 300) : undefined,
      together: idList(r.together),
      togetherRaw: r.togetherRaw ? str(r.togetherRaw, 300) : undefined,
      note: str(r.note, 1000),
    });
  }
  // 분리·쌍둥이·같은 반 배정: 바뀐 id를 따라가고, 있는 학생만·서로 연결 (cleanRelations)
  for (const s of students) for (const k of ['avoid', 'twins', 'together'] as const) s[k] = s[k].map((x) => remap.get(x) ?? x);
  students = cleanRelations(students);
  const ids = new Set(students.map((s) => s.id));

  // 배정 결과·잠금: 있는 학생, 1~새 반 수 범위만
  let assignment: Assignment | null = null;
  if (isObj(raw.assignment)) {
    assignment = {};
    for (const [k, v] of Object.entries(raw.assignment)) {
      const id = remap.get(k) ?? k;
      const c = Math.round(Number(v));
      if (ids.has(id) && Number.isFinite(c) && c >= 1 && c <= meta.newClassCount) assignment[id] = c;
    }
  }
  const locks: Record<string, boolean> = {};
  if (isObj(raw.locks)) for (const [k, v] of Object.entries(raw.locks)) {
    const id = remap.get(k) ?? k;
    if (v === true && ids.has(id)) locks[id] = true;
  }

  const st = isObj(raw.settings) ? raw.settings : {};
  const D = DEFAULT_SETTINGS;
  const settings: AssignSettings = {
    method: oneOf(st.method, ['cycle', 'snake', 'random'] as const, D.method),
    genderBalance: typeof st.genderBalance === 'boolean' ? st.genderBalance : D.genderBalance,
    slow: level(st.slow, D.slow),
    care: level(st.care, D.care),
    high: level(st.high, D.high),
    highThreshold: int(st.highThreshold, 1, 100, D.highThreshold),
    mix: level(st.mix, D.mix),
    avoid: bool(st.avoid, D.avoid),
    together: bool(st.together, D.together),
    twinMode: oneOf(st.twinMode, ['apart', 'together', 'free'] as const, D.twinMode),
    sameNameApart: bool(st.sameNameApart, D.sameNameApart),
    keepLocks: bool(st.keepLocks, D.keepLocks),
    transferMode: oneOf(st.transferMode, ['spread', 'exclude', 'normal'] as const, D.transferMode),
    strength: oneOf(st.strength, ['none', 'fast', 'normal', 'thorough'] as const, D.strength),
    seed: int(st.seed, 1, 2147483646, D.seed),
  };

  const o = isObj(raw.output) ? raw.output : {};
  const O = DEFAULT_OUTPUT;
  const cols = Array.isArray(o.columns) ? [...new Set(o.columns.filter((c): c is ColumnKey => COLUMN_KEYS.includes(c as ColumnKey)))] : O.columns;
  const output: OutputSettings = {
    listType: oneOf(o.listType, ['new', 'old'] as const, O.listType),
    layout: oneOf(o.layout, ['list', 'split'] as const, O.layout),
    numbering: oneOf(o.numbering, ['name', 'maleFirst', 'femaleFirst'] as const, O.numbering),
    title: str(o.title, 100),
    columns: cols.length ? cols : O.columns,
    classColor: typeof o.classColor === 'boolean' ? o.classColor : O.classColor,
    showSummary: typeof o.showSummary === 'boolean' ? o.showSummary : O.showSummary,
    classes: Array.isArray(o.classes) ? [...new Set(o.classes.map(Number).filter((c) => Number.isInteger(c) && c >= 1 && c <= 40))] : null,
  };

  const lr = isObj(raw.lastRun) ? raw.lastRun : null;
  const lastRun: RunInfo | null = lr
    ? { at: Number(lr.at) || 0, seed: int(lr.seed, 1, 2147483646, 1), cost: Number(lr.cost) || 0, remainingViolations: int(lr.remainingViolations, 0, 1e6, 0) }
    : null;

  return {
    version: 1,
    meta,
    students,
    settings,
    assignment,
    locks,
    output,
    lastRun,
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

// ── 예시 데이터 ─────────────────────────────────────────────
const SURNAMES = '김김김김이이이박박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진나'.split('');
const MALE = ['민준', '서준', '도윤', '예준', '시우', '하준', '주원', '지호', '지후', '준우', '준서', '건우', '도현', '현우', '지훈', '우진', '선우', '서진', '민재', '현준', '연우', '유준', '정우', '승우', '승현', '시윤', '준혁', '은우', '지환', '승민', '지우', '유찬', '윤우', '민성', '준영', '시후', '진우', '지원', '수현', '재윤', '시현', '동현', '태윤', '민규', '재원', '한결', '민우', '재민', '은찬', '윤호'];
const FEMALE = ['서연', '서윤', '지우', '서현', '민서', '하은', '하윤', '윤서', '지유', '지민', '채원', '지윤', '은서', '수아', '다은', '예은', '지아', '수빈', '소율', '예린', '예원', '지원', '소윤', '지안', '하린', '시은', '유진', '채은', '윤아', '가은', '서영', '민지', '예서', '수민', '주아', '연우', '다인', '아린', '서아', '하율', '나윤', '시아', '유나', '나은', '소은', '채윤', '지수', '은채', '다연', '세아'];
const NOTES = ['교우관계 갈등 이력', '보건실 자주 이용', '수업 중 이탈 잦음', '리더십 우수', '정서 지원 필요', '알레르기(땅콩)', '학부모 상담 요청', '방과후 돌봄', '다문화 가정', '특수교육 대상(통합)'];

export function sampleStudents(classCount = 15, perClass = 22, seed = 7): Student[] {
  const rnd = mulberry32(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const list: Student[] = [];
  const used = new Set<string>();
  for (let c = 1; c <= classCount; c++) {
    const size = perClass + (rnd() < 0.3 ? (rnd() < 0.5 ? -1 : 1) : 0);
    const boys = Math.round(size / 2 + (rnd() - 0.5) * 3);
    const roster: Student[] = [];
    for (let i = 0; i < size; i++) {
      const gender = i < boys ? 'M' : 'F';
      let name = '';
      for (let t = 0; t < 30; t++) {
        name = pick(SURNAMES) + pick(gender === 'M' ? MALE : FEMALE);
        if (!used.has(name)) break;
      }
      used.add(name);
      const r = rnd();
      const care = r < 0.62 ? 0 : r < 0.82 ? 10 + Math.floor(rnd() * 25) : r < 0.94 ? 35 + Math.floor(rnd() * 30) : 65 + Math.floor(rnd() * 35);
      roster.push({
        id: uid(),
        oldClass: c,
        number: i + 1,
        name,
        gender,
        transfer: rnd() < 0.025,
        slow: rnd() < 0.09,
        care,
        avoid: [],
        twins: [],
        together: [],
        note: care >= 50 && rnd() < 0.7 ? pick(NOTES) : rnd() < 0.05 ? pick(NOTES) : '',
      });
    }
    list.push(...roster);
  }
  // 분리 학생 쌍 (같은 반/다른 반 섞어서)
  const pairs = Math.round(list.length * 0.06);
  for (let k = 0; k < pairs; k++) {
    const a = pick(list);
    const b = rnd() < 0.6 ? pick(list.filter((s) => s.oldClass === a.oldClass && s.id !== a.id)) : pick(list);
    if (!b || a.id === b.id || a.avoid.includes(b.id)) continue;
    a.avoid.push(b.id);
    b.avoid.push(a.id);
  }
  // 쌍둥이 몇 쌍 (성이 같고 이전 반이 다름) · 동명이인 몇 명
  const surname = (s: Student) => s.name.slice(0, 1);
  for (let k = 0; k < Math.max(1, Math.round(list.length / 110)); k++) {
    const a = pick(list);
    const pool = list.filter((s) => s.oldClass !== a.oldClass && !s.twins.length && s.id !== a.id);
    const b = pick(pool);
    if (!b || a.twins.length || a.avoid.includes(b.id)) continue;
    b.name = surname(a) + b.name.slice(1);
    a.twins.push(b.id);
    b.twins.push(a.id);
  }
  for (let k = 0; k < Math.max(1, Math.round(list.length / 160)); k++) {
    const a = pick(list);
    const b = pick(list.filter((s) => s.oldClass !== a.oldClass && s.gender === a.gender && !s.twins.length && !a.twins.includes(s.id)));
    if (b) b.name = a.name;
  }
  return list;
}
