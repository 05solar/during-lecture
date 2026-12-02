# 미니게임 아케이드

개인용 정적 미니게임 모음 사이트. 여러 미니게임을 한곳에서 즐기고, 게임별 최고 점수를 기록한다.
GitHub Pages로 배포하는 React + TypeScript + Vite 프로젝트다.

> 이 프로젝트 소스는 레포의 **`app/` 하위 폴더**에 있다. 레포 **루트**에는 랜딩용 `README.md`(Pages 링크·스크린샷)와
> `.github/`(Actions 워크플로)만 둔다. 아래 경로/명령은 모두 `app/` 기준이다.

## 실행

```bash
cd app           # 레포 루트에서 app 폴더로 이동
```


```bash
npm install      # 의존성 설치
npm run dev      # 개발 서버 (http://localhost:5173)
npm run build    # 타입체크 + 프로덕션 빌드 → dist/
npm run preview  # 빌드 결과 미리보기
```

## 배포 (GitHub Pages)

- `vite.config.ts`의 `base: './'`와 `HashRouter`를 사용하므로 프로젝트 페이지 경로에서도 동작하며 새로고침 404가 없다.
- 레포 루트의 `.github/workflows/deploy.yml`이 `main` 브랜치 푸시 시 **`app/`에서 빌드**해 `app/dist`를 Pages에 자동 배포한다.
  (저장소 Settings → Pages → Source를 **GitHub Actions**로 설정해야 한다.)
- 배포 주소: https://05solar.github.io/during-lecture/

## 파일 구조

```
app/                          레포의 app/ 하위 = 이 프로젝트 루트
├─ index.html                 진입 HTML (루트 div + main.tsx 로드)
├─ vite.config.ts             Vite 설정 (base './', react 플러그인)
├─ tsconfig.json              TypeScript 설정 (앱)
├─ tsconfig.node.json         TypeScript 설정 (vite 설정용)
├─ package.json               스크립트/의존성
│
├─ README.md                  (이 문서) 프로젝트와 파일 설명
├─ DESIGN.md                  디자인 토큰·원칙 기록
├─ PROCESS.md                 진행 사항 기록 (명령마다 갱신)
├─ AGENT.md                   작업 규칙 모음 (디자인/구조/문서 규칙)
│
└─ src/
   ├─ main.tsx                앱 진입점 (HashRouter로 App 렌더)
   ├─ App.tsx / App.css       루트 레이아웃 + 14개 게임 라우트 정의
   ├─ vite-env.d.ts           Vite 타입 참조
   │
   ├─ styles/
   │  └─ global.css           전역 스타일 + 디자인 토큰(CSS 변수)
   │
   ├─ lib/
   │  └─ scoreStore.ts        localStorage 기반 점수 저장/조회/구독 유틸
   │
   ├─ data/
   │  └─ games.ts             미니게임 카탈로그 데이터 + 타입
   │
   ├─ components/             재사용 컴포넌트 (각 폴더에 tsx/css 분리)
   │  ├─ GameGrid/            장르 필터 적용 반응형 카드 그리드
   │  ├─ GameCard/            게임 카드 (썸네일 글리프 + 장르/난이도 배지 + 최고점 + 플레이)
   │  ├─ GameGlyph/           게임별 커스텀 SVG 글리프 (size 조절)
   │  └─ GamePage/            게임 공통 틀 (뒤로가기·제목·최고 점수 칩)
   │  ※ 상단 네비게이션 바(Header)와 누적 점수판(ScoreBoard)은 제거됨
   │
   └─ pages/                  페이지 (각 폴더에 tsx/css 분리)
      ├─ Home/                메인 페이지 (인트로 + 게임 그리드)
      ├─ GateRushGame/        게이트 러시 (Three.js 3D 자동 사격 러너, engine.ts + scene.ts)
      ├─ Game2048/            2048 퍼즐
      ├─ WatermelonGame/      수박 게임 (matter-js 물리 + fruitSprites.ts)
      ├─ WordleGame/          워들
      ├─ BlackjackGame/       블랙잭
      ├─ MineGame/            돌깨기 (mineArt.ts)
      ├─ OmokGame/            오목 (vs AI, canvas)
      ├─ GoGame/              바둑 (vs AI, 웹워커: go.ts·goAi.ts·goWorker.ts)
      ├─ BurgerGame/          버거 타워 (matter-js, ingredients.ts + assets/ PNG 8종)
      ├─ WhackGame/           두더지 잡기 (픽셀 캐릭터·피격 표정·망치, 타격 애니메이션)
      ├─ StarBunnyGame/       별빛 토끼 (60초 수집 게임, engine.ts + 직접 그린 assets/*.svg)
      ├─ CatSortGame/         고양이 정렬 (60개 검증 레벨, 10종·60포즈, 6개 방 테마)
      ├─ OddColorGame/        다른 색 찾기
      ├─ TsumegoGame/         사활 학습 (GGG 상급 SGF 140문제, 변화도·해설·복습 기록)
      └─ GamePlaceholder/     /game/:id 미등록 id 폴백 안내

※ 레포 루트에는 추가로: README.md(랜딩) · screenshot.png · .github/workflows/deploy.yml
```

