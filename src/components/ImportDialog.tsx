import { useMemo, useRef, useState } from 'react';
import { Button, Icon, Modal, Segmented } from './ui';
import { FIELD_LABELS, buildStudents, parseTSV, readWorkbook, resolveAvoid, tableFromRows, type FieldKey, type ParsedTable } from '../lib/importer';
import { useStore, toast } from '../store';
import { snapshot } from '../persist';
import { downloadTemplate } from '../lib/exporter';
import { range } from '../lib/util';

type Mode = 'replace' | 'classes' | 'append';
const FIELD_OPTIONS: FieldKey[] = ['skip', 'oldClass', 'number', 'name', 'gender', 'transfer', 'slow', 'care', 'avoid', 'note'];

export function ImportDialog({ initialTab, onClose }: { initialTab: 'file' | 'paste'; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const setStudents = useStore((s) => s.setStudents);
  const [tab, setTab] = useState(initialTab);
  const [tables, setTables] = useState<ParsedTable[]>([]);
  const [include, setInclude] = useState<boolean[]>([]);
  const [active, setActive] = useState(0);
  const [pasteText, setPasteText] = useState('');
  const [pasteClass, setPasteClass] = useState<number>(0);
  const [mode, setMode] = useState<Mode>(project.students.length ? 'classes' : 'replace');
  const [dragOver, setDragOver] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showWarn, setShowWarn] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadFile = async (file: File) => {
    setLoading(true);
    try {
      const sheets = await readWorkbook(file);
      const parsed = sheets
        .map((sh) => tableFromRows(sh.rows, sheets.length > 1 ? `${sh.name}` : file.name, sh.name))
        .filter((t) => t.rows.length > 0);
      if (!parsed.length) throw new Error('읽을 수 있는 내용이 없습니다.');
      setTables(parsed);
      setInclude(parsed.map((t) => t.mapping.includes('name') || t.rows.length > 2));
      setActive(0);
    } catch (e) {
      toast(`파일을 읽지 못했습니다: ${(e as Error).message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const parsePaste = (text: string, cls: number) => {
    setPasteText(text);
    if (!text.trim()) {
      setTables([]);
      return;
    }
    const t = tableFromRows(parseTSV(text), '붙여넣기');
    if (cls) t.fixedClass = cls;
    setTables([t]);
    setInclude([true]);
    setActive(0);
  };

  const result = useMemo(() => buildStudents(tables.filter((_, i) => include[i])), [tables, include]);
  const classesIn = useMemo(() => [...new Set(result.students.map((s) => s.oldClass))].sort((a, b) => a - b), [result]);

  const updateTable = (i: number, patch: Partial<ParsedTable>) => setTables((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const setMapping = (col: number, key: FieldKey) => {
    const t = tables[active];
    const mapping = t.mapping.map((k, i) => (i === col ? key : k === key && key !== 'skip' ? 'skip' : k));
    updateTable(active, { mapping, fixedClass: mapping.includes('oldClass') ? null : t.fixedClass ?? (pasteClass || null) });
  };

  const apply = async () => {
    if (!result.students.length) return;
    await snapshot('명단 불러오기 전');
    let merged = result.students;
    if (mode === 'classes') {
      const replaced = new Set(classesIn);
      merged = [...project.students.filter((s) => !replaced.has(s.oldClass)), ...result.students];
    } else if (mode === 'append') {
      merged = [...project.students, ...result.students];
    }
    const valid = new Set(merged.map((s) => s.id));
    merged = merged.map((s) => ({ ...s, avoid: s.avoid.filter((a) => valid.has(a)) }));
    const { students, unresolved } = resolveAvoid(merged);
    setStudents(students);
    if (mode === 'replace' && project.assignment) useStore.getState().load({ ...useStore.getState().project, assignment: null, locks: {}, lastRun: null });
    const maxClass = Math.max(...students.map((s) => s.oldClass));
    if (maxClass > project.meta.oldClassCount || mode === 'replace') useStore.getState().updateMeta({ oldClassCount: maxClass });
    toast(`${result.students.length}명의 명단을 반영했습니다.${unresolved ? ` 연결하지 못한 분리 학생 ${unresolved}건은 명단에서 확인하세요.` : ''}`, unresolved ? 'warn' : 'ok');
    onClose();
  };

  const t = tables[active];
  const preview = t ? t.rows.slice(0, 8) : [];
  const width = t ? t.mapping.length : 0;

  return (
    <Modal
      title="명단 불러오기"
      subtitle="엑셀 파일을 올리거나, 엑셀에서 표를 복사해 붙여넣으세요. 열 이름은 자동으로 알아봅니다."
      onClose={onClose}
      width={980}
      footer={
        <>
          <div className="foot-left">
            {tables.length > 0 && (
              <Segmented<Mode>
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'replace', label: '전체 명단 새로 바꾸기' },
                  { value: 'classes', label: `불러온 반만 바꾸기${classesIn.length ? ` (${classesIn.length}개 반)` : ''}` },
                  { value: 'append', label: '기존 명단에 추가' },
                ]}
              />
            )}
          </div>
          <Button variant="ghost" onClick={onClose}>취소</Button>
          <Button variant="primary" icon="check" disabled={!result.students.length} onClick={apply}>
            {result.students.length ? `${result.students.length}명 반영하기` : '반영하기'}
          </Button>
        </>
      }
    >
      <div className="import-tabs">
        <Segmented
          value={tab}
          onChange={(v) => {
            setTab(v);
            setTables([]);
          }}
          options={[
            { value: 'file', label: (<><Icon name="upload" size={15} /> 엑셀 파일</>) },
            { value: 'paste', label: (<><Icon name="clipboard" size={15} /> 복사·붙여넣기</>) },
          ]}
        />
        <button className="link-btn" onClick={() => downloadTemplate(project.meta.oldClassCount)}>
          <Icon name="download" size={14} /> 입력 양식(엑셀) 내려받기
        </button>
      </div>

      {tab === 'file' && (
        <div
          className={`dropzone ${dragOver ? 'over' : ''} ${tables.length ? 'small' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) loadFile(f);
          }}
          onClick={() => fileRef.current?.click()}
        >
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.ods" hidden onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
          {loading ? <span className="spinner" /> : <Icon name="upload" size={tables.length ? 18 : 30} />}
          <div>
            <strong>{tables.length ? '다른 파일 선택' : '엑셀 파일을 여기로 끌어 놓거나 클릭해서 선택'}</strong>
            {!tables.length && <p className="muted">.xlsx · .xls · .csv 지원 · 반별로 시트를 나눈 파일도 됩니다 (시트 이름: 1반, 2반 …)</p>}
          </div>
        </div>
      )}

      {tab === 'paste' && (
        <div className="paste-area">
          <div className="paste-opts">
            <label>
              반 열이 없을 때 이 반으로:
              <select className="input" value={pasteClass} onChange={(e) => { setPasteClass(+e.target.value); parsePaste(pasteText, +e.target.value); }}>
                <option value={0}>(반 열 사용)</option>
                {range(Math.max(project.meta.oldClassCount, 1)).map((c) => (
                  <option key={c} value={c}>{c}반</option>
                ))}
              </select>
            </label>
            <span className="muted">엑셀에서 머리글(반, 번호, 이름, 성별 …)까지 함께 복사하면 가장 정확합니다.</span>
          </div>
          <textarea
            className="input paste-box"
            placeholder={'엑셀에서 범위를 선택해 복사(Ctrl+C)한 뒤 여기에 붙여넣기(Ctrl+V)\n\n예)\n반\t번호\t이름\t성별\t전학예정\t학습부진\t지도요구\t분리학생\t기타\n1\t1\t김하늘\t남\t\tO\t40\t1-3\t\n1\t2\t박나래\t여\t\t\t0\t\t'}
            value={pasteText}
            onChange={(e) => parsePaste(e.target.value, pasteClass)}
            rows={tables.length ? 4 : 11}
          />
        </div>
      )}

      {tables.length > 0 && t && (
        <div className="import-preview">
          {tables.length > 1 && (
            <div className="sheet-list">
              {tables.map((tb, i) => (
                <div key={i} className={`sheet-item ${i === active ? 'on' : ''}`} onClick={() => setActive(i)}>
                  <input type="checkbox" checked={!!include[i]} onClick={(e) => e.stopPropagation()} onChange={(e) => setInclude((arr) => arr.map((v, j) => (j === i ? e.target.checked : v)))} />
                  <span className="sheet-name">{tb.source}</span>
                  <span className="muted">{tb.rows.length}행</span>
                </div>
              ))}
            </div>
          )}
          <div className="preview-main">
            <div className="preview-bar">
              <span>
                <strong>열 지정</strong> <span className="muted">— 각 열이 어떤 정보인지 확인하고, 틀리면 바꿔 주세요.</span>
              </span>
              {!t.mapping.includes('oldClass') && (
                <label className="fixed-class">
                  이 표의 반:
                  <select className="input" value={t.fixedClass ?? 0} onChange={(e) => updateTable(active, { fixedClass: +e.target.value || null })}>
                    <option value={0}>선택</option>
                    {range(Math.max(project.meta.oldClassCount, 20)).map((c) => (
                      <option key={c} value={c}>{c}반</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="table-scroll preview-table">
              <table className="grid">
                <thead>
                  <tr>
                    {range(width, 0).map((ci) => (
                      <th key={ci}>
                        <select className={`map-select ${t.mapping[ci] === 'skip' ? 'skip' : ''}`} value={t.mapping[ci]} onChange={(e) => setMapping(ci, e.target.value as FieldKey)}>
                          {FIELD_OPTIONS.map((k) => (
                            <option key={k} value={k}>{FIELD_LABELS[k]}</option>
                          ))}
                        </select>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, ri) => (
                    <tr key={ri}>
                      {range(width, 0).map((ci) => (
                        <td key={ci} className={t.mapping[ci] === 'skip' ? 'dim' : ''}>{row[ci]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {t.rows.length > preview.length && <p className="muted small">… 외 {t.rows.length - preview.length}행</p>}
          </div>
        </div>
      )}

      {tables.length > 0 && (
        <div className="import-summary">
          <div className="sum-chip ok">
            <Icon name="users" size={16} /> 학생 <strong>{result.students.length}</strong>명
          </div>
          <div className="sum-chip">반 <strong>{classesIn.length}</strong>개 {classesIn.length > 0 && <span className="muted">({classesIn[0]}~{classesIn[classesIn.length - 1]}반)</span>}</div>
          <div className="sum-chip">남 <strong>{result.students.filter((s) => s.gender === 'M').length}</strong> · 여 <strong>{result.students.filter((s) => s.gender === 'F').length}</strong></div>
          {result.warnings.length > 0 && (
            <button className="sum-chip warn" onClick={() => setShowWarn((v) => !v)}>
              <Icon name="alert" size={15} /> 확인 필요 {result.warnings.length}건 <Icon name="chevronDown" size={14} />
            </button>
          )}
        </div>
      )}
      {showWarn && result.warnings.length > 0 && (
        <ul className="warn-list">
          {result.warnings.slice(0, 60).map((w, i) => (
            <li key={i}>{w}</li>
          ))}
          {result.warnings.length > 60 && <li>… 외 {result.warnings.length - 60}건</li>}
        </ul>
      )}
    </Modal>
  );
}
