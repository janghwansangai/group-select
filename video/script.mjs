// 영상 대본 — 한 줄 = 한 문장(내레이션 + 자막)
// shot: 화면(capture.mjs 의 장면 이름) · zoom: 확대할 위치 · marks: 강조할 위치 · action: 커서 동작
// say 안의 **글자** 는 자막에서 파란색으로 강조됩니다. speak 가 있으면 소리는 그 글자로 읽습니다.
// 화면 설정(shot·zoom)은 다음 줄로 이어지고, marks 는 그 줄에만 적용됩니다.

export const TITLE = '반편성 도우미 사용 안내';

// ── 유튜브 업로드 정보 (timeline.mjs 가 챕터 시간을 채워 out/…유튜브 업로드 정보.txt 로 저장)
//   유튜브 설명란에는 < > 기호를 쓸 수 없어요.
const SITE = 'https://group-select-guide.pages.dev';
const DL = 'https://github.com/janghwansangai/group-select/releases/latest/download';
export const YOUTUBE = {
  title: '반편성 도우미 사용 방법 | 명단 입력부터 출력까지 6단계 (무료 반편성 프로그램)',
  firstChapter: '프로그램 소개 · 내려받기',
  description: (chapters) => `반편성 도우미 사용 방법을 실제 화면으로 처음부터 끝까지 안내해 드려요.
명단만 넣으면 성별·학습부진·지도요구·분리 학생·쌍둥이까지 고르게 맞춘 새 반을 자동으로 만들어 주는, 선생님을 위한 무료 반편성 프로그램입니다.

▶ 무료 내려받기 (윈도우 · 맥 · 설치 없는 HTML)
${SITE}/#download

▶ 소개 사이트 (기능 · 사용 방법 · 배정 원리 · 자주 묻는 질문)
${SITE}

■ 이런 점이 좋아요
✔ 완전 무료 — 광고도, 회원 가입도 없어요
✔ 학생 정보는 내 컴퓨터에만 — 명단을 어떤 서버로도 보내지 않아요
✔ 엑셀·나이스 표를 그대로 붙여넣기 — 열 이름을 알아서 알아봐요
✔ 성별·학습부진·지도요구·이전 반 쏠림까지 고르게 자동 배정 (수백 명도 1초 안에)
✔ 분리 학생 · 쌍둥이 · 동명이인 · 같은 반 배정 조건을 지켜서 배정
✔ 끌어다 놓는 편집 보드로 손질, 되돌리기 가능
✔ 인쇄 · PDF · 엑셀 출력 / 자동 저장 · 백업 · 비밀번호 암호화

■ 어떤 걸 받으면 되나요?
· 윈도우 10·11 — 설치판 (바탕화면 아이콘, 새 버전 자동 설치)
  ${DL}/GroupSelect-Setup.exe
· 맥 (인텔·애플 실리콘, macOS 12 이상) — 설치판
  ${DL}/GroupSelect-mac.dmg
· 설치가 막힌 학교 컴퓨터 — HTML 파일 하나, 크롬·엣지·웨일에서 더블클릭으로 실행
  ${DL}/group-select.html
처음 설치할 때 윈도우·맥 경고 창이 뜨면 소개 사이트 '내려받기'의 설치 안내를 따라 주세요.
(코드 서명 인증서가 없는 무료 프로그램이라 나오는 일반적인 안내예요.)

■ 영상 순서
${chapters}

※ 영상 속 학교와 학생 이름은 모두 지어낸 가상 데이터예요.

■ 오류 신고 · 기능 제안
프로그램 오른쪽 위 '도움말 → 오류 신고' 또는 소개 사이트 아래쪽 '오류·개선 신고'로 알려 주세요.
신고 내용에 학생 이름 등 개인정보는 적지 마세요.

만든 이 · 다있쌤 로디
다른 유틸리티 · https://hwansang.kr/tools
소스 코드 · https://github.com/janghwansangai/group-select

#반편성 #반편성프로그램 #교사업무`,
  tags: [
    '반편성', '반편성 프로그램', '반편성 도우미', '무료 반편성 프로그램', '반 배정', '반배정 프로그램', '학급 편성',
    '초등 반편성', '중학교 반편성', '학년말 업무', '교사 업무', '교사 프로그램', '쌍둥이 반 배정', '엑셀 반편성',
  ],
};

