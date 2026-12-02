import { Fragment } from 'react';
import type { ColumnKey, Project, Student } from '../types';
import { activeColumns, cellValue, columnLabel, defaultTitle, makeCtx, type Ctx } from '../lib/exporter';
import { computeOverview, newClassMembers, oldClassMembers, classOf } from '../lib/stats';
import { classColor, classTint } from '../lib/colors';
import { formatDateTime } from '../lib/util';

const ROWS_PER_PAGE = 34;

function chunk<T>(arr: T[], n: number): T[][] {
  if (!arr.length) return [[]];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export function PrintPages({ p, classes }: { p: Project; classes: number[] }) {
  const ctx = makeCtx(p);
  const cols = activeColumns(p);
  const o = p.output;
  const m = p.meta;
  const title = o.title || defaultTitle(p);
  const printed = formatDateTime(Date.now());
  const pages: JSX.Element[] = [];

  if (o.showSummary && p.assignment && o.listType === 'new') {
    const ov = computeOverview(p);
    pages.push(
      <div className="sheet" key="summary">
        <SheetHead school={m.schoolName} year={m.year} title={title} sub="반별 편성 요약" />
        <table className="ptable summary">
          <thead>
            <tr>
              <th>반</th><th>남</th><th>여</th><th>계</th><th>전학예정</th><th>이전 반 구성</th>
            </tr>
          </thead>
          <tbody>
            {ov.classes.map((c) => (
              <tr key={c.cls}>
                <td className="b">{m.toGrade}-{c.cls}</td>
                <td>{c.m}</td>
                <td>{c.f}</td>
                <td className="b">{c.total}</td>
                <td>{c.transfer || ''}</td>
                <td className="origins">
                  {Object.entries(c.oldCounts)
                    .sort((a, b) => +a[0] - +b[0])
                    .map(([oc, n]) => (
                      <span key={oc} className="origin-tag" style={o.classColor ? { background: classTint(+oc, 0.22), borderColor: classColor(+oc) } : undefined}>
                        {oc}반 {n}
                      </span>
                    ))}
                </td>
              </tr>
            ))}
            <tr className="total-row">
              <td>합계</td>
              <td>{ov.classes.reduce((a, c) => a + c.m, 0)}</td>
              <td>{ov.classes.reduce((a, c) => a + c.f, 0)}</td>
              <td>{ov.classes.reduce((a, c) => a + c.total, 0)}</td>
              <td>{ov.classes.reduce((a, c) => a + c.transfer, 0) || ''}</td>
              <td />
            </tr>
          </tbody>
        </table>
        <SheetFoot printed={printed} />
      </div>,
    );
  }

  for (const k of classes) {
    const list = o.listType === 'new' ? newClassMembers(p, k) : oldClassMembers(p, k);
    const grade = o.listType === 'new' ? m.toGrade : m.fromGrade;
    const sub = o.listType === 'new' ? `${grade}학년 ${k}반` : `${grade}학년 ${k}반 → 진학 반`;
    const mm = list.filter((s) => s.gender === 'M');
    const ff = list.filter((s) => s.gender === 'F');
    const counts = `남 ${mm.length} · 여 ${ff.length} · 계 ${list.length}명`;

    if (o.layout === 'split') {
      const others = list.filter((s) => s.gender !== 'M' && s.gender !== 'F');
      const left = chunk(mm, ROWS_PER_PAGE);
      const right = chunk([...ff, ...others], ROWS_PER_PAGE);
      const n = Math.max(left.length, right.length);
      for (let i = 0; i < n; i++) {
        pages.push(
          <div className="sheet" key={`${k}-${i}`}>
            <SheetHead school={m.schoolName} year={m.year} title={title} sub={sub} counts={counts} page={n > 1 ? `${i + 1}/${n}` : undefined} />
            <div className="split">
              <div>
                <div className="split-cap m">남학생</div>
                <ListTable rows={left[i] || []} cols={cols} ctx={ctx} />
              </div>
              <div>
                <div className="split-cap f">여학생</div>
                <ListTable rows={right[i] || []} cols={cols} ctx={ctx} />
              </div>
            </div>
            <SheetFoot printed={printed} />
          </div>,
        );
      }
    } else {
      const parts = chunk(list, ROWS_PER_PAGE);
      parts.forEach((rows, i) => {
        pages.push(
          <div className="sheet" key={`${k}-${i}`}>
            <SheetHead school={m.schoolName} year={m.year} title={title} sub={sub} counts={counts} page={parts.length > 1 ? `${i + 1}/${parts.length}` : undefined} />
            <ListTable rows={rows} cols={cols} ctx={ctx} />
            <SheetFoot printed={printed} />
          </div>,
        );
      });
    }
  }
  return <>{pages.map((pg, i) => <Fragment key={i}>{pg}</Fragment>)}</>;
}

function SheetHead({ school, year, title, sub, counts, page }: { school: string; year: string; title: string; sub: string; counts?: string; page?: string }) {
  return (
    <div className="sheet-head">
      <div className="sh-top">
        <span>{school}</span>
        <span>{year}학년도{page ? ` · ${page}` : ''}</span>
      </div>
      <div className="sh-title">{title}</div>
      <div className="sh-sub">
        <span className="sh-class">{sub}</span>
        {counts && <span className="sh-counts">{counts}</span>}
      </div>
    </div>
  );
}

function SheetFoot({ printed }: { printed: string }) {
  return <div className="sheet-foot">출력 {printed}</div>;
}

function ListTable({ rows, cols, ctx }: { rows: Student[]; cols: ColumnKey[]; ctx: Ctx }) {
  const p = ctx.p;
  const lt = p.output.listType;
  return (
    <table className="ptable">
      <thead>
        <tr>
          {cols.map((k) => (
            <th key={k} className={`c-${k}`}>{columnLabel(k, lt)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s.id}>
            {cols.map((k) => {
              const v = cellValue(k, s, ctx);
              if (k === 'oldClass' && p.output.classColor) {
                return (
                  <td key={k} className={`c-${k}`} style={{ background: classTint(s.oldClass, 0.2) }}>
                    <span className="sw" style={{ background: classColor(s.oldClass) }} />
                    {v}
                  </td>
                );
              }
              if (k === 'newClass') {
                const nc = classOf(p.assignment, s.id, p.meta.newClassCount);
                return (
                  <td key={k} className={`c-${k} b`} style={p.output.classColor && nc ? { background: '#eef2fb' } : undefined}>{v}</td>
                );
              }
              return (
                <td key={k} className={`c-${k} ${k === 'gender' ? `g-${s.gender || 'U'}` : ''}`}>{v}</td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
