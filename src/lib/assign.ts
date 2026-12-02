import type { Assignment, Project, Student } from '../types';
import { mulberry32, shuffle } from './util';
import { activeRules } from './relations';

export const LEVEL_WEIGHT = [0, 1, 3, 10];
const HARD_WEIGHT = 1000; // 꼭 지킬 조건(분리·쌍둥이·동명이인·같은 반 배정) 한 건의 무게
const STAY_WEIGHT = 0.02; // 기본 배정에서 불필요하게 바꾸지 않도록 하는 아주 작은 가중치
const CARE_SCALE = 50; // 지도요구 합계 50점 차이 ≈ 부진학생 1명 차이

export interface AssignResult {
  assignment: Assignment;
  cost: number;
  remainingViolations: number;
  excluded: Student[];
  lockMisses: number;
  swapsFromBase: number;
}

/**
 * 1단계: 기본 배정
 *  - 성별(남→여) 별로, 이전 반 1반부터 번호순으로 줄을 세운 뒤
 *    새 반 1→K 순서로 한 명씩 돌아가며(또는 S자로) 나눠 줍니다.
 *  - 포인터가 이어지므로 반별 총원·성별 인원 차이가 최대 1명이고,
 *    같은 이전 반 학생들이 여러 새 반에 고르게 흩어집니다.
 * 2단계: 잠긴 학생을 지정 반으로 옮김(같은 성별 학생과 맞교환)
 * 3단계: 담금질(Simulated Annealing) + 탐욕 교환으로 균형 최적화
 *  - 교환은 같은 성별(그리고 같은 전학예정 여부)끼리만 하므로 인원·성비가 유지됩니다.
 */
export function runAssignment(p: Project, prevAssignment: Assignment | null): AssignResult {
  const S = p.settings;
  const K = p.meta.newClassCount;
  if (K < 1) throw new Error('편성할 반 수를 1 이상으로 설정하세요.');
  const excluded = S.transferMode === 'exclude' ? p.students.filter((s) => s.transfer) : [];
  const pool = p.students.filter((s) => !(S.transferMode === 'exclude' && s.transfer));
  if (!pool.length) throw new Error('배정할 학생이 없습니다.');

  const rnd = mulberry32(S.seed * 7919 + 17);
  const base: Assignment = {};
  let ptr = S.method === 'random' ? Math.floor(rnd() * K) : 0;
  const oldClasses = [...new Set(pool.map((s) => s.oldClass))].sort((a, b) => a - b);
  const lateTransfer = S.transferMode === 'spread';

  // 한 그룹(같은 성별·같은 전학예정 여부)을 이전 반 1반부터 번호순으로 줄 세움
  const lineUp = (pred: (s: Student) => boolean) => {
    const out: Student[] = [];
    for (const c of oldClasses) {
      let grp = pool.filter((s) => pred(s) && s.oldClass === c).sort((a, b) => a.number - b.number);
      if (S.method === 'random') grp = shuffle(grp, rnd);
      out.push(...grp);
    }
    return out;
  };
  // 포인터를 이어 가며 나눠 주면 어떤 연속 구간도 반별 인원 차이가 최대 1명이 됩니다.
  // 그래서 그룹 순서를 [전학 남, 남, 여, 전학 여]로 두면
  // 전체·남·여·전학 제외 인원이 모두 연속 구간이 되어 동시에 고르게 나뉩니다.
  const groups: Student[][] = lateTransfer
    ? [
        lineUp((s) => s.gender === 'M' && s.transfer),
        lineUp((s) => s.gender === 'M' && !s.transfer),
        lineUp((s) => s.gender === 'F' && !s.transfer),
        lineUp((s) => s.gender === 'F' && s.transfer),
        lineUp((s) => !s.gender && !s.transfer),
        lineUp((s) => !s.gender && s.transfer),
      ]
    : [lineUp((s) => s.gender === 'M'), lineUp((s) => s.gender === 'F'), lineUp((s) => !s.gender)];
  for (const grp of groups) {
    const slots: number[] = grp.map(() => ptr++);
    const classes = slots.map((q) => (q % K) + 1);
    if (S.method === 'snake') {
      // S자: 홀수 번째 바퀴는 같은 바퀴 안에서만 순서를 뒤집음 (반별 인원은 순환 배정과 동일)
      let i = 0;
      while (i < slots.length) {
        const round = Math.floor(slots[i] / K);
        let j = i;
        while (j < slots.length && Math.floor(slots[j] / K) === round) j++;
        if (round % 2 === 1) classes.splice(i, j - i, ...classes.slice(i, j).reverse());
        i = j;
      }
    }
    grp.forEach((s, i) => (base[s.id] = classes[i]));
  }

  // ── 잠긴 학생 처리
  const keyOf = (s: Student) => (S.genderBalance ? s.gender || 'U' : 'A') + (lateTransfer && s.transfer ? 'T' : '');
  const locked = new Set<string>();
  let lockMisses = 0;
  if (S.keepLocks && prevAssignment) {
    for (const s of pool) {
      const target = prevAssignment[s.id];
      if (!p.locks[s.id] || !target || target < 1 || target > K) continue;
      locked.add(s.id);
      if (base[s.id] === target) continue;
      const cand = pool.find(
        (u) => !locked.has(u.id) && !(p.locks[u.id] && prevAssignment[u.id] === base[u.id]) && base[u.id] === target && keyOf(u) === keyOf(s),
      );
      if (cand) {
        base[cand.id] = base[s.id];
      } else {
        lockMisses++;
      }
      base[s.id] = target;
    }
  }

  const res = optimize(p, pool, base, locked, keyOf, rnd);
  let swapsFromBase = 0;
  for (const s of pool) if (res.assignment[s.id] !== base[s.id]) swapsFromBase++;
  return { ...res, excluded, lockMisses, swapsFromBase };
}

