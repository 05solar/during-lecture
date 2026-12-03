import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
const source = buildSync({ entryPoints: ['src/pages/GateRushGame/engine.ts'], bundle: true, write: false, platform: 'node', format: 'esm' }).outputFiles[0].text
const { createRun, createCampaignRun, buildStage, stepRun, applyOperation, formationLayout, formatCount, gateLabel, ROAD_LIMIT, FIXED_STEP, VOLLEY_SAMPLES } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const tick = (g, direction = 0, target = null) => stepRun(g, FIXED_STEP, direction, target)
const quiet = () => { const g = createRun('playing'); g.pending = []; return g }
const enemy = (hp, at, boss = false, x = 0, id = 1000) => ({ id, x, at, hp, maxHp: hp, boss, sector: 0, flash: 0 })

test('uncapped arithmetic stays exact beyond safe integers, supports floor division and can reach zero', () => {
  assert.equal(applyOperation(48n, { kind: 'multiply', value: 3n }), 144n)
  const huge = 10n ** 100n + 7n
  assert.equal(applyOperation(huge, { kind: 'multiply', value: 9n }), huge * 9n)
  assert.equal(applyOperation(huge, { kind: 'add', value: 37n }), huge + 37n)
  assert.equal(applyOperation(7n, { kind: 'divide', value: 2n }), 3n)
  assert.equal(applyOperation(2n, { kind: 'subtract', value: 5n }), 0n)
  assert.ok(!formatCount(huge).includes('Infinity'))
  assert.ok(gateLabel({kind:'subtract',value:huge}).length<24)
})
test('each gate resolves exactly one side once; negative gates can end a run', () => {
  for (const [x, expected] of [[-0.01, 7n], [0, 1n], [2, 1n]]) {
    const g = quiet(); g.distance = 33.95; g.x = x; tick(g)
    assert.equal(g.guns, expected); assert.equal(g.stage.gates[0].passed, true)
    for (let i = 0; i < 40; i++) tick(g)
    assert.equal(g.guns, expected)
  }
  const g = quiet(); g.guns = 1n; g.x = 2; g.distance = 33.95; tick(g)
  assert.equal(g.guns, 0n); assert.equal(g.phase, 'lost')
})
test('stage generation increases gate counts, addition values, multipliers and has unique ordered identifiers', () => {
  let stage = buildStage(0), previousAddition = 0n, previousMultiplier = 0n
  const ids = new Set()
  for (let i = 0; i < 15; i++) {
    assert.equal(stage.gates.length, i + 3)
    const operations = stage.gates.flatMap(g => [g.left, g.right])
    const addition = operations.find(op => op.kind === 'add').value
    const multiplier = operations.filter(op => op.kind === 'multiply').reduce((n, op) => op.value > n ? op.value : n, 0n)
    assert.ok(addition > previousAddition); assert.ok(multiplier >= previousMultiplier)
    stage.gates.forEach(gate => { assert.ok(!ids.has(gate.id)); ids.add(gate.id); assert.ok(gate.at > stage.start && gate.at < stage.end) })
    assert.equal(stage.waves.filter(w => w.boss).length, 1)
    previousAddition = addition; previousMultiplier = multiplier
    stage = buildStage(i + 1, stage.end, stage.expectedGuns)
  }
})
test('paused and ended states freeze; movement stays bounded and formations keep growing sideways', () => {
  for (const phase of ['ready', 'paused', 'lost']) { const g = createRun(phase), before = structuredClone(g); tick(g, 1); assert.deepEqual(g, before) }
  const g = quiet(); for (let i = 0; i < 90; i++) tick(g, 1); assert.equal(g.x, ROAD_LIMIT)
  for (let i = 0; i < 120; i++) tick(g, -1); assert.equal(g.x, -ROAD_LIMIT)
  let width = 0
  for (const count of [3n, 48n, 144n, 1000n, 10000n, 10n ** 100n, 10n ** 1000n]) { const layout = formationLayout(count); assert.ok(layout.width > width); assert.ok(Number.isFinite(layout.width)); width = layout.width }
})