## 미니게임 목록

두더지 잡기와 다른색 찾기의 픽셀 커버는 `src/assets/game-covers/whack.webp`,
`src/assets/game-covers/oddcolor.webp`이며 `src/data/covers.ts`에서 연결한다.
생성 프롬프트와 에셋 규격은 [이미지 제작 기록](docs/pixel-assets-2026-11-16.md)에 정리했다.

망치 애니메이션과 사활 학습 구성·검증 방법은 [고도화 기록](docs/advanced-games-2026-11-16.md),
사활 문제집의 출처·이용 조건은 [문제집 안내](src/pages/TsumegoGame/problems/README.md)를 참고한다.

| 게임 | id | 점수 방식 | 비고 |
| --- | --- | --- | --- |
| 게이트 러시 | `gaterush` | 격파·화력 증가·클리어 보너스 | 3D, 자동 사격, 9개 연산 게이트, 18웨이브, 보스전 3회 |
| 고양이 정렬 | `catsort` | 레벨 × 1,000 + 이동 보너스 | 60개 레벨, 진행 자동 저장, 10종 데포르메 고양이 |
| 별빛 토끼 | `starbunny` | 60초 동안 모은 점수 | 좌우 이동, 운석 감점, 연속 수집 최대 3배, 보호막 |
| 2048 | `2048` | 게임오버 시 점수(최고점 유지) | 방향키/스와이프 |
| 수박 게임 | `watermelon` | 게임오버 시 점수 | matter-js 물리 |
| 워들 | `wordle` | 적은 시도일수록 고점(최대 600) | — |
| 블랙잭 | `blackjack` | 보유 칩(최고 칩 유지) | 초기 1000칩 |
| 돌깨기 | `mine` | 세션 누적 정산 점수 | 클리커 |
| 오목 | `omok` | 난이도별 승점 | vs AI |
| 바둑 | `baduk` | 승리 시 집 차이(margin) | vs AI(웹워커) |
| 버거 타워 | `burger` | 쌓은 높이 | matter-js 물리, 좌클릭/스페이스로 낙하 |
| 두더지 잡기 | `whack` | 잡은 수(60초) | 클릭·방향키+스페이스바 조작, 시간이 갈수록 빨라짐 |
| 사활 훈련 | `tsumego` | 도움 없이 해답의 응수들을 해결한 점수 | 상급 140문제, 해설 복기·자유 분석·반복 복습 |
| 다른 색 찾기 | `oddcolor` | 제한시간 동안 찾은 단계 점수 | 색 구분 퍼즐 |

원본 7종(버거 제외)은 `Gangneung` 프로젝트에서 이식하며 여행앱 결합(플레이어/백엔드)을 제거하고
이 사이트의 오프화이트 테마와 `scoreStore` 점수 시스템에 맞게 조정했다.

