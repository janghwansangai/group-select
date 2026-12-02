import { useMemo, useState } from 'react';
import type { Student } from '../types';
import { Button, GenderMark, Icon, Modal, OldClassChip, whoLabel } from './ui';
import { useStore } from '../store';
import { koCompare } from '../lib/util';
import { RAW_KEY, REL_KEYS, sameNameMap, type RelKey } from '../lib/relations';

const TAB: Record<RelKey, { label: string; icon: string; short: string }> = {
  avoid: { label: '같은 반 불가', icon: 'ban', short: '분리' },
  twins: { label: '쌍둥이', icon: 'twins', short: '쌍둥이' },
  together: { label: '같은 반 배정', icon: 'link', short: '함께' },
};

export function RelationEditor({ studentId, initial = 'avoid', onClose }: { studentId: string; initial?: RelKey; onClose: () => void }) {
  const students = useStore((s) => s.project.students);
  const twinMode = useStore((s) => s.project.settings.twinMode);
  const sameNameOn = useStore((s) => s.project.settings.sameNameApart);
  const me = students.find((s) => s.id === studentId);
  const [tab, setTab] = useState<RelKey>(initial);
  const [sel, setSel] = useState<Record<RelKey, string[]>>({ avoid: me?.avoid ?? [], twins: me?.twins ?? [], together: me?.together ?? [] });
  const [dropRaw, setDropRaw] = useState<Record<RelKey, boolean>>({ avoid: false, twins: false, together: false });
  const [moved, setMoved] = useState('');
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const same = me ? sameNameMap(students).get(me.id) : undefined;

  const results = useMemo(() => {
    const t = q.trim();
    if (!t) return [] as Student[];
    const m = t.match(/^(\d+)\s*[-반.]?\s*(\d+)?/);
    return students
      .filter((s) => s.id !== studentId)
      .filter((s) => {
        if (m && /^\d/.test(t)) return s.oldClass === +m[1] && (!m[2] || String(s.number).startsWith(m[2]));
        return s.name.includes(t);
      })
      .sort((a, b) => a.oldClass - b.oldClass || a.number - b.number || koCompare(a.name, b.name))
      .slice(0, 40);
  }, [q, students, studentId]);

  if (!me) return null;

  const save = () => {
    useStore.getState().setRelations(studentId, sel);
    // 직접 고친 항목의 '연결하지 못한 엑셀 입력값'은 지움
    const patch: Partial<Student> = {};
    for (const k of REL_KEYS) {
      const changed = sel[k].length !== me[k].length || sel[k].some((x) => !me[k].includes(x));
      if (me[RAW_KEY[k]] && (changed || dropRaw[k])) patch[RAW_KEY[k]] = undefined;
    }
    if (Object.keys(patch).length) useStore.getState().updateStudent(studentId, patch);
    onClose();
  };

  const toggle = (id: string) => {
    setMoved('');
    setSel((cur) => {
      const on = cur[tab].includes(id);
      const next = { ...cur, [tab]: on ? cur[tab].filter((x) => x !== id) : [...cur[tab], id] };
      // '같은 반 불가'와 '같은 반 배정'은 함께 지정할 수 없음 → 다른 쪽에서 빼기
      const opposite: RelKey | null = tab === 'avoid' ? 'together' : tab === 'together' ? 'avoid' : null;
      if (!on && opposite && cur[opposite].includes(id)) {
        next[opposite] = cur[opposite].filter((x) => x !== id);
        setMoved(`${byId.get(id)?.name ?? ''} 학생을 ‘${TAB[opposite].label}’에서 ‘${TAB[tab].label}’(으)로 옮겼어요.`);
      }
      return next;
    });
  };

  const raw = me[RAW_KEY[tab]];
  const tabDesc =
    tab === 'avoid'
      ? '지정한 학생과는 반드시 다른 반에 배정합니다.'
      : tab === 'together'
        ? '지정한 학생과는 반드시 같은 반에 배정합니다. 쌍둥이 중 일부만 같은 반을 원할 때도 여기에 지정하세요.'
        : `쌍둥이(세쌍둥이) 형제를 고르세요. 지금 설정: ${twinMode === 'apart' ? '다른 반으로 배정' : twinMode === 'together' ? '같은 반으로 배정' : '상관없음(표시만)'} — ‘배정 설정’에서 바꿀 수 있어요.`;

  return (
    <Modal
      title={
        <span className="row-gap">
          관계 학생 지정 — {me.name} <OldClassChip cls={me.oldClass} /> {me.number}번
        </span>
      }
      subtitle="고른 학생에게도 자동으로 똑같이 연결됩니다."
      onClose={onClose}
      width={600}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" icon="check" onClick={save}>저장</Button>
        </>
      }
    >
      <div className="rel-tabs" role="tablist">
        {REL_KEYS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`rel-tab k-${k} ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            <Icon name={TAB[k].icon} size={15} />
            {TAB[k].label}
            <span className="cnt">{sel[k].length}</span>
            {me[RAW_KEY[k]] && !dropRaw[k] && <span className="rel-warn" title="엑셀 입력값 중 연결하지 못한 항목이 있어요">!</span>}
          </button>
        ))}
      </div>
      <p className="muted small rel-desc">{tabDesc}</p>

      {tab === 'twins' && same && (
        <div className="callout slim small">
          <Icon name="idcard" size={14} />
          <span>
            이름이 같은 학생(동명이인): <b>{same.map(whoLabel).join(', ')}</b> — 쌍둥이가 아니라면 고르지 마세요.
            {sameNameOn ? ' 동명이인은 자동으로 다른 반에 배정돼요.' : ''}
          </span>
        </div>
      )}
      {raw && !dropRaw[tab] && (
        <div className="callout warn">
          <Icon name="alert" size={16} />
          <div>
            엑셀에 적혀 있었지만 학생을 찾지 못한 항목: <strong>{raw}</strong>
            <br />
            <span className="muted">아래에서 검색해 직접 지정하거나 </span>
            <button className="link-btn" onClick={() => setDropRaw((d) => ({ ...d, [tab]: true }))}>이 항목 지우기</button>
          </div>
        </div>
      )}
      {moved && (
        <div className="callout slim small">
          <Icon name="info" size={14} />
          <span>{moved}</span>
        </div>
      )}

      <div className={`picked k-${tab}`}>
        {sel[tab].length === 0 && <span className="muted">지정된 학생이 없습니다.</span>}
        {sel[tab].map((id) => {
          const s = byId.get(id);
          if (!s) return null;
          return (
            <span key={id} className="pick-chip">
              <OldClassChip cls={s.oldClass} compact /> {s.name}
              <button onClick={() => toggle(id)} aria-label={`${s.name} 빼기`}>
                <Icon name="x" size={13} />
              </button>
            </span>
          );
        })}
      </div>
      <div className="search-box">
        <Icon name="search" size={16} />
        <input autoFocus className="input" placeholder="이름 또는 '반-번호'로 검색 (예: 김민준, 3-12)" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className={`pick-results k-${tab}`}>
        {q && results.length === 0 && <p className="muted center">검색 결과가 없습니다.</p>}
        {results.map((s) => {
          const on = sel[tab].includes(s.id);
          const others = REL_KEYS.filter((k) => k !== tab && sel[k].includes(s.id));
          return (
            <button key={s.id} className={`pick-row ${on ? 'on' : ''}`} onClick={() => toggle(s.id)}>
              <OldClassChip cls={s.oldClass} />
              <span className="num">{s.number}번</span>
              <span className="nm">{s.name}</span>
              <GenderMark g={s.gender} />
              {others.map((k) => (
                <span key={k} className={`tag tag-rel-${k}`}>{TAB[k].short}</span>
              ))}
              <span className="spacer" />
              {on ? <Icon name="check" size={16} /> : <Icon name="plus" size={16} />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
