import type { Project } from '../types';
import type { Overview } from '../lib/stats';
import { spread } from '../lib/stats';
import { Icon } from './ui';

export function BalanceSummary({ p, ov }: { p: Project; ov: Overview }) {
  const c = ov.classes;
  const size = spread(c.map((x) => x.total));
  const male = spread(c.map((x) => x.m));
  const female = spread(c.map((x) => x.f));
  const slow = spread(c.map((x) => x.slow));
  const high = spread(c.map((x) => x.high));
  const care = spread(c.map((x) => x.careSum));
  const items: { label: string; value: string; ok: boolean; hint: string }[] = [
    { label: '반별 인원', value: `${size.min}~${size.max}명`, ok: size.diff <= 1, hint: '최대-최소 차이 1명 이하면 양호' },
    { label: '남학생', value: `${male.min}~${male.max}명`, ok: male.diff <= 1, hint: '' },
    { label: '여학생', value: `${female.min}~${female.max}명`, ok: female.diff <= 1, hint: '' },
    { label: '학습부진', value: `${slow.min}~${slow.max}명`, ok: slow.diff <= 1, hint: '' },
    { label: `고지도(${p.settings.highThreshold}점↑)`, value: `${high.min}~${high.max}명`, ok: high.diff <= 1, hint: '' },
    { label: '지도요구 합', value: `${care.min}~${care.max}`, ok: care.diff <= 60, hint: '반별 지도요구 수치 합계 범위' },
    { label: '조건 위반', value: `${ov.violations.length}건`, ok: ov.violations.length === 0, hint: '분리·쌍둥이·동명이인·같은 반 배정 조건을 지키지 못한 경우' },
  ];
  return (
    <div className="balance-summary">
      {items.map((it) => (
        <div key={it.label} className={`bs-item ${it.ok ? 'ok' : 'bad'}`} title={it.hint}>
          <span className="bs-label">{it.label}</span>
          <span className="bs-value">
            {it.ok ? <Icon name="check" size={13} strokeWidth={3} /> : <Icon name="alert" size={13} strokeWidth={2.5} />}
            {it.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function StatsTable({ p, ov, onPick, active }: { p: Project; ov: Overview; onPick?: (cls: number) => void; active?: number | null }) {
  const c = ov.classes;
  const ext = (vals: number[]) => ({ min: Math.min(...vals), max: Math.max(...vals) });
  const e = {
    total: ext(c.map((x) => x.total)),
    m: ext(c.map((x) => x.m)),
    f: ext(c.map((x) => x.f)),
    slow: ext(c.map((x) => x.slow)),
    care: ext(c.map((x) => x.careSum)),
    high: ext(c.map((x) => x.high)),
  };
  const mark = (v: number, r: { min: number; max: number }, tol = 1) => (r.max - r.min <= tol ? '' : v === r.max ? 'hi' : v === r.min ? 'lo' : '');
  return (
    <div className="table-scroll">
      <table className="grid stats-table">
        <thead>
          <tr>
            <th>반</th>
            <th>남</th>
            <th>여</th>
            <th>계</th>
            <th title="전학예정">전학</th>
            <th>학습부진</th>
            <th>지도 합</th>
            <th>지도 평균</th>
            <th title={`지도요구 ${p.settings.highThreshold}점 이상`}>고지도</th>
            <th title="같은 이전 반 출신 최대 인원">같은 반 출신 최대</th>
            <th title="분리·쌍둥이·동명이인·같은 반 배정 조건을 지키지 못한 건수">조건 위반</th>
          </tr>
        </thead>
        <tbody>
          {c.map((x) => (
            <tr key={x.cls} className={`${onPick ? 'clickable' : ''} ${active === x.cls ? 'active' : ''}`} onClick={() => onPick?.(x.cls)}>
              <td className="strong">{p.meta.toGrade}-{x.cls}</td>
              <td className={mark(x.m, e.m)}>{x.m}</td>
              <td className={mark(x.f, e.f)}>{x.f}</td>
              <td className={`strong ${mark(x.total, e.total)}`}>{x.total}</td>
              <td>{x.transfer || ''}</td>
              <td className={mark(x.slow, e.slow)}>{x.slow}</td>
              <td className={mark(x.careSum, e.care, 40)}>{x.careSum}</td>
              <td>{x.careAvg.toFixed(1)}</td>
              <td className={mark(x.high, e.high)}>{x.high}</td>
              <td>{x.maxSameOld}</td>
              <td className={x.violations ? 'bad' : ''}>{x.violations || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
