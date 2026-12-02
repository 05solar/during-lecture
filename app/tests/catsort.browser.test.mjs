import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const levels = JSON.parse(readFileSync('src/pages/CatSortGame/levels.json', 'utf8'))
const key = 'minigame-arcade:catsort:v3'
let server, browser, context, page, base
const errors = []
before(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
  await server.listen()
  base = `http://127.0.0.1:${server.httpServer.address().port}`
  browser = await chromium.launch({ headless: true })
})
after(async () => { await browser?.close(); await server?.close() })
beforeEach(async () => {
  errors.length = 0
  context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, hasTouch: true })
  page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
})
afterEach(async () => { await context.close(); assert.deepEqual(errors, []) })
const goto = async () => { await page.goto(`${base}/#/game/catsort`); await page.locator('.catsort__row').first().waitFor() }
const row = index => page.locator(`[data-row="${index}"]`)
const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key)
const move = async ({ from, to }) => {
  await row(from).click(); await row(to).click()
  await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
}

test('home entry and original art load; desktop and small mobile layouts have no overflow', async () => {
  await page.goto(base)
  const card = page.locator('a.game-card[href="#/game/catsort"]')
  assert.equal(await card.locator('.game-card__tagline').count(), 0)
  await card.click()
  await page.locator('.catsort__row').first().waitFor()
  assert.ok(await page.locator('.catsort img').evaluateAll(images => images.length > 0 && images.every(img => img.complete && img.naturalWidth > 0)))
  assert.equal(await page.locator('.catsort__moves').textContent(), '이동0')
  await page.screenshot({ path: join(tmpdir(), 'catsort-desktop.png'), fullPage: true })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    const cat = await page.locator('.catsort__slot').first().boundingBox()
    assert.ok(cat.width >= 40)
    for (const button of await page.locator('.catsort__toolbar button').all()) assert.ok((await button.boundingBox()).height >= 44)
  }
  await page.screenshot({ path: join(tmpdir(), 'catsort-mobile.png'), fullPage: true })
})

test('selection, illegal moves, touch moves, undo, restart and persisted extra shelf work', async () => {
  await goto()
  await row(0).tap()
  assert.equal(await row(0).getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Escape')
  assert.equal(await row(0).getAttribute('aria-pressed'), 'false')
  await row(0).tap(); await row(1).tap()
  assert.equal((await saved()).moves, 0)
  await page.keyboard.press('Escape')
  const first = levels[0].solution[0]
  await row(first.from).tap(); await row(first.to).tap()
  await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
  const moved = await saved()
  assert.equal(moved.moves, 1)
  await page.reload(); await page.locator('.catsort__row').first().waitFor()
  assert.deepEqual(await saved(), moved)
  await page.getByRole('button', { name: '되돌리기', exact: true }).click()
  assert.deepEqual((await saved()).board, levels[0].board)
  assert.equal((await saved()).moves, 0)
  await page.getByRole('button', { name: '빈 줄 추가', exact: true }).click()
  assert.equal(await page.locator('.catsort__row').count(), levels[0].board.length + 1)
  assert.equal(await page.getByRole('button', { name: '빈 줄 추가', exact: true }).isDisabled(), true)
  await page.reload(); await page.locator('.catsort__row').first().waitFor()
  assert.equal(await page.locator('.catsort__row').count(), levels[0].board.length + 1)
  await page.getByRole('button', { name: '다시 하기', exact: true }).click()
  assert.deepEqual((await saved()).board, levels[0].board)
})

test('full win saves best score, unlocks next stage, restores result and supports keyboard play', async () => {
  await goto()
  for (const step of levels[0].solution) await move(step)
  await page.getByRole('dialog').waitFor()
  assert.equal((await saved()).unlocked, 2)
  const score = 1500 - levels[0].solution.length * 5
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('minigame-arcade:best-scores')).catsort), score)
  assert.equal(await page.locator('.game-page__best-value').textContent(), score.toLocaleString('ko-KR'))
  await page.screenshot({ path: join(tmpdir(), 'catsort-result.png'), fullPage: true })
  await page.reload(); await page.getByRole('dialog').waitFor()
  await page.getByRole('button', { name: '다음 레벨' }).click()
  assert.equal((await saved()).level, 2)
  assert.equal((await saved()).moves, 0)
  const first = levels[1].solution[0]
  await row(first.from).focus(); await page.keyboard.press('Space')
  await row(first.to).focus(); await page.keyboard.press('Enter')
  await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
  assert.equal((await saved()).moves, 1)
  await page.keyboard.press('Control+z')
  assert.equal((await saved()).moves, 0)
})

