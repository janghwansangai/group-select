import type { AssignSettings, Project, Student } from '../types';

// ── 학생 사이의 관계 ────────────────────────────────────────
// · 분리 학생(avoid): 같은 반 불가
// · 쌍둥이(twins): 표시 + 배정 설정(다른 반/같은 반/상관없음)에 따름
// · 같은 반 배정(together): 반드시 같은 반
// · 동명이인: 이름이 같은 학생 (자동으로 찾음)

export type RelKey = 'avoid' | 'twins' | 'together';
export const REL_KEYS: RelKey[] = ['avoid', 'twins', 'together'];
export const RAW_KEY = { avoid: 'avoidRaw', twins: 'twinsRaw', together: 'togetherRaw' } as const;

export type RuleKind = 'avoid' | 'twin' | 'sameName' | 'together';
export interface Rule {
  a: Student;
  b: Student;
  kind: RuleKind;
  /** true = 다른 반이어야 함, false = 같은 반이어야 함 */
  apart: boolean;
}

export const RULE_LABEL: Record<RuleKind, string> = {
  avoid: '분리 학생',
  twin: '쌍둥이',
  sameName: '동명이인',
  together: '같은 반 배정',
};
export const RULE_SHORT: Record<RuleKind, string> = { avoid: '분리', twin: '쌍둥이', sameName: '동명', together: '함께' };

/** 위반 설명 (예: '쌍둥이인데 같은 반') */
export function ruleProblem(kind: RuleKind, apart: boolean): string {
  return `${RULE_LABEL[kind]}인데 ${apart ? '같은 반' : '다른 반'}`;
}

export const nameKey = (n: string) => n.normalize('NFC').replace(/\s+/g, '');

const byIdCache = new WeakMap<Student[], Map<string, Student>>();
export function byIdOf(students: Student[]): Map<string, Student> {
  let m = byIdCache.get(students);
  if (!m) {
    m = new Map(students.map((s) => [s.id, s]));
    byIdCache.set(students, m);
  }
  return m;
}

/** 학생 id → 이름이 같은 다른 학생들 */
const sameCache = new WeakMap<Student[], Map<string, Student[]>>();
export function sameNameMap(students: Student[]): Map<string, Student[]> {
  const hit = sameCache.get(students);
  if (hit) return hit;
  const groups = new Map<string, Student[]>();
  for (const s of students) {
    const k = nameKey(s.name);
    if (!k) continue;
    const g = groups.get(k);
    if (g) g.push(s);
    else groups.set(k, [s]);
  }
  const m = new Map<string, Student[]>();
  for (const g of groups.values()) if (g.length > 1) for (const s of g) m.set(s.id, g.filter((x) => x !== s));
  sameCache.set(students, m);
  return m;
}

