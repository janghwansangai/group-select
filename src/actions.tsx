import { useStore, toast } from './store';
import { runAssignment, type AssignResult } from './lib/assign';
import { askConfirm } from './components/ui';
import { snapshot } from './persist';

export async function performAssignment(opts: { newSeed?: boolean; skipConfirm?: boolean } = {}): Promise<AssignResult | null> {
  const st = useStore.getState();
  const p = st.project;
  if (!p.students.length) {
    toast('먼저 1단계에서 명단을 입력하세요.', 'warn');
    return null;
  }
  const noGender = p.students.filter((s) => !s.gender).length;
  if (noGender && p.settings.genderBalance) {
    const ok = await askConfirm({
      title: `성별이 없는 학생이 ${noGender}명 있어요`,
      message: '성별이 비어 있는 학생은 성별 균등 계산에서 따로 취급됩니다. 그래도 진행할까요?',
      okLabel: '그대로 진행',
    });
    if (!ok) return null;
  }
  if (p.assignment && !opts.skipConfirm && !opts.newSeed) {
    const locks = Object.keys(p.locks).length;
    const ok = await askConfirm({
      title: '새로 배정할까요?',
      message: (
        <>
          지금 결과(직접 편집한 내용 포함)가 새 결과로 바뀝니다.
          {locks > 0 && p.settings.keepLocks && <> 잠근 학생 {locks}명은 지금 반에 그대로 둡니다.</>}
          <br />
          <span className="muted">바꾸기 전 결과는 자동 백업되며, 결과 화면에서 ‘되돌리기’로도 돌아갈 수 있어요.</span>
        </>
      ),
      okLabel: '새로 배정',
    });
    if (!ok) return null;
  }
  if (p.assignment) await snapshot('재배정 전');
  if (opts.newSeed) st.updateSettings({ seed: (p.settings.seed % 100000) + 1 });
  const cur = useStore.getState().project;
  await new Promise((r) => setTimeout(r, 30));
  try {
    const res = runAssignment(cur, cur.assignment);
    useStore.getState().applyAssignment(res.assignment, {
      at: Date.now(),
      seed: cur.settings.seed,
      cost: res.cost,
      remainingViolations: res.remainingViolations,
    });
    if (res.remainingViolations) {
      toast(`배정했지만 꼭 지킬 조건 ${res.remainingViolations}건을 지키지 못했습니다. 결과 화면에서 확인하세요.`, 'warn');
    } else {
      toast(`${cur.students.length - res.excluded.length}명을 ${cur.meta.newClassCount}개 반에 배정했습니다.`, 'ok');
    }
    return res;
  } catch (e) {
    toast((e as Error).message, 'error');
    return null;
  }
}
