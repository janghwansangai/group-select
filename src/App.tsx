import { useEffect, useMemo } from 'react';
import { useStore, useToasts, type Page } from './store';
import { useApp, boot, lockNow } from './appState';
import { scheduleSave, saveNow, snapshot, useSave } from './persist';
import { loadMeta } from './lib/storage';
import { computeOverview } from './lib/stats';
import { DialogHost, Icon, Button } from './components/ui';
import { LockScreen } from './components/LockScreen';
import { RosterPage } from './pages/RosterPage';
import { SettingsPage } from './pages/SettingsPage';
import { ResultPage } from './pages/ResultPage';
import { BoardPage } from './pages/BoardPage';
import { OutputPage } from './pages/OutputPage';
import { StoragePage } from './pages/StoragePage';
import { resetEverything } from './appState';
import { HelpDialog, HelpMenu, UpdateBanner } from './components/HelpCenter';
import { setBugScreen } from './lib/bugReport';

export default function App() {
  const phase = useApp((s) => s.phase);
  const error = useApp((s) => s.error);

  useEffect(() => {
    boot();
  }, []);

  // 오류 신고에 함께 갈 '화면 이름' (잠금 화면일 때)
  useEffect(() => {
    if (phase === 'locked') setBugScreen('잠금 화면');
  }, [phase]);

  if (phase === 'boot') return <div className="splash"><span className="spinner" /></div>;
  if (phase === 'locked')
    return (
      <>
        <LockScreen />
        <DialogHost />
        <Toasts />
      </>
    );
  if (phase === 'error')
    return (
      <div className="lock-screen">
        <div className="lock-card">
          <h1>저장된 데이터를 열 수 없습니다</h1>
          <p className="muted">{error}</p>
          <Button variant="danger" onClick={() => resetEverything()}>초기화하고 새로 시작</Button>
        </div>
      </div>
    );
  return <Main />;
}

const STEPS: { page: Page; label: string; icon: string }[] = [
  { page: 'roster', label: '명단 입력', icon: 'users' },
  { page: 'settings', label: '배정 설정', icon: 'sliders' },
  { page: 'result', label: '결과·편집', icon: 'split' },
  { page: 'board', label: '편집 보드', icon: 'columns' },
  { page: 'output', label: '출력', icon: 'printer' },
  { page: 'storage', label: '저장·보안', icon: 'shield' },
];

