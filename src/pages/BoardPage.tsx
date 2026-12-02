import { useEffect, useMemo, useState } from 'react';
import type { Student } from '../types';
import { useStore, toast } from '../store';
import { Button, EmptyState, GenderMark, Icon, OldClassChip, PageHeader, Segmented, StudentTags } from '../components/ui';
import { BalanceSummary } from '../components/StatsTable';
import { classOf, computeOverview, newNumberMap, oldClassList, sortForNumbering } from '../lib/stats';
import { careColor, classColor, classTextColor } from '../lib/colors';
import { koCompare, range } from '../lib/util';
import { activeRules, rulesByStudent, sameNameMap } from '../lib/relations';

type SortMode = 'number' | 'origin' | 'gender';
type Mark = 'slow' | 'high' | 'transfer' | 'avoid' | 'twins' | 'same' | 'note';

export function BoardPage() {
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
  const [sortMode, setSortMode] = useState<SortMode>('number');
  const [dense, setDense] = useState(true);
  const [hiOld, setHiOld] = useState<number | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCard, setOverCard] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<number | null>(null);
  const [sel, setSel] = useState<string | null>(null);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const same = useMemo(() => sameNameMap(students), [students]);
  const links = useMemo(() => rulesByStudent(activeRules(project)), [project]);
  const dragged = dragId ? byId.get(dragId) ?? null : null;
  const selected = sel ? byId.get(sel) ?? null : null;

  // 끌고 있는 학생과 다른 반이어야 할 학생이 있는 반(빨강) · 같은 반이어야 할 학생이 있는 반(초록)
  const { conflictCols, mateCols, apartIds, mateIds } = useMemo(() => {
    const conflictCols = new Map<number, string>();
    const mateCols = new Set<number>();
    const apartIds = new Set<string>();
    const mateIds = new Set<string>();
    if (dragged) {
      for (const l of links.get(dragged.id) ?? []) {
        const c = classOf(assignment, l.other.id, K);
        if (l.apart) {
          apartIds.add(l.other.id);
          if (c && !conflictCols.has(c)) conflictCols.set(c, l.kind === 'avoid' ? '분리 학생 있음' : l.kind === 'twin' ? '쌍둥이 있음' : '동명이인 있음');
        } else {
          mateIds.add(l.other.id);
          if (c) mateCols.add(c);
        }
      }
    }
    return { conflictCols, mateCols, apartIds, mateIds };
  }, [dragged, links, assignment, K]);

  const columns = useMemo(() => {
    const cols: { cls: number; list: Student[] }[] = range(K).map((c) => ({ cls: c, list: [] }));
    const un: Student[] = [];
    for (const s of students) {
      const c = classOf(assignment, s.id, K);
      if (c) cols[c - 1].list.push(s);
      else un.push(s);
    }
    const sorter = (list: Student[]) => {
      if (sortMode === 'number') return sortForNumbering(list, project.output.numbering);
      if (sortMode === 'origin') return list.slice().sort((a, b) => a.oldClass - b.oldClass || a.number - b.number);
      return list.slice().sort((a, b) => (a.gender === b.gender ? 0 : a.gender === 'M' ? -1 : 1) || koCompare(a.name, b.name));
    };
    return { cols: cols.map((c) => ({ ...c, list: sorter(c.list) })), un: sorter(un) };
  }, [students, assignment, K, sortMode, project.output.numbering]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setSel(null);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!assignment) {
    return (
      <div className="page">
        <PageHeader step={4} title="편집 보드" />
        <EmptyState icon="columns" title="아직 배정 결과가 없어요">
          <p className="muted">배정을 실행하면 모든 반을 한 화면에서 보며 끌어다 놓아 바꿀 수 있어요.</p>
          <Button variant="primary" icon="arrowRight" onClick={() => setPage('settings')}>배정 설정으로 가기</Button>
        </EmptyState>
      </div>
    );
  }

  const ext = (vals: number[]) => ({ min: Math.min(...vals), max: Math.max(...vals) });
  const e = {
    total: ext(ov.classes.map((x) => x.total)),
    m: ext(ov.classes.map((x) => x.m)),
    f: ext(ov.classes.map((x) => x.f)),
    slow: ext(ov.classes.map((x) => x.slow)),
    care: ext(ov.classes.map((x) => x.careSum)),
    high: ext(ov.classes.map((x) => x.high)),
  };
  // 차이가 허용 범위(인원 1명, 지도요구 합 40점)를 넘을 때만 가장 많은/적은 반을 표시
  const hm = (v: number, r: { min: number; max: number }, tol = 1) => (r.max - r.min <= tol ? '' : v === r.max ? 'hi' : v === r.min ? 'lo' : '');

  const isMarked = (s: Student) => {
    if (hiOld != null && s.oldClass !== hiOld) return false;
    return marks.every((m) =>
      m === 'slow'
        ? s.slow
        : m === 'high'
          ? s.care > 0 && s.care >= project.settings.highThreshold
          : m === 'transfer'
            ? s.transfer
            : m === 'avoid'
              ? s.avoid.length > 0
              : m === 'twins'
                ? s.twins.length > 0
                : m === 'same'
                  ? same.has(s.id)
                  : !!s.note,
    );
  };
  const dimming = hiOld != null || marks.length > 0;

  const endDrag = () => {
    setDragId(null);
    setOverCard(null);
    setOverCol(null);
  };

  const dropOnCard = (target: Student) => {
    if (!dragged || dragged.id === target.id) return endDrag();
    const ca = classOf(assignment, dragged.id, K);
    const cb = classOf(assignment, target.id, K);
    if (ca === cb) return endDrag();
    useStore.getState().swapStudents(dragged.id, target.id);
    const warn = dragged.gender !== target.gender ? ' (성별이 달라 남녀 수가 바뀌었어요)' : '';
    toast(`${dragged.name} ⇄ ${target.name} 교체${warn}`, warn ? 'warn' : 'ok', { label: '되돌리기', run: () => useStore.getState().undo() });
    endDrag();
  };

  const dropOnCol = (cls: number | null) => {
    if (!dragged) return endDrag();
    const ca = classOf(assignment, dragged.id, K);
    if (ca === cls) return endDrag();
    useStore.getState().moveStudent(dragged.id, cls);
    toast(cls ? `${dragged.name} → ${meta.toGrade}-${cls}반 이동` : `${dragged.name} 배정 취소`, 'ok', { label: '되돌리기', run: () => useStore.getState().undo() });
    endDrag();
  };

  const toggleMark = (m: Mark) => setMarks((ms) => (ms.includes(m) ? ms.filter((x) => x !== m) : [...ms, m]));

  const renderCard = (s: Student) => {
    const isDrag = dragId === s.id;
    const isOver = overCard === s.id && dragged && dragged.id !== s.id && classOf(assignment, dragged.id, K) !== classOf(assignment, s.id, K);
    const viol = ov.conflictsOf.get(s.id);
    const partner = apartIds.has(s.id);
    const mate = mateIds.has(s.id);
    const twinNames = s.twins.map((id) => byId.get(id)?.name).filter(Boolean).join(', ');
    const sameOf = same.get(s.id);
    return (
      <div
        key={s.id}
        className={`bcard ${isDrag ? 'dragging' : ''} ${isOver ? 'drop-target' : ''} ${dimming && !isMarked(s) ? 'dim' : ''} ${sel === s.id ? 'selected' : ''} ${viol ? 'viol' : ''} ${partner ? 'partner' : ''} ${mate ? 'mate' : ''}`}
        style={{ ['--cc' as string]: classColor(s.oldClass) }}
        draggable
        onDragStart={(ev) => {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', s.id);
          setDragId(s.id);
        }}
        onDragEnd={endDrag}
        onDragOver={(ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (overCard !== s.id) setOverCard(s.id);
          if (overCol !== null) setOverCol(null);
        }}
        onDrop={(ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          dropOnCard(s);
        }}
        onClick={() => setSel(sel === s.id ? null : s.id)}
        title={`${s.name} (${s.gender === 'M' ? '남' : s.gender === 'F' ? '여' : '성별 없음'}) · 이전 ${meta.fromGrade}-${s.oldClass}반 ${s.number}번${s.slow ? ' · 학습부진' : ''}${s.care ? ` · 지도요구 ${s.care}점` : ''}${s.transfer ? ' · 전학예정' : ''}${twinNames ? `\n쌍둥이: ${twinNames}` : ''}${sameOf ? `\n동명이인: ${sameOf.map((o) => `${o.oldClass}-${o.number}`).join(', ')}` : ''}${s.together.length ? `\n같은 반 배정: ${s.together.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}` : ''}${s.note ? `\n메모: ${s.note}` : ''}`}
      >
        <div className="bline">
          <span className="borigin" style={{ background: classColor(s.oldClass), color: classTextColor(s.oldClass) }}>{s.oldClass}</span>
          <span className={`bname g-${s.gender || 'U'}`}>{s.name}</span>
          {(s.twins.length > 0 || sameOf) && (
            <span className="bmarks">
              {s.twins.length > 0 && <span className="bmark twin">쌍</span>}
              {sameOf && <span className="bmark same">동</span>}
            </span>
          )}
          <span className="bdots">
            {project.locks[s.id] && <Icon name="lock" size={10} strokeWidth={3} className="d-lock" />}
            {viol && <i className="d-viol" />}
            {s.slow && <i className="d-slow" />}
            {s.care > 0 && <i className="d-care" style={{ background: careColor(s.care) }} />}
            {s.transfer && <i className="d-transfer" />}
            {s.avoid.length > 0 && !viol && <i className="d-avoid" />}
            {s.together.length > 0 && !viol && <i className="d-together" />}
            {s.note && <i className="d-note" />}
          </span>
        </div>
        {!dense && (
          <div className="bline2">
            <span className="bno">{newNo.get(s.id) ?? '-'}번</span>
            <span className="bold">{meta.fromGrade}-{s.oldClass} {s.number}번</span>
            <StudentTags s={s} violation={viol} />
          </div>
        )}
        {isOver && <span className="swap-badge">⇄</span>}
      </div>
    );
  };

  return (
    <div className="page wide">
      <PageHeader
        step={4}
        title="편집 보드"
        desc={<>학생 카드를 <b>다른 학생 위에 놓으면 서로 교체</b>, <b>반의 빈 곳에 놓으면 이동</b>합니다. 카드 왼쪽 색과 숫자는 이전 반입니다.</>}
        actions={
          <>
            <Button variant="ghost" icon="undo" disabled={!past} onClick={undo}>되돌리기</Button>
            <Button variant="ghost" icon="redo" disabled={!future} onClick={redo}>다시 실행</Button>
            <Button icon="printer" onClick={() => setPage('output')}>출력하기</Button>
          </>
        }
      />

      <section className="card board-tools">
        <div className="bt-row">
          <span className="bt-label">이전 반 강조</span>
          <div className="legend">
            {oldClasses.map((c) => (
              <button
                key={c}
                className={`legend-item ${hiOld === c ? 'on' : ''} ${hiOld != null && hiOld !== c ? 'off' : ''}`}
                style={{ background: classColor(c), color: classTextColor(c) }}
                onClick={() => setHiOld(hiOld === c ? null : c)}
                title={`${meta.fromGrade}-${c}반 학생만 강조`}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="bt-sep" />
          <span className="bt-label">학생 강조</span>
          <div className="filter-chips">
            {([
              ['slow', '학습부진'],
              ['high', `고지도 ${project.settings.highThreshold}+`],
              ['transfer', '전학예정'],
              ['avoid', '분리학생'],
              ['twins', '쌍둥이'],
              ['same', '동명이인'],
              ['note', '메모 있음'],
            ] as [Mark, string][])
              .filter(([k]) => (k === 'twins' ? students.some((s) => s.twins.length) : k === 'same' ? same.size > 0 : true))
              .map(([k, label]) => (
              <button key={k} className={`fchip ${marks.includes(k) ? 'on' : ''}`} onClick={() => toggleMark(k)}>{label}</button>
            ))}
            {dimming && (
              <button className="link-btn" onClick={() => { setHiOld(null); setMarks([]); }}>강조 해제</button>
            )}
          </div>
          <span className="spacer" />
          <Segmented<SortMode> size="sm" value={sortMode} onChange={setSortMode} options={[{ value: 'number', label: '번호순' }, { value: 'origin', label: '이전 반순' }, { value: 'gender', label: '성별순' }]} />
          <Segmented<'detail' | 'dense'> size="sm" value={dense ? 'dense' : 'detail'} onChange={(v) => setDense(v === 'dense')} options={[{ value: 'detail', label: '자세히' }, { value: 'dense', label: '간단히' }]} />
        </div>
        <div className="dot-legend">
          <span className="bt-label">카드 표시</span>
          <span><span className="borigin" style={{ background: classColor(1), color: classTextColor(1) }}>1</span> 이전 반</span>
          <span><b className="g-M-text">이름</b>·<b className="g-F-text">이름</b> 남·여</span>
          <span><i className="d-slow" /> 학습부진</span>
          <span><i className="d-care" style={{ background: careColor(70) }} /> 지도요구(색이 진할수록 높음)</span>
          <span><i className="d-transfer" /> 전학예정</span>
          <span><i className="d-avoid" /> 분리학생 있음</span>
          <span><i className="d-together" /> 같은 반 배정</span>
          <span><span className="bmark twin">쌍</span> 쌍둥이</span>
          <span><span className="bmark same">동</span> 동명이인</span>
          <span><i className="d-viol" /> 조건 위반</span>
          <span><i className="d-note" /> 메모</span>
          <span className="muted">· 카드에 마우스를 올리면 자세한 내용이 보여요</span>
        </div>
        <BalanceSummary p={project} ov={ov} />
      </section>

      <div className="board" style={{ gridTemplateColumns: `repeat(${K + (columns.un.length ? 1 : 0)}, minmax(${dense ? 84 : 116}px, 1fr))` }}>
        {columns.cols.map(({ cls, list }) => {
          const st = ov.classes[cls - 1];
          const fromCls = classOf(assignment, dragged?.id ?? '', K);
          const conflict = conflictCols.has(cls) && fromCls !== cls;
          const mateHere = !conflict && mateCols.has(cls) && fromCls !== cls;
          const isOver = overCol === cls && dragged && classOf(assignment, dragged.id, K) !== cls;
          return (
            <div
              key={cls}
              className={`bcol ${isOver ? 'col-over' : ''} ${conflict ? 'col-conflict' : ''} ${mateHere ? 'col-mate' : ''}`}
              onDragOver={(ev) => {
                ev.preventDefault();
                if (overCol !== cls) setOverCol(cls);
                if (overCard) setOverCard(null);
              }}
              onDragLeave={(ev) => {
                if (!(ev.currentTarget as HTMLElement).contains(ev.relatedTarget as Node)) setOverCol(null);
              }}
              onDrop={(ev) => {
                ev.preventDefault();
                dropOnCol(cls);
              }}
            >
              <div className="bhead">
                <div className="bh-title">
                  <strong>{meta.toGrade}-{cls}</strong>
                  <span className={`bh-total ${hm(st.total, e.total)}`}>{st.total}명</span>
                </div>
                <div className="bh-line">
                  <span className={`g-M-text ${hm(st.m, e.m)}`}>남 {st.m}</span>
                  <span className={`g-F-text ${hm(st.f, e.f)}`}>여 {st.f}</span>
                </div>
                <div className="bh-line small">
                  <span className={hm(st.slow, e.slow)} title="학습부진">부진 {st.slow}</span>
                  <span className={hm(st.high, e.high)} title={`지도요구 ${project.settings.highThreshold}점 이상`}>고지도 {st.high}</span>
                </div>
                <div className="bh-line small">
                  <span className={hm(st.careSum, e.care, 40)} title="지도요구 합계">지도 합 {st.careSum}</span>
                  {st.violations > 0 && <span className="bh-viol">⚠ {st.violations}</span>}
                </div>
                <div className="origin-mini">
                  {Object.entries(st.oldCounts)
                    .sort((a, b) => +a[0] - +b[0])
                    .map(([oc, n]) => (
                      <span key={oc} style={{ background: classColor(+oc), flexGrow: n }} title={`${meta.fromGrade}-${oc}반 ${n}명`} />
                    ))}
                </div>
                {conflict && <div className="conflict-note">{conflictCols.get(cls)}</div>}
                {mateHere && <div className="conflict-note mate">같은 반 배정 학생 있음</div>}
              </div>
              <div className={`bbody ${dense ? 'dense' : ''}`}>{list.map(renderCard)}</div>
            </div>
          );
        })}
        {columns.un.length > 0 && (
          <div
            className={`bcol unassigned ${overCol === -1 ? 'col-over' : ''}`}
            onDragOver={(ev) => {
              ev.preventDefault();
              setOverCol(-1);
            }}
            onDrop={(ev) => {
              ev.preventDefault();
              dropOnCol(null);
            }}
          >
            <div className="bhead">
              <div className="bh-title">
                <strong>미배정</strong>
                <span className="bh-total">{columns.un.length}명</span>
              </div>
              <div className="bh-line small muted">반으로 끌어다 놓으세요</div>
            </div>
            <div className={`bbody ${dense ? 'dense' : ''}`}>{columns.un.map(renderCard)}</div>
          </div>
        )}
      </div>

      {selected && (
        <div className="action-bar">
          <div className="ab-who">
            <OldClassChip cls={selected.oldClass} grade={meta.fromGrade} />
            <span className="muted small">{selected.number}번</span>
            <strong>{selected.name}</strong>
            <GenderMark g={selected.gender} />
            <StudentTags s={selected} violation={ov.conflictsOf.get(selected.id)} locked={!!project.locks[selected.id]} />
          </div>
          <div className="ab-msg muted small">
            {selected.note ? <>메모: {selected.note}</> : null}
            {selected.avoid.length > 0 && (
              <> 분리: {selected.avoid.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}</>
            )}
            {selected.twins.length > 0 && (
              <> · 쌍둥이: {selected.twins.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}</>
            )}
            {selected.together.length > 0 && (
              <> · 같은 반 배정: {selected.together.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')}</>
            )}
            {same.has(selected.id) && <> · 동명이인 {same.get(selected.id)!.length + 1}명</>}
          </div>
          <Button size="sm" variant="ghost" icon={project.locks[selected.id] ? 'unlock' : 'lock'} onClick={() => useStore.getState().toggleLock(selected.id)}>
            {project.locks[selected.id] ? '잠금 해제' : '잠그기'}
          </Button>
          <button className="icon-btn" onClick={() => setSel(null)} aria-label="선택 해제">
            <Icon name="x" />
          </button>
        </div>
      )}
    </div>
  );
}
