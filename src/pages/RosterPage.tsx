import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import type { Student } from '../types';
import { useStore, toast } from '../store';
import { Button, Icon, NumberInput, OldClassChip, PageHeader, askConfirm, whoLabel } from '../components/ui';
import { ImportDialog } from '../components/ImportDialog';
import { RelationEditor } from '../components/RelationEditor';
import { RAW_KEY, REL_KEYS, sameNameMap, type RelKey } from '../lib/relations';
import { sampleStudents } from '../lib/defaults';
import { downloadTemplate, exportRoster } from '../lib/exporter';
import { oldClassList } from '../lib/stats';
import { careColor } from '../lib/colors';
import { koCompare, uid } from '../lib/util';
import { snapshot } from '../persist';

type Filter = 'transfer' | 'slow' | 'care' | 'avoid' | 'twins' | 'same' | 'together' | 'issue';
const hasRaw = (s: Student) => REL_KEYS.some((k) => !!s[RAW_KEY[k]]);

export function RosterPage() {
  const project = useStore((s) => s.project);
  const { meta, students } = project;
  const updateMeta = useStore((s) => s.updateMeta);
  const [importTab, setImportTab] = useState<'file' | 'paste' | null>(null);
  const [cls, setCls] = useState<number | 0>(0);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filter[]>([]);
  const [relFor, setRelFor] = useState<{ id: string; kind: RelKey } | null>(null);
  const openRel = useMemo(() => (id: string, kind: RelKey) => setRelFor({ id, kind }), []);

  const classes = useMemo(() => oldClassList(project), [project]);
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const same = useMemo(() => sameNameMap(students), [students]);
  const issues = useMemo(() => {
    const dup = new Set<string>();
    const seen = new Map<string, string>();
    for (const s of students) {
      const k = `${s.oldClass}-${s.number}`;
      if (seen.has(k)) {
        dup.add(s.id);
        dup.add(seen.get(k)!);
      } else seen.set(k, s.id);
    }
    const ids = new Set<string>();
    for (const s of students) if (!s.gender || hasRaw(s) || !s.name.trim() || dup.has(s.id)) ids.add(s.id);
    return { ids, noGender: students.filter((s) => !s.gender).length, unresolved: students.filter(hasRaw).length, dup: dup.size };
  }, [students]);

  const visible = useMemo(() => {
    const t = q.trim();
    return students
      .filter((s) => !cls || s.oldClass === cls)
      .filter((s) => !t || s.name.includes(t) || `${s.oldClass}-${s.number}` === t)
      .filter((s) =>
        filters.every((f) =>
          f === 'transfer'
            ? s.transfer
            : f === 'slow'
              ? s.slow
              : f === 'care'
                ? s.care > 0
                : f === 'avoid'
                  ? s.avoid.length > 0 || !!s.avoidRaw
                  : f === 'twins'
                    ? s.twins.length > 0 || !!s.twinsRaw
                    : f === 'together'
                      ? s.together.length > 0 || !!s.togetherRaw
                      : f === 'same'
                        ? same.has(s.id)
                        : issues.ids.has(s.id),
        ),
      )
      .sort((a, b) => a.oldClass - b.oldClass || a.number - b.number || koCompare(a.name, b.name));
  }, [students, cls, q, filters, issues, same]);

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    students.forEach((s) => m.set(s.oldClass, (m.get(s.oldClass) || 0) + 1));
    return m;
  }, [students]);

  const toggleFilter = (f: Filter) => setFilters((fs) => (fs.includes(f) ? fs.filter((x) => x !== f) : [...fs, f]));

  const addStudent = () => {
    const c = cls || classes[classes.length - 1] || 1;
    const num = Math.max(0, ...students.filter((s) => s.oldClass === c).map((s) => s.number)) + 1;
    useStore.getState().addStudent({ id: uid(), oldClass: c, number: num, name: '', gender: '', transfer: false, slow: false, care: 0, avoid: [], twins: [], together: [], note: '' });
    setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>('.roster-table tbody tr:last-child .name-input');
      el?.focus();
      el?.scrollIntoView({ block: 'center' });
    }, 50);
  };

  const removeStudent = (s: Student) => {
    const before = useStore.getState().project.students;
    useStore.getState().removeStudents([s.id]);
    toast(`${s.name || '학생'}을(를) 삭제했습니다.`, 'info', { label: '되돌리기', run: () => useStore.getState().setStudents(before) });
  };

  const loadSample = async () => {
    if (students.length && !(await askConfirm({ title: '예시 데이터로 바꿀까요?', message: '지금 입력된 명단이 예시 데이터로 바뀝니다. (바꾸기 전 상태는 자동 백업됩니다)', okLabel: '예시 불러오기', danger: true }))) return;
    await snapshot('예시 데이터 불러오기 전');
    useStore.getState().setStudents(sampleStudents(meta.oldClassCount || 15, 22));
    useStore.getState().clearAssignment();
    toast('예시 명단을 불러왔습니다. 이름·수치는 모두 가상입니다.', 'ok');
  };

  const clearAll = async () => {
    if (!(await askConfirm({ title: cls ? `${cls}반 명단을 모두 지울까요?` : '전체 명단을 모두 지울까요?', message: '지우기 전 상태는 자동 백업에 남습니다.', okLabel: '모두 지우기', danger: true }))) return;
    await snapshot('명단 지우기 전');
    const ids = students.filter((s) => !cls || s.oldClass === cls).map((s) => s.id);
    useStore.getState().removeStudents(ids);
  };

  const m = students.filter((s) => s.gender === 'M').length;
  const f = students.filter((s) => s.gender === 'F').length;

  return (
    <div className="page">
      <PageHeader
        step={1}
        title="현재 학년 명단"
        desc="반별 학생 명단과 특기사항을 입력합니다. 엑셀 파일을 불러오거나 엑셀에서 복사해 붙여넣을 수 있어요."
        actions={
          <>
            <Button variant="ghost" icon="download" onClick={() => downloadTemplate(meta.oldClassCount)}>입력 양식</Button>
            {students.length > 0 && <Button variant="ghost" icon="sheet" onClick={() => exportRoster(project)}>명단 엑셀 저장</Button>}
            <Button icon="clipboard" onClick={() => setImportTab('paste')}>붙여넣기</Button>
            <Button variant="primary" icon="upload" onClick={() => setImportTab('file')}>엑셀 불러오기</Button>
          </>
        }
      />

      <section className="card meta-card">
        <div className="meta-flow">
          <div className="meta-group">
            <label className="meta-label">학년도</label>
            <input className="input" style={{ width: 80 }} value={meta.year} onChange={(e) => updateMeta({ year: e.target.value.replace(/[^\d]/g, '').slice(0, 4) })} />
          </div>
          <div className="meta-group">
            <label className="meta-label">학교 이름 <span className="muted">(선택)</span></label>
            <input className="input" style={{ width: 160 }} value={meta.schoolName} placeholder="예: 한빛초등학교" onChange={(e) => updateMeta({ schoolName: e.target.value })} />
          </div>
          <div className="meta-arrow-box">
            <div className="meta-side">
              <span className="meta-cap">현재</span>
              <NumberInput value={meta.fromGrade} min={1} max={12} width={48} suffix="학년" onChange={(v) => updateMeta({ fromGrade: v, toGrade: v + 1 })} />
              <NumberInput value={meta.oldClassCount} min={1} max={40} width={48} suffix="개 반" onChange={(v) => updateMeta({ oldClassCount: v })} />
            </div>
            <Icon name="arrowRight" size={22} className="meta-arrow" />
            <div className="meta-side to">
              <span className="meta-cap">진학</span>
              <NumberInput value={meta.toGrade} min={1} max={13} width={48} suffix="학년" onChange={(v) => updateMeta({ toGrade: v })} />
              <NumberInput value={meta.newClassCount} min={1} max={40} width={48} suffix="개 반으로 편성" onChange={(v) => updateMeta({ newClassCount: v })} />
            </div>
          </div>
          {students.length > 0 && (
            <div className="meta-stats">
              <div><strong>{students.length}</strong>명</div>
              <div className="muted">남 {m} · 여 {f}</div>
              <div className="muted">새 반 평균 {(students.length / Math.max(1, meta.newClassCount)).toFixed(1)}명</div>
            </div>
          )}
        </div>
      </section>

      {students.length === 0 ? (
        <div className="start-grid">
          <button className="start-card" onClick={() => setImportTab('file')}>
            <span className="start-icon blue"><Icon name="upload" size={26} /></span>
            <strong>엑셀 파일 불러오기</strong>
            <span>반·번호·이름·성별 등이 적힌 엑셀 파일을 올려요. 반별 시트로 나뉜 파일도 됩니다.</span>
          </button>
          <button className="start-card" onClick={() => setImportTab('paste')}>
            <span className="start-icon green"><Icon name="clipboard" size={26} /></span>
            <strong>엑셀에서 복사·붙여넣기</strong>
            <span>엑셀이나 나이스에서 표를 복사해 그대로 붙여넣어요. 한 반씩 넣어도 됩니다.</span>
          </button>
          <button className="start-card" onClick={loadSample}>
            <span className="start-icon violet"><Icon name="sparkles" size={26} /></span>
            <strong>예시 데이터로 체험하기</strong>
            <span>가상의 15개 반 학생으로 프로그램 전체 흐름을 먼저 둘러봐요.</span>
          </button>
          <div className="start-hint">
            <Icon name="info" size={16} />
            <span>
              처음이라면 <button className="link-btn" onClick={() => downloadTemplate(meta.oldClassCount)}>입력 양식</button>을 내려받아 채우면 가장 편해요.
              특기사항 열: <b>전학예정</b>(O) · <b>학습부진</b>(O) · <b>지도요구</b>(0~100점, 높을수록 지도 어려움) · <b>분리학생</b>(예: 3-12) · <b>쌍둥이</b>(형제의 반-번호 또는 O) · <b>같은반배정</b> · <b>기타</b>(자유 메모)
            </span>
          </div>
        </div>
      ) : (
        <section className="card roster-card">
          <div className="class-tabs">
            <button className={`ctab ${cls === 0 ? 'on' : ''}`} onClick={() => setCls(0)}>
              전체 <span className="cnt">{students.length}</span>
            </button>
            {classes.map((c) => (
              <button key={c} className={`ctab ${cls === c ? 'on' : ''}`} onClick={() => setCls(c)}>
                <OldClassChip cls={c} compact />
                <span className="cnt">{counts.get(c) || 0}</span>
              </button>
            ))}
          </div>

          <div className="toolbar">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input className="input" placeholder="이름 검색" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="filter-chips">
              {([
                ['transfer', '전학예정'],
                ['slow', '학습부진'],
                ['care', '지도요구 있음'],
                ['avoid', '분리학생 있음'],
                ['twins', '쌍둥이'],
                ['same', '동명이인'],
                ['together', '같은 반 배정'],
              ] as [Filter, string][])
                .filter(([k]) => (k === 'same' ? same.size > 0 : k === 'twins' ? students.some((s) => s.twins.length || s.twinsRaw) : k === 'together' ? students.some((s) => s.together.length || s.togetherRaw) : true))
                .map(([k, label]) => (
                <button key={k} className={`fchip ${filters.includes(k) ? 'on' : ''}`} onClick={() => toggleFilter(k)}>
                  {label}
                </button>
              ))}
              {issues.ids.size > 0 && (
                <button className={`fchip warn ${filters.includes('issue') ? 'on' : ''}`} onClick={() => toggleFilter('issue')}>
                  <Icon name="alert" size={13} /> 확인 필요 {issues.ids.size}
                </button>
              )}
            </div>
            <span className="spacer" />
            <Button size="sm" variant="ghost" icon="sparkles" onClick={loadSample}>예시 데이터</Button>
            <Button size="sm" variant="ghost" icon="trash" onClick={clearAll}>{cls ? `${cls}반 비우기` : '전체 비우기'}</Button>
            <Button size="sm" icon="plus" onClick={addStudent}>학생 추가</Button>
          </div>

          {issues.ids.size > 0 && filters.length === 0 && (
            <div className="callout warn slim">
              <Icon name="alert" size={16} />
              <span>
                확인이 필요한 학생이 있어요:
                {issues.noGender > 0 && <> 성별 미입력 <b>{issues.noGender}명</b></>}
                {issues.unresolved > 0 && <> · 관계 학생 미연결 <b>{issues.unresolved}명</b></>}
                {issues.dup > 0 && <> · 번호 중복 <b>{issues.dup}명</b></>}
              </span>
              <button className="link-btn" onClick={() => setFilters(['issue'])}>모아 보기</button>
            </div>
          )}

          <div className="table-scroll roster-scroll">
            <table className="grid roster-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>반</th>
                  <th style={{ width: 56 }}>번호</th>
                  <th style={{ width: 120 }}>이름</th>
                  <th style={{ width: 92 }}>성별</th>
                  <th style={{ width: 70 }}>전학예정</th>
                  <th style={{ width: 70 }}>학습부진</th>
                  <th style={{ width: 130 }}>지도요구 <span className="th-hint">0~100</span></th>
                  <th style={{ minWidth: 200 }}>관계 학생 <span className="th-hint">분리·쌍둥이·같은 반</span></th>
                  <th style={{ minWidth: 180 }}>기타</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <RosterRow
                    key={s.id}
                    s={s}
                    byId={byId}
                    sameTip={same.has(s.id) ? same.get(s.id)!.map(whoLabel).join(', ') : ''}
                    issue={issues.ids.has(s.id)}
                    onRel={openRel}
                    onDelete={removeStudent}
                  />
                ))}
              </tbody>
            </table>
            {visible.length === 0 && <p className="muted center pad">조건에 맞는 학생이 없습니다.</p>}
          </div>
        </section>
      )}

      {importTab && <ImportDialog initialTab={importTab} onClose={() => setImportTab(null)} />}
      {relFor && <RelationEditor studentId={relFor.id} initial={relFor.kind} onClose={() => setRelFor(null)} />}
    </div>
  );
}