## 점수 시스템

- 각 게임은 고유 `id`를 키로 `localStorage`에 **최고 점수**를 저장한다 (`scoreStore.submitScore`).
- 최고 점수는 **각 게임 카드**와 **게임 화면 상단(GamePage)**, **히어로**에 표시된다.
- 리더보드/누적 점수판·토너먼트 같은 소셜 위젯은 두지 않는다(개인용).

## 메인 화면 구성

- **히어로 스포트라이트**(오늘의 추천 게임 + 즉시 플레이) → **장르 필터 칩**(전체/퍼즐/아케이드/카드/보드)
  → **게임 카드 그리드**. 상단 네비게이션 바는 없다. 디자인은 Lumina Arcade 레퍼런스 기반의 맑은 화이트 + 인디고블루.

## 의존성

- `react` / `react-dom` / `react-router-dom`
- `three` (+ `@types/three`): 게이트 러시의 실제 3D 렌더링. 해당 게임을 열 때만 지연 로딩한다.
- `matter-js` (+ `@types/matter-js`) — 수박 게임·버거 타워의 물리 시뮬레이션

## 현재 상태

- 메인 페이지 + 점수 시스템 + 미니게임 14종 구현.
- 자세한 진행 내역은 `PROCESS.md` 참고.

## 게이트 러시

메인 첫 번째 카드 또는 `/#/game/gaterush`에서 플레이한다. 전진과 사격은 자동이며, 좌우 방향키/A·D,
마우스·터치 드래그 또는 하단 이동 버튼으로 대열을 옮긴다. P/Escape로 일시정지하며 창 이탈 시 자동으로 멈춘다.
효과음은 기본 꺼짐이다. WebGL 2를 지원하는 브라우저가 필요하며 초기화 실패 시 안내와 재시도를 제공한다.

- 총 3정으로 시작하며, 게이트의 왼쪽/오른쪽을 선택해 덧셈·곱셈·뺄셈·나눗셈을 적용한다. 중앙선에서는 오른쪽을 선택한다.
- 총은 최소 1정, 최대 48정이다. 나눗셈은 버림 처리하며, 화면의 총마다 실제 탄환을 발사한다.
- 해안 진입로·로봇 전초기지·마지막 방어선의 3구역, 9개 게이트와 18개 로봇 웨이브를 돌파한다.
- 구역 보스 앞에서는 전진이 멈추며 사격과 좌우 회피를 이어간다. 보스는 플레이어 위치를 겨냥해 3발씩 발사한다.
- 체력은 3칸이다. 피격 시 체력 1칸과 총의 20%(올림)를 잃고 1.2초 무적이 된다. 보스 격파는 체력 1칸을 회복한다.
- 일반 적 점수는 구역별 50/75/100점, 보스는 1,200/2,400/3,600점이다. 게이트로 늘어난 총당 15점,
  최종 클리어 시 남은 총당 100점과 체력당 500점을 추가한다. 승리·패배 화면에서 공통 최고 점수를 저장한다.
- `GateRushGame.tsx` / `.css`: 반응형 화면, 입력, 고정 시간 루프, 효과음, 일시정지·결과 처리.
- `engine.ts`: 게이트 연산, 대열, 적 생성, 탄환·충돌, 보스전과 점수. 렌더러와 독립적으로 전체 라운드를 검증한다.
- `scene.ts`: Three.js 입체 모델, 원근 카메라, 그림자, 이동 배경, 게이트 텍스처, 탄환·파편 인스턴스와 GPU 자원 정리.
- `assets/cover.svg`: 직접 그린 게임 커버. 외부 에셋이나 외부 런타임 요청이 없다.
- `tests/gaterush.test.mjs` / `tests/gaterush.browser.test.mjs`: 연산·게이트·충돌·전체 클리어, 실제 WebGL,
  입력·일시정지·반응형·재시작·재진입·전체 보스전·결과 저장·WebGL 실패 안내를 검사한다.

