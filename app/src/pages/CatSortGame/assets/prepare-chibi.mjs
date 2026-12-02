import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const names = ['ginger','cream','slate','rose','sage','lilac','cocoa','sky','tuxedo','calico']
const poses = ['idle','blink','crouch','jump','land','happy']
const browser = await chromium.launch({headless:true})
try {
  const page = await browser.newPage()
  async function convert(input,mime,output) {
    const source = `data:${mime};base64,${readFileSync(new URL(input,import.meta.url)).toString('base64')}`
    const encoded = await page.evaluate(async src => {
      const image = new Image(); image.src = src; await image.decode()
      const canvas = document.createElement('canvas'); canvas.width=image.naturalWidth; canvas.height=image.naturalHeight
      canvas.getContext('2d').drawImage(image,0,0)
      return canvas.toDataURL('image/webp',.93).split(',')[1]
    },source)
    writeFileSync(new URL(output,import.meta.url),Buffer.from(encoded,'base64'))
  }
  for (const name of names) for (const pose of poses) await convert(`chibi/${name}-${pose}.png`,'image/png',`chibi/${name}-${pose}.webp`)
  await import('./build-themes.mjs')
  await convert('cover.svg','image/svg+xml','cover.webp')
  console.log('Prepared 60 pose sprites, six room themes, and the 10-cat cover.')
} finally { await browser.close() }
