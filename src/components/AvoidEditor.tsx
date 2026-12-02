import { useMemo, useState } from 'react';
import type { Student } from '../types';
import { Button, GenderMark, Icon, Modal, OldClassChip } from './ui';
import { useStore } from '../store';
import { koCompare } from '../lib/util';

export function AvoidEditor({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const students = useStore((s) => s.project.students);
  const setAvoid = useStore((s) => s.setAvoid);
  const updateStudent = useStore((s) => s.updateStudent);
  const me = students.find((s) => s.id === studentId);
  const [sel, setSel] = useState<string[]>(me ? me.avoid : []);
  const [q, setQ] = useState('');
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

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
    setAvoid(studentId, sel);
    if (me.avoidRaw) updateStudent(studentId, { avoidRaw: undefined });
    onClose();
  };
  const toggle = (id: string) => setSel((arr) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]));

  return (
    <Modal
      title={
        <span className="row-gap">
          같은 반 불가 학생 지정 — {me.name} <OldClassChip cls={me.oldClass} /> {me.number}번
        </span>
      }
      subtitle="여기서 지정한 학생과는 같은 반에 배정되지 않습니다. (서로 자동으로 연결됩니다)"
      onClose={onClose}
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" icon="check" onClick={save}>저장</Button>
        </>
      }
    >
      {me.avoidRaw && (
        <div className="callout warn">
          <Icon name="alert" size={16} />
          <div>
            엑셀에 적혀 있었지만 학생을 찾지 못한 항목: <strong>{me.avoidRaw}</strong>
            <br />
            <span className="muted">아래에서 검색해 직접 지정하면 이 항목은 사라집니다.</span>
          </div>
        </div>
      )}
      <div className="picked">
        {sel.length === 0 && <span className="muted">지정된 학생이 없습니다.</span>}
        {sel.map((id) => {
          const s = byId.get(id);
          if (!s) return null;
          return (
            <span key={id} className="pick-chip">
              <OldClassChip cls={s.oldClass} compact /> {s.name}
              <button onClick={() => toggle(id)} aria-label="빼기">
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
      <div className="pick-results">
        {q && results.length === 0 && <p className="muted center">검색 결과가 없습니다.</p>}
        {results.map((s) => {
          const on = sel.includes(s.id);
          return (
            <button key={s.id} className={`pick-row ${on ? 'on' : ''}`} onClick={() => toggle(s.id)}>
              <OldClassChip cls={s.oldClass} />
              <span className="num">{s.number}번</span>
              <span className="nm">{s.name}</span>
              <GenderMark g={s.gender} />
              <span className="spacer" />
              {on ? <Icon name="check" size={16} /> : <Icon name="plus" size={16} />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
