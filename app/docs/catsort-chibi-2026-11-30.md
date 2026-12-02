# 고양이 정렬: 데포르메 10종·60포즈

내장 `image_gen`에 `transparent_background: true`를 지정해 제작했다. 외부 CLI/API 키는 사용하지 않았다. 기존 상세 고양이에서 머리가 크고 몸이 작은 둥근 데포르메로 변경했다.

## 저장된 결과

- `src/pages/CatSortGame/assets/chibi/atlas-a.png`, `atlas-b.png`: 1374×1145 RGBA 원본, 각각 6열 × 5행. 실제 투명 알파 채널을 보존한다.
- A의 행: ginger, cream, slate, rose, sage. B의 행: lilac, cocoa, sky, tuxedo, calico.
- 각 열: idle, blink, crouch, jump, land, happy.
- `chibi/{종류}-{포즈}.png` 및 `.webp`: 각각 60개, 192×192. 게임은 WebP를 로드한다.
- `theme-0.svg`~`theme-5.svg`: 직접 그린 방·온실·카페·서재·테라스·달밤 장식.
- `cover.svg`, `cover.webp`: 10종 고양이를 합성한 글자 없는 게임 커버.

원본 시트의 투명한 행·열 사이 간격을 찾아 셀을 자른다. 생성된 그림이 정확한 격자에서 조금 벗어나도 이웃 셀의 발·꼬리 조각이 다음 고양이에 섞이지 않도록 했다. 같은 고양이의 여섯 포즈에는 동일한 배율과 발 기준선(184px)을 적용해 웅크린 그림이 대기 그림보다 실제로 낮게 보이도록 한다. 그림 자체는 다시 그리거나 색을 바꾸지 않았다.

```powershell
# app/ 기준. 원본 생성 결과 경로를 지정한다. 작업용 사본이 assets/chibi에 보관된다.
./src/pages/CatSortGame/assets/extract-chibi.ps1 -SourceA '<원본 A 경로>' -SourceB '<원본 B 경로>'
node src/pages/CatSortGame/assets/prepare-chibi.mjs
```

`catArt.ts`가 모든 프레임 경로를 관리한다. 해당 단계에서 쓰는 종만 미리 로드한다. 이동은 웅크림→공중→착지 그림을 실제 위치·크기 기반 포물선에 연결한다. 95ms 간격으로 뒤따르는 묶음 이동, 대기 중 깜빡임, 한 줄 완성 시 순차 기쁨 점프와 휴식 표정을 제공한다.

## 생성 프롬프트

두 요청 모두 다음 공통 프롬프트에 각각 A/B 행 지정을 붙였다.

```text
ONE production sprite atlas for a cute cat sorting game. EXACTLY 6 columns and 5 rows, 30 separate cat drawings, each in an identical regularly aligned cell. Transparent background, no text, no numbers, no labels, no grid, no shadows. Landscape 6:5 sheet. STYLE: extremely cute CHIBI DEFORMED cats, oversized rounded heads about 60 percent of total height, tiny bean-shaped bodies, short stubby legs, simple dot or small oval eyes, tiny w-shaped mouths, soft blush. Clean cartoon game illustration with smooth dark muted plum outlines, flat pastel colors and only ONE simple shading tone. NO realistic fur, NO hair texture, NO complex jewel eyes, NO pixel noise, NO intricate detail. Round plush toy / mochi silhouette. Each cat's recognizable colors and very simple one-or-two patch markings remain identical across all six columns. Side-curled tail kept close to body. Keep SAME scale, SAME cell center, SAME foot baseline, full ears paws tail contained with plenty of transparent margins. Pose columns LEFT TO RIGHT: 1 neutral sitting eyes open; 2 same sitting pose eyes gently CLOSED blinking; 3 low crouch with body squashed down ready to jump; 4 airborne jump with little paws tucked up and body slightly stretched; 5 touchdown with paws down and soft squashed body; 6 happy celebration eyes curved with smile and both little front paws raised. Keep all six as full body front-facing or very slight three-quarter front view, never side/back. EXACT 5 rows, each row a different cat. Do not merge cells. All cats should read clearly at 48px.
```

A:

```text
ROW 1 warm orange ginger tabby with three simple forehead stripes. ROW 2 ivory cream cat with small caramel ear tips. ROW 3 slate blue gray cat with white chest bib. ROW 4 pastel rose pink cat with a tiny dark pink heart forehead marking. ROW 5 sage green cat with two darker green cheek stripes.
```

B:

```text
ROW 1 pastel lilac cat with a small pale forehead diamond. ROW 2 chocolate brown cat with tan muzzle and belly. ROW 3 sky blue cat with white muzzle and white sock paws. ROW 4 charcoal black tuxedo cat with white muzzle chest and paws, keep black fur visible against transparency. ROW 5 ivory calico cat with one orange ear and one dark charcoal ear and two large simple orange/charcoal body patches.
```
