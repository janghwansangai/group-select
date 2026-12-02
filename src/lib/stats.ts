import type { Assignment, NumberingMode, Project, Student } from '../types';
import { koCompare } from './util';
import { activeRules, type RuleKind, type RuleLink } from './relations';

export interface ClassStats {
  cls: number;
  total: number;
  m: number;
  f: number;
  transfer: number;
  active: number; // 전학예정 제외 인원
  slow: number;
  careSum: number;
  careAvg: number;
  high: number;
  violations: number;
  maxSameOld: number;
  oldCounts: Record<number, number>;
}

/** 지키지 못한 조건 한 건 */
export interface Violation {
  a: Student;
  b: Student;
  kind: RuleKind;
  apart: boolean; // true: 다른 반이어야 하는데 같은 반 / false: 같은 반이어야 하는데 다른 반
  ca: number;
  cb: number;
}

export interface Overview {
  classes: ClassStats[];
  unassigned: Student[];
  violations: Violation[];
  violatingIds: Set<string>;
  /** 학생 id → 그 학생이 걸린 위반 (상대 학생 기준) */
  conflictsOf: Map<string, RuleLink[]>;
}

/** 균형 계산에 포함되는 학생인가 (전학예정 학생은 정원 제외 모드일 때 제외) */
export function countsForBalance(s: Student, p: Project): boolean {
  return !(s.transfer && p.settings.transferMode !== 'normal');
}

export function classOf(a: Assignment | null, id: string, k: number): number | null {
  if (!a) return null;
  const v = a[id];
  return v && v >= 1 && v <= k ? v : null;
}

export function computeOverview(p: Project, assignment: Assignment | null = p.assignment): Overview {
  const K = p.meta.newClassCount;
  const classes: ClassStats[] = [];
  for (let k = 1; k <= K; k++) {
    classes.push({ cls: k, total: 0, m: 0, f: 0, transfer: 0, active: 0, slow: 0, careSum: 0, careAvg: 0, high: 0, violations: 0, maxSameOld: 0, oldCounts: {} });
  }
  const unassigned: Student[] = [];
  const th = p.settings.highThreshold;
  for (const s of p.students) {
    const c = classOf(assignment, s.id, K);
    if (!c) {
      unassigned.push(s);
      continue;
    }
    const st = classes[c - 1];
    st.total++;
    if (s.gender === 'M') st.m++;
    else if (s.gender === 'F') st.f++;
    if (s.transfer) st.transfer++;
    st.oldCounts[s.oldClass] = (st.oldCounts[s.oldClass] || 0) + 1;
    if (countsForBalance(s, p)) {
      st.active++;
      if (s.slow) st.slow++;
      st.careSum += s.care;
      if (s.care >= th && s.care > 0) st.high++;
    }
  }
  const violations: Violation[] = [];
  const violatingIds = new Set<string>();
  const conflictsOf = new Map<string, RuleLink[]>();
  const note = (s: Student, l: RuleLink) => {
    violatingIds.add(s.id);
    const arr = conflictsOf.get(s.id);
    if (arr) arr.push(l);
    else conflictsOf.set(s.id, [l]);
  };
  for (const r of activeRules(p)) {
    const ca = classOf(assignment, r.a.id, K);
    const cb = classOf(assignment, r.b.id, K);
    if (!ca || !cb) continue; // 배정되지 않은 학생은 따지지 않음
    if (r.apart ? ca !== cb : ca === cb) continue;
    violations.push({ a: r.a, b: r.b, kind: r.kind, apart: r.apart, ca, cb });
    note(r.a, { other: r.b, kind: r.kind, apart: r.apart });
    note(r.b, { other: r.a, kind: r.kind, apart: r.apart });
    classes[ca - 1].violations++;
    if (cb !== ca) classes[cb - 1].violations++;
  }
  for (const st of classes) {
    st.careAvg = st.active ? st.careSum / st.active : 0;
    st.maxSameOld = Math.max(0, ...Object.values(st.oldCounts));
  }
  return { classes, unassigned, violations, violatingIds, conflictsOf };
}

export function spread(vals: number[]): { min: number; max: number; diff: number } {
  if (!vals.length) return { min: 0, max: 0, diff: 0 };
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return { min, max, diff: max - min };
}

export function sortForNumbering(list: Student[], mode: NumberingMode): Student[] {
  const rank = (s: Student) => {
    if (mode === 'maleFirst') return s.gender === 'M' ? 0 : s.gender === 'F' ? 1 : 2;
    if (mode === 'femaleFirst') return s.gender === 'F' ? 0 : s.gender === 'M' ? 1 : 2;
    return 0;
  };
  return list.slice().sort((a, b) => rank(a) - rank(b) || koCompare(a.name, b.name) || a.oldClass - b.oldClass || a.number - b.number);
}

/** 새 반 학생 목록 (새 번호 순) */
export function newClassMembers(p: Project, cls: number): Student[] {
  const K = p.meta.newClassCount;
  return sortForNumbering(
    p.students.filter((s) => classOf(p.assignment, s.id, K) === cls),
    p.output.numbering,
  );
}

export function oldClassMembers(p: Project, cls: number): Student[] {
  return p.students.filter((s) => s.oldClass === cls).sort((a, b) => a.number - b.number || koCompare(a.name, b.name));
}

/** 학생 id → 새 번호 */
export function newNumberMap(p: Project): Map<string, number> {
  const map = new Map<string, number>();
  for (let k = 1; k <= p.meta.newClassCount; k++) {
    newClassMembers(p, k).forEach((s, i) => map.set(s.id, i + 1));
  }
  return map;
}

export function oldClassList(p: Project): number[] {
  const set = new Set<number>(p.students.map((s) => s.oldClass));
  for (let i = 1; i <= p.meta.oldClassCount; i++) set.add(i);
  return [...set].sort((a, b) => a - b);
}
