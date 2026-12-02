// Preserve transparency while compressing the extracted sprites and composing the game cover.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage()
  const convert = async (input, mime, output) => {
    const src = `data:${mime};base64,${readFileSync(new URL(input, import.meta.url)).toString('base64')}`
    const encoded = await page.evaluate(async src => {
      const image = new Image()
      image.src = src
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', .92).split(',')[1]
    }, src)
    writeFileSync(new URL(output, import.meta.url), Buffer.from(encoded, 'base64'))
  }
  for (const name of ['ginger', 'cream', 'slate', 'rose', 'sage', 'lilac']) await convert(`${name}.png`, 'image/png', `${name}.webp`)
  await import('./build-assets.mjs')
  await convert('cover.svg', 'image/svg+xml', 'cover.webp')
  console.log('Prepared six transparent WebP sprites and the game cover.')
} finally { await browser.close() }