test('last stage works on mobile with reduced motion and final completion has no out of range level', async () => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await goto()
  const last = levels.length
  await page.evaluate(({key, board, last}) => localStorage.setItem(key, JSON.stringify({level: last, unlocked: last, board, moves: 0, history: []})), {key, board: levels[last - 1].board, last})
  await page.reload(); await row(0).waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  for (const step of levels[last - 1].solution) await move(step)
  await page.getByRole('heading', { name: '모두 모았다!' }).waitFor()
  assert.equal((await saved()).board.length, levels[last - 1].board.length, 'final stage clears without adding any shelf')
  assert.equal((await saved()).moves, levels[last - 1].solution.length)
  assert.equal((await saved()).unlocked, last)
  assert.equal(await page.getByRole('button', { name: '다음 레벨' }).count(), 0)
  await page.getByRole('dialog').getByRole('button', { name: '다시 하기' }).click()
  assert.equal((await saved()).level, last)
  assert.equal((await saved()).moves, 0)
})

test('previous six-slot campaign saves retain the current level and all unlocks when upgraded', async () => {
  await goto()
  await page.evaluate(key => {
    localStorage.removeItem(key)
    localStorage.setItem('minigame-arcade:catsort:v2', JSON.stringify({level:60,unlocked:60,board:Array.from({length:10},(_,i)=>Array(6).fill(i)).concat([[],[]]),moves:42,history:[]}))
  }, key)
  await page.reload(); await row(0).waitFor()
  assert.deepEqual(await saved(), {level:60,unlocked:60,board:levels[59].board,moves:0,history:[]})
  assert.equal(await row(0).locator('.catsort__slot').count(),8)
  await page.reload(); await row(0).waitFor()
  assert.equal((await saved()).level,60)
})

test('corrupt saves and unavailable localStorage do not crash the game', async () => {
  await goto()
  await page.evaluate(key => localStorage.setItem(key, '{broken'), key)
  await page.reload(); await row(0).waitFor()
  assert.equal((await saved()).level, 1)
  await context.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('Storage unavailable') } })
  await page.reload(); await row(0).waitFor()
  for (const step of levels[0].solution) await move(step)
  await page.getByRole('button', { name: '다음 레벨' }).click()
  assert.equal(await page.getByLabel('레벨 선택').inputValue(), '2')
})

test('a tap at the outer end of an empty shelf lands in its innermost slot; jumps stay continuous and append without gaps', async () => {
  await goto()
  // Both sources expose the same color, allowing two consecutive arrivals.
  const board = [[0, 0, 0, 1, 1], [0, 0, 0, 1, 1], [], [1, 1]]
  await page.evaluate(({ key, board }) => localStorage.setItem(key, JSON.stringify({ level: 1, unlocked: 1, board, moves: 0, history: [] })), { key, board })
  await page.reload(); await row(0).waitFor()
  for (const [source, firstSlot] of [[0, 0], [1, 2]]) {
    await row(source).click()
    // Deliberately tap the last slot, not the slot the cat must occupy.
    await row(2).locator('[data-slot="5"]').click()
    const geometries = await page.evaluate(firstSlot => [...document.querySelectorAll('.catsort__flight')].map((sprite, index) => {
      const animation = sprite.getAnimations()[0]
      animation.pause()
      const duration = Number(animation.effect.getTiming().duration)
      const delay = Number(animation.effect.getTiming().delay)
      const rect = element => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
      }
      animation.currentTime = delay
      const start = rect(sprite)
      animation.currentTime = delay + duration * .45
      const middle = rect(sprite)
      animation.currentTime = delay + duration * .82
      const touchdown = rect(sprite)
      animation.currentTime = delay + duration
      const end = rect(sprite)
      const target = rect(document.querySelector(`[data-row="2"] [data-slot="${firstSlot + index}"] img`))
      const images = document.querySelectorAll('[data-row="2"] img').length
      animation.finish()
      return { start, middle, touchdown, end, target, images, delay }
    }), firstSlot)
    assert.equal(geometries.length, 2)
    assert.ok(geometries[1].delay > geometries[0].delay, 'cats should jump in sequence')
    for (const geometry of geometries) {
      assert.equal(geometry.images, firstSlot + 2)
      for (const point of [geometry.touchdown, geometry.end]) {
        for (const axis of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(point[axis] - geometry.target[axis]) < .6, `${axis}: ${point[axis]} vs ${geometry.target[axis]}`)
      }
      assert.ok(geometry.middle.y < (geometry.start.y + geometry.end.y) / 2 - 15)
    }
    await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
    assert.equal(await row(2).locator(`[data-slot="${firstSlot}"] img`).isVisible(), true)
  }
  assert.deepEqual((await saved()).board[2], [1, 1, 1, 1])
  assert.equal((await saved()).moves, 2)
})

