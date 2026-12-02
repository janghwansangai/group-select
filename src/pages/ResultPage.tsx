import { useEffect, useMemo, useState } from 'react';
import type { Gender, Student } from '../types';
import { useStore, toast } from '../store';
import { Button, EmptyState, GenderMark, Icon, NewClassChip, OldClassChip, PageHeader, Segmented, StudentTags } from '../components/ui';
import { BalanceSummary, StatsTable } from '../components/StatsTable';
import { classOf, computeOverview, newNumberMap, oldClassList, sortForNumbering } from '../lib/stats';
import { classColor } from '../lib/colors';
import { range } from '../lib/util';
import { useSwapCheck } from '../lib/useSwapCheck';
import { ruleProblem } from '../lib/relations';

type GF = 'all' | Gender;

export function ResultPage() {
  const project = useStore((s) => s.project);
  const { meta, students, assignment } = project;
  const K = meta.newClassCount;
  const setPage = useStore((s) => s.setPage);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const ov = useMemo(() => computeOverview(project), [project]);
  const newNo = useMemo(() => newNumberMap(project), [project]);
  const oldClasses = useMemo(() => oldClassList(project), [project]);
  const [leftCls, setLeftCls] = useState(oldClasses[0] ?? 1);
  const [rightCls, setRightCls] = useState<number>(1); // 0 전체, -1 미배정
  const [gL, setGL] = useState<GF>('all');
  const [gR, setGR] = useState<GF>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [swapMode, setSwapMode] = useState(false);
  const [q, setQ] = useState('');
  const [showStats, setShowStats] = useState(false);
  const check = useSwapCheck(project);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const selected = sel ? byId.get(sel) ?? null : null;
  const selCls = selected ? classOf(assignment, selected.id, K) : null;

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (swapMode) setSwapMode(false);
        else setSel(null);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [swapMode]);

  if (!assignment) {
    return (
      <div className="page">
        <PageHeader step={3} title="결과 확인·편집" />
        <EmptyState icon="play" title="아직 배정 결과가 없어요">
          <p className="muted">2단계에서 설정을 확인하고 ‘반 배정 실행’을 누르면 결과가 여기에 나타납니다.</p>
          <Button variant="primary" icon="arrowRight" onClick={() => setPage('settings')}>배정 설정으로 가기</Button>
        </EmptyState>
      </div>
    );
  }

  const gfilter = (g: GF) => (s: Student) => g === 'all' || s.gender === g;
  const leftList = students.filter((s) => s.oldClass === leftCls).filter(gfilter(gL)).sort((a, b) => a.number - b.number);
  const rightBase =
    rightCls === -1
      ? ov.unassigned
      : rightCls === 0
        ? students.filter((s) => classOf(assignment, s.id, K))
        : students.filter((s) => classOf(assignment, s.id, K) === rightCls);
  let rightList = sortForNumbering(rightBase.filter(gfilter(gR)), project.output.numbering);
  if (rightCls === 0) rightList = rightList.sort((a, b) => (classOf(assignment, a.id, K) ?? 0) - (classOf(assignment, b.id, K) ?? 0) || (newNo.get(a.id) ?? 0) - (newNo.get(b.id) ?? 0));
  const rStat = rightCls > 0 ? ov.classes[rightCls - 1] : null;

  const pick = (s: Student) => {
    if (swapMode && selected && s.id !== selected.id) {
      const c2 = classOf(assignment, s.id, K);
      if (c2 === selCls) {
        toast('같은 반 학생끼리는 바꿀 수 없어요. 다른 반 학생을 고르세요.', 'warn');
        return;
      }
      useStore.getState().swapStudents(selected.id, s.id);
      toast(`${selected.name} ⇄ ${s.name} 교체했습니다.`, 'ok', { label: '되돌리기', run: () => useStore.getState().undo() });
      setSwapMode(false);
      setSel(null);
      return;
    }
    setSel(s.id === sel ? null : s.id);
    const c = classOf(assignment, s.id, K);
    if (c && rightCls !== 0) setRightCls(c);
    if (!c && ov.unassigned.length) setRightCls(-1);
  };

  const find = (name: string) => {
    setQ(name);
    const t = name.trim();
    if (!t) return;
    const s = students.find((x) => x.name === t) || students.find((x) => x.name.includes(t));
    if (s) {
      setLeftCls(s.oldClass);
      const c = classOf(assignment, s.id, K);
      setRightCls(c ?? -1);
      setSel(s.id);
    }
  };

  const moveTo = (c: number) => {
    if (!selected) return;
    useStore.getState().moveStudent(selected.id, c);
    toast(`${selected.name}을(를) ${meta.toGrade}-${c}반으로 옮겼습니다. (반 인원이 달라질 수 있어요)`, 'ok', { label: '되돌리기', run: () => useStore.getState().undo() });
    setRightCls(c);
  };

  return (
    <div className={`page ${swapMode ? 'swap-mode' : ''}`}>
      <PageHeader
        step={3}
        title="결과 확인·편집"
        desc={<>학생을 클릭해 선택한 뒤 <b>맞바꾸기</b> 또는 <b>반 이동</b>을 할 수 있어요. 여러 반을 한눈에 보며 끌어다 놓으려면 ‘편집 보드’를 쓰세요.</>}
        actions={
          <>
            <Button variant="ghost" icon="undo" disabled={!past} onClick={undo} title="되돌리기 (Ctrl+Z)">되돌리기</Button>
            <Button variant="ghost" icon="redo" disabled={!future} onClick={redo} title="다시 실행 (Ctrl+Y)">다시 실행</Button>
            <Button variant="primary" icon="columns" onClick={() => setPage('board')}>편집 보드 열기</Button>
          </>
        }
      />

      <section className="card summary-strip">
        <BalanceSummary p={project} ov={ov} />
        <button className="link-btn" onClick={() => setShowStats((v) => !v)}>
          <Icon name="table" size={15} /> 반별 균형 표 {showStats ? '닫기' : '보기'}
        </button>
      </section>
      {showStats && (
        <section className="card">
          <StatsTable p={project} ov={ov} active={rightCls} onPick={(c) => setRightCls(c)} />
        </section>
      )}

      {ov.violations.length > 0 && (
        <div className="callout danger">
          <Icon name="alert" size={16} />
          <div>
            <strong>꼭 지킬 조건을 지키지 못한 학생이 있어요 ({ov.violations.length}건)</strong>
            <div className="viol-list">
              {ov.violations.map((v) => (
                <button key={v.a.id + v.b.id} className="viol-item" onClick={() => { setRightCls(v.ca); setSel(v.a.id); }} title="눌러서 학생 선택 → 맞바꾸기나 반 이동으로 고치세요">
                  <span className="viol-kind">{ruleProblem(v.kind, v.apart)}</span>
                  {v.apart ? (
                    <>{meta.toGrade}-{v.ca}반: {v.a.name} · {v.b.name}</>
                  ) : (
                    <>{v.a.name}({meta.toGrade}-{v.ca}) · {v.b.name}({meta.toGrade}-{v.cb})</>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="dual">
        {/* 이전 반 */}
        <section className="card panel">
          <div className="panel-head">
            <div className="panel-title">
              <h3>이전 반 명단</h3>
              <span className="muted small">{meta.fromGrade}학년 · 어느 반으로 갔는지 표시</span>
            </div>
            <Segmented<GF> size="sm" value={gL} onChange={setGL} options={[{ value: 'all', label: '전체' }, { value: 'M', label: '남' }, { value: 'F', label: '여' }]} />
          </div>
          <div className="chip-row">
            {oldClasses.map((c) => (
              <button key={c} className={`cls-pick ${leftCls === c ? 'on' : ''}`} style={{ ['--cc' as string]: classColor(c) }} onClick={() => setLeftCls(c)}>
                {c}반
              </button>
            ))}
          </div>
          <div className="list">
            {leftList.map((s) => {
              const c = classOf(assignment, s.id, K);
              return (
                <div key={s.id} className={`srow ${sel === s.id ? 'selected' : ''} ${swapMode ? candClass(check(selected, s)) : ''}`} onClick={() => pick(s)}>
                  <span className="no">{s.number}</span>
                  <span className="nm">{s.name}</span>
                  <GenderMark g={s.gender} />
                  <StudentTags s={s} violation={ov.conflictsOf.get(s.id)} locked={!!project.locks[s.id]} />
                  <span className="spacer" />
                  {swapMode && <SwapHint r={check(selected, s)} />}
                  {s.transfer && project.settings.transferMode === 'exclude' && !c ? <span className="new-chip none">전학</span> : <NewClassChip cls={c} grade={meta.toGrade} />}
                </div>
              );
            })}
          </div>
          <div className="panel-foot muted small">
            {leftCls}반 · 남 {students.filter((s) => s.oldClass === leftCls && s.gender === 'M').length} · 여 {students.filter((s) => s.oldClass === leftCls && s.gender === 'F').length}
          </div>
        </section>

        {/* 진학 반 */}
        <section className="card panel">
          <div className="panel-head">
            <div className="panel-title">
              <h3>진학 반 명단</h3>
              <span className="muted small">{meta.toGrade}학년 · 어느 반에서 왔는지 색으로 표시</span>
            </div>
            <div className="row-gap">
              <div className="search-box sm">
                <Icon name="search" size={14} />
                <input className="input" placeholder="학생 찾기" value={q} onChange={(e) => find(e.target.value)} />
              </div>
              <Segmented<GF> size="sm" value={gR} onChange={setGR} options={[{ value: 'all', label: '전체' }, { value: 'M', label: '남' }, { value: 'F', label: '여' }]} />
            </div>
          </div>
          <div className="chip-row">
            <button className={`cls-pick neutral ${rightCls === 0 ? 'on' : ''}`} onClick={() => setRightCls(0)}>전체</button>
            {range(K).map((c) => (
              <button key={c} className={`cls-pick neutral ${rightCls === c ? 'on' : ''} ${ov.classes[c - 1].violations ? 'has-viol' : ''}`} onClick={() => setRightCls(c)}>
                {c}반 <span className="cnt">{ov.classes[c - 1].total}</span>
              </button>
            ))}
            {ov.unassigned.length > 0 && (
              <button className={`cls-pick warn ${rightCls === -1 ? 'on' : ''}`} onClick={() => setRightCls(-1)}>
                미배정 <span className="cnt">{ov.unassigned.length}</span>
              </button>
            )}
          </div>
          {rStat && (
            <div className="class-stat-line">
              <span><b>{meta.toGrade}-{rStat.cls}</b></span>
              <span className="g-M-text">남 {rStat.m}</span>
              <span className="g-F-text">여 {rStat.f}</span>
              <span>계 <b>{rStat.total}</b></span>
              <span className="sep" />
              <span>부진 {rStat.slow}</span>
              <span>지도 합 {rStat.careSum}</span>
              <span>고지도 {rStat.high}</span>
              {rStat.transfer > 0 && <span>전학 {rStat.transfer}</span>}
              <span className="origin-mini" title="이전 반 구성">
                {Object.entries(rStat.oldCounts)
                  .sort((a, b) => +a[0] - +b[0])
                  .map(([oc, n]) => (
                    <span key={oc} style={{ background: classColor(+oc), flexGrow: n }} title={`${meta.fromGrade}-${oc}반 ${n}명`} />
                  ))}
              </span>
            </div>
          )}
          <div className="list">
            {rightList.map((s) => {
              const c = classOf(assignment, s.id, K);
              const r = swapMode ? check(selected, s) : null;
              return (
                <div key={s.id} className={`srow origin ${sel === s.id ? 'selected' : ''} ${r ? candClass(r) : ''}`} style={{ ['--cc' as string]: classColor(s.oldClass) }} onClick={() => pick(s)}>
                  {rightCls === 0 && <span className="new-chip plain">{meta.toGrade}-{c}</span>}
                  <span className="no">{newNo.get(s.id) ?? '-'}</span>
                  <span className="nm">{s.name}</span>
                  <GenderMark g={s.gender} />
                  <OldClassChip cls={s.oldClass} grade={meta.fromGrade} />
                  <span className="muted small old-no">{s.number}번</span>
                  <StudentTags s={s} violation={ov.conflictsOf.get(s.id)} locked={!!project.locks[s.id]} />
                  <span className="spacer" />
                  {r && <SwapHint r={r} />}
                  <button
                    className={`icon-btn lock-btn ${project.locks[s.id] ? 'on' : ''}`}
                    title={project.locks[s.id] ? '잠금 해제' : '이 반에 잠그기 (다시 배정해도 유지)'}
                    onClick={(e) => {
                      e.stopPropagation();
                      useStore.getState().toggleLock(s.id);
                    }}
                  >
                    <Icon name={project.locks[s.id] ? 'lock' : 'unlock'} size={14} />
                  </button>
                </div>
              );
            })}
            {rightList.length === 0 && <p className="muted center pad">학생이 없습니다.</p>}
          </div>
        </section>
      </div>

      {selected && (
        <div className="action-bar">
          <div className="ab-who">
            <OldClassChip cls={selected.oldClass} grade={meta.fromGrade} />
            <strong>{selected.name}</strong>
            <GenderMark g={selected.gender} />
            <NewClassChip cls={selCls} grade={meta.toGrade} />
          </div>
          {swapMode ? (
            <div className="ab-msg">
              <Icon name="swap" size={16} /> 맞바꿀 <b>다른 반 학생</b>을 클릭하세요 <span className="muted">(Esc 취소)</span>
            </div>
          ) : (
            <div className="ab-actions">
              <Button size="sm" variant="primary" icon="swap" onClick={() => setSwapMode(true)}>맞바꿀 학생 고르기</Button>
              <span className="ab-sep" />
              <span className="muted small">반 이동</span>
              <div className="move-chips">
                {range(K).map((c) => (
                  <button key={c} className={`mv ${c === selCls ? 'cur' : ''}`} disabled={c === selCls} onClick={() => moveTo(c)}>{c}</button>
                ))}
              </div>
              <span className="ab-sep" />
              <Button size="sm" variant="ghost" icon={project.locks[selected.id] ? 'unlock' : 'lock'} onClick={() => useStore.getState().toggleLock(selected.id)}>
                {project.locks[selected.id] ? '잠금 해제' : '잠그기'}
              </Button>
            </div>
          )}
          <button className="icon-btn" onClick={() => { setSwapMode(false); setSel(null); }} aria-label="선택 해제">
            <Icon name="x" />
          </button>
        </div>
      )}
    </div>
  );
}

function candClass(r: ReturnType<ReturnType<typeof useSwapCheck>>): string {
  if (!r) return '';
  if (r.same) return 'cand-same';
  if (r.conflict) return 'cand-bad';
  return 'cand-ok';
}

function SwapHint({ r }: { r: ReturnType<ReturnType<typeof useSwapCheck>> }) {
  if (!r || r.same) return null;
  if (r.conflict) return <span className="swap-hint bad" title="바꾸면 꼭 지킬 조건이 깨져요">⚠ {r.conflict}</span>;
  if (r.genderDiff) return <span className="swap-hint warn">⇄ 성별 다름</span>;
  if (r.fixes) return <span className="swap-hint ok" title="바꾸면 지키지 못한 조건이 해결돼요">⇄ 조건 해결</span>;
  return <span className="swap-hint ok">⇄ 교체</span>;
}
