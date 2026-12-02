// Ten cats, each with six genuinely different drawings rather than a single stretched sprite.
export const CAT_NAMES = ['치즈', '크림', '회색', '분홍', '초록', '보라', '초코', '하늘', '턱시도', '삼색']
export const CAT_IDS = ['ginger', 'cream', 'slate', 'rose', 'sage', 'lilac', 'cocoa', 'sky', 'tuxedo', 'calico']
export const POSES = ['idle', 'blink', 'crouch', 'jump', 'land', 'happy']
const files = import.meta.glob('./assets/chibi/*.webp', { eager: true, import: 'default', query: '?url' })
export const CAT_ART = CAT_IDS.map(id => POSES.map(pose => files[`./assets/chibi/${id}-${pose}.webp`] as string))
const preloaded = new Set<number>()
export function preloadCats(count: number) {
  for (let color = 0; color < count; color++) {
    if (preloaded.has(color)) continue
    preloaded.add(color)
    CAT_ART[color].forEach(src => { const image = new Image(); image.src = src })
  }
}