function Main() {
  const page = useStore((s) => s.page);
  const setPage = useStore((s) => s.setPage);
  const project = useStore((s) => s.project);
  const save = useSave();
  const meta = project.meta;
  const lockOn = useApp((s) => s.lockEnabled);

  // 자동 저장
  useEffect(() => useStore.subscribe((s, prev) => s.project !== prev.project && scheduleSave()), []);

  // 화면을 바꾸면 맨 위부터 보여 주고, 오류 신고에 함께 갈 화면 이름을 알려 줌 (개인정보는 넣지 않음)
  useEffect(() => {
    window.scrollTo(0, 0);
    setBugScreen(STEPS.find((s) => s.page === page)?.label ?? page);
  }, [page]);

  // 주기적 자동 백업 + 자리 비움 잠금
  useEffect(() => {
    let lastBackup = Date.now();
    let lastActivity = Date.now();
    const act = () => (lastActivity = Date.now());
    const evs = ['mousemove', 'keydown', 'mousedown', 'wheel', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, act, { passive: true }));
    const iv = setInterval(() => {
      const m = loadMeta();
      const p = useStore.getState().project;
      if (m.backup.enabled && p.updatedAt > lastBackup && Date.now() - lastBackup >= m.backup.intervalMin * 60000) {
        lastBackup = Date.now();
        snapshot('자동 백업');
      }
      if (m.lock && m.autoLockMin > 0 && Date.now() - lastActivity >= m.autoLockMin * 60000) {
        lockNow();
      }
    }, 15000);
    const flush = () => {
      saveNow();
    };
    // 설치판에서 창을 닫기 직전에 마지막 저장을 기다릴 수 있게 함
    (window as unknown as { __flushSave?: () => Promise<void> }).__flushSave = saveNow;
    window.addEventListener('beforeunload', flush);
    return () => {
      clearInterval(iv);
      evs.forEach((e) => window.removeEventListener(e, act));
      window.removeEventListener('beforeunload', flush);
    };
  }, []);

  // 되돌리기 단축키
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // composedPath: 오류 신고 창(섀도 DOM) 안의 입력칸도 알아봄
      const t = (e.composedPath()[0] || e.target) as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      const pg = useStore.getState().page;
      if (pg !== 'result' && pg !== 'board') return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        useStore.getState().undo();
      } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        e.preventDefault();
        useStore.getState().redo();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const ov = useMemo(() => (project.assignment ? computeOverview(project) : null), [project]);
  // 단계 상태: 번호 동그라미는 늘 같은 모양, 상태는 아래 글자(초록=끝남, 빨강=확인 필요)로만 보여 줌
  type StepState = 'done' | 'warn' | 'idle' | 'off';
  const status = (p: Page): { text: string; state: StepState; tip: string } => {
    const n = project.students.length;
    const has = !!project.assignment;
    switch (p) {
      case 'roster':
        return n
          ? { text: `${n}명 입력됨`, state: 'done', tip: `학생 ${n}명이 입력되어 있어요` }
          : { text: '명단 넣기', state: 'idle', tip: '먼저 학생 명단을 넣어 주세요' };
      case 'settings':
        if (has) return { text: '배정 완료', state: 'done', tip: '반 배정을 실행했어요. 설정을 바꿔 다시 실행할 수도 있어요' };
        return n
          ? { text: '실행 전', state: 'idle', tip: '설정을 확인하고 ‘반 배정 실행’을 누르세요' }
          : { text: '명단 먼저', state: 'off', tip: '1단계에서 명단을 먼저 넣어 주세요' };
      case 'result':
        if (!ov) return { text: '배정 후 사용', state: 'off', tip: '2단계에서 반 배정을 실행하면 사용할 수 있어요' };
        return ov.violations.length
          ? { text: `조건 위반 ${ov.violations.length}건`, state: 'warn', tip: '분리·쌍둥이·동명이인·같은 반 배정 조건을 지키지 못한 학생이 있어요' }
          : { text: '확인·수정', state: 'idle', tip: '배정 결과를 확인하고 학생을 맞바꿀 수 있어요' };
      case 'board':
        return has
          ? { text: '끌어다 놓기', state: 'idle', tip: '모든 반을 한 화면에 놓고 끌어다 바꿔요' }
          : { text: '배정 후 사용', state: 'off', tip: '2단계에서 반 배정을 실행하면 사용할 수 있어요' };
      case 'output':
        return has
          ? { text: '인쇄·PDF·엑셀', state: 'idle', tip: '명단을 인쇄하거나 PDF·엑셀로 저장해요' }
          : { text: '배정 후 사용', state: 'off', tip: '2단계에서 반 배정을 실행하면 사용할 수 있어요' };
      case 'storage':
        return { text: lockOn ? '잠금 켜짐' : '자동 저장 중', state: 'idle', tip: '작업 파일 저장·백업·비밀번호' };
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo"><Icon name="columns" size={18} strokeWidth={2.2} /></span>
          <div>
            <div className="brand-name">반편성 도우미</div>
            <div className="brand-sub">
              {meta.schoolName ? `${meta.schoolName} · ` : ''}
              {meta.year}학년도 · {meta.fromGrade}학년 {meta.oldClassCount}개 반 → {meta.toGrade}학년 {meta.newClassCount}개 반
            </div>
          </div>
        </div>
        <nav className="stepper">
          {STEPS.map((s, i) => {
            const st = status(s.page);
            return (
              <button
                key={s.page}
                className={`step ${page === s.page ? 'on' : ''} ${st.state}`}
                onClick={() => setPage(s.page)}
                title={st.tip}
                aria-current={page === s.page ? 'step' : undefined}
              >
                <span className="step-num">{i + 1}</span>
                <span className="step-text">
                  <span className="step-label">{s.label}</span>
                  {st.text && <span className="step-sub">{st.text}</span>}
                </span>
              </button>
            );
          })}
        </nav>
        <div className="top-right">
          <span className={`save-status ${save.error ? 'err' : ''}`} title={save.error || '이 컴퓨터에 자동 저장됩니다'}>
            {save.saving ? <span className="spinner sm" /> : save.error ? <Icon name="alert" size={14} /> : <Icon name="check" size={14} strokeWidth={2.6} />}
            {save.error ? '저장 실패' : save.savedAt ? `자동 저장 ${new Date(save.savedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}` : '자동 저장'}
          </span>
          {lockOn && (
            <button className="icon-btn" title="지금 잠그기" onClick={() => lockNow()}>
              <Icon name="lock" size={17} />
            </button>
          )}
          <HelpMenu />
        </div>
      </header>
      <UpdateBanner />
      <main className="content">
        {page === 'roster' && <RosterPage />}
        {page === 'settings' && <SettingsPage />}
        {page === 'result' && <ResultPage />}
        {page === 'board' && <BoardPage />}
        {page === 'output' && <OutputPage />}
        {page === 'storage' && <StoragePage />}
      </main>
      <HelpDialog />
      <DialogHost />
      <Toasts />
    </div>
  );
}

function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <Icon name={t.kind === 'ok' ? 'check' : t.kind === 'warn' || t.kind === 'error' ? 'alert' : 'info'} size={16} strokeWidth={2.4} />
          <span>{t.text}</span>
          {t.action && (
            <button
              className="toast-action"
              onClick={() => {
                t.action!.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
