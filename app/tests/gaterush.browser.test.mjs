import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { buildSync } from 'esbuild'
const engineSource=buildSync({entryPoints:['src/pages/GateRushGame/engine.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text
const {buildStage,createCampaignRun,applyOperation}=await import(`data:text/javascript;base64,${Buffer.from(engineSource).toString('base64')}`)

let server, browser, context, page, base
const errors = [], key = 'minigame-arcade:gaterush:campaign:v1'
before(async () => {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' }); await server.listen()
  base = `http://127.0.0.1:${server.httpServer.address().port}`
  browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] })
})
after(async () => { await browser?.close(); await server?.close() })
beforeEach(async () => {
  errors.length = 0; context = await browser.newContext({ viewport: { width: 1440, height: 1080 } }); page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.clock.install({ time: new Date('2026-12-02T12:00:00Z') }); await page.clock.pauseAt(new Date('2026-12-02T12:00:01Z'))
  await page.addInitScript(() => {
    window.requestAnimationFrame = callback => window.setTimeout(() => callback(performance.now()), 1000 / 30)
    window.cancelAnimationFrame = id => window.clearTimeout(id)
  })
})
afterEach(async () => { await context.close(); assert.deepEqual(errors, []) })
const goto = async (loadAssets=true) => { await page.goto(`${base}/#/game/gaterush`); await page.getByRole('button', { name: '작전 시작', exact: true }).waitFor(); if(loadAssets)await actorsReady(); await page.clock.runFor(100) }
const actorsReady = async () => page.waitForFunction(()=>document.querySelector('.gate-rush canvas')?.dataset.actors==='ready',null,{polling:100})
const stat = name => page.locator('.gate-rush__stage').getAttribute(`data-${name}`)
const shot = name => page.screenshot({ path: join(tmpdir(), `gaterush-${name}.png`), fullPage: true })