test('resizing in flight and reduced motion reveal the cat exactly in the first slot without duplicate moves', async () => {
  await goto()
  const first = levels[0].solution[0]
  await row(first.from).click(); await row(first.to).click()
  // Repeated taps cannot submit a second move during the animation.
  await row(first.to).dispatchEvent('click')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
  assert.equal((await saved()).moves, 1)
  assert.equal(await row(first.to).locator('[data-slot="0"] img').isVisible(), true)
  await page.getByRole('button', { name: '다시 하기', exact: true }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await row(first.from).tap(); await row(first.to).locator('[data-slot="3"]').tap()
  assert.equal(await page.locator('.catsort__flight').count(), 0)
  assert.equal(await row(first.to).locator('[data-slot="0"] img').isVisible(), true)
  assert.equal((await saved()).moves, 1)
})

test('opposing shelves move their aisle-facing cat and pack into the back on desktop and mobile', async () => {
  await goto()
  const board = [[0, 0, 0, 1, 1, 1], [1, 1, 1, 0, 0, 0], [], []]
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.evaluate(({ key, board }) => localStorage.setItem(key, JSON.stringify({ level: 1, unlocked: 1, board, moves: 0, history: [] })), { key, board })
    await page.reload(); await row(0).waitFor()
    const visualCats = index => row(index).locator('.catsort__slot:has(img)').evaluateAll(slots => slots
      .map(slot => ({ slot: Number(slot.dataset.slot), x: slot.getBoundingClientRect().x, y: slot.getBoundingClientRect().y, color: slot.querySelector('img').dataset.cat }))
      .sort((a, b) => a.x - b.x))
    assert.deepEqual((await visualCats(0)).map(cat => cat.slot), [0, 1, 2, 3, 4, 5])
    const rightCats = await visualCats(1)
    assert.deepEqual(rightCats.map(cat => cat.slot), [5, 4, 3, 2, 1, 0])
    assert.ok(rightCats.every(cat => Math.abs(cat.y - rightCats[0].y) < .5), 'reversed slots must remain on one shelf')
    await row(1).click()
    assert.equal(await row(1).locator('.is-lifted').count(), 3)
    assert.ok(await row(1).locator(`[data-slot="${rightCats[0].slot}"]`).evaluate(slot => slot.classList.contains('is-lifted')))
    await row(2).click()
    assert.equal(await page.locator('.catsort__flight').first().getAttribute('data-cat'), rightCats[0].color)
    await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
    assert.deepEqual((await saved()).board[1], [1, 1, 1])
    assert.deepEqual((await saved()).board[2], [0, 0, 0])
    // The empty right shelf accepts cats at its far right, then fills leftward.
    await move({ from: 0, to: 3 })
    const packed = await visualCats(3)
    const rightmostSlot = await row(3).locator('[data-slot="0"]').boundingBox()
    assert.ok(Math.abs(packed[2].x - rightmostSlot.x) < .5)
    assert.deepEqual(packed.map(cat => cat.slot), [2, 1, 0])
    const firstSlot = await row(3).locator('[data-slot="1"]').boundingBox()
    assert.ok(Math.abs(packed[1].x - packed[0].x - firstSlot.width) < .5, 'no gaps between cats')
    // Moving out again removes the whole leftmost group; undo restores all three.
    await move({ from: 3, to: 1 })
    assert.deepEqual((await visualCats(3)).map(cat => cat.slot), [])
    await page.getByRole('button', { name: '되돌리기', exact: true }).click()
    assert.deepEqual((await visualCats(3)).map(cat => cat.slot), [2, 1, 0])
    const beforeReload = (await saved()).board
    await page.reload(); await row(0).waitFor()
    assert.deepEqual((await saved()).board, beforeReload)
    assert.deepEqual((await visualCats(3)).map(cat => cat.slot), [2, 1, 0])
  }
})