test('every campaign and endless stage contains a real two-loss choice with a survivable planned route', () => {
  const stages = Array.from({length:120},(_,i)=>createCampaignRun(i+1).stage)
  let endless = buildStage(0)
  for (let i=0;i<25;i++) { stages.push(endless); endless=buildStage(i+1,endless.end,endless.expectedGuns) }
  for (const stage of stages) {
    const losses = stage.gates.filter(g=>[g.left,g.right].every(op=>['subtract','divide'].includes(op.kind)))
    assert.ok(losses.length>0,`stage ${stage.index} needs two-loss choices`)
    for (const gate of losses) {
      assert.equal(gate.left.kind==='divide'?gate.left.value>1n:gate.left.value>0n,true)
      assert.equal(gate.right.kind==='divide'?gate.right.value>1n:gate.right.value>0n,true)
      for (const x of [-2,2]) {
        const g=quiet(); g.guns=1000n; g.x=x; g.distance=gate.at-.01; g.gates=[structuredClone(gate)]
        g.stage={...stage,end:gate.at+100}; const chosen=x<0?gate.left:gate.right
        tick(g); assert.equal(g.guns,applyOperation(1000n,chosen)); assert.ok(g.guns<1000n)
      }
    }
    assert.ok(stage.expectedGuns>0n)
  }
})
test('volley samples preserve every gun and do not cap aggregate damage', () => {
  for (const count of [12n, 144n, 10000n, 10n ** 100n + 17n]) {
    const g = quiet(); g.guns = count; tick(g)
    assert.equal(g.bullets.reduce((sum, bullet) => sum + bullet.damage, 0n), count)
    assert.ok(g.bullets.length <= VOLLEY_SAMPLES)
  }
  const g = quiet(); g.fireIn = 10; g.x = 0
  g.bullets = [{ id: 1, x: 0, at: 9.7, vx: 0, damage: 12345n }]
  g.enemies = [enemy(12346n, 10)]
  tick(g); assert.equal(g.enemies[0].hp, 1n); assert.equal(g.bullets.length, 0)
})
test('contact costs exactly remaining enemy durability once, without health or invulnerability', () => {
  for (const boss of [false, true]) {
    const g = quiet(); g.x = 0; g.guns = 100n; g.fireIn = 10
    g.enemies = [enemy(30n, 0.1, boss)]
    tick(g); assert.equal(g.guns, 70n); assert.equal(g.phase, 'playing'); assert.equal(g.enemies.length, 0)
    assert.ok(!('hp' in g)); assert.equal(g.kills, 0); assert.equal(g.bosses, 0)
    tick(g); assert.equal(g.guns, 70n)
    g.enemies = [enemy(7n, g.distance + 0.1, false, 0, 1001), enemy(9n, g.distance + 0.1, false, 0, 1002)]
    tick(g); assert.equal(g.guns, 54n)
  }
})
test('shooting before contact reduces the exact loss; destroyed bosses do not collide or award twice', () => {
  const g = quiet(); g.x = 0; g.guns = 100n; g.fireIn = 10
  g.enemies = [enemy(30n, 0.1, true)]; g.bullets = [{ id: 1, x: 0, at: -0.5, vx: 0, damage: 12n }]
  tick(g); assert.equal(g.guns, 82n)
  g.enemies = [enemy(12n, g.distance + 0.1, true)]
  g.bullets = [{ id: 2, x: 0, at: g.distance - 0.5, vx: 0, damage: 12n }]
  tick(g); assert.equal(g.guns, 82n); assert.equal(g.kills, 1); assert.equal(g.bosses, 1)
  const score = g.score; tick(g); assert.equal(g.score, score)
})
test('bosses never stop forward motion; dodged bosses and stage exits require no kill', () => {
  const g = quiet(); g.enemies = [enemy(100000n, 26, true)]; g.fireIn = 10; g.x = -4.25
  const before = g.distance; tick(g); assert.ok(g.distance > before)
  g.enemies = [enemy(100000n, g.distance + 0.1, true)]; tick(g)
  assert.equal(g.guns, 3n); assert.equal(g.phase, 'playing')
  g.distance = g.stage.end - 0.01; g.gates = []; g.enemies = []
  tick(g); assert.equal(g.stage.index, 1); assert.equal(g.bosses, 0); assert.equal(g.phase, 'playing')
  assert.equal(g.stage.gates.length, 4); assert.equal(g.nextStage.gates.length, 5)
})
test('zero guns ends the run and terminal updates cannot generate new guns', () => {
  const g = quiet(); g.x = 0; g.fireIn = 10; g.enemies = [enemy(1000n, 0.1, true)]
  tick(g); assert.equal(g.phase, 'lost'); assert.equal(g.guns, 0n)
  const before = structuredClone(g); tick(g); assert.deepEqual(g, before)
})
test('a real long run crosses eight stages, grows past 48 and retires old entities', () => {
  const g = createRun('playing')
  for (let frame = 0; frame < 60 * 360 && g.phase === 'playing' && g.stage.index < 8; frame++) {
    const gate = g.gates.find(gate => !gate.passed)
    const boss = g.enemies.find(e => e.boss && e.at - g.distance < 42)
    let target = boss?.x ?? 0
    if (gate && gate.at - g.distance < 40) target = applyOperation(g.guns, gate.left) >= applyOperation(g.guns, gate.right) ? -2.6 : 2.6
    else if (boss && boss.at - g.distance < 10) target = boss.x >= 0 ? -4.25 : 4.25
    tick(g, 0, target)
  }
  assert.equal(g.phase, 'playing', `stage ${g.stage.index + 1}, distance ${g.distance}, guns ${g.guns}`)
  assert.equal(g.stage.index, 8); assert.ok(g.peak > 10000n)
  assert.ok(g.gates.length < 30); assert.ok(g.pending.length < 30); assert.ok(g.bullets.length < 1200)
})