test('campaign menu shows eight worlds, 120 operations, live previews and locked briefings; fits small screens', async () => {
  await page.goto(base); await page.locator('a.game-card[href="#/game/gaterush"]').click()
  await page.getByRole('button', { name: '작전 시작', exact: true }).waitFor(); await page.clock.runFor(100)
  await page.locator('.rush-worlds > button').nth(7).waitFor(); await actorsReady()
  assert.equal(await page.locator('.rush-worlds > button').count(),8)
  await page.locator('.rush-missions > button').nth(14).waitFor()
  assert.equal(await page.locator('.rush-missions > button').count(),15)
  assert.ok(await page.locator('.gate-rush canvas').evaluate(c => !!c.getContext('webgl2')))
  await shot('campaign-desktop')
  await page.getByRole('button', {name:'01-02 두 갈래 신호 잠김',exact:true}).click()
  assert.equal(await page.getByRole('button',{name:'아직 잠긴 작전'}).isDisabled(),true)
  const kinds = ['coast','canyon','ice','city','factory','deep','orbit','citadel']
  for (let index = 0; index < 8; index++) {
    await page.locator('.rush-worlds > button').nth(index).click(); await page.clock.runFor(80)
    assert.equal(await page.locator('.gate-rush canvas').getAttribute('data-world'),kinds[index])
    assert.equal(await page.getByRole('button',{name:'작전 시작',exact:true}).isEnabled(),true)
  }
  await shot('citadel-menu')
  await page.locator('.rush-worlds > button').nth(6).click(); await page.clock.runFor(100); await shot('orbital-menu')
  for (const width of [390,320,768]) {
    await page.setViewportSize({width,height:844}); await page.clock.runFor(150)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px overflow`)
    const buttons = await page.locator('.rush-missions > button').all()
    for (const button of buttons) { const b = await button.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= width) }
  }
  await page.setViewportSize({width:390,height:844}); await page.clock.runFor(100); await shot('campaign-mobile')
})

test('settings, guide and record menus work with keyboard and persist across reloads', async () => {
  await goto(); await page.getByRole('button',{name:'설정',exact:true}).click()
  await page.getByRole('checkbox').check(); await page.getByLabel('그래픽 품질').selectOption('low')
  await page.getByLabel('효과음 크기',{exact:true}).fill('0.65')
  await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog').isVisible(),false)
  await page.getByRole('button',{name:'플레이 가이드'}).click(); assert.ok(await page.getByText('03 / 총이 곧 생존').isVisible())
  await page.getByRole('button',{name:'확인',exact:true}).click()
  await page.getByRole('button',{name:'기록실',exact:true}).click(); assert.ok(await page.getByText('첫 작전을 완료하면 이곳에 기록이 남습니다.').isVisible())
  await page.getByRole('button',{name:'닫기',exact:true}).click()
  await page.reload(); await page.getByRole('button',{name:'설정',exact:true}).click()
  assert.equal(await page.getByRole('checkbox').isChecked(),true)
  assert.equal(await page.getByLabel('그래픽 품질').inputValue(),'low'); assert.equal(await page.getByLabel('효과음 크기',{exact:true}).inputValue(),'0.65')
  await shot('settings'); await page.getByRole('button',{name:'확인',exact:true}).click()
  await page.getByRole('button',{name:'작전 시작',exact:true}).click(); await actorsReady(); await page.clock.runFor(150)
  assert.equal(await page.locator('.gate-rush canvas').count(),1)
  await page.keyboard.press('p'); assert.equal(await stat('phase'),'paused')
  const distance = await stat('distance'); await page.clock.runFor(1200); assert.equal(await stat('distance'),distance)
  await page.getByRole('button',{name:'계속 달리기',exact:true}).click(); await actorsReady(); await page.clock.runFor(250)
  assert.ok(Number(await stat('distance')) > +distance)
  await page.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.equal(await stat('phase'),'paused')
  await page.getByRole('button',{name:'스테이지 선택',exact:true}).click(); await actorsReady(); await page.clock.runFor(100)
  assert.equal(await page.locator('.gate-rush canvas').count(),1)
})

async function pilot(untilStage = Infinity, maxTicks = 120) {
  const bounds = await page.locator('.gate-rush__stage').boundingBox()
  const course = []
  if(untilStage===Infinity)course.push(createCampaignRun(1).stage)
  else { let s=buildStage(0); for(let i=0;i<5;i++){course.push(s);s=buildStage(i+1,s.end,s.expectedGuns)} }
  let elapsed = 0
  for (let i = 0; i < maxTicks && await stat('phase') === 'playing' && Number(await stat('stage')) < untilStage; i++) {
    let target = 0
    const actualDistance = Number(await stat('distance')), guns = BigInt(await stat('guns'))
    const gate=course.flatMap(s=>s.gates).find(g=>g.at>actualDistance+.25)
    const boss=course.flatMap(s=>s.waves).find(w=>w.boss&&w.at>actualDistance&&w.at-actualDistance<10)
    if(gate&&gate.at-actualDistance<40)target=applyOperation(guns,gate.left)>=applyOperation(guns,gate.right)?-2.6:2.6
    else if(boss)target=Math.sin(elapsed*.65)>=0?-4.25:4.25
    const x = Number(await stat('x')), origin = bounds.x + bounds.width / 2, y = bounds.y + bounds.height * .65
    await page.mouse.move(origin,y); await page.mouse.down(); await page.mouse.move(origin+(target-x)/16*bounds.width,y)
    await page.clock.runFor(400); await page.mouse.up(); elapsed += .4
    if (i === 22) await shot(untilStage === Infinity ? 'campaign-play' : 'endless-play')
  }
}

test('complete a real campaign mission, save stars, unlock next mission and continue/reload', {timeout:180000}, async () => {
  await goto(); await page.getByRole('button',{name:'작전 시작',exact:true}).click(); await actorsReady(); await page.clock.runFor(100)
  await pilot()
  assert.equal(await stat('phase'),'cleared'); assert.ok(await page.getByRole('heading',{name:'작전 성공'}).isVisible())
  const saved = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)
  assert.ok(saved.records['1'].stars >= 1); assert.equal(saved.selected,2)
  await shot('campaign-cleared')
  await page.getByRole('button',{name:'다음 작전',exact:true}).click(); await actorsReady(); await page.clock.runFor(200)
  assert.equal(await stat('stage'),'2'); assert.equal(await stat('phase'),'playing')
  assert.ok(Number(await stat('distance')) < 5)
  await page.keyboard.press('p'); await page.getByRole('button',{name:'스테이지 선택',exact:true}).click()
  await page.reload(); await page.getByRole('button',{name:'작전 시작',exact:true}).waitFor()
  assert.equal(await page.locator('.rush-missions > button[aria-pressed=true]').getAttribute('aria-label'),'01-02 두 갈래 신호')
  await page.getByRole('button',{name:'기록실',exact:true}).click(); assert.equal(await page.locator('.rush-records__list > button').count(),1)
})

test('mobile dragging, canceled controls and pause work with reduced motion', async () => {
  await page.setViewportSize({width:390,height:844}); await page.emulateMedia({reducedMotion:'reduce'})
  await goto(); await page.getByRole('button',{name:'작전 시작',exact:true}).click(); await actorsReady(); await page.clock.runFor(100)
  const bounds = await page.locator('.gate-rush__stage').boundingBox()
  await page.mouse.move(bounds.x+80,bounds.y+350); await page.mouse.down(); await page.mouse.move(bounds.x+240,bounds.y+350)
  await page.clock.runFor(650); await page.mouse.up(); assert.ok(Number(await stat('x'))>2)
  await page.locator('.gate-rush__stage').dispatchEvent('pointercancel',{pointerId:1,pointerType:'touch'})
  await page.clock.runFor(120)
  const x = await stat('x'); await page.clock.runFor(300); assert.equal(await stat('x'),x)
  assert.equal(await page.locator('.gate-rush__stage button').count(),2)
  assert.equal((await page.locator('.gate-rush__stage').innerText()).trim(),'')
  assert.equal(await page.locator('.gate-rush canvas').getAttribute('data-camera-height'),'23')
  await shot('campaign-mobile-play')
})

test('WebGL failure is actionable and disabled storage does not block gameplay', async () => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(kind,...args) { return String(kind).startsWith('webgl') ? null : original.call(this,kind,...args) }
    Storage.prototype.setItem = () => { throw new Error('Storage disabled') }
    Storage.prototype.getItem = () => { throw new Error('Storage disabled') }
  })
  await goto(false); await page.getByRole('button',{name:'화면 다시 열기',exact:true}).waitFor()
  await page.getByRole('button',{name:'작전 시작',exact:true}).click()
  await page.getByRole('button',{name:'화면 다시 열기',exact:true}).waitFor()
  assert.ok(await page.getByText('3D 화면을 열 수 없습니다.',{exact:false}).isVisible())
})

test('storage disabled still allows real play and late campaign missions show the final objective', async () => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new Error('Storage disabled') }
    Storage.prototype.getItem = () => { throw new Error('Storage disabled') }
  })
  await goto(); await page.getByRole('button',{name:'작전 시작',exact:true}).click(); await actorsReady(); await page.clock.runFor(500)
  assert.equal(await stat('phase'),'playing'); assert.ok(+await stat('distance')>0)
  await page.keyboard.press('p'); await page.getByRole('button',{name:'스테이지 선택',exact:true}).click()
  await page.locator('.rush-worlds > button').nth(7).click(); await page.locator('.rush-missions > button').nth(14).click()
  assert.ok(await page.getByRole('heading',{name:'구역 수복',exact:true}).isVisible())
  assert.ok((await page.locator('.rush-brief dl').innerText()).includes('10'))
  assert.equal(await page.getByRole('button',{name:'아직 잠긴 작전'}).isDisabled(),true)
})

test('failed character downloads can be retried before a playable run', async () => {
  await page.route('**/*.glb',route=>route.abort())
  await goto(false)
  await page.getByText('캐릭터를 불러오지 못했습니다.',{exact:false}).waitFor()
  await page.unroute('**/*.glb')
  await page.getByRole('button',{name:'화면 다시 열기',exact:true}).click(); await actorsReady()
  await page.getByRole('button',{name:'작전 시작',exact:true}).click(); await actorsReady(); await page.clock.runFor(800)
  assert.equal(await stat('phase'),'playing'); assert.ok(+await stat('distance')>0)
  assert.equal(await page.locator('.gate-rush__stage button').count(),2)
  assert.equal(await page.locator('.gate-rush canvas').getAttribute('data-actors'),'ready')
  assert.ok(+await page.locator('.gate-rush canvas').getAttribute('data-projectiles')>0)
})

test('endless mode still grows past 48 guns, advances without stopping and saves on return', {timeout:240000}, async () => {
  await page.setViewportSize({width:640,height:760}); await goto()
  await page.getByRole('button',{name:'무한 돌파',exact:true}).click(); await page.getByRole('button',{name:'무한 돌파 시작',exact:true}).click()
  await actorsReady(); await page.clock.runFor(100); await pilot(4,300)
  assert.equal(await stat('phase'),'playing'); assert.equal(await stat('stage'),'4'); assert.ok(BigInt(await stat('guns'))>48n)
  assert.ok(Number(await page.locator('.gate-rush canvas').getAttribute('data-gun-models'))>48)
  assert.ok(Number(await page.locator('.gate-rush canvas').getAttribute('data-label-textures'))<100)
  await shot('endless-army'); await page.keyboard.press('p')
  await page.getByRole('button',{name:'스테이지 선택',exact:true}).click()
  const best = await page.evaluate(()=>JSON.parse(localStorage.getItem('minigame-arcade:best-scores')??'{}').gaterush)
  assert.ok(best>5000)
})