export const LINES = [
  // ── 인트로
  { card: 'title', say: '안녕하세요. **반편성 도우미** 사용 방법을 안내해 드릴게요.' },
  {
    shot: 'site-hero', zoom: null, marks: ['title', 'lead'],
    say: '반편성 도우미는 학생 명단만 넣으면 **성별, 학습부진, 지도요구, 분리 학생, 쌍둥이**까지 고려해서, 반을 고르게 나눠 주는 무료 프로그램이에요.',
  },
  { shot: 'site-privacy', zoom: null, marks: ['title'], say: '인터넷 없이 **내 컴퓨터에서만** 동작해서, 학생 정보가 밖으로 나가지 않아요.' },
  { shot: 'site-download', zoom: null, marks: ['cards'], say: '소개 사이트의 내려받기에서 **윈도우용, 맥용, 설치 없는 HTML 파일** 중 하나를 고르면 돼요.' },
  { marks: ['win'], say: '윈도우 설치판은 새 버전이 나오면 **자동으로 업데이트**돼요.' },
  { marks: ['html'], say: '학교 컴퓨터처럼 설치가 막혀 있다면, **HTML 파일**을 받아 크롬이나 엣지에서 열면 됩니다.', speak: '학교 컴퓨터처럼 설치가 막혀 있다면, 에이치티엠엘 파일을 받아 크롬이나 엣지에서 열면 됩니다.' },

  // ── 1단계
  { chapter: { no: '1단계', title: '명단 입력', desc: '엑셀 명단 하나로 시작해요' }, say: '1단계, 명단 입력이에요.' },
  {
    shot: 'start', zoom: 'classes', marks: ['classes'],
    say: '오늘은 **새봄초등학교 5학년 여섯 개 반, 153명**을 6학년 여섯 개 반으로 나누는 예시로 따라가 볼게요. 예시 학생은 모두 가상의 인물이에요.',
    speak: '오늘은 새봄초등학교 5학년 여섯 개 반, 백오십삼 명을, 6학년 여섯 개 반으로 나누는 예시로 따라가 볼게요. 예시 학생은 모두 가상의 인물이에요.',
  },
  { zoom: null, marks: ['meta'], say: '먼저 학년도와 학교 이름, **지금 반 수와 새로 만들 반 수**를 적어요.' },
  { zoom: null, marks: ['template'], say: '명단은 **입력 양식**을 내려받아 채우는 게 가장 편해요.' },
  {
    marks: ['cardExcel', 'cardPaste', 'cardSample'],
    say: '엑셀 파일을 불러오거나, 나이스나 엑셀에서 표를 **복사해 붙여넣어도** 되고, **예시 데이터**로 먼저 체험해 볼 수도 있어요.',
  },
  { action: { click: 'import', to: 'import-empty' }, zoom: null, marks: ['drop'], say: '**엑셀 불러오기**를 누르고, 명단 파일을 끌어다 놓으면,' },
  {
    shot: 'import', zoom: 'mapping', marks: ['mapping'],
    say: '열 이름을 **자동으로 알아봐요.** 반, 번호, 이름, 성별에 전학예정, 학습부진, 지도요구, 분리학생, 쌍둥이, 같은반배정 열까지 모두 읽어 들여요.',
  },
  { zoom: 'chips', marks: ['chips'], say: '학생 수와 반 수, 남녀 인원이 맞는지 확인하고,' },
  { zoom: null, action: { click: 'apply', to: 'roster' }, marks: ['stats'], say: '**반영하기**를 누르면 명단 입력이 끝나요.' },
  { zoom: 'stats', marks: ['stats'], say: '153명이 들어왔어요. 전체 인원과 남녀 수, **새 반 평균 인원**을 바로 볼 수 있어요.', speak: '백오십삼 명이 들어왔어요. 전체 인원과 남녀 수, 새 반 평균 인원을 바로 볼 수 있어요.' },
  { zoom: null, marks: ['tabRow', 'chipRow'], say: '**반별 탭과 필터**로 필요한 학생만 골라 보고, 표에서 바로 고칠 수도 있어요.' },

  // ── 특별한 경우
  { chapter: { no: '사례', title: '특별히 챙길 학생', desc: '분리 · 쌍둥이 · 동명이인 · 같은 반 배정' }, say: '이번엔 반편성에서 자주 만나는 경우들을 살펴볼게요.' },
  { shot: 'roster-avoid', zoom: null, marks: ['park', 'choi'], say: '3반 **박준호와 최민재**는 작년에 다툼이 있어서, 꼭 다른 반이 되어야 해요.' },
  { marks: ['parkRel'], say: '엑셀의 분리학생 칸에 상대 이름이나 반-번호를 적어 두면, 이렇게 **관계 학생**으로 자동 연결돼요.' },
  {
    action: { click: 'parkRel', to: 'rel-avoid' }, zoom: null, marks: ['tabs'],
    say: '관계 학생 칸을 누르면 **같은 반 불가, 쌍둥이, 같은 반 배정**, 세 가지를 직접 지정할 수 있어요.',
  },
  {
    shot: 'rel-avoid-search', zoom: null, marks: ['search+results'],
    say: '이름이나 반과 번호로 찾아서 고르면, **상대 학생에게도 똑같이** 연결돼요.',
  },
  { shot: 'roster-twins', zoom: null, marks: ['haneul', 'haram'], say: '2반 김하늘과 4반 김하람은 **쌍둥이**예요.' },
  {
    shot: 'rel-twins', zoom: null, marks: ['tabTwins', 'picked'],
    say: '쌍둥이 탭에 지정해 두고, 같은 반으로 보낼지 다른 반으로 보낼지는 **배정 설정에서 한 번에** 정하면 돼요.',
  },
  {
    shot: 'roster-same', zoom: null, marks: ['seoyeon1', 'seoyeon2'],
    say: '1반과 5반에는 이름이 같은 **이서연** 학생이 두 명 있어요. 동명이인은 프로그램이 알아서 찾아 **‘동명’ 표시**를 붙여 줘요.',
  },
  {
    shot: 'roster-together', zoom: null, marks: ['anh', 'daeun'],
    say: '전입한 지 다섯 달 된 응우옌티안 학생은, 적응을 돕는 정다은 학생과 같은 반이 되도록 **같은 반 배정**으로 묶었어요.',
  },
  {
    shot: 'rel-together', zoom: null, marks: ['tab', 'desc'],
    say: '같은 반 배정은 쌍둥이나 동명이인 설정보다 **먼저 적용**돼요. 꼭 함께해야 하는 학생에게 쓰면 좋아요.',
  },

  // ── 2단계
  { chapter: { no: '2단계', title: '배정 설정', desc: '균형 기준과 꼭 지킬 조건 정하기' }, say: '2단계, 배정 설정이에요.' },
  {
    shot: 'settings-top', zoom: null, marks: ['methodCards'],
    say: '먼저 기본 배정 방식을 골라요. 처음이라면 추천 표시가 있는 **순환 배정**이면 충분해요.',
  },
  {
    shot: 'settings-balance', zoom: null, marks: ['section'],
    say: '균형 맞추기에서는 성별, 학습부진, 지도요구 수치 같은 기준을 **끄기, 낮음, 보통, 높음**으로 정해요. 중요한 기준일수록 높음으로 두면 돼요.',
  },
  { shot: 'settings-rules', zoom: null, marks: ['section'], say: '**꼭 지킬 조건**에는 분리 학생과 같은 반 배정, 쌍둥이, 동명이인 설정이 모여 있어요.' },
  { marks: ['twinRow', 'sameRow'], say: '이번 예시는 **쌍둥이도, 동명이인도 다른 반**으로 두었어요.' },
  { shot: 'settings-top', zoom: 'previewPanel', marks: ['previewPanel'], say: '오른쪽 미리보기에서 반당 인원과 남녀 수, 지켜야 할 조건을 확인하고,' },
  {
    zoom: null, action: { click: 'run', to: 'settings-done' }, marks: ['resultPanel'],
    say: '**반 배정 실행**을 누르면, 153명이 1초도 안 걸려 여섯 반으로 나뉘어요.',
    speak: '반 배정 실행을 누르면, 백오십삼 명이 1초도 안 걸려 여섯 반으로 나뉘어요.',
  },
  { zoom: 'resultPanel', marks: ['resultPanel'], say: '반별 인원과 남녀 수, 학습부진 학생 수가 모두 **초록색 체크**로 나오면 고르게 잘 나뉜 거예요.' },
  { zoom: null, marks: ['other'], say: '마음에 들지 않으면 **다른 결과 보기**로 다른 조합도 볼 수 있어요.' },

  // ── 3단계
  { chapter: { no: '3단계', title: '결과 확인 · 편집', desc: '숫자로 확인하고 필요하면 맞바꾸기' }, say: '3단계, 결과 확인과 편집이에요.' },
  {
    shot: 'result', zoom: 'sumRow', marks: ['sumRow'],
    say: '위쪽에는 반별 인원, 남녀, 학습부진, 지도요구 합계가 정리되고, **조건 위반은 0건**이에요.',
  },
  { shot: 'result-table', zoom: 'table', marks: ['table'], say: '**반별 균형 표**를 열면 반마다 숫자를 나란히 비교할 수 있어요.' },
  { shot: 'result', zoom: null, marks: ['oldPanel', 'newPanel'], say: '왼쪽은 **이전 반 기준**, 오른쪽은 **새 반 기준**으로 학생이 어디로 갔는지 보여 줘요.' },
  { shot: 'result-select', zoom: null, marks: ['selRow', 'selPanel'], say: '학생을 바꾸고 싶다면 학생을 클릭하고, **맞바꿀 학생 고르기**를 눌러요.' },
  {
    shot: 'result-swap', zoom: null, marks: ['park', 'kang'],
    say: '그러면 바꾸면 **조건이 깨지는 학생**을 미리 알려 줘요.',
  },
  {
    marks: ['park', 'yoon'],
    say: '강태윤 학생이 박이준 학생과 바뀌면, 분리해야 할 **윤도현 학생과 같은 반**이 되기 때문에 이렇게 경고가 떠요.',
  },

  // ── 4단계
  { chapter: { no: '4단계', title: '편집 보드', desc: '모든 반을 한눈에, 끌어다 놓기로 수정' }, say: '4단계, 편집 보드예요.' },
  { shot: 'board', zoom: null, marks: ['cols'], say: '편집 보드는 **모든 반을 한 화면에** 카드로 보여 줘요. 카드 왼쪽의 색과 숫자는 이전 반이에요.' },
  { marks: ['summary'], say: '위쪽 요약에서 반별 인원과 남녀, 학습부진, **조건 위반**을 한눈에 확인해요.' },
  {
    shot: 'board-marks', zoom: null, marks: ['haneul', 'haram', 'seoyeon1', 'seoyeon2'],
    say: '학생 강조에서 쌍둥이와 동명이인을 켜면 해당 학생만 또렷하게 보여요. 카드 모서리에 **‘쌍’, ‘동’ 표시**가 붙어 있죠.',
  },
  {
    shot: 'board', zoom: null, action: { drag: ['a', 'b'], via: 'board-drag', to: 'board-swapped' }, marks: ['a', 'b'],
    say: '학생 카드를 **다른 학생 위에 끌어다 놓으면** 두 학생이 서로 바뀌어요. 반의 빈 곳에 놓으면 그 반으로 이동하고요.',
  },
  { marks: ['summary'], say: '바꾼 결과는 위쪽 요약에 **바로 반영**돼요.' },
  {
    action: { drag: ['a', 'b'], via: 'board-twin-drag', to: 'board-conflict' }, marks: ['haneul', 'haram', 'violCard'],
    say: '만약 쌍둥이 김하람을 김하늘과 같은 반으로 옮기면, 두 카드가 **빨간색**으로 바뀌고 조건 위반이 1건으로 표시돼요.',
  },
  { action: { click: 'undo', to: 'board-undone' }, marks: ['undo', 'haram'], say: '이럴 땐 **되돌리기**를 누르면 바로 원래대로 돌아가요.' },

  // ── 5단계
  { chapter: { no: '5단계', title: '출력', desc: '엑셀 · PDF · 인쇄' }, say: '5단계, 출력이에요.' },
  { shot: 'output', zoom: null, marks: ['typeCards'], say: '새 반별 명단과 이전 반별 명단 중에서 고르고,' },
  { marks: ['columns', 'previewArea'], say: '넣을 항목과 정렬 순서를 정해요. **오른쪽 미리보기 그대로** 출력돼요.' },
  { marks: ['buttons'], say: '**엑셀 저장, PDF 저장, 인쇄** 중에서 필요한 걸 누르면 끝이에요.' },
  { shot: 'output-old', zoom: null, marks: ['previewArea'], say: '이전 반 명단으로 바꾸면, 담임 선생님이 **우리 반 학생이 어느 반으로 가는지** 확인하기 좋아요.' },

  // ── 6단계
  { chapter: { no: '6단계', title: '저장 · 보안', desc: '자동 저장 · 백업 · 비밀번호 잠금' }, say: '6단계, 저장과 보안이에요.' },
  {
    shot: 'storage', zoom: null, marks: ['fileCard'],
    say: '작업 내용은 이 컴퓨터에 **자동으로 저장**돼요. 작업 파일로 저장해 두면 다른 컴퓨터에서도 그대로 이어서 할 수 있어요.',
  },
  { marks: ['backupCard'], say: '**자동 백업**이 일정 시간마다 백업을 남겨 두니, 실수해도 걱정 없어요.' },
  { shot: 'password', zoom: null, marks: ['lockCard'], say: '학생 정보를 지키려면 **비밀번호 잠금**을 켜 두세요. 저장되는 명단과 백업이 모두 암호화돼요.' },

  // ── 도움말 · 마무리
  {
    shot: 'help-menu', zoom: 'menuBox', marks: ['menuBox'], ytChapter: '도움말 · 마무리',
    say: '궁금한 점은 오른쪽 위 **도움말**에서 단계별 안내와 자주 묻는 질문을 볼 수 있어요. 오류 신고와 업데이트 확인도 여기서 해요.',
  },
  { card: 'outro', say: '반편성 도우미와 함께, **공정하고 빠른 반편성**을 해 보세요. 소개 사이트에서 무료로 내려받을 수 있어요. 감사합니다.' },
];