test('120 deterministic missions have distinct gates, bounded durations, and can all be cleared by a real pilot', () => {
  const signatures = new Set(), results = []
  for (let id = 1; id <= 120; id++) {
    const g = createCampaignRun(id, 'playing'), again = createCampaignRun(id, 'playing')
    assert.deepEqual(g.stage, again.stage)
    signatures.add(JSON.stringify(g.stage.gates.map(({at,left,right})=>({at,left,right})), (_, value) => typeof value === 'bigint' ? value.toString() : value))
    assert.equal(g.stage.gates.length, g.mission.gateCount)
    assert.ok(g.stage.gates.length >= 3 && g.stage.gates.length <= 10)
    for (let frame = 0; frame < 60 * 90 && g.phase === 'playing'; frame++) {
      const gate = g.gates.find(gate => !gate.passed), boss = g.enemies.find(e => e.boss && e.at - g.distance < 60)
      let target = boss?.x ?? 0
      if (gate && gate.at - g.distance < 40) target = applyOperation(g.guns, gate.left) >= applyOperation(g.guns, gate.right) ? -2.6 : 2.6
      else if (boss && boss.at - g.distance < 10) target = boss.x >= 0 ? -4.25 : 4.25
      tick(g, 0, target)
    }
    assert.equal(g.phase, 'cleared', `mission ${id}, guns ${g.guns}, distance ${g.distance}`)
    assert.equal(g.distance, g.stage.end); assert.ok(g.time < 60)
    const frozen = structuredClone(g); tick(g, 1); assert.deepEqual(g, frozen)
    results.push({ id, boss: g.bosses, collisions: g.collisions })
  }
  assert.equal(signatures.size, 120)
  assert.ok(results.filter(r => r.boss > 0).length > 100, 'Most bosses must be beatable with good gate choices')
})

const progressSource = buildSync({ entryPoints: ['src/pages/GateRushGame/progress.ts'], bundle: true, write: false, platform: 'node', format: 'esm' }).outputFiles[0].text
const { restoreProgress, freshProgress, recordMission, isUnlocked, starRating, campaignTotals } = await import(`data:text/javascript;base64,${Buffer.from(progressSource).toString('base64')}`)
test('campaign progress unlocks successors, preserves best records, validates storage and rates achievements', () => {
  const fresh = freshProgress()
  assert.equal(Array.from({length:120},(_,i)=>i+1).filter(id=>isUnlocked(id,fresh)).length,8)
  assert.equal(isUnlocked(2,fresh),false)
  const first = recordMission(fresh,1,{stars:3,score:500,seconds:24,peak:'120'})
  const second = recordMission(first,1,{stars:1,score:600,seconds:30,peak:'80'})
  assert.deepEqual(second.records['1'],{stars:3,score:600,seconds:24,peak:'120'})
  assert.equal(isUnlocked(2,second),true); assert.equal(second.selected,2)
  assert.deepEqual(restoreProgress(JSON.stringify(second)),second)
  assert.deepEqual(campaignTotals(second),{cleared:1,stars:3,score:600})
  assert.equal(starRating(1,0),3); assert.equal(starRating(0,0),2); assert.equal(starRating(1,4),2); assert.equal(starRating(0,4),1)
  assert.deepEqual(restoreProgress('{bad'),fresh)
  const bad = restoreProgress(JSON.stringify({version:1,selected:999,records:{1:{stars:8},'__proto__':{stars:3}},settings:{quality:'broken',volume:4,sound:true}}))
  assert.deepEqual(bad.records,{}); assert.equal(bad.selected,1); assert.equal(bad.settings.quality,'auto'); assert.equal(bad.settings.volume,1)
})