function TextCell({ value, onCommit, className, placeholder }: { value: string; onCommit: (v: string) => void; className?: string; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className={`cell-input ${className || ''}`}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v.trim())}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

const REL_CHIP: Record<RelKey, { icon: string; tip: string }> = {
  avoid: { icon: 'ban', tip: '같은 반 불가' },
  twins: { icon: 'twins', tip: '쌍둥이' },
  together: { icon: 'link', tip: '같은 반 배정' },
};

const RosterRow = memo(function RosterRow({
  s,
  byId,
  sameTip,
  issue,
  onRel,
  onDelete,
}: {
  s: Student;
  byId: Map<string, Student>;
  sameTip: string;
  issue: boolean;
  onRel: (id: string, kind: RelKey) => void;
  onDelete: (s: Student) => void;
}) {
  const relCount = s.avoid.length + s.twins.length + s.together.length;
  const update = (patch: Partial<Student>) => useStore.getState().updateStudent(s.id, patch);
  return (
    <tr className={issue ? 'row-issue' : ''}>
      <td>
        <NumCell value={s.oldClass} min={1} max={40} onCommit={(v) => update({ oldClass: v })} chip />
      </td>
      <td>
        <NumCell value={s.number} min={0} max={99} onCommit={(v) => update({ number: v })} />
      </td>
      <td>
        <div className="name-cell">
          <TextCell className="name-input" value={s.name} placeholder="이름" onCommit={(v) => update({ name: v })} />
          {sameTip && <span className="tag tag-same" title={`동명이인: ${sameTip}`}>동명</span>}
        </div>
      </td>
      <td>
        <div className={`gender-toggle ${!s.gender ? 'missing' : ''}`}>
          <button className={s.gender === 'M' ? 'on m' : ''} onClick={() => update({ gender: 'M' })}>남</button>
          <button className={s.gender === 'F' ? 'on f' : ''} onClick={() => update({ gender: 'F' })}>여</button>
        </div>
      </td>
      <td className="center">
        <label className="check">
          <input type="checkbox" checked={s.transfer} onChange={(e) => update({ transfer: e.target.checked })} />
          <span />
        </label>
      </td>
      <td className="center">
        <label className="check amber">
          <input type="checkbox" checked={s.slow} onChange={(e) => update({ slow: e.target.checked })} />
          <span />
        </label>
      </td>
      <td>
        <div className="care-cell">
          <NumCell value={s.care} min={0} max={100} onCommit={(v) => update({ care: v })} />
          <div className="care-bar"><span style={{ width: `${s.care}%`, background: careColor(s.care) }} /></div>
        </div>
      </td>
      <td>
        <button
          className="avoid-cell"
          onClick={() => onRel(s.id, s.avoid.length || s.avoidRaw || (!s.twins.length && !s.twinsRaw && !s.together.length && !s.togetherRaw) ? 'avoid' : s.twins.length || s.twinsRaw ? 'twins' : 'together')}
          title="클릭해서 분리·쌍둥이·같은 반 배정 학생 지정"
        >
          {REL_KEYS.map((k) => (
            <Fragment key={k}>
              {s[k].map((id) => {
                const o = byId.get(id);
                return o ? (
                  <span key={id} className={`avoid-chip k-${k}`} title={`${REL_CHIP[k].tip}: ${whoLabel(o)}`}>
                    <span className="chip-ico"><Icon name={REL_CHIP[k].icon} size={12} strokeWidth={2.4} /></span>
                    <OldClassChip cls={o.oldClass} compact />
                    {o.name}
                  </span>
                ) : null;
              })}
              {s[RAW_KEY[k]] && (
                <span className="avoid-chip raw" title={`${REL_CHIP[k].tip} — 학생과 연결되지 않음. 클릭해서 지정`}>
                  ⚠ {REL_CHIP[k].tip}: {s[RAW_KEY[k]]}
                </span>
              )}
            </Fragment>
          ))}
          {!relCount && !hasRaw(s) && <span className="add-hint"><Icon name="plus" size={13} /> 지정</span>}
        </button>
      </td>
      <td>
        <TextCell value={s.note} placeholder="" onCommit={(v) => update({ note: v })} />
      </td>
      <td>
        <button className="icon-btn danger-hover" onClick={() => onDelete(s)} title="삭제">
          <Icon name="trash" size={15} />
        </button>
      </td>
    </tr>
  );
}, (a, b) =>
  a.s === b.s &&
  a.issue === b.issue &&
  a.sameTip === b.sameTip &&
  a.onRel === b.onRel &&
  a.onDelete === b.onDelete &&
  REL_KEYS.every((k) => a.s[k].every((id) => a.byId.get(id) === b.byId.get(id))));

function NumCell({ value, onCommit, min, max, chip }: { value: number; onCommit: (v: number) => void; min: number; max: number; chip?: boolean }) {
  const [v, setV] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => setV(String(value)), [value]);
  if (chip && !editing) {
    return (
      <button className="chip-btn" onClick={() => setEditing(true)} title="클릭해서 반 변경">
        <OldClassChip cls={value} />
      </button>
    );
  }
  return (
    <input
      className="cell-input num"
      value={v}
      autoFocus={editing}
      inputMode="numeric"
      onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ''))}
      onBlur={() => {
        setEditing(false);
        let n = parseInt(v, 10);
        if (!isFinite(n)) n = value;
        n = Math.max(min, Math.min(max, n));
        setV(String(n));
        if (n !== value) onCommit(n);
      }}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}