test('a three-cat selection only moves the one that fits, with one move and one undo', async () => {
  await goto()
  const board = [[0, 0, 0, 1, 1, 1], [2, 2, 2, 2, 1], [0, 0, 0, 1, 1], [2, 2], []]
  await page.evaluate(({ key, board }) => localStorage.setItem(key, JSON.stringify({ level: 2, unlocked: 2, board, moves: 0, history: [] })), { key, board })
  await page.reload(); await row(0).waitFor()
  await row(0).click()
  assert.equal(await row(0).locator('.is-lifted').count(), 3)
  await row(1).click()
  assert.equal(await page.locator('.catsort__flight').count(), 1)
  await row(1).dispatchEvent('click')
  assert.equal(await page.getByRole('button', { name: '다시 하기', exact: true }).isDisabled(), true)
  await page.locator('.catsort__flight').first().waitFor({ state: 'detached' })
  assert.deepEqual((await saved()).board.slice(0, 2), [[0, 0, 0, 1, 1], [2, 2, 2, 2, 1, 1]])
  assert.equal((await saved()).moves, 1)
  await page.getByRole('button', { name: '되돌리기', exact: true }).click()
  assert.deepEqual((await saved()).board, board)
  assert.equal((await saved()).moves, 0)
})

test('six campaign backgrounds and 6/7/8-slot shelves render all ten cats without overflow', async () => {
  await goto()
  const backgrounds = new Set()
  for (const level of [1,11,21,31,41,60]) {
    const config = levels[level-1]
    await page.evaluate(({key,level,board}) => localStorage.setItem(key,JSON.stringify({level,unlocked:60,board,moves:0,history:[]})),{key,level,board:config.board})
    await page.reload(); await row(0).waitFor()
    assert.equal(await page.locator('.catsort').getAttribute('data-capacity'),String(config.capacity))
    assert.equal(await page.locator('.catsort__row').count(),config.colors+2)
    assert.equal(await row(0).locator('.catsort__slot').count(),config.capacity)
    backgrounds.add(await page.locator('.catsort__stage').evaluate(stage=>getComputedStyle(stage).backgroundImage))
    assert.equal(await page.locator('.catsort__slot img').count(),config.colors*config.capacity)
    assert.ok(await page.locator('.catsort__slot img').evaluateAll(images=>images.every(image=>image.complete && image.naturalWidth===192)))
  }
  assert.equal(backgrounds.size,6)
  await page.screenshot({path:join(tmpdir(),'catsort-stage60-desktop.png'),fullPage:true})
  for (const width of [900,768,600,521,520,390,320]) {
    await page.setViewportSize({width,height:844})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
    assert.ok((await row(0).locator('.catsort__slot').first().boundingBox()).width>=32)
  }
  await page.screenshot({path:join(tmpdir(),'catsort-stage60-mobile.png'),fullPage:true})
})

test('movement uses distinct drawn poses and a completed eight-cat row celebrates before the final result', async () => {
  await goto()
  const board = [Array(7).fill(0),[0],...Array.from({length:9},(_,i)=>Array(8).fill(i+1)),[]]
  await page.evaluate(({key,board})=>localStorage.setItem(key,JSON.stringify({level:60,unlocked:60,board,moves:0,history:[]})),{key,board})
  await page.reload(); await row(0).waitFor()
  const idle = await row(1).locator('img').getAttribute('src')
  await row(1).click(); await row(0).click()
  await page.waitForFunction(()=>document.querySelector('.catsort__flight')?.getAttribute('data-pose')==='jump')
  const jumping = await page.locator('.catsort__flight').getAttribute('src')
  assert.notEqual(jumping,idle)
  assert.ok(jumping.includes('jump'))
  await page.waitForFunction(()=>document.querySelector('.catsort__flight')?.getAttribute('data-pose')==='land')
  assert.ok((await page.locator('.catsort__flight').getAttribute('src')).includes('land'))
  await page.locator('.catsort__flight').waitFor({state:'detached'})
  assert.equal(await row(0).locator('img[data-pose="happy"]').count(),8)
  assert.equal(await row(0).evaluate(el=>el.classList.contains('is-celebrating')),true)
  assert.equal(await page.getByRole('dialog').count(),0)
  await page.getByRole('dialog').waitFor()
  assert.equal(await row(0).locator('img[data-pose="blink"]').count(),8)
  assert.equal((await saved()).moves,1)
})
