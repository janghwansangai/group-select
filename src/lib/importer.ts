import type { Gender, Student } from '../types';
import { uid } from './util';
import { cleanRelations, RAW_KEY, REL_KEYS } from './relations';

export type FieldKey = 'oldClass' | 'number' | 'name' | 'gender' | 'transfer' | 'slow' | 'care' | 'avoid' | 'twins' | 'together' | 'note' | 'skip';

export const FIELD_LABELS: Record<FieldKey, string> = {
  oldClass: '반',
  number: '번호',
  name: '이름',
  gender: '성별',
  transfer: '전학예정',
  slow: '학습부진',
  care: '지도요구',
  avoid: '분리학생',
  twins: '쌍둥이',
  together: '같은반배정',
  note: '기타',
  skip: '(사용 안 함)',
};

export const TEMPLATE_ORDER: FieldKey[] = ['oldClass', 'number', 'name', 'gender', 'transfer', 'slow', 'care', 'avoid', 'twins', 'together', 'note'];
/** 예전 양식(쌍둥이·같은반배정 열 없음) — 머리글 없이 붙여넣었을 때 열 수로 구분 */
const LEGACY_ORDER: FieldKey[] = ['oldClass', 'number', 'name', 'gender', 'transfer', 'slow', 'care', 'avoid', 'note'];

const SYNONYMS: [FieldKey, RegExp][] = [
  ['transfer', /전학/],
  ['slow', /부진|기초학력|학습지원/],
  ['care', /지도|요구|수치|점수|난이도/],
  ['twins', /쌍둥이|쌍생|다둥이/],
  ['together', /같은\s*반\s*(배정|희망|요청|필수)|함께|동반/],
  ['avoid', /분리|같은\s*반|불가|제외\s*학생|피해/],
  ['note', /기타|비고|메모|특기|내용|참고/],
  ['oldClass', /^(현재\s*)?(반|학급|이전\s*반|class)$/i],
  ['number', /^(출석\s*)?(번호|번|no\.?|number)$/i],
  ['name', /이름|성명|학생명|name/i],
  ['gender', /성별|남녀|gender|sex/i],
];

const clean = (v: unknown) => String(v ?? '').replace(/ /g, ' ').trim();

export function detectHeader(row: string[]): FieldKey[] | null {
  const mapping: FieldKey[] = row.map((cell) => {
    const c = clean(cell).replace(/\s+/g, ' ');
    if (!c) return 'skip';
    for (const [k, re] of SYNONYMS) if (re.test(c)) return k;
    return 'skip';
  });
  // 같은 항목이 두 번 잡히면 뒤쪽은 사용 안 함
  const seen = new Set<FieldKey>();
  mapping.forEach((k, i) => {
    if (k === 'skip') return;
    if (seen.has(k)) mapping[i] = 'skip';
    seen.add(k);
  });
  return seen.has('name') ? mapping : null;
}

export interface ParsedTable {
  source: string;
  rows: string[][];
  mapping: FieldKey[];
  hasHeader: boolean;
  fixedClass: number | null; // 반 열이 없을 때 사용할 반
}

export function parseTSV(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const rows: string[][] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const cells = line.includes('\t') ? line.split('\t') : line.split(/,|\s{2,}/);
    rows.push(cells.map(clean));
  }
  return rows;
}