## 별빛 토끼

`/#/game/starbunny`에서 플레이한다. 방향키 또는 A/D, 마우스 이동, 터치 드래그와 하단 이동 버튼을 지원한다.
별은 10점, 황금 별은 30점이며 5연속부터 2배, 10연속부터 3배다. 별을 놓치면 연속 기록만 초기화된다.
운석은 최대 30점을 차감하고 콤보를 초기화하며, 보호막은 운석을 한 번 막는다. 점수는 0 아래로 내려가지 않는다.
피격 횟수와 관계없이 60초를 끝까지 플레이한다. 시간이 지날수록 운석 생성 간격은 약 2.8초에서 0.9초로 짧아지고,
별·황금 별의 기본 낙하 속도는 게임 좌표 기준 초당 155에서 320으로 증가한다. 생성 간격과 속도에는 작은 무작위 편차가 있다.
P/Escape 또는 버튼으로 일시정지하며, 다른 창으로 이동할 때도 자동으로 멈춘다. 효과음은 기본 꺼짐이다.
게임 화면은 점수·시간·피격 횟수와 조작 버튼만 중심으로 구성한다. 토끼·바구니는 72×79.2 크기로 표시하며,
충돌 판정은 귀 두 개와 몸통·바구니에 맞춘다(640×480 게임 좌표 기준). 귀 끝에 닿는 아이템부터 받을 수 있다.

- `src/pages/StarBunnyGame/StarBunnyGame.tsx` / `.css`: 화면, 입력, 효과음, 결과와 최고 점수 연동.
- `src/pages/StarBunnyGame/engine.ts`: 생성·이동·충돌·콤보·시간 규칙.
- `src/pages/StarBunnyGame/assets/`: 직접 그린 픽셀 SVG 7종. `build-cover.mjs`로 원본을 합성해 커버를 재생성한다.
- `tests/starbunny.test.mjs`: 엔진 규칙 테스트. `npm test`로 기존 사활 테스트와 함께 실행한다.
- `tests/starbunny.browser.test.mjs`: 실제 입력, 모바일 크기, 전체 라운드, 저장·재시작 테스트. `npm run test:browser`로 실행한다.
- 브라우저 테스트는 Playwright Chromium 설치가 필요하다. 미설치 환경에서는 `npx playwright install chromium`을 먼저 실행한다.

## 고양이 정렬

`/#/game/catsort` 또는 메인 화면의 **고양이 정렬** 카드에서 플레이한다. 선반을 선택하면 중앙 통로에 가까운 고양이(왼쪽 선반의 오른쪽 끝, 오른쪽 선반의 왼쪽 끝)가 선택되며,
출구에 연속된 같은 색 고양이가 있으면 묶음으로 선택하여 빈 선반이나 같은 색으로 끝나는 선반으로 옮긴다. 공간이 부족하면 들어갈 수 있는 마리만 이동한다. 묶음 이동은 이동 횟수 한 번으로 세고, 되돌리기도 묶음 전체를 한 번에 복원한다. 선반당 6~8마리이며 모든 색을 정렬하면 다음 레벨이 열린다.
빈 선반은 어느 칸을 눌러도 가장 안쪽(왼쪽 선반은 맨 왼쪽, 오른쪽 선반은 맨 오른쪽)에 놓이며, 다음 고양이는 통로 방향으로 차례로 채운다. 모바일에서도 각 선반의 방향을 유지한다. 이동은 부드러운 포물선과 짧은 착지 동작으로 이어진다.
60개 레벨은 색 두 종류에서 열 종류까지 늘어난다. 10단계마다 방·온실·카페·서재·테라스·달밤 배경으로 바뀐다.
색 덩어리 수에서 색 종류 수를 뺀 값은 필요한 합치기 횟수의 하한이다. 이 값이 레벨마다 감소하지 않도록 배치를 생성하며, 각 레벨은 실제 적용 가능한 해답을 함께 보관해 검증한다. 모든 60개 레벨은 처음 주어진 빈 선반 두 개만으로 클리어 가능하다. 생성기는 추가 선반 없이 해답 전체를 재생한 후에만 배치를 저장하고, 테스트에서도 실제 게임 상태 처리로 같은 경로를 검증한다. 빈 줄 추가는 선택적인 도움 기능이다. 보관된 해답이 최단 해답을 뜻하지는 않는다.

