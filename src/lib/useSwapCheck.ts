import { useCallback, useMemo } from 'react';
import type { Project, Student } from '../types';
import { classOf } from './stats';

export interface SwapCheck {
  same: boolean;
  conflict: boolean;
  genderDiff: boolean;
}

/** a 와 b 를 맞바꾸거나(b가 학생) a 를 반 k 로 옮겼을 때 분리 조건이 깨지는지 확인 */
export function useSwapCheck(p: Project) {
  const K = p.meta.newClassCount;
  const clsMap = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const s of p.students) m.set(s.id, classOf(p.assignment, s.id, K));
    return m;
  }, [p.students, p.assignment, K]);

  return useCallback(
    (a: Student | null, b: Student): SwapCheck | null => {
      if (!a) return null;
      const ca = clsMap.get(a.id) ?? null;
      const cb = clsMap.get(b.id) ?? null;
      if (a.id === b.id || ca === cb) return { same: true, conflict: false, genderDiff: false };
      const conflictIn = (s: Student, k: number | null, ignore: string) => k != null && s.avoid.some((x) => x !== ignore && clsMap.get(x) === k);
      const conflict = conflictIn(a, cb, b.id) || conflictIn(b, ca, a.id);
      return { same: false, conflict, genderDiff: a.gender !== b.gender };
    },
    [clsMap],
  );
}

export function useMoveCheck(p: Project) {
  const K = p.meta.newClassCount;
  return useCallback(
    (a: Student, k: number) => a.avoid.some((x) => classOf(p.assignment, x, K) === k),
    [p.assignment, K],
  );
}
