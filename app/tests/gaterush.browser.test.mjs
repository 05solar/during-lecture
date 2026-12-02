import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

let server, browser, context, page, base
const errors = []
before(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' }); await server.listen()
  base = `http://127.0.0.1:${server.httpServer.address().port}`
  browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] })
})
after(async () => { await browser?.close(); await server?.close() })
beforeEach(async () => {
  errors.length = 0; context = await browser.newContext({ viewport: { width: 1280, height: 960 } }); page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.clock.install({ time: new Date('2026-12-02T12:00:00Z') }); await page.clock.pauseAt(new Date('2026-12-02T12:00:01Z'))
})
afterEach(async () => { await context.close(); assert.deepEqual(errors, []) })
const goto = async () => { await page.goto(`${base}/#/game/gaterush`); await page.getByRole('button', { name: '달리기 시작', exact: true }).waitFor(); await page.clock.runFor(100) }
const stat = key => page.locator('.gate-rush__stage').getAttribute(`data-${key}`)

test('home card opens a real WebGL canvas; ready and portrait screens fit', async () => {
  await page.goto(base); await page.locator('a.game-card[href="#/game/gaterush"]').click()
  await page.getByRole('button', { name: '달리기 시작', exact: true }).waitFor(); await page.clock.runFor(150)
  assert.equal(await page.locator('.gate-rush canvas').count(), 1)
  assert.ok(await page.locator('.gate-rush canvas').evaluate(c => !!c.getContext('webgl2')))
  assert.equal(await page.locator('.gate-rush__health').count(), 0)
  assert.equal(await page.locator('.gate-rush canvas').getAttribute('data-camera-height'), '19')
  await page.screenshot({ path: join(tmpdir(), 'gaterush-desktop-ready.png'), fullPage: true })
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 }); await page.clock.runFor(100)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.waitForFunction(height => document.querySelector('.gate-rush canvas')?.dataset.cameraHeight === height, width < 400 ? '23' : '19', { polling: 100 })
    const stage = await page.locator('.gate-rush__stage').boundingBox(), button = await page.getByRole('button', { name: '달리기 시작', exact: true }).boundingBox()
    assert.ok(button.x >= stage.x && button.x + button.width <= stage.x + stage.width, JSON.stringify({ width, stage, button }))
    assert.ok(button.y > stage.y && button.y + button.height < stage.y + stage.height)
  }
  await page.setViewportSize({ width: 390, height: 844 }); await page.clock.runFor(100)
  await page.screenshot({ path: join(tmpdir(), 'gaterush-mobile-ready.png'), fullPage: true })
})
test('automatic run resolves gates, keyboard moves, pause freezes and restart resets', async () => {
  await goto(); await page.getByRole('button', { name: '달리기 시작', exact: true }).click(); await page.clock.runFor(4200)
  assert.equal(await stat('guns'), '7')
  await page.keyboard.down('ArrowRight'); await page.clock.runFor(650); await page.keyboard.up('ArrowRight')
  assert.ok(Number(await stat('x')) > 2)
  await page.clock.runFor(5700); assert.equal(await stat('guns'), '14')
  await page.screenshot({ path: join(tmpdir(), 'gaterush-desktop-play.png'), fullPage: true })
  await page.keyboard.press('p'); assert.equal(await stat('phase'), 'paused')
  const distance = await stat('distance'); await page.clock.runFor(1500); assert.equal(await stat('distance'), distance)
  await page.getByRole('button', { name: '계속 달리기', exact: true }).click(); await page.clock.runFor(250)
  assert.ok(Number(await stat('distance')) > Number(distance))
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.equal(await stat('phase'), 'paused')
  await page.getByRole('button', { name: '처음부터 다시', exact: true }).click(); assert.equal(await stat('guns'), '3')
  assert.equal(await stat('distance'), '0')
  await page.getByRole('link', { name: '목록으로' }).click(); await page.locator('a.game-card[href="#/game/gaterush"]').click()
  await page.getByRole('button', { name: '달리기 시작', exact: true }).waitFor(); assert.equal(await page.locator('.gate-rush canvas').count(), 1)
})
test('mobile dragging and canceling controls work with reduced motion', async () => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto(); await page.getByRole('button', { name: '달리기 시작', exact: true }).click()
  const stage = page.locator('.gate-rush__stage'), bounds = await stage.boundingBox()
  await page.mouse.move(bounds.x + 80, bounds.y + 350); await page.mouse.down(); await page.mouse.move(bounds.x + 240, bounds.y + 350)
  await page.clock.runFor(650); await page.mouse.up(); assert.ok(Number(await stat('x')) > 2)
  const left = page.getByRole('button', { name: '왼쪽으로 이동', exact: true })
  await left.dispatchEvent('pointerdown', { pointerId: 1, pointerType: 'touch' }); await page.clock.runFor(400)
  await left.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'touch' }); await page.clock.runFor(120)
  const x = await stat('x'); await page.clock.runFor(300); assert.equal(await stat('x'), x)
  await page.clock.runFor(3500)
  await page.screenshot({ path: join(tmpdir(), 'gaterush-mobile-play.png'), fullPage: true })
})
test('WebGL unavailable shows an actionable fallback instead of a blank page', async () => {
  await page.addInitScript(() => { const original = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...args) { return String(kind).startsWith('webgl') ? null : original.call(this, kind, ...args) } })
  await page.goto(`${base}/#/game/gaterush`)
  await page.getByRole('button', { name: '화면 다시 열기', exact: true }).waitFor()
  assert.ok(await page.getByText('브라우저의 하드웨어 가속을', { exact: false }).isVisible())
})

