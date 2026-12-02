import { useCallback, useMemo } from 'react';
import type { Project, Student } from '../types';
import { classOf } from './stats';
import { activeRules, ruleProblem, rulesByStudent } from './relations';

export interface SwapCheck {
  same: boolean;
  /** 바꾸면 새로 생기는 조건 위반 설명 (없으면 null) */
  conflict: string | null;
  /** 바꾸면 해결되는 위반이 있음 */
  fixes: boolean;
  genderDiff: boolean;
}

/** a 와 b 를 맞바꿨을 때 꼭 지킬 조건(분리·쌍둥이·동명이인·같은 반 배정)이 어떻게 되는지 확인 */
export function useSwapCheck(p: Project) {
  const K = p.meta.newClassCount;
  const clsMap = useMemo(() => {
    const m = new Map<string, number | null>();
    for (const s of p.students) m.set(s.id, classOf(p.assignment, s.id, K));
    return m;
  }, [p.students, p.assignment, K]);
  const links = useMemo(() => rulesByStudent(activeRules(p)), [p]);

  return useCallback(
    (a: Student | null, b: Student): SwapCheck | null => {
      if (!a) return null;
      const ca = clsMap.get(a.id) ?? null;
      const cb = clsMap.get(b.id) ?? null;
      if (a.id === b.id || ca === cb) return { same: true, conflict: null, fixes: false, genderDiff: false };
      // 바꾼 뒤 반: a → cb, b → ca
      const after = (id: string) => (id === a.id ? cb : id === b.id ? ca : clsMap.get(id) ?? null);
      let before = 0;
      let now = 0;
      let first: string | null = null;
      for (const [s, k0, k1] of [[a, ca, cb], [b, cb, ca]] as const) {
        for (const l of links.get(s.id) ?? []) {
          if (l.other.id === a.id || l.other.id === b.id) continue; // 두 학생 사이의 조건은 바꿔도 그대로
          const o0 = clsMap.get(l.other.id) ?? null;
          const o1 = after(l.other.id);
          if (o0 == null || k0 == null || o1 == null || k1 == null) continue;
          const bad0 = l.apart ? o0 === k0 : o0 !== k0;
          const bad1 = l.apart ? o1 === k1 : o1 !== k1;
          if (bad0) before++;
          if (bad1) {
            now++;
            if (!bad0 && !first) first = ruleProblem(l.kind, l.apart);
          }
        }
      }
      return { same: false, conflict: now > before ? first ?? '조건 충돌' : null, fixes: now < before, genderDiff: a.gender !== b.gender };
    },
    [clsMap, links],
  );
}
