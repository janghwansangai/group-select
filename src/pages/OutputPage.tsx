import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ColumnKey, NumberingMode } from '../types';
import { useStore, toast } from '../store';
import { Button, EmptyState, Icon, PageHeader, Segmented, Toggle } from '../components/ui';
import { PrintFit } from '../components/PrintFit';
import { PrintPages } from '../components/PrintPages';
import { COLUMN_ORDER, columnLabel, defaultTitle, exportPdf, exportResultExcel } from '../lib/exporter';
import { oldClassList } from '../lib/stats';
import { fileStamp, range } from '../lib/util';

const DETAIL_COLS: ColumnKey[] = ['transfer', 'slow', 'care', 'avoid', 'note'];

export function OutputPage() {
  const project = useStore((s) => s.project);
  const o = project.output;
  const { meta } = project;
  const update = useStore((s) => s.updateOutput);
  const setPage = useStore((s) => s.setPage);
  const [busy, setBusy] = useState<'pdf' | 'excel' | null>(null);
  const [progress, setProgress] = useState('');
  const [zoom, setZoom] = useState(0.62);

  const allClasses = useMemo(() => (o.listType === 'new' ? range(meta.newClassCount) : oldClassList(project)), [o.listType, meta.newClassCount, project]);
  const classes = o.classes ? allClasses.filter((c) => o.classes!.includes(c)) : allClasses;

  if (!project.assignment) {
    return (
      <div className="page">
        <PageHeader step={5} title="출력" />
        <EmptyState icon="printer" title="출력할 배정 결과가 없어요">
          <p className="muted">반 배정을 먼저 실행하세요.</p>
          <Button variant="primary" icon="arrowRight" onClick={() => setPage('settings')}>배정 설정으로 가기</Button>
        </EmptyState>
      </div>
    );
  }

  const baseCols = COLUMN_ORDER[o.listType].filter((k) => !DETAIL_COLS.includes(k) && k !== 'name');
  const toggleCol = (k: ColumnKey) => update({ columns: o.columns.includes(k) ? o.columns.filter((x) => x !== k) : [...o.columns, k] });
  const toggleClass = (c: number) => {
    const cur = o.classes ?? allClasses;
    const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c].sort((a, b) => a - b);
    update({ classes: next.length === allClasses.length ? null : next });
  };
  const switchType = (lt: 'new' | 'old') => {
    const cols = new Set(o.columns);
    if (lt === 'old') {
      cols.add('newClass');
      cols.add('oldNo');
    } else {
      cols.add('newNo');
      cols.add('oldClass');
    }
    update({ listType: lt, classes: null, columns: [...cols] });
  };
  const hasDetail = o.columns.some((k) => DETAIL_COLS.includes(k));
  const kind = o.listType === 'new' ? '진학반명단' : '이전반명단';

  const doPrint = () => window.print();
  const doPdf = async () => {
    setBusy('pdf');
    try {
      const pages = Array.from(document.querySelectorAll<HTMLElement>('.print-root .sheet'));
      await exportPdf(pages, `${meta.year}_${meta.toGrade}학년_${kind}_${fileStamp()}.pdf`, (i, n) => setProgress(`${i}/${n}`));
      toast('PDF 파일을 저장했습니다.', 'ok');
    } catch (e) {
      toast(`PDF 저장 실패: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(null);
      setProgress('');
    }
  };
  const doExcel = async () => {
    setBusy('excel');
    try {
      await exportResultExcel(project, classes);
      toast('엑셀 파일을 저장했습니다.', 'ok');
    } catch (e) {
      toast(`엑셀 저장 실패: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page wide">
      <PageHeader
        step={5}
        title="출력"
        desc="원하는 명단 형식과 표시 항목을 고른 뒤 인쇄하거나 PDF·엑셀로 저장하세요. 오른쪽이 실제 인쇄 모양입니다."
        actions={
          <>
            <Button icon="sheet" busy={busy === 'excel'} onClick={doExcel}>엑셀 저장</Button>
            <Button icon="file" busy={busy === 'pdf'} onClick={doPdf}>{busy === 'pdf' && progress ? `PDF 만드는 중 ${progress}` : 'PDF 저장'}</Button>
            <Button variant="primary" icon="printer" onClick={doPrint}>인쇄</Button>
          </>
        }
      />

      <PrintFit />

      <div className="output-layout">
        <aside className="card output-opts">
          <div className="opt-block">
            <div className="opt-title">명단 종류</div>
            <div className="type-cards">
              <button className={`type-card ${o.listType === 'new' ? 'on' : ''}`} onClick={() => switchType('new')}>
                <strong>진학 반 명단</strong>
                <span>{meta.toGrade}학년 반별 · 어느 반에서 왔는지 표시</span>
              </button>
              <button className={`type-card ${o.listType === 'old' ? 'on' : ''}`} onClick={() => switchType('old')}>
                <strong>이전 반 명단</strong>
                <span>{meta.fromGrade}학년 반별 · 어느 반으로 갔는지 표시</span>
              </button>
            </div>
          </div>

          <div className="opt-block">
            <div className="opt-title">
              출력할 반
              <button className="link-btn" onClick={() => update({ classes: null })}>전체 선택</button>
            </div>
            <div className="class-check-grid">
              {allClasses.map((c) => (
                <button key={c} className={`cc ${classes.includes(c) ? 'on' : ''}`} onClick={() => toggleClass(c)}>{c}반</button>
              ))}
            </div>
          </div>

          <div className="opt-block">
            <div className="opt-title">표시 항목</div>
            <div className="col-checks">
              <label className="ck disabled"><input type="checkbox" checked readOnly disabled /> 이름</label>
              {baseCols.map((k) => (
                <label key={k} className="ck">
                  <input type="checkbox" checked={o.columns.includes(k)} onChange={() => toggleCol(k)} /> {columnLabel(k, o.listType)}
                </label>
              ))}
            </div>
            <div className="opt-sub">세부사항</div>
            <div className="col-checks">
              {DETAIL_COLS.map((k) => (
                <label key={k} className="ck">
                  <input type="checkbox" checked={o.columns.includes(k)} onChange={() => toggleCol(k)} /> {columnLabel(k, o.listType)}
                </label>
              ))}
            </div>
            {hasDetail && (
              <div className="callout warn slim small">
                <Icon name="shield" size={14} />
                <span>세부사항(부진·지도요구 등)은 민감한 정보예요. 교사용 자료로만 사용하세요.</span>
              </div>
            )}
          </div>

          <div className="opt-block">
            <div className="opt-title">모양</div>
            <div className="opt-row">
              <span>배치</span>
              <Segmented size="sm" value={o.layout} onChange={(v) => update({ layout: v })} options={[{ value: 'list', label: '한 줄 목록' }, { value: 'split', label: '남녀 나란히' }]} />
            </div>
            {o.listType === 'new' && o.layout === 'split' && o.numbering === 'name' && (
              <div className="callout slim small">
                <Icon name="info" size={14} />
                <span>남녀를 나란히 놓으면 번호가 섞여 보여요.</span>
                <button className="link-btn" onClick={() => update({ numbering: 'maleFirst' })}>‘남→여’ 번호로</button>
              </div>
            )}
            {o.listType === 'new' && (
              <div className="opt-row">
                <span>새 번호</span>
                <Segmented<NumberingMode>
                  size="sm"
                  value={o.numbering}
                  onChange={(v) => update({ numbering: v })}
                  options={[{ value: 'name', label: '가나다순' }, { value: 'maleFirst', label: '남→여' }, { value: 'femaleFirst', label: '여→남' }]}
                />
              </div>
            )}
            <div className="opt-row">
              <span>이전 반 색 표시</span>
              <Toggle checked={o.classColor} onChange={(v) => update({ classColor: v })} />
            </div>
            {o.listType === 'new' && (
              <div className="opt-row">
                <span>첫 장에 요약표</span>
                <Toggle checked={o.showSummary} onChange={(v) => update({ showSummary: v })} />
              </div>
            )}
          </div>

          <div className="opt-block">
            <div className="opt-title">제목</div>
            <input className="input" style={{ width: '100%' }} placeholder={defaultTitle(project)} value={o.title} onChange={(e) => update({ title: e.target.value })} />
          </div>
        </aside>

        <div className="preview-wrap">
          <div className="preview-tools">
            <span className="muted small">미리보기 · A4 세로 · {classes.length}개 반</span>
            <Segmented<number> size="sm" value={zoom} onChange={setZoom} options={[{ value: 0.45, label: '작게' }, { value: 0.62, label: '보통' }, { value: 0.85, label: '크게' }]} />
          </div>
          <div className="preview-pages" style={{ zoom }}>
            <PrintPages p={project} classes={classes} />
          </div>
        </div>
      </div>

      {createPortal(
        <div className="print-root">
          <PrintPages p={project} classes={classes} />
        </div>,
        document.body,
      )}
    </div>
  );
}