test('continuous stages grow firepower past 48, increase gate counts and save a voluntarily ended run', { timeout: 300000 }, async () => {
  // Exercise the fixed-step simulation at a 30 Hz display rate on software WebGL.
  await page.addInitScript(() => {
    window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), 1000 / 30)
    window.cancelAnimationFrame = id => window.clearTimeout(id)
  })
  await page.setViewportSize({ width: 640, height: 760 })
  await goto(); await page.getByRole('button', { name: '달리기 시작', exact: true }).click()
  const stage = page.locator('.gate-rush__stage')
  const bounds = await stage.boundingBox()
  let elapsed = 0, bossCaptured = false, armyCaptured = false
  let previousDistance = 0, previousStage = 1
  for (let i = 0; i < 300 && await stat('phase') === 'playing' && Number(await stat('stage')) < 4; i++) {
    let target = 0
    const next = await page.locator('.gate-rush__next').count() ? await page.locator('.gate-rush__next').innerText() : ''
    const options = next.match(/[+×−÷]\d+/g), distance = Number(next.match(/(\d+)m/)?.[1] ?? 999)
    const guns = BigInt(await stat('guns'))
    const result = text => ({ '+': () => guns + BigInt(text.slice(1)), '×': () => guns * BigInt(text.slice(1)), '−': () => guns - BigInt(text.slice(1)), '÷': () => guns / BigInt(text.slice(1)) })[text[0]]()
    if (options && distance < 40) target = result(options[0]) >= result(options[1]) ? -2.6 : 2.6
    if (await page.locator('.gate-rush__boss').count()) {
      if (Number(await page.locator('.gate-rush__boss').getAttribute('data-distance')) < 10) target = Math.sin(elapsed * 0.65) >= 0 ? -4.25 : 4.25
      if (!bossCaptured && Number(await stat('distance')) > 140) {
        await page.screenshot({ path: join(tmpdir(), 'gaterush-boss.png'), fullPage: true }); bossCaptured = true
      }
    }
    const x = Number(await stat('x')), origin = bounds.x + bounds.width / 2, y = bounds.y + bounds.height * 0.65
    await page.mouse.move(origin, y); await page.mouse.down(); await page.mouse.move(origin + (target - x) / 16 * bounds.width, y)
    await page.clock.runFor(400); await page.mouse.up(); elapsed += 0.4
    const currentDistance = Number(await stat('distance')), currentStage = Number(await stat('stage'))
    assert.ok(currentDistance > previousDistance, 'Forward motion must never stop for a boss')
    previousDistance = currentDistance
    if (currentStage > previousStage) {
      assert.ok((await page.locator('.gate-rush__gate-count').innerText()).includes(`/ ${currentStage + 2}`))
      previousStage = currentStage
    }
    if (i % 50 === 0) console.log(`Gate Rush full round: ${await stat('distance')}m, ${await stat('guns')} guns, ${await stat('phase')}`)
    if (!armyCaptured && BigInt(await stat('guns')) > 144n) {
      assert.ok(Number(await page.locator('.gate-rush canvas').getAttribute('data-gun-models')) > 48)
      assert.ok(Number(await page.locator('.gate-rush canvas').getAttribute('data-formation-width')) > 6)
      await page.screenshot({ path: join(tmpdir(), 'gaterush-army.png'), fullPage: true }); armyCaptured = true
    }
  }
  assert.equal(await stat('phase'), 'playing'); assert.equal(await stat('stage'), '4')
  assert.ok(bossCaptured); assert.ok(armyCaptured)
  assert.ok(BigInt(await stat('guns')) > 48n)
  assert.ok(Number(await page.locator('.gate-rush canvas').getAttribute('data-label-textures')) < 100)
  await page.keyboard.press('p')
  await page.setViewportSize({ width: 320, height: 844 }); await page.clock.runFor(100)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  await page.getByRole('button', { name: '계속 달리기', exact: true }).click(); await page.clock.runFor(100)
  await page.screenshot({ path: join(tmpdir(), 'gaterush-mobile-army.png'), fullPage: true })
  await page.keyboard.press('p'); await page.getByRole('button', { name: '기록 마치기', exact: true }).click(); await page.clock.runFor(100)
  assert.equal(await stat('phase'), 'lost')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('minigame-arcade:best-scores') ?? '{}').gaterush)
  assert.ok(saved > 5000)
  await page.screenshot({ path: join(tmpdir(), 'gaterush-result.png'), fullPage: true })
  await page.reload(); await page.getByRole('button', { name: '달리기 시작', exact: true }).waitFor()
  assert.equal(Number((await page.locator('.game-page__best-value').innerText()).replaceAll(',', '')), saved)
})
