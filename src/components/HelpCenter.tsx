import { useEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { APP_NAME, APP_VERSION, AUTHOR, RELEASES_URL, TOOLS_LABEL, TOOLS_URL } from '../config';
import { bugReportPageUrl, openBugReport } from '../lib/bugReport';
import { checkForUpdate, dismissUpdate, installDesktopUpdate, updateEnabled, useUpdate } from '../lib/update';
import { toast, useToasts } from '../store';
import { Button, Icon, Modal } from './ui';

// ── 도움말 열기/닫기 상태 ────────────────────────────────────
type SectionId = 'start' | 'roster' | 'settings' | 'result' | 'board' | 'output' | 'storage' | 'faq' | 'about';
const useHelp = create<{ open: boolean; section: SectionId }>(() => ({ open: false, section: 'start' }));
export const openHelp = (section: SectionId = 'start') => useHelp.setState({ open: true, section });

// 오류 신고 창은 누를 때 처음 불러옴 (그 전에는 바깥 스크립트를 실행하지 않음)
let reporting = false;
async function reportBug() {
  if (reporting) return;
  reporting = true;
  let waitId = 0;
  const slow = setTimeout(() => (waitId = toast('오류 신고 창을 불러오는 중이에요…', 'info')), 400);
  try {
    const r = await openBugReport();
    if (r === 'offline') toast('인터넷에 연결되어 있지 않아 오류 신고 창을 열 수 없어요.', 'warn');
    else if (r === 'failed')
      toast('오류 신고 창을 불러오지 못했어요. 신고 페이지에서 보내 주세요.', 'warn', {
        label: '신고 페이지 열기',
        run: () => window.open(bugReportPageUrl(), '_blank', 'noopener'),
      });
  } finally {
    clearTimeout(slow);
    if (waitId) useToasts.getState().dismiss(waitId);
    reporting = false;
  }
}

async function manualUpdateCheck() {
  const r = await checkForUpdate(true);
  if (r === 'new') toast('새 버전이 있어요. 화면 위쪽 안내를 확인하세요.', 'ok');
  else if (r === 'downloading') toast('새 버전을 내려받고 있어요. 준비되면 위쪽에 안내가 나타나요.', 'info');
  else if (r === 'latest') toast(`지금 최신 버전(${APP_VERSION})을 쓰고 있어요.`, 'ok');
  else if (r === 'offline') toast('인터넷에 연결되어 있지 않아 확인할 수 없어요.', 'warn');
  else if (r === 'error') toast('새 버전 정보를 가져오지 못했어요. 잠시 후 다시 시도하세요.', 'warn');
}

// ── 위쪽 오른쪽 '도움말' 메뉴 ─────────────────────────────────
export function HelpMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const hasUpdate = useUpdate((s) => !!s.info || s.desktop?.state === 'ready');

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <div className="menu-wrap" ref={ref}>
      <button className={`help-btn ${open ? 'open' : ''}`} onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        <Icon name="help" size={17} />
        <span>도움말</span>
        {hasUpdate && <span className="dot-badge" title="새 버전이 있어요" />}
      </button>
      {open && (
        <div className="menu" role="menu">
          <button className="menu-item" role="menuitem" onClick={run(() => openHelp('start'))}>
            <Icon name="book" size={17} />
            <span>
              <b>사용 방법</b>
              <small>단계별 안내 · 자주 묻는 질문</small>
            </span>
          </button>
          <button className="menu-item" role="menuitem" onClick={run(reportBug)}>
            <Icon name="bug" size={17} />
            <span>
              <b>오류 신고</b>
              <small>오류나 개선할 점을 알려 주세요</small>
            </span>
          </button>
          {updateEnabled && (
            <button className="menu-item" role="menuitem" onClick={run(manualUpdateCheck)}>
              <Icon name="refresh" size={17} />
              <span>
                <b>업데이트 확인</b>
                <small>{hasUpdate ? '새 버전이 있어요' : `지금 버전 ${APP_VERSION}`}</small>
              </span>
            </button>
          )}
          <a className="menu-item" role="menuitem" href={TOOLS_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <Icon name="gift" size={17} />
            <span>
              <b>다른 유틸리티 받기</b>
              <small>{TOOLS_LABEL}</small>
            </span>
          </a>
          <div className="menu-foot">
            <span>버전 {APP_VERSION}</span>
            <button className="link-btn" onClick={run(() => openHelp('about'))}>
              만든 이 · {AUTHOR}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── 새 버전 안내 띠 ────────────────────────────────────────────
export function UpdateBanner() {
  const info = useUpdate((s) => s.info);
  const dismissed = useUpdate((s) => s.dismissed);
  const edition = useUpdate((s) => s.edition);
  const desktop = useUpdate((s) => s.desktop);

  useEffect(() => {
    // 켠 뒤 잠시 기다렸다가 하루 한 번만 조용히 확인
    const t = setTimeout(() => void checkForUpdate(false), 4000);
    return () => clearTimeout(t);
  }, []);

  // 윈도우 설치판: 새 버전을 다 받아 두었을 때
  if (desktop?.state === 'ready' && desktop.version && dismissed !== desktop.version) {
    const v = desktop.version;
    return (
      <div className="update-bar" role="status">
        <Icon name="sparkles" size={17} />
        <span>
          <b>새 버전 {v}</b> 설치 준비가 끝났어요. 지금 다시 시작하거나, 프로그램을 끌 때 자동으로 설치됩니다. 작업 내용은 그대로 남아요.
        </span>
        <button className="btn btn-primary btn-sm" onClick={installDesktopUpdate}>
          <Icon name="refresh" size={15} />
          다시 시작해 설치
        </button>
        <button className="icon-btn" title="나중에 (끌 때 설치)" aria-label="나중에" onClick={() => dismissUpdate(v)}>
          <Icon name="x" size={16} />
        </button>
      </div>
    );
  }

  if (!info || dismissed === info.version) return null;
  const how =
    edition === 'mac'
      ? '새 버전을 받아 응용 프로그램 폴더에 덮어 설치하면 작업 내용은 그대로 이어집니다.'
      : edition === 'html'
        ? '새 파일을 받아 열면 이 컴퓨터에 저장된 작업은 그대로 이어집니다.'
        : '새 버전을 받아 설치하면 작업 내용은 그대로 이어집니다.';
  return (
    <div className="update-bar" role="status">
      <Icon name="sparkles" size={17} />
      <span>
        <b>새 버전 {info.version}</b>이 나왔어요. {how}
      </span>
      <a className="btn btn-primary btn-sm" href={info.fileUrl || info.pageUrl} target="_blank" rel="noopener noreferrer">
        <Icon name="download" size={15} />새 버전 받기
      </a>
      <a className="link-btn" href={info.pageUrl} target="_blank" rel="noopener noreferrer">
        바뀐 점
      </a>
      <button className="icon-btn" title="나중에" aria-label="나중에" onClick={() => dismissUpdate(info.version)}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}

// ── 도움말 창 ──────────────────────────────────────────────────
const SECTIONS: { id: SectionId; label: string; icon: string }[] = [
  { id: 'start', label: '처음 시작하기', icon: 'sparkles' },
  { id: 'roster', label: '1. 명단 입력', icon: 'users' },
  { id: 'settings', label: '2. 배정 설정', icon: 'sliders' },
  { id: 'result', label: '3. 결과·편집', icon: 'split' },
  { id: 'board', label: '4. 편집 보드', icon: 'columns' },
  { id: 'output', label: '5. 출력', icon: 'printer' },
  { id: 'storage', label: '6. 저장·보안', icon: 'shield' },
  { id: 'faq', label: '자주 묻는 질문', icon: 'help' },
  { id: 'about', label: '프로그램 정보', icon: 'info' },
];

export function HelpDialog() {
  const { open, section } = useHelp();
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bodyRef.current?.scrollTo(0, 0);
  }, [section]);
  if (!open) return null;
  const close = () => useHelp.setState({ open: false });
  const go = (id: SectionId) => useHelp.setState({ section: id });
  const idx = SECTIONS.findIndex((s) => s.id === section);
  const prev = SECTIONS[idx - 1];
  const next = SECTIONS[idx + 1];

  return (
    <Modal title="도움말" subtitle={`${APP_NAME} 사용 방법`} onClose={close} width={940}>
      <div className="help-layout">
        <nav className="help-nav">
          {SECTIONS.map((s) => (
            <button key={s.id} className={`help-nav-item ${s.id === section ? 'on' : ''}`} onClick={() => go(s.id)}>
              <Icon name={s.icon} size={16} />
              {s.label}
            </button>
          ))}
        </nav>
        <div className="help-body" ref={bodyRef}>
          <HelpSection id={section} go={go} />
          <div className="help-pager">
            {prev ? (
              <button className="help-page-btn" onClick={() => go(prev.id)}>
                <small>이전</small>
                {prev.label}
              </button>
            ) : (
              <span />
            )}
            {next && (
              <button className="help-page-btn next" onClick={() => go(next.id)}>
                <small>다음</small>
                {next.label}
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

const Tip = ({ children, warn }: { children: ReactNode; warn?: boolean }) => (
  <div className={`callout ${warn ? 'warn' : ''}`}>
    <Icon name={warn ? 'alert' : 'info'} size={17} />
    <div>{children}</div>
  </div>
);
const K = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;

function HelpSection({ id, go }: { id: SectionId; go: (id: SectionId) => void }) {
  switch (id) {
    case 'start':
      return (
        <article className="help-article">
          <h3>처음 시작하기</h3>
          <p className="lead">
            지금 학년 명단을 넣으면 <b>성별 · 학습부진 · 지도요구 · 같은 반 불가</b> 조건을 고르게 맞춰 다음 학년 반을 자동으로 나누고, 손으로 다듬어 인쇄까지 할 수 있어요.
          </p>
          <h4>이렇게 진행해요</h4>
          <div className="help-flow">
            {SECTIONS.slice(1, 7).map((s, i) => (
              <button key={s.id} className="help-flow-step" onClick={() => go(s.id)}>
                <span className="help-flow-num">{i + 1}</span>
                <b>{s.label.replace(/^\d\.\s*/, '')}</b>
                <small>
                  {['엑셀·붙여넣기로 명단 넣기', '균형 기준 고르고 실행', '학생 맞바꾸기·이동', '모든 반을 끌어다 놓기', '인쇄·PDF·엑셀', '파일 저장·백업·비밀번호'][i]}
                </small>
              </button>
            ))}
          </div>
          <Tip>
            처음이라면 <b>1단계의 ‘예시 데이터로 체험하기’</b>로 가상의 15개 반을 넣고 전체 흐름을 먼저 둘러보세요. 다 본 뒤 실제 명단을 불러오면 예시는 바뀝니다.
          </Tip>
          <h4>위쪽 단계 표시 읽는 법</h4>
          <ul className="help-legend">
            <li>
              <span className="lg-num on">2</span> 파란 동그라미 — 지금 보고 있는 화면
            </li>
            <li>
              <span className="lg-num">1</span>
              <span className="lg-sub done">330명 입력됨</span> 초록 글자 — 끝난 단계
            </li>
            <li>
              <span className="lg-num warn">3</span>
              <span className="lg-sub warn">조건 위반 1건</span> 빨간 점 — 확인이 필요해요
            </li>
            <li>
              <span className="lg-num off">4</span> 흐린 단계 — 반 배정을 실행하면 쓸 수 있어요
            </li>
          </ul>
          <p className="muted">단계는 순서대로 하지 않아도 됩니다. 위쪽 단계를 눌러 언제든 오갈 수 있어요. 작업 내용은 자동으로 저장됩니다.</p>
        </article>
      );

    case 'roster':
      return (
        <article className="help-article">
          <h3>1. 명단 입력</h3>
          <p className="lead">위쪽에서 학교 이름, 학년도, 지금 학년의 반 수와 진학할 반 수를 먼저 정하세요.</p>
          <h4>명단을 넣는 세 가지 방법</h4>
          <ol>
            <li>
              <b>엑셀 불러오기</b> — .xlsx · .xls · .csv 파일을 올려요. 반별로 시트를 나눈 파일도 됩니다(시트 이름: 1반, 2반 …).
            </li>
            <li>
              <b>엑셀에서 복사·붙여넣기</b> — 엑셀이나 나이스 표를 복사해 그대로 붙여넣어요. 머리글(반, 번호, 이름 …)까지 함께 복사하면 가장 정확하고, 한 반씩 넣어도 됩니다.
            </li>
            <li>
              <b>학생 추가</b> — 표에서 한 명씩 직접 입력해요.
            </li>
          </ol>
          <p>열 이름은 자동으로 알아보고, 불러오기 창에서 각 열이 어떤 정보인지 확인·변경할 수 있어요. <b>입력 양식</b> 버튼으로 빈 양식을 받을 수 있습니다.</p>
          <h4>입력 항목</h4>
          <table className="help-table">
            <tbody>
              <tr><th>반 · 번호 · 이름</th><td>필수. 반별 시트로 나눴다면 ‘반’ 열은 없어도 됩니다.</td></tr>
              <tr><th>성별</th><td>남/여 (M/F, 1/2도 알아봅니다)</td></tr>
              <tr><th>전학예정 · 학습부진</th><td>해당하면 <code>O</code> 표시</td></tr>
              <tr><th>지도요구</th><td>0~100점. 비우면 0, 높을수록 지도가 어려운 학생</td></tr>
              <tr><th>분리학생</th><td>같은 반이 되면 안 되는 학생. <code>3-12</code> 또는 <code>3-12 김철수</code>처럼 적고, 여러 명은 쉼표로 구분</td></tr>
              <tr><th>쌍둥이</th><td>쌍둥이 형제의 <code>반-번호 이름</code>. 형제 모두에게 <code>O</code>만 적어도 성이 같은 학생끼리 자동으로 묶어요.</td></tr>
              <tr><th>같은반배정</th><td>반드시 같은 반에 배정할 학생 (적는 방법은 분리학생과 같음)</td></tr>
              <tr><th>기타</th><td>자유 메모</td></tr>
            </tbody>
          </table>
          <Tip>
            분리·쌍둥이·같은 반 배정 학생은 한쪽에만 적어도 <b>서로 자동으로 연결</b>됩니다. 표의 ‘관계 학생’ 칸을 누르면 <b>같은 반 불가 · 쌍둥이 · 같은 반 배정</b> 탭에서 이름으로 검색해 지정할 수 있어요.
          </Tip>
          <p>
            <b>동명이인</b>은 따로 적지 않아도 이름 옆에 <span className="tag tag-same">동명</span> 표시가 붙고, 쌍둥이는 <span className="tag tag-twin">쌍둥이</span>로 표시돼요.
            표 위의 ‘쌍둥이’ · ‘동명이인’ 버튼으로 해당 학생만 모아 볼 수 있어요.
          </p>
          <p>표 위에 성별 미입력 · 번호 중복 · 관계 학생 미연결 안내가 보이면 <b>모아 보기</b>를 눌러 해당 학생만 골라 고치세요.</p>
        </article>
      );

    case 'settings':
      return (
        <article className="help-article">
          <h3>2. 배정 설정</h3>
          <p className="lead">세 단계로 반을 나눕니다. 대부분은 기본값 그대로 <b>반 배정 실행</b>을 눌러도 좋은 결과가 나와요.</p>
          <h4>① 기본 배정 방식</h4>
          <p>학생을 남·여로 나누고 이전 반 1반부터 번호순으로 줄 세운 뒤, 새 반에 한 명씩 돌아가며 넣어요. 그래서 새 반의 <b>인원과 남녀 수 차이는 최대 1명</b>이고 같은 반 친구들은 여러 반으로 흩어집니다.</p>
          <ul>
            <li><b>순환 배정</b> — 1반→2반→…→마지막 반→1반 순서로</li>
            <li><b>S자(지그재그) 배정</b> — 1반→…→마지막 반→…→1반으로 왕복</li>
            <li><b>무작위 균형 배정</b> — 순서를 섞은 뒤 고르게</li>
          </ul>
          <h4>② 균형 맞추기</h4>
          <p>같은 성별 학생끼리만 맞바꾸며 아래 기준을 고르게 맞춰요. 인원과 남녀 수는 그대로 유지됩니다.</p>
          <ul>
            <li><b>학습부진 학생 균등</b> — 반마다 비슷한 수로</li>
            <li><b>지도요구 수치 균등</b> — 반별 지도요구 합계를 비슷하게</li>
            <li><b>지도가 어려운 학생 분산</b> — 기준 점수 이상인 학생을 고르게</li>
            <li><b>이전 반 고르게 섞기</b> — 한 반 출신이 한 새 반에 몰리지 않게</li>
          </ul>
          <p>각 기준은 끄기 · 낮음 · 보통 · 높음으로 정해요. 기준끼리 부딪히면 <b>높음</b>을 먼저 지킵니다.</p>
          <h4>③ 꼭 지킬 조건</h4>
          <ul>
            <li><b>같은 반 불가 학생 분리</b> — 균형보다 먼저 지킵니다.</li>
            <li><b>같은 반 배정 학생 함께</b> — 지정한 학생은 반드시 같은 반에 넣어요.</li>
            <li><b>쌍둥이 배정</b> — 쌍둥이를 <b>다른 반으로 · 같은 반으로 · 상관없음</b> 중에서 골라요. 일부 쌍둥이만 다르게 하려면 명단에서 그 학생을 ‘같은 반 배정’이나 ‘같은 반 불가’로 따로 지정하세요. 따로 지정한 것이 우선합니다.</li>
            <li><b>동명이인 다른 반으로</b> — 이름이 같은 학생을 서로 다른 반에 넣어요.</li>
            <li><b>잠근 학생 자리 유지</b> — 결과 화면에서 잠근 학생은 다시 배정해도 그 반에 남아요.</li>
            <li><b>전학예정</b> — 인원 제외·분산 / 일반 학생과 같이 / 배정 제외 중에서 고릅니다.</li>
          </ul>
          <h4>실행과 비교</h4>
          <p><b>조정 강도</b>가 꼼꼼할수록 균형이 좋아지지만 몇 초 더 걸려요. 실행 후 배정 결과 요약을 확인하고, 마음에 들지 않으면 <b>다른 결과 보기</b>로 같은 설정의 다른 조합을 만들어 보세요.</p>
          <Tip warn>배정을 다시 실행하면 손으로 고친 내용이 새 결과로 바뀝니다. 실행 직전 상태는 자동 백업되니 ‘저장·보안 → 자동 백업’에서 되돌릴 수 있어요.</Tip>
        </article>
      );

    case 'result':
      return (
        <article className="help-article">
          <h3>3. 결과·편집</h3>
          <p className="lead">왼쪽은 <b>이전 반 명단</b>(각 학생이 어느 반으로 가는지), 오른쪽은 <b>진학 반 명단</b>입니다. 진학 반 명단의 색과 숫자는 학생의 이전 반이에요.</p>
          <h4>학생 바꾸기</h4>
          <ol>
            <li>학생을 누르면 아래에 <b>맞바꾸기 · 반 이동 · 잠그기</b> 버튼이 나와요.</li>
            <li><b>맞바꾸기</b>를 누른 뒤 바꿀 학생을 누르면 두 학생의 반이 서로 바뀝니다. 성별이 다르거나 분리 조건에 걸리면 미리 표시돼요.</li>
            <li><b>반 이동</b>은 상대 없이 한 학생만 다른 반으로 보냅니다(인원 차이가 생길 수 있어요).</li>
            <li><b>잠그기</b>한 학생은 배정을 다시 실행해도 그 반에 남아요.</li>
          </ol>
          <p>위쪽에서 전체 · 남 · 여로 나눠 볼 수 있고, 반별 요약표에서 인원·남녀·학습부진·지도요구를 한눈에 비교할 수 있어요.</p>
          <h4>단축키</h4>
          <table className="help-table">
            <tbody>
              <tr><th><K>Ctrl</K> + <K>Z</K></th><td>되돌리기 (맥은 <K>⌘</K> + <K>Z</K>)</td></tr>
              <tr><th><K>Ctrl</K> + <K>Y</K></th><td>다시 실행</td></tr>
              <tr><th><K>Esc</K></th><td>선택 · 맞바꾸기 취소</td></tr>
            </tbody>
          </table>
        </article>
      );

    case 'board':
      return (
        <article className="help-article">
          <h3>4. 편집 보드</h3>
          <p className="lead">모든 반을 한 화면에 펼쳐 놓고 <b>학생 카드를 끌어다 놓아</b> 바꾸는 화면이에요.</p>
          <ul>
            <li>카드를 <b>다른 학생 위에</b> 놓으면 두 학생이 서로 교체됩니다.</li>
            <li>카드를 <b>반의 빈 곳에</b> 놓으면 그 반으로 이동합니다.</li>
          </ul>
          <h4>카드 읽는 법</h4>
          <ul>
            <li>왼쪽 색과 숫자 — 이전 반</li>
            <li>이름 색 — 파랑은 남학생, 분홍은 여학생</li>
            <li>작은 점 — 학습부진 · 지도요구 · 분리학생 · 같은 반 배정 · 전학예정 등 (화면 아래 범례 참고)</li>
            <li><span className="bmark twin">쌍</span> 쌍둥이 · <span className="bmark same">동</span> 동명이인</li>
            <li>카드를 끌면 다른 반이어야 할 학생이 있는 반은 빨간색, 같은 반이어야 할 학생이 있는 반은 초록색으로 보여요.</li>
            <li>카드에 마우스를 올리면 자세한 내용이 보여요.</li>
          </ul>
          <p><b>카드 표시</b>(간단히/자세히)와 정렬(번호순·성별순·이전 반순)을 바꿀 수 있고, <b>이전 반 강조</b>나 <b>학생 강조</b>로 특정 학생이 어디 있는지 쉽게 찾을 수 있어요. 반 위쪽 요약에서 다른 반과 차이가 큰 값은 색으로 표시됩니다.</p>
          <Tip>되돌리기(<K>Ctrl</K> + <K>Z</K>)는 이 화면에서도 됩니다.</Tip>
        </article>
      );

    case 'output':
      return (
        <article className="help-article">
          <h3>5. 출력</h3>
          <ul>
            <li><b>진학 반 명단</b> — 새 반별 명단에 이전 반을 함께 표시</li>
            <li><b>이전 반 명단</b> — 지금 반별 명단에 진학할 반을 함께 표시 (담임 선생님께 나눠 드릴 때)</li>
          </ul>
          <p>배치(한 줄 목록 · 남녀 나란히), 새 번호 매기는 방법(가나다순 · 남→여 · 여→남), 제목, 표시 항목을 고르면 오른쪽 미리보기에 바로 반영돼요.</p>
          <p><b>인쇄</b>, <b>PDF 저장</b>, <b>엑셀 저장</b> 중에서 고르세요. 엑셀에는 요약 시트와 반별 시트가 함께 들어갑니다.</p>
          <Tip warn>학습부진·지도요구 같은 세부사항은 민감한 정보예요. 표시 항목에서 필요한 것만 켜고, 교사용 자료로만 사용하세요.</Tip>
          <Tip>인쇄 창에서 용지는 <b>A4</b>, 배율은 <b>기본(100%)</b>으로 두면 미리보기와 똑같이 나옵니다.</Tip>
        </article>
      );

    case 'storage':
      return (
        <article className="help-article">
          <h3>6. 저장·보안</h3>
          <h4>자동 저장</h4>
          <p>작업 내용은 이 컴퓨터의 브라우저 안에 자동으로 저장돼요(위쪽 오른쪽 ‘자동 저장 시각’). 같은 컴퓨터, 같은 브라우저에서 파일을 다시 열면 이어서 할 수 있습니다.</p>
          <h4>작업 파일 저장 · 열기</h4>
          <p>명단·설정·배정 결과를 파일 하나로 저장해요. 다른 컴퓨터로 옮기거나 보관할 때 사용하세요. 비밀번호가 켜져 있으면 파일도 암호화됩니다.</p>
          <h4>자동 백업</h4>
          <p>정한 간격마다, 그리고 배정·불러오기 같은 큰 작업 직전에 자동으로 백업해요. 목록에서 <b>복원</b>을 누르면 그때로 돌아갑니다. 지원되는 브라우저에서는 컴퓨터 폴더에도 백업 파일을 남길 수 있어요.</p>
          <h4>비밀번호 잠금</h4>
          <p>켜면 프로그램을 열 때 비밀번호를 묻고, 저장되는 명단과 백업을 모두 암호화합니다. 자리를 비우면 자동으로 잠그도록 할 수도 있어요.</p>
          <Tip warn>
            비밀번호를 잊으면 저장된 데이터를 <b>복구할 수 없어요</b>. 또 브라우저에서 ‘쿠키 및 사이트 데이터’를 지우면 자동 저장분도 지워지니, 중요한 단계마다 <b>작업 파일 저장</b>을 해 두세요.
          </Tip>
        </article>
      );

    case 'faq':
      return (
        <article className="help-article">
          <h3>자주 묻는 질문</h3>
          <dl className="help-faq">
            <dt>인터넷이 없어도 쓸 수 있나요?</dt>
            <dd>네. 모든 기능이 인터넷 없이 동작합니다. 오류 신고와 새 버전 확인만 인터넷을 씁니다.</dd>
            <dt>다른 컴퓨터에서 이어서 하려면?</dt>
            <dd>‘저장·보안’에서 <b>작업 파일 저장</b> → USB 등으로 옮김 → 다른 컴퓨터에서 이 프로그램을 열고 <b>작업 파일 열기</b>.</dd>
            <dt>조건 위반이 남아 있어요.</dt>
            <dd>한 학생에게 분리 학생이 너무 많거나, 잠근 학생끼리 조건이 부딪히면 모두 지키기 어려울 수 있어요. 결과 화면 위의 빨간 목록에서 어떤 조건인지(분리·쌍둥이·동명이인·같은 반 배정) 확인하고, 조정 강도를 ‘꼼꼼하게’로 바꾸거나 ‘다른 결과 보기’를 눌러 보세요. 그래도 남으면 직접 맞바꾸세요. 맞바꿀 때 ‘조건 해결’ 표시가 붙은 학생을 고르면 됩니다.</dd>
            <dt>배정을 다시 하면 손으로 고친 것이 사라지나요?</dt>
            <dd>네, 새로 배정합니다. 꼭 유지할 학생은 결과 화면에서 <b>잠그기</b> 하세요. 실행 직전 상태는 자동 백업에서 되돌릴 수 있어요.</dd>
            <dt>이름이 같은 학생(동명이인)이 있어요.</dt>
            <dd>프로그램이 자동으로 찾아 <span className="tag tag-same">동명</span> 표시를 붙이고, ‘배정 설정 → 동명이인 다른 반으로’가 켜져 있으면 서로 다른 반에 넣어요. 분리학생·쌍둥이를 적을 때는 <code>반-번호</code>(예: <code>3-12</code>)로 적어야 정확하게 연결됩니다. 출력할 때 ‘쌍둥이·동명이인’ 항목을 켜면 명단에도 표시돼요.</dd>
            <dt>쌍둥이를 같은 반에 넣고 싶어요.</dt>
            <dd>‘배정 설정 → 쌍둥이 배정’에서 <b>같은 반으로</b>를 고르세요. 어떤 쌍둥이는 같은 반, 어떤 쌍둥이는 다른 반으로 하려면 기본값은 ‘다른 반으로’로 두고, 같은 반을 원하는 쌍둥이만 명단의 ‘관계 학생 → 같은 반 배정’에 지정하면 됩니다.</dd>
            <dt>설치판과 HTML 파일판은 무엇이 다른가요?</dt>
            <dd>기능은 같아요. 설치판(윈도우·맥)은 바탕화면 아이콘으로 열리고 새 버전을 알아서 받아 줍니다. HTML 파일판은 설치 없이 크롬·엣지·웨일에서 바로 열 수 있어요. 둘은 저장 공간이 따로라서, 옮겨 쓰려면 <b>작업 파일 저장 → 열기</b>를 사용하세요.</dd>
            <dt>HTML 파일판은 어떤 브라우저에서 쓰나요?</dt>
            <dd>크롬 · 엣지 · 웨일 최신 버전을 권장합니다.</dd>
          </dl>
        </article>
      );

    case 'about':
      return (
        <article className="help-article">
          <h3>프로그램 정보</h3>
          <div className="about-card">
            <span className="logo">
              <Icon name="columns" size={22} strokeWidth={2.2} />
            </span>
            <div>
              <div className="about-name">{APP_NAME}</div>
              <div className="muted">버전 {APP_VERSION}</div>
            </div>
          </div>
          <table className="help-table">
            <tbody>
              <tr>
                <th>만든 이</th>
                <td><b>{AUTHOR}</b></td>
              </tr>
              <tr>
                <th>내려받기</th>
                <td>
                  윈도우·맥 설치판과 HTML 파일판의 최신 버전
                  <br />
                  <a className="ext-link" href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
                    최신 버전 내려받기 <Icon name="external" size={14} />
                  </a>
                </td>
              </tr>
              <tr>
                <th>유틸리티 다운로드</th>
                <td>
                  선생님을 위한 다른 유틸리티 프로그램을 받을 수 있어요.
                  <br />
                  <a className="ext-link" href={TOOLS_URL} target="_blank" rel="noopener noreferrer">
                    {TOOLS_LABEL} <Icon name="external" size={14} />
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
          <div className="about-actions">
            <Button icon="bug" onClick={reportBug}>오류 신고</Button>
            {updateEnabled && <Button icon="refresh" onClick={manualUpdateCheck}>업데이트 확인</Button>}
          </div>
          <h4>개인정보와 인터넷 사용</h4>
          <p>학생 명단과 배정 결과는 <b>이 컴퓨터 안에만</b> 저장되며 어디로도 보내지 않습니다. 인터넷은 아래 경우에만 씁니다.</p>
          <ul>
            <li><b>오류 신고 창 불러오기</b> — <b>‘오류 신고’를 누를 때만</b> 신고 창을 불러옵니다. 누르기 전에는 바깥 서버에 연결하지 않으며, 이때 학생 정보는 오가지 않아요.</li>
            <li><b>오류 신고 보내기</b> — 신고 창에 직접 적은 내용과, 아래쪽 ‘화면 정보…함께 보내기’를 켠 경우 브라우저 종류·화면 크기·파일 주소·지금 화면 이름·최근 오류 메시지가 전송됩니다. 신고 내용에 학생 이름 등 개인정보는 적지 마세요.</li>
            {updateEnabled && <li><b>새 버전 확인</b> — 최신 버전 번호를 조회하고, 윈도우 설치판은 새 버전을 미리 내려받습니다.</li>}
          </ul>
        </article>
      );
  }
}
