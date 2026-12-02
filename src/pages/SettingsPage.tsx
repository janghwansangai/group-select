import { useMemo, useState, type ReactNode } from 'react';
import type { AssignSettings, BaseMethod, Level, Strength, TransferMode, TwinMode } from '../types';
import { useStore } from '../store';
import { Button, Icon, NumberInput, PageHeader, Segmented, Toggle } from '../components/ui';
import { BalanceSummary } from '../components/StatsTable';
import { DEFAULT_SETTINGS } from '../lib/defaults';
import { computeOverview } from '../lib/stats';
import { performAssignment } from '../actions';
import { formatDateTime } from '../lib/util';
import { sameNameGroups } from '../lib/relations';

const LEVELS: { value: Level; label: string }[] = [
  { value: 0, label: '끄기' },
  { value: 1, label: '낮음' },
  { value: 2, label: '보통' },
  { value: 3, label: '높음' },
];

export function SettingsPage() {
  const project = useStore((s) => s.project);
  const S = project.settings;
  const update = useStore((s) => s.updateSettings);
  const setPage = useStore((s) => s.setPage);
  const [busy, setBusy] = useState(false);
  const { students, meta } = project;

  const info = useMemo(() => {
    const pool = students.filter((s) => !(S.transferMode === 'exclude' && s.transfer));
    const counted = pool.filter((s) => !(S.transferMode === 'spread' && s.transfer));
    const K = Math.max(1, meta.newClassCount);
    const fl = (n: number) => `${Math.floor(n / K)}${n % K ? `~${Math.ceil(n / K)}` : ''}`;
    const pairs = students.reduce((a, s) => a + s.avoid.length, 0) / 2;
    const togetherPairs = students.reduce((a, s) => a + s.together.length, 0) / 2;
    // 쌍둥이 묶음 수 (세쌍둥이도 한 묶음)
    const twinStudents = students.filter((s) => s.twins.length);
    const twinGroups = new Set(twinStudents.map((s) => [s.id, ...s.twins].sort()[0])).size;
    const same = sameNameGroups(students);
    return {
      pool: pool.length,
      perClass: fl(counted.length),
      male: fl(counted.filter((s) => s.gender === 'M').length),
      female: fl(counted.filter((s) => s.gender === 'F').length),
      transfer: students.filter((s) => s.transfer).length,
      slow: students.filter((s) => s.slow).length,
      high: students.filter((s) => s.care > 0 && s.care >= S.highThreshold).length,
      pairs,
      togetherPairs,
      twinGroups,
      same,
      sameStudents: same.reduce((a, g) => a + g.length, 0),
      locks: Object.keys(project.locks).length,
    };
  }, [students, S, meta, project.locks]);

  const ov = useMemo(() => (project.assignment ? computeOverview(project) : null), [project]);

  const run = async (newSeed = false) => {
    setBusy(true);
    const r = await performAssignment({ newSeed });
    setBusy(false);
    return r;
  };

  const isDefault = (Object.keys(DEFAULT_SETTINGS) as (keyof AssignSettings)[]).every((k) => k === 'seed' || DEFAULT_SETTINGS[k] === S[k]);

  return (
    <div className="page">
      <PageHeader
        step={2}
        title="배정 설정"
        desc="기본 배정으로 반을 고르게 나눈 뒤, 선택한 기준에 맞춰 같은 성별 학생끼리 자동으로 맞바꾸며 균형을 맞춥니다."
        actions={
          <Button variant="ghost" icon="refresh" disabled={isDefault} onClick={() => update({ ...DEFAULT_SETTINGS, seed: S.seed })}>
            추천 설정으로
          </Button>
        }
      />

      <div className="settings-layout">
        <div className="settings-main">
          {/* 1. 기본 배정 */}
          <section className="card">
            <div className="card-head">
              <span className="num-badge">1</span>
              <div>
                <h3>기본 배정 방식</h3>
                <p className="muted">
                  학생을 <b>성별</b>로 나누고 <b>이전 반 1반부터 번호순</b>으로 줄 세운 뒤 새 반에 한 명씩 차례로 나눠 줍니다. 새 반의 인원·남녀 수 차이는 최대 1명, 같은 반 친구들은 여러 반으로 고르게 흩어집니다.
                </p>
              </div>
            </div>
            <div className="method-grid">
              <MethodCard
                value="cycle"
                cur={S.method}
                onPick={(v) => update({ method: v })}
                title="순환 배정"
                badge="추천"
                desc="1반 → 2반 → … → 끝 반, 다시 1반부터"
                seq={[1, 2, 3, 4, 1, 2, 3, 4]}
              />
              <MethodCard
                value="snake"
                cur={S.method}
                onPick={(v) => update({ method: v })}
                title="S자(지그재그) 배정"
                desc="1반 → … → 끝 반, 끝 반 → … → 1반"
                seq={[1, 2, 3, 4, 4, 3, 2, 1]}
              />
              <MethodCard
                value="random"
                cur={S.method}
                onPick={(v) => update({ method: v })}
                title="무작위 균형 배정"
                desc="같은 반·같은 성별 안에서 순서를 섞어 나눔"
                seq={[3, 1, 4, 2, 2, 4, 1, 3]}
              />
            </div>
          </section>

          {/* 2. 균형 */}
          <section className="card">
            <div className="card-head">
              <span className="num-badge">2</span>
              <div>
                <h3>균형 맞추기</h3>
                <p className="muted">중요한 기준일수록 ‘높음’으로 두세요. 여러 기준이 부딪히면 ‘높음’인 기준을 먼저 지킵니다.</p>
              </div>
            </div>
            <div className="rule-list">
              <RuleRow
                icon="users"
                title="성별 균등"
                desc="반마다 남녀 수를 같게(차이 최대 1명) 유지합니다. 켜 두면 학생 교체는 같은 성별끼리만 일어납니다."
                control={<Toggle checked={S.genderBalance} onChange={(v) => update({ genderBalance: v })} label={S.genderBalance ? '켜짐' : '꺼짐'} />}
              />
              <RuleRow
                icon="sheet"
                title="학습부진 학생 균등"
                desc={`학습부진 학생(${info.slow}명)을 반마다 비슷한 수로 나눕니다.`}
                control={<Segmented value={S.slow} options={LEVELS} onChange={(v) => update({ slow: v })} size="sm" />}
              />
              <RuleRow
                icon="sliders"
                title="지도요구 수치 균등"
                desc="반별 지도요구 수치의 합계를 비슷하게 맞춰 담임 부담을 고르게 합니다."
                control={<Segmented value={S.care} options={LEVELS} onChange={(v) => update({ care: v })} size="sm" />}
              />
              <RuleRow
                icon="alert"
                title="지도가 어려운 학생 분산"
                desc={
                  <span className="row-gap wrap">
                    지도요구
                    <NumberInput value={S.highThreshold} min={1} max={100} width={52} suffix="점 이상" onChange={(v) => update({ highThreshold: v })} />
                    학생({info.high}명)이 한 반에 몰리지 않게 나눕니다.
                  </span>
                }
                control={<Segmented value={S.high} options={LEVELS} onChange={(v) => update({ high: v })} size="sm" />}
              />
              <RuleRow
                icon="shuffle"
                title="이전 반 고르게 섞기"
                desc="같은 이전 반 출신이 한 새 반에 너무 많이 모이지 않게 합니다."
                control={<Segmented value={S.mix} options={LEVELS} onChange={(v) => update({ mix: v })} size="sm" />}
              />
            </div>
          </section>

          {/* 3. 조건 */}
          <section className="card">
            <div className="card-head">
              <span className="num-badge">3</span>
              <div>
                <h3>꼭 지킬 조건</h3>
                <p className="muted">균형보다 먼저 지켜야 하는 조건입니다.</p>
              </div>
            </div>
            <div className="rule-list">
              <RuleRow
                icon="ban"
                title="같은 반 불가 학생 분리"
                desc={info.pairs ? `지정된 ${info.pairs}쌍은 반드시 다른 반에 배정합니다.` : '명단에서 분리 학생을 지정하면 반드시 다른 반에 배정합니다. (현재 지정 없음)'}
                control={<Toggle checked={S.avoid} onChange={(v) => update({ avoid: v })} label={S.avoid ? '필수' : '꺼짐'} />}
              />
              <RuleRow
                icon="link"
                title="같은 반 배정 학생 함께"
                desc={info.togetherPairs ? `지정된 ${info.togetherPairs}쌍은 반드시 같은 반에 배정합니다.` : '명단에서 ‘같은 반 배정’ 학생을 지정하면 반드시 같은 반에 배정합니다. (현재 지정 없음)'}
                control={<Toggle checked={S.together} onChange={(v) => update({ together: v })} label={S.together ? '필수' : '꺼짐'} />}
              />
              <RuleRow
                icon="twins"
                title={`쌍둥이 배정${info.twinGroups ? ` (${info.twinGroups}쌍)` : ''}`}
                desc={
                  <>
                    {!info.twinGroups
                      ? '명단에서 쌍둥이를 지정하면 여기서 정한 대로 배정합니다. (현재 지정 없음)'
                      : S.twinMode === 'apart'
                        ? '쌍둥이 형제를 서로 다른 반에 배정합니다.'
                        : S.twinMode === 'together'
                          ? '쌍둥이 형제를 같은 반에 배정합니다.'
                          : '쌍둥이 여부와 관계없이 배정합니다. (표시만 함)'}
                    <br />
                    <span className="muted">일부 쌍둥이만 다르게 하려면 명단에서 그 학생을 ‘같은 반 배정’이나 ‘분리’로 따로 지정하세요. 따로 지정한 것이 우선합니다.</span>
                  </>
                }
                control={
                  <Segmented<TwinMode>
                    size="sm"
                    value={S.twinMode}
                    onChange={(v) => update({ twinMode: v })}
                    options={[
                      { value: 'apart', label: '다른 반으로' },
                      { value: 'together', label: '같은 반으로' },
                      { value: 'free', label: '상관없음' },
                    ]}
                  />
                }
              />
              <RuleRow
                icon="idcard"
                title={`동명이인 다른 반으로${info.sameStudents ? ` (${info.sameStudents}명)` : ''}`}
                desc={
                  info.same.length ? (
                    <>
                      이름이 같은 학생을 서로 다른 반에 배정합니다.{' '}
                      <span className="muted">
                        {info.same.slice(0, 4).map((g) => `${g[0].name} ${g.length}명`).join(' · ')}
                        {info.same.length > 4 ? ` 외 ${info.same.length - 4}개 이름` : ''}
                      </span>
                    </>
                  ) : (
                    '이름이 같은 학생이 있으면 서로 다른 반에 배정합니다. (지금 명단에는 없음)'
                  )
                }
                control={<Toggle checked={S.sameNameApart} onChange={(v) => update({ sameNameApart: v })} label={S.sameNameApart ? '켜짐' : '꺼짐'} />}
              />
              <RuleRow
                icon="lock"
                title="잠근 학생 자리 유지"
                desc={info.locks ? `결과 화면에서 잠근 ${info.locks}명은 다시 배정해도 지금 반에 그대로 둡니다.` : '결과 화면에서 학생을 잠그면, 다시 배정해도 그 반에 그대로 둡니다.'}
                control={<Toggle checked={S.keepLocks} onChange={(v) => update({ keepLocks: v })} label={S.keepLocks ? '켜짐' : '꺼짐'} />}
              />
              <RuleRow
                icon="arrowRight"
                title={`전학예정 학생 처리 (${info.transfer}명)`}
                desc={
                  S.transferMode === 'spread'
                    ? '배정은 하되 인원·균형 계산에서는 빼고, 반마다 고르게 나눕니다. 전학 후에도 반 인원이 고르게 남습니다.'
                    : S.transferMode === 'exclude'
                      ? '반 배정에서 아예 제외합니다. 이전 반 명단에는 ‘전학’으로 표시됩니다.'
                      : '다른 학생과 똑같이 취급합니다.'
                }
                control={
                  <Segmented<TransferMode>
                    size="sm"
                    value={S.transferMode}
                    onChange={(v) => update({ transferMode: v })}
                    options={[
                      { value: 'spread', label: '인원 제외·분산' },
                      { value: 'exclude', label: '배정 제외' },
                      { value: 'normal', label: '일반 학생과 같이' },
                    ]}
                  />
                }
              />
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <span className="num-badge">4</span>
              <div>
                <h3>조정 강도</h3>
                <p className="muted">꼼꼼할수록 균형이 더 좋아지지만 몇 초 더 걸릴 수 있어요. ‘조정 안 함’은 기본 배정 결과만 사용합니다.</p>
              </div>
            </div>
            <Segmented<Strength>
              value={S.strength}
              onChange={(v) => update({ strength: v })}
              options={[
                { value: 'none', label: '조정 안 함' },
                { value: 'fast', label: '빠르게' },
                { value: 'normal', label: '보통 (추천)' },
                { value: 'thorough', label: '꼼꼼하게' },
              ]}
            />
          </section>
        </div>

        <aside className="settings-side">
          <div className="card run-card">
            <h3>배정 미리보기</h3>
            <dl className="preview-dl">
              <dt>배정 학생</dt>
              <dd>{info.pool}명 → {meta.newClassCount}개 반</dd>
              <dt>반당 인원</dt>
              <dd>{info.perClass}명{S.transferMode === 'spread' && info.transfer ? <span className="muted"> (+전학예정)</span> : null}</dd>
              <dt>남 / 여</dt>
              <dd>{info.male}명 / {info.female}명</dd>
              <dt>분리 조건</dt>
              <dd>{S.avoid ? `${info.pairs}쌍` : '적용 안 함'}</dd>
              {info.togetherPairs > 0 && (
                <>
                  <dt>같은 반 배정</dt>
                  <dd>{S.together ? `${info.togetherPairs}쌍` : '적용 안 함'}</dd>
                </>
              )}
              {info.twinGroups > 0 && (
                <>
                  <dt>쌍둥이</dt>
                  <dd>{info.twinGroups}쌍 · {S.twinMode === 'apart' ? '다른 반' : S.twinMode === 'together' ? '같은 반' : '상관없음'}</dd>
                </>
              )}
              {info.sameStudents > 0 && (
                <>
                  <dt>동명이인</dt>
                  <dd>{info.sameStudents}명 · {S.sameNameApart ? '다른 반' : '상관없음'}</dd>
                </>
              )}
              <dt>잠근 학생</dt>
              <dd>{S.keepLocks ? `${info.locks}명` : '적용 안 함'}</dd>
            </dl>
            <Button variant="primary" size="lg" icon="play" className="block" busy={busy} disabled={!students.length} onClick={() => run(false)}>
              {project.assignment ? '다시 배정하기' : '반 배정 실행'}
            </Button>
            {!students.length && <p className="muted small center">먼저 1단계에서 명단을 입력하세요.</p>}
          </div>

          {ov && project.lastRun && (
            <div className="card result-card">
              <div className="result-head">
                <span className={`result-icon ${ov.violations.length ? 'warn' : 'ok'}`}>
                  <Icon name={ov.violations.length ? 'alert' : 'check'} size={18} strokeWidth={2.5} />
                </span>
                <div>
                  <strong>배정 결과</strong>
                  <div className="muted small">{formatDateTime(project.lastRun.at)} · 결과 번호 #{project.lastRun.seed}</div>
                </div>
              </div>
              <BalanceSummary p={project} ov={ov} />
              <div className="result-actions">
                <Button icon="shuffle" busy={busy} onClick={() => run(true)} title="같은 설정으로 다른 조합을 만들어 봅니다">다른 결과 보기</Button>
                <Button variant="primary" icon="arrowRight" onClick={() => setPage('result')}>결과 확인·편집</Button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function MethodCard({ value, cur, onPick, title, desc, seq, badge }: { value: BaseMethod; cur: BaseMethod; onPick: (v: BaseMethod) => void; title: string; desc: string; seq: number[]; badge?: string }) {
  const on = value === cur;
  return (
    <button className={`method-card ${on ? 'on' : ''}`} onClick={() => onPick(value)}>
      <span className="radio" />
      <div className="method-text">
        <strong>
          {title} {badge && <span className="badge-rec">{badge}</span>}
        </strong>
        <span className="muted small">{desc}</span>
      </div>
      <div className="method-seq">
        {seq.map((n, i) => (
          <span key={i} className={`seq-dot s${n}`}>{n}</span>
        ))}
      </div>
    </button>
  );
}

function RuleRow({ icon, title, desc, control }: { icon: string; title: string; desc: ReactNode; control: ReactNode }) {
  return (
    <div className="rule-row">
      <span className="rule-icon">
        <Icon name={icon} size={17} />
      </span>
      <div className="rule-text">
        <strong>{title}</strong>
        <div className="muted small">{desc}</div>
      </div>
      <div className="rule-control">{control}</div>
    </div>
  );
}
