import type { Assignment, NumberingMode, Project, Student } from '../types';
import { koCompare } from './util';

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

export interface Overview {
  classes: ClassStats[];
  unassigned: Student[];
  violationPairs: [Student, Student][];
  violatingIds: Set<string>;
  conflictsOf: Map<string, Student[]>;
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
  const byId = new Map(p.students.map((s) => [s.id, s]));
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
  const violationPairs: [Student, Student][] = [];
  const violatingIds = new Set<string>();
  const conflictsOf = new Map<string, Student[]>();
  for (const s of p.students) {
    const c = classOf(assignment, s.id, K);
    if (!c) continue;
    for (const oid of s.avoid) {
      const o = byId.get(oid);
      if (!o) continue;
      if (classOf(assignment, o.id, K) === c) {
        violatingIds.add(s.id);
        const arr = conflictsOf.get(s.id) || [];
        arr.push(o);
        conflictsOf.set(s.id, arr);
        if (s.id < o.id) {
          violationPairs.push([s, o]);
          classes[c - 1].violations++;
        }
      }
    }
  }
  for (const st of classes) {
    st.careAvg = st.active ? st.careSum / st.active : 0;
    st.maxSameOld = Math.max(0, ...Object.values(st.oldCounts));
  }
  return { classes, unassigned, violationPairs, violatingIds, conflictsOf };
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