function optimize(
  p: Project,
  pool: Student[],
  base: Assignment,
  locked: Set<string>,
  keyOf: (s: Student) => string,
  rnd: () => number,
): { assignment: Assignment; cost: number; remainingViolations: number } {
  const S = p.settings;
  const K = p.meta.newClassCount;
  const n = pool.length;
  const idx = new Map(pool.map((s, i) => [s.id, i]));
  const cls = new Int32Array(n);
  const baseCls = new Int32Array(n);
  pool.forEach((s, i) => {
    cls[i] = base[s.id] - 1;
    baseCls[i] = cls[i];
  });

  const balance = pool.map((s) => !(s.transfer && S.transferMode !== 'normal'));
  const slowV = pool.map((s, i) => (balance[i] && s.slow ? 1 : 0));
  const careV = pool.map((s, i) => (balance[i] ? s.care / CARE_SCALE : 0));
  const highV = pool.map((s, i) => (balance[i] && s.care > 0 && s.care >= S.highThreshold ? 1 : 0));
  const oldIdx = new Map<number, number>();
  pool.forEach((s) => {
    if (!oldIdx.has(s.oldClass)) oldIdx.set(s.oldClass, oldIdx.size);
  });
  const C = oldIdx.size;
  const oldV = pool.map((s) => oldIdx.get(s.oldClass)!);
  const oldSize = new Array(C).fill(0);
  oldV.forEach((o) => oldSize[o]++);
  const cap = oldSize.map((sz) => Math.ceil(sz / K));
  // 꼭 지킬 조건: adj = 다른 반이어야 할 학생, tog = 같은 반이어야 할 학생
  const adj: number[][] = pool.map(() => []);
  const tog: number[][] = pool.map(() => []);
  for (const r of activeRules(p)) {
    const a = idx.get(r.a.id);
    const b = idx.get(r.b.id);
    if (a === undefined || b === undefined) continue; // 배정에서 빠진 학생
    const list = r.apart ? adj : tog;
    list[a].push(b);
    list[b].push(a);
  }
  const hasRules = adj.some((x) => x.length) || tog.some((x) => x.length);

  // '조정 안 함'이어도 꼭 지킬 조건은 최소한의 교환으로 지킴
  const onlyRules = S.strength === 'none';
  const wSlow = onlyRules ? 0 : LEVEL_WEIGHT[S.slow];
  const wCare = onlyRules ? 0 : LEVEL_WEIGHT[S.care];
  const wHigh = onlyRules ? 0 : LEVEL_WEIGHT[S.high];
  const wMix = onlyRules ? 0 : LEVEL_WEIGHT[S.mix];
  const wAvoid = hasRules ? HARD_WEIGHT : 0;

  const sumSlow = new Float64Array(K);
  const sumCare = new Float64Array(K);
  const sumHigh = new Float64Array(K);
  const oldCnt = new Int32Array(K * C);
  for (let i = 0; i < n; i++) {
    const k = cls[i];
    sumSlow[k] += slowV[i];
    sumCare[k] += careV[i];
    sumHigh[k] += highV[i];
    oldCnt[k * C + oldV[i]]++;
  }
  const mean = (a: Float64Array) => a.reduce((x, y) => x + y, 0) / K;
  const muSlow = mean(sumSlow);
  const muCare = mean(sumCare);
  const muHigh = mean(sumHigh);
  const sq = (x: number) => x * x;
  const over = (cnt: number, o: number) => (cnt > cap[o] ? sq(cnt - cap[o]) : 0);

  const conflictsIn = (i: number, k: number, skip: number) => {
    let c = 0;
    for (const x of adj[i]) if (x !== skip && cls[x] === k) c++;
    return c;
  };
  // i 가 반 k 에 있을 때 떨어져 있는 '같은 반' 짝 수 (j 는 반 kj 로 옮긴다고 가정)
  const apartFrom = (i: number, k: number, j: number, kj: number) => {
    let c = 0;
    for (const x of tog[i]) if ((x === j ? kj : cls[x]) !== k) c++;
    return c;
  };
  const brokenCount = () => {
    let v = 0;
    for (let i = 0; i < n; i++) v += conflictsIn(i, cls[i], -1) + apartFrom(i, cls[i], -1, 0);
    return v / 2;
  };

  const totalCost = () => {
    let c = 0;
    for (let k = 0; k < K; k++) {
      c += wSlow * sq(sumSlow[k] - muSlow) + wCare * sq(sumCare[k] - muCare) + wHigh * sq(sumHigh[k] - muHigh);
      for (let o = 0; o < C; o++) c += wMix * over(oldCnt[k * C + o], o);
    }
    c += wAvoid * brokenCount();
    for (let i = 0; i < n; i++) if (cls[i] !== baseCls[i]) c += STAY_WEIGHT;
    return c;
  };

  const delta = (i: number, j: number) => {
    const A = cls[i];
    const B = cls[j];
    let d = 0;
    if (wSlow) {
      const t = slowV[i] - slowV[j];
      if (t) d += wSlow * (sq(sumSlow[A] - t - muSlow) + sq(sumSlow[B] + t - muSlow) - sq(sumSlow[A] - muSlow) - sq(sumSlow[B] - muSlow));
    }
    if (wCare) {
      const t = careV[i] - careV[j];
      if (t) d += wCare * (sq(sumCare[A] - t - muCare) + sq(sumCare[B] + t - muCare) - sq(sumCare[A] - muCare) - sq(sumCare[B] - muCare));
    }
    if (wHigh) {
      const t = highV[i] - highV[j];
      if (t) d += wHigh * (sq(sumHigh[A] - t - muHigh) + sq(sumHigh[B] + t - muHigh) - sq(sumHigh[A] - muHigh) - sq(sumHigh[B] - muHigh));
    }
    if (wMix) {
      const oi = oldV[i];
      const oj = oldV[j];
      if (oi !== oj) {
        const aI = oldCnt[A * C + oi], bI = oldCnt[B * C + oi], aJ = oldCnt[A * C + oj], bJ = oldCnt[B * C + oj];
        d += wMix * (over(aI - 1, oi) + over(bI + 1, oi) + over(aJ + 1, oj) + over(bJ - 1, oj) - over(aI, oi) - over(bI, oi) - over(aJ, oj) - over(bJ, oj));
      }
    }
    if (wAvoid && (adj[i].length || adj[j].length)) {
      const pre = conflictsIn(i, A, -1) + conflictsIn(j, B, -1);
      const post = conflictsIn(i, B, j) + conflictsIn(j, A, i);
      d += wAvoid * (post - pre);
    }
    if (wAvoid && (tog[i].length || tog[j].length)) {
      const pre = apartFrom(i, A, -1, 0) + apartFrom(j, B, -1, 0);
      const post = apartFrom(i, B, j, A) + apartFrom(j, A, i, B);
      d += wAvoid * (post - pre);
    }
    d += STAY_WEIGHT * ((B !== baseCls[i] ? 1 : 0) - (A !== baseCls[i] ? 1 : 0) + (A !== baseCls[j] ? 1 : 0) - (B !== baseCls[j] ? 1 : 0));
    return d;
  };

  const apply = (i: number, j: number) => {
    const A = cls[i];
    const B = cls[j];
    sumSlow[A] += slowV[j] - slowV[i];
    sumSlow[B] += slowV[i] - slowV[j];
    sumCare[A] += careV[j] - careV[i];
    sumCare[B] += careV[i] - careV[j];
    sumHigh[A] += highV[j] - highV[i];
    sumHigh[B] += highV[i] - highV[j];
    oldCnt[A * C + oldV[i]]--;
    oldCnt[B * C + oldV[i]]++;
    oldCnt[B * C + oldV[j]]--;
    oldCnt[A * C + oldV[j]]++;
    cls[i] = B;
    cls[j] = A;
  };

  // 교환 가능한 학생 그룹 (같은 성별·같은 전학예정 여부, 잠금 제외)
  const groups = new Map<string, number[]>();
  pool.forEach((s, i) => {
    if (locked.has(s.id)) return;
    const key = keyOf(s);
    const g = groups.get(key) || [];
    g.push(i);
    groups.set(key, g);
  });
  const movable = [...groups.values()].flat();
  const groupOf = new Array<number[]>(n);
  for (const g of groups.values()) for (const i of g) groupOf[i] = g;

  const anyWeight = wSlow || wCare || wHigh || wMix || wAvoid;
  const iters = { none: 0, fast: 60000, normal: 250000, thorough: 700000 }[S.strength];

  if (anyWeight && iters && movable.length > 1 && K > 1) {
    const T0 = 2.5;
    const T1 = 0.005;
    for (let t = 0; t < iters; t++) {
      const T = T0 * Math.pow(T1 / T0, t / iters);
      const i = movable[Math.floor(rnd() * movable.length)];
      const g = groupOf[i];
      if (g.length < 2) continue;
      const j = g[Math.floor(rnd() * g.length)];
      if (cls[i] === cls[j]) continue;
      const d = delta(i, j);
      if (d < 0 || rnd() < Math.exp(-d / T)) apply(i, j);
    }
  }
  // 마무리: 더 좋아지는 교환이 없을 때까지 탐욕 교환
  if (anyWeight && K > 1) {
    for (let pass = 0; pass < 6; pass++) {
      let improved = false;
      for (const g of groups.values()) {
        for (let a = 0; a < g.length; a++) {
          for (let b = a + 1; b < g.length; b++) {
            const i = g[a];
            const j = g[b];
            if (cls[i] === cls[j]) continue;
            if (delta(i, j) < -1e-9) {
              apply(i, j);
              improved = true;
            }
          }
        }
      }
      if (!improved) break;
    }
  }

  const assignment: Assignment = {};
  pool.forEach((s, i) => (assignment[s.id] = cls[i] + 1));
  return { assignment, cost: totalCost(), remainingViolations: brokenCount() };
}