| 단계 | 고양이 종류 | 선반당 칸 | 선반 수 | 합치기 횟수 하한 |
| --- | --- | --- | --- | --- |
| 1~10 | 2~4 | 6 | 4~6 | 7~16 |
| 11~20 | 4~5 | 6 | 6~7 | 16~20 |
| 21~30 | 5~6 | 7 | 7~8 | 25~29 |
| 31~40 | 6~7 | 7 | 8~9 | 33~37 |
| 41~50 | 7~8 | 8 | 9~10 | 45~50 |
| 51~60 | 9~10 | 8 | 11~12 | 59~62 |

- `src/pages/CatSortGame/CatSortGame.tsx` / `.css`: 터치·키보드 입력, 이동 애니메이션, 완성 표시, 반응형 화면.
- `engine.ts`: 이동·완성·막힘 판정과 오프라인 생성용 풀이 탐색. 풀이 탐색은 게임 화면에서 실행하지 않는다.
- `motion.ts`: 실제 출발/도착 위치 측정, 95ms 간격의 그룹 점프, 웅크리기·도약·착지 그림 교체와 먼지 효과, 화면 크기 변경과 동작 줄이기 대응.
- `CatSprite.tsx` / `.css`, `catArt.ts`: 대기 중 눈 깜빡임, 완성한 줄의 순차 축하 동작과 쉬는 포즈, 10종 × 6포즈 로딩. 완성 동작 후 결과창이 열린다.
- `state.ts`: 되돌리기(최근 100개 행동), 재시작, 레벨 선택/해금, 빈 줄 한 개 추가와 저장 데이터 검증.
- `levels.json` / `build-levels.mjs`: 고정 시드로 생성한 60개 퍼즐, 칸 수·색 수·배경·난이도 지표와 묶음 이동 해답. `node src/pages/CatSortGame/build-levels.mjs --refresh-solutions`는 기존 배치를 유지하고 해답만 갱신한다. 옵션 없이 실행하면 레벨 전체를 재생성한다.
- `assets/chibi/`: 내장 imagegen으로 제작한 10종 × 6포즈 아틀라스 두 장, 추출한 투명 PNG와 192×192 WebP. `assets/theme-*.svg`는 직접 그린 6개 방 배경이다. `node src/pages/CatSortGame/assets/prepare-chibi.mjs`로 배포용 압축본, 테마와 커버를 재생성한다. 제작 프롬프트와 추출 방법은 [데포르메 에셋 제작 기록](docs/catsort-chibi-2026-11-30.md)을 참고한다.
- `tests/catsort.test.mjs` / `tests/catsort.browser.test.mjs`: 모든 레벨의 해답, 이동 규칙, 상태 복원, 실제 클리어·점수 저장, PC/모바일·키보드·터치 검증. `npm test`, `npm run test:browser`에 포함된다.

진행은 `minigame-arcade:catsort:v3`에 자동 저장한다. v1/v2의 현재 단계와 해금 단계는 보존하며, 현재 단계의 칸 수와 색 수가 맞으면 진행 중인 판도 복원한다. 구성이 달라진 판은 해당 단계의 새 배치로 시작한다. 손상된 데이터는 새 게임으로 복구하며 저장이 불가능해도 플레이할 수 있다.
완료 점수는 `레벨 × 1,000 + max(0, 500 - 이동 횟수 × 5)`로 공통 최고 점수 시스템에 기록한다.
Esc는 선택을 취소하고 Ctrl/Cmd+Z는 되돌린다. 동작 줄이기 설정에서는 이동 효과를 생략한다.