/** 동명이인 묶음 (이름별) */
export function sameNameGroups(students: Student[]): Student[][] {
  const seen = new Set<string>();
  const out: Student[][] = [];
  for (const [id, others] of sameNameMap(students)) {
    if (seen.has(id)) continue;
    const me = byIdOf(students).get(id)!;
    const g = [me, ...others];
    g.forEach((s) => seen.add(s.id));
    out.push(g);
  }
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * 지금 설정에서 지켜야 할 학생 쌍 조건.
 * 한 쌍에 조건이 여러 개면 직접 지정한 것(분리·같은 반 배정)이 쌍둥이·동명이인 설정보다 우선합니다.
 */
let ruleCache: { students: Student[]; settings: AssignSettings; rules: Rule[] } | null = null;
export function activeRules(p: Pick<Project, 'students' | 'settings'>): Rule[] {
  if (ruleCache && ruleCache.students === p.students && ruleCache.settings === p.settings) return ruleCache.rules;
  const S = p.settings;
  const byId = byIdOf(p.students);
  const seen = new Set<string>();
  const rules: Rule[] = [];
  const add = (a: Student, b: Student | undefined, kind: RuleKind, apart: boolean) => {
    if (!b || b.id === a.id) return;
    const k = pairKey(a.id, b.id);
    if (seen.has(k)) return;
    seen.add(k);
    rules.push(a.id < b.id ? { a, b, kind, apart } : { a: b, b: a, kind, apart });
  };
  if (S.avoid) for (const s of p.students) for (const id of s.avoid) add(s, byId.get(id), 'avoid', true);
  if (S.together) for (const s of p.students) for (const id of s.together) add(s, byId.get(id), 'together', false);
  if (S.twinMode !== 'free') for (const s of p.students) for (const id of s.twins) add(s, byId.get(id), 'twin', S.twinMode === 'apart');
  if (S.sameNameApart) for (const [id, others] of sameNameMap(p.students)) for (const o of others) add(byId.get(id)!, o, 'sameName', true);
  ruleCache = { students: p.students, settings: p.settings, rules };
  return rules;
}

/** 학생 id → 그 학생이 걸린 조건들 (상대 학생 기준) */
export interface RuleLink {
  other: Student;
  kind: RuleKind;
  apart: boolean;
}
export function rulesByStudent(rules: Rule[]): Map<string, RuleLink[]> {
  const m = new Map<string, RuleLink[]>();
  const push = (id: string, l: RuleLink) => {
    const arr = m.get(id);
    if (arr) arr.push(l);
    else m.set(id, [l]);
  };
  for (const r of rules) {
    push(r.a.id, { other: r.b, kind: r.kind, apart: r.apart });
    push(r.b.id, { other: r.a, kind: r.kind, apart: r.apart });
  }
  return m;
}

// ── 관계 정리 ──────────────────────────────────────────────
/**
 * 관계 목록을 바르게 맞춤:
 *  · 있는 학생만, 자기 자신 제외, 중복 제거, 양쪽에 서로 연결
 *  · 쌍둥이는 묶음 전체가 서로 연결(세쌍둥이)
 *  · 같은 쌍이 '분리'와 '같은 반 배정'에 함께 있으면 '분리'만 남김
 * 바뀐 학생만 새 객체로 만듭니다.
 */
export function cleanRelations(students: Student[]): Student[] {
  const ids = new Set(students.map((s) => s.id));
  const sets = new Map<string, Record<RelKey, Set<string>>>();
  for (const s of students) {
    sets.set(s.id, {
      avoid: new Set(s.avoid.filter((x) => x !== s.id && ids.has(x))),
      twins: new Set(s.twins.filter((x) => x !== s.id && ids.has(x))),
      together: new Set(s.together.filter((x) => x !== s.id && ids.has(x))),
    });
  }
  // 양쪽 연결
  for (const [id, rel] of sets) for (const k of REL_KEYS) for (const o of rel[k]) sets.get(o)![k].add(id);
  // 쌍둥이 묶음 (연결 요소)
  const done = new Set<string>();
  for (const [id, rel] of sets) {
    if (done.has(id) || !rel.twins.size) continue;
    const comp: string[] = [];
    const stack = [id];
    done.add(id);
    while (stack.length) {
      const x = stack.pop()!;
      comp.push(x);
      for (const y of sets.get(x)!.twins) if (!done.has(y)) {
        done.add(y);
        stack.push(y);
      }
    }
    for (const x of comp) sets.get(x)!.twins = new Set(comp.filter((y) => y !== x));
  }
  // 분리와 같은 반 배정이 겹치면 분리 우선
  for (const rel of sets.values()) for (const o of rel.avoid) rel.together.delete(o);

  const same = (a: string[], b: Set<string>) => a.length === b.size && a.every((x) => b.has(x));
  return students.map((s) => {
    const rel = sets.get(s.id)!;
    if (same(s.avoid, rel.avoid) && same(s.twins, rel.twins) && same(s.together, rel.together)) return s;
    return { ...s, avoid: [...rel.avoid], twins: [...rel.twins], together: [...rel.together] };
  });
}
