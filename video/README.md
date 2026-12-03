# 사용 안내 영상 만들기

실제 프로그램 화면을 자동으로 촬영하고, 내레이션·자막·강조 표시·커서 동작을 입혀 MP4로 만듭니다.
화면이 바뀌어도 아래 순서대로 다시 실행하면 새 화면으로 영상이 다시 만들어집니다.

## 순서

```bash
cd video
npm --prefix .. run build          # 프로그램 HTML 최신으로 (반편성 프로그램.html)
node make-roster.mjs               # 가상 명단 엑셀 (새봄초 5학년 6개 반, 153명 — 모두 지어낸 이름)
node capture.mjs                   # 소개 사이트 + 프로그램 화면 촬영 → build/shots/
TTS=edge EDGE_TTS_CMD="uvx --python 3.12 edge-tts" node tts.mjs   # 내레이션 음성 (edge = 마이크로소프트 SunHi 여성 음성, say = 맥 기본 음성)
node timeline.mjs                  # 시간표 · 음성 트랙 · 자막(.srt) · 챕터 목록 · 유튜브 업로드 정보
node render.mjs                    # → out/반편성 도우미 사용 안내.mp4
```

- 정지 화면만 미리 보기: `node render.mjs --stills 10,45.5,120` → `build/preview/`
- 대본(내레이션·자막·강조 위치)은 `script.mjs` 한 곳에서 고칩니다. 같은 문장은 음성을 다시 만들지 않습니다.
- 마이크로소프트 음성은 `edge-tts`(키 없이 쓰는 엣지 읽어 주기 음성)를 씁니다. 따로 설치했다면 `EDGE_TTS_CMD` 없이 `TTS=edge node tts.mjs` 만으로 됩니다.
  바깥으로 나가는 것은 대본 문장뿐입니다.
  음성 빠르기: `TTS_RATE=+5%`

## 결과물 (out/)

| 파일 | 용도 |
|---|---|
| `반편성 도우미 사용 안내.mp4` | 1920×1080 · 30fps · 한글 자막이 화면에 들어간 영상 |
| `반편성 도우미 사용 안내.srt` | 자막 파일 (유튜브에 따로 올리는 자막) |
| `반편성 도우미 사용 안내 - 챕터.txt` | 챕터 시간만 따로 |
| `반편성 도우미 사용 안내 - 유튜브 업로드 정보.txt` | 유튜브 제목 · 설명(내려받기 안내 · 챕터 포함) · 태그 — 내용은 `script.mjs` 의 `YOUTUBE` 에서 고칩니다 |

## 구성

| 파일 | 하는 일 |
|---|---|
| `lib/cdp.mjs` | 크롬을 화면 없이 띄워 조작 (추가 패키지 없음) |
| `lib/helpers.js` | 촬영할 페이지 안에서 버튼 찾기·위치 재기 |
| `capture.mjs` | 사용 흐름을 따라가며 장면별 스크린샷과 강조할 위치(shots.json) 저장 |
| `script.mjs` | 대본 |
| `stage/` | 영상 무대 (창 · 확대 · 강조 · 커서 · 자막 · 카드) |
| `render.mjs` | 무대를 프레임마다 찍어 ffmpeg 로 MP4 만들기 |

학생 이름은 모두 가상입니다. 실제 학생 정보로 촬영하지 마세요.