export function classFromText(t: string): number | null {
  const s = clean(t);
  let m = s.match(/(\d+)\s*반/);
  if (m) return parseInt(m[1], 10);
  m = s.match(/^\s*\d+\s*-\s*(\d+)\s*$/);
  if (m) return parseInt(m[1], 10);
  m = s.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

export function tableFromRows(rows: string[][], source: string, sheetName?: string): ParsedTable {
  const trimmed = rows.map((r) => r.map(clean)).filter((r) => r.some((c) => c));
  let headerIdx = -1;
  let mapping: FieldKey[] | null = null;
  for (let i = 0; i < Math.min(8, trimmed.length); i++) {
    const m = detectHeader(trimmed[i]);
    if (m) {
      headerIdx = i;
      mapping = m;
      break;
    }
  }
  const body = headerIdx >= 0 ? trimmed.slice(headerIdx + 1) : trimmed;
  const width = Math.max(0, ...body.map((r) => r.length), mapping?.length ?? 0);
  if (!mapping) {
    mapping = guessMapping(body, width);
  }
  while (mapping.length < width) mapping.push('skip');
  const fixedClass = mapping.includes('oldClass') ? null : sheetName ? classFromText(sheetName) : null;
  return { source, rows: body, mapping, hasHeader: headerIdx >= 0, fixedClass };
}

/** 머리글 없이 붙여넣었을 때 열 내용을 보고 추측 */
function guessMapping(body: string[][], width: number): FieldKey[] {
  const sample = body.slice(0, 30);
  const col = (i: number) => sample.map((r) => r[i] ?? '').filter((x) => x !== '');
  const isNum = (v: string) => /^\d+$/.test(v);
  const isGender = (v: string) => /^(남|여|남자|여자|m|f)$/i.test(v);
  const isName = (v: string) => /^[가-힣]{2,5}$/.test(v);
  const out: FieldKey[] = new Array(width).fill('skip');
  const used = new Set<FieldKey>();
  const take = (i: number, k: FieldKey) => {
    if (!used.has(k) && out[i] === 'skip') {
      out[i] = k;
      used.add(k);
    }
  };
  for (let i = 0; i < width; i++) {
    const c = col(i);
    if (!c.length) continue;
    if (c.every(isGender)) take(i, 'gender');
    else if (c.filter(isName).length >= c.length * 0.8) take(i, 'name');
  }
  // 숫자 열: 이름 앞쪽 두 개는 반/번호, 하나면 번호
  const nameIdx = out.indexOf('name');
  const numCols = [];
  for (let i = 0; i < (nameIdx < 0 ? width : nameIdx); i++) if (col(i).length && col(i).every(isNum)) numCols.push(i);
  if (numCols.length >= 2) {
    take(numCols[numCols.length - 2], 'oldClass');
    take(numCols[numCols.length - 1], 'number');
  } else if (numCols.length === 1) take(numCols[0], 'number');
  if (nameIdx < 0 && width >= 3) {
    // 템플릿 순서로 간주 (열이 11개 이상이면 새 양식)
    const order = width >= TEMPLATE_ORDER.length ? TEMPLATE_ORDER : LEGACY_ORDER;
    return order.slice(0, width).concat(new Array(Math.max(0, width - order.length)).fill('skip'));
  }
  // 이름/성별 뒤 열들은 템플릿 순서대로
  const lastKnown = Math.max(out.indexOf('gender'), nameIdx);
  const after: FieldKey[] = width - lastKnown - 1 >= 7 ? ['transfer', 'slow', 'care', 'avoid', 'twins', 'together', 'note'] : ['transfer', 'slow', 'care', 'avoid', 'note'];
  let a = 0;
  for (let i = lastKnown + 1; i < width && a < after.length; i++) {
    if (out[i] === 'skip') take(i, after[a++]);
  }
  return out;
}

const TRUE_RE = /^(o|○|◯|●|v|✓|✔|y|yes|예|true|1|해당|있음|부진|전학|전학\s*예정|★|\*|ㅇ)$/i;
export const parseBool = (v: string) => TRUE_RE.test(clean(v));

export function parseGender(v: string): Gender {
  const s = clean(v);
  if (/^(남|남자|남학생|m|male|boy|1|3)$/i.test(s)) return 'M';
  if (/^(여|여자|여학생|f|female|girl|2|4)$/i.test(s)) return 'F';
  return '';
}

export interface BuildResult {
  students: Student[];
  warnings: string[];
}

export function buildStudents(tables: ParsedTable[]): BuildResult {
  const students: Student[] = [];
  const warnings: string[] = [];
  for (const t of tables) {
    const at = (row: string[], k: FieldKey) => {
      const i = t.mapping.indexOf(k);
      return i >= 0 ? clean(row[i]) : '';
    };
    if (!t.mapping.includes('name')) {
      warnings.push(`[${t.source}] '이름' 열을 지정해야 합니다.`);
      continue;
    }
    if (!t.mapping.includes('oldClass') && !t.fixedClass) {
      warnings.push(`[${t.source}] 반 정보가 없습니다. '반' 열을 지정하거나 반 번호를 입력하세요.`);
      continue;
    }
    const autoNum = new Map<number, number>();
    t.rows.forEach((row, r) => {
      const name = at(row, 'name');
      if (!name) return;
      if (/^(이름|성명)$/.test(name)) return;
      const cls = t.mapping.includes('oldClass') ? classFromText(at(row, 'oldClass')) : t.fixedClass;
      if (!cls) {
        warnings.push(`[${t.source}] ${r + 1}행 '${name}': 반을 알 수 없어 건너뜀`);
        return;
      }
      let num = parseInt(at(row, 'number').replace(/[^\d]/g, ''), 10);
      if (!num) {
        num = (autoNum.get(cls) || 0) + 1;
      }
      autoNum.set(cls, Math.max(autoNum.get(cls) || 0, num));
      const gRaw = at(row, 'gender');
      const gender = parseGender(gRaw);
      if (!gender) warnings.push(`[${t.source}] ${cls}반 ${num}번 ${name}: 성별을 알 수 없음${gRaw ? ` ('${gRaw}')` : ''}`);
      const careRaw = at(row, 'care');
      let care = parseFloat(careRaw.replace(/[^\d.]/g, ''));
      if (!isFinite(care)) care = 0;
      care = Math.max(0, Math.min(100, Math.round(care)));
      const rawOf = (k: FieldKey) => {
        const v = at(row, k);
        return v && !/^(없음|-|x|X)$/.test(v) ? v : undefined;
      };
      students.push({
        id: uid(),
        oldClass: cls,
        number: num,
        name,
        gender,
        transfer: parseBool(at(row, 'transfer')),
        slow: parseBool(at(row, 'slow')),
        care,
        avoid: [],
        avoidRaw: rawOf('avoid'),
        twins: [],
        twinsRaw: rawOf('twins'),
        together: [],
        togetherRaw: rawOf('together'),
        note: at(row, 'note'),
      });
    });
  }
  // 중복 번호 확인
  const seen = new Map<string, string>();
  for (const s of students) {
    const k = `${s.oldClass}-${s.number}`;
    if (seen.has(k)) warnings.push(`${s.oldClass}반 ${s.number}번이 중복됩니다 (${seen.get(k)}, ${s.name}).`);
    else seen.set(k, s.name);
  }
  return { students, warnings };
}

// ── 분리 학생 연결 ─────────────────────────────────────────
export function splitTokens(raw: string): string[] {
  return raw
    .split(/[,;/\n·、，]+/)
    .map((t) => t.replace(/\(동명이인\)$/, '').trim())
    .filter(Boolean);
}

export function matchToken(token: string, all: Student[]): Student[] {
  const t = token.replace(/\s+/g, ' ').trim();
  let m = t.match(/^(\d+)\s*[-–.]\s*(\d+)\s*번?\s*(.*)$/);
  if (m) {
    const c = +m[1], n = +m[2], nm = m[3].trim();
    return all.filter((s) => s.oldClass === c && s.number === n && (!nm || s.name === nm));
  }
  m = t.match(/^(\d+)\s*반\s*(\d+)\s*번\s*(.*)$/);
  if (m) {
    const c = +m[1], n = +m[2], nm = m[3].trim();
    return all.filter((s) => s.oldClass === c && s.number === n && (!nm || s.name === nm));
  }
  m = t.match(/^(\d+)\s*반\s*(.+)$/);
  if (m) return all.filter((s) => s.oldClass === +m![1] && s.name === m![2].trim());
  m = t.match(/^(.+?)\s*[([]\s*(\d+)\s*[-.]\s*(\d+)\s*번?\s*[)\]]$/);
  if (m) return all.filter((s) => s.name === m![1].trim() && s.oldClass === +m![2] && s.number === +m![3]);
  m = t.match(/^(.+?)\s*[([]\s*(\d+)\s*반?\s*[)\]]$/);
  if (m) return all.filter((s) => s.name === m![1].trim() && s.oldClass === +m![2]);
  return all.filter((s) => s.name === t);
}

/** 한 학생 칸에 적힌 이름·반-번호를 실제 학생으로 찾음 (못 찾거나 여러 명이면 빈 배열/여러 명) */
function findStudent(tok: string, me: Student, list: Student[]): Student[] {
  let found = matchToken(tok, list).filter((x) => x.id !== me.id);
  if (found.length === 0) {
    // '1 김가람', '12번 김가람' 처럼 적은 경우 → 이름으로 다시 찾기
    const nm = tok.replace(/^[\d\s\-.반번]+/, '').trim();
    if (nm && nm !== tok) found = list.filter((x) => x.name === nm && x.id !== me.id);
  }
  if (found.length > 1) {
    // 동명이인이면 같은 반 학생을 우선
    const same = found.filter((x) => x.oldClass === me.oldClass);
    if (same.length === 1) found = same;
  }
  return found;
}

/**
 * 분리학생·쌍둥이·같은반배정 칸에 적힌 학생을 실제 학생과 연결 (양방향).
 * 연결 못 한 항목은 ~Raw 에 남겨 명단 화면에서 고칠 수 있게 합니다.
 * 쌍둥이 칸에 이름 대신 'O'만 적었다면, 'O'로 표시한 학생 중 성이 같은 2~3명을 서로 쌍둥이로 묶습니다.
 */
export function resolveRelations(students: Student[]): { students: Student[]; unresolved: number } {
  const list = students.map((s) => ({ ...s, avoid: [...s.avoid], twins: [...s.twins], together: [...s.together] }));
  const byId = new Map(list.map((s) => [s.id, s]));
  let unresolved = 0;
  // 쌍둥이 'O' 표시 → 성이 같은 학생끼리 묶기
  const isMark = (t: string) => parseBool(t) || /^(쌍둥이|쌍)$/.test(t);
  const marked = list.filter((s) => s.twinsRaw && splitTokens(s.twinsRaw).every(isMark));
  const bySurname = new Map<string, Student[]>();
  for (const s of marked) {
    const k = s.name.slice(0, 1);
    bySurname.set(k, [...(bySurname.get(k) || []), s]);
  }
  for (const g of bySurname.values()) {
    if (g.length < 2 || g.length > 3) continue;
    for (const s of g) {
      s.twins.push(...g.filter((x) => x !== s && !s.twins.includes(x.id)).map((x) => x.id));
      s.twinsRaw = undefined;
    }
  }
  for (const s of list) {
    for (const k of REL_KEYS) {
      const rk = RAW_KEY[k];
      const raw = s[rk];
      if (!raw) continue;
      const remain: string[] = [];
      for (const tok of splitTokens(raw)) {
        const found = findStudent(tok, s, list);
        if (found.length === 1) {
          const o = byId.get(found[0].id)!;
          if (!s[k].includes(o.id)) s[k].push(o.id);
          if (!o[k].includes(s.id)) o[k].push(s.id);
        } else {
          remain.push(found.length > 1 ? `${tok}(동명이인)` : tok);
        }
      }
      s[rk] = remain.length ? remain.join(', ') : undefined;
      unresolved += remain.length;
    }
  }
  return { students: cleanRelations(list), unresolved };
}

export async function readWorkbook(file: File): Promise<{ name: string; rows: string[][] }[]> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: '' });
    return { name, rows: rows.map((r) => r.map((c) => clean(c))) };
  });
}

export const studentLabel = (s: Student) => `${s.oldClass}-${s.number} ${s.name}`;
