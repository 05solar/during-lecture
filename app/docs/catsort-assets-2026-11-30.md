# 고양이 정렬 에셋 제작 기록

이 문서는 이전 상세 에셋의 제작 기록이다. 현재 게임은 [10종 데포르메·60포즈 에셋](catsort-chibi-2026-11-30.md)을 사용한다. 아래 재생성 명령은 이전 버전용이다.

제작 도구: 내장 `image_gen` (`transparent_background: true`). CLI/API 키를 사용하지 않았다.

`src/pages/CatSortGame/assets/`에 다음 결과를 보관한다.

- `cats-sheet.png`: 생성된 1536×1024 RGBA 원본, 3열 × 2행. 실제 알파 채널을 확인했다.
- `ginger`, `cream`, `slate`, `rose`, `sage`, `lilac`의 `.png`: 셀별 불투명 영역을 추출하여 공통 발 기준선으로 정렬한 256×256 원본.
- 같은 이름의 `.webp`: 알파를 보존한 게임용 압축본, 각각 약 27~30KB.
- `cover.svg` / `cover.webp`: 새 고양이 여섯 색과 기존 방·선반을 합성한 640×480 커버. 게임은 약 30KB인 WebP를 로드한다.

원본 시트에서 셀 추출과 크기·발 기준선 정렬만 수행했다. 털, 얼굴, 색과 무늬를 후처리로 그리거나 변경하지 않았다.

```powershell
# app/ 기준. Source는 원본 시트 경로이며 사본은 assets/cats-sheet.png에 보관한다.
./src/pages/CatSortGame/assets/extract-cats.ps1 -Source '<생성된 원본 시트 경로>'
node src/pages/CatSortGame/assets/prepare-assets.mjs
```

## 생성 프롬프트

```text
Create ONE production game sprite sheet with SIX different sitting cats for a cozy cat color sorting puzzle. Transparent background, NO ground plane NO shadows outside characters NO lettering NO labels NO grid lines. Exact evenly spaced 3 columns x 2 rows layout, all six cells same size. Each full cat including ears paws and curled tail fully contained in its cell, identical scale and baseline; generous transparent gutters, centered. Top row left to right: warm ginger tabby with dark orange stripes; ivory cream cat with caramel ear patches; blue slate gray cat with pale bib. Bottom row left to right: dusty rose pink cat with dark rose spots; muted sage green cat with dark sage tabby markings; lilac purple longhair cat with pale lavender bib. High quality detailed 2D pixel art in the spirit of beautifully crafted 96x96 indie game character sprites, NOT simplistic block icons. Charming front-facing seated cats with rounded fluffy cheek tufts, anatomical front paws, little pink paw digits, layered fur shading in 5-7 tones per color, subtle ear fur and pink inner ears, shiny expressive jewel-like eyes with tiny glints, small pink noses, delicate whiskers, curled segmented tails, individually distinct forehead markings and ear tufts. Dark muted plum outlines, warm highlights. Clearly readable at 64px tall, balanced head/body proportions, adorable but not overly enormous heads. Crisp intentional pixel clusters, no blurry painterly texture, no photorealism, no 3D, no accessories. All SIX cats with same visual style, identical framing. Sheet landscape 3:2 aspect ratio, exactly 3x2 regularly aligned cells. Cat bodies occupy 82 percent of each cell height with paws on same baseline near 92 percent of each cell. Keep empty margins around all cats. This is the final asset sheet, not a scene.
```
