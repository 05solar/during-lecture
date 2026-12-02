import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
const source = buildSync({ entryPoints: ['src/pages/GateRushGame/engine.ts'], bundle: true, write: false, platform: 'node', format: 'esm' }).outputFiles[0].text
const { createRun, stepRun, applyOperation, formation, MAX_GUNS, ROAD_LIMIT, FIXED_STEP } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const tick = (g, direction = 0, target = null) => stepRun(g, FIXED_STEP, direction, target)
const quiet = () => { const g = createRun('playing'); g.nextWave = 18; g.nextBoss = 3; return g }

test('gate arithmetic is integral, bounded and always leaves one gun', () => {
  assert.equal(applyOperation(7, { kind: 'add', value: 4 }), 11)
  assert.equal(applyOperation(7, { kind: 'multiply', value: 3 }), 21)
  assert.equal(applyOperation(7, { kind: 'divide', value: 2 }), 3)
  assert.equal(applyOperation(2, { kind: 'subtract', value: 5 }), 1)
  assert.equal(applyOperation(30, { kind: 'multiply', value: 3 }), MAX_GUNS)
})
test('crossing resolves exactly one half once, including the center boundary', () => {
  for (const [x, expected] of [[-0.01, 7], [0, 1], [2, 1]]) {
    const g = quiet(); g.distance = 33.95; g.x = x; tick(g)
    assert.equal(g.guns, expected); assert.equal(g.gates[0].passed, true)
    for (let i = 0; i < 50; i++) tick(g)
    assert.equal(g.guns, expected)
  }
})
test('ready, paused and ended states freeze; horizontal controls and formation stay on the road', () => {
  for (const phase of ['ready', 'paused', 'won', 'lost']) {
    const g = createRun(phase), before = JSON.stringify(g); tick(g, 1); assert.equal(JSON.stringify(g), before)
  }
  const g = quiet()
  for (let i = 0; i < 90; i++) tick(g, 1)
  assert.equal(g.x, ROAD_LIMIT)
  for (let i = 0; i < 120; i++) tick(g, -1)
  assert.equal(g.x, -ROAD_LIMIT)
  for (let count = 1; count <= MAX_GUNS; count++) for (let i = 0; i < count; i++) assert.ok(Math.abs(formation(i, count).x) + ROAD_LIMIT < 5.8)
})
test('each visible gun fires, swept bullets damage once and defeat awards exactly one kill', () => {
  const g = quiet(); g.guns = 12; g.x = 0
  tick(g); assert.equal(g.bullets.length, 12)
  g.bullets = [{ id: 100, x: 0, at: 9.7, vx: 0 }]; g.fireIn = 10
  g.enemies = [{ id: 200, x: 0, at: 10, hp: 1, maxHp: 1, boss: false, sector: 0, flash: 0, attack: 0 }]
  tick(g); assert.equal(g.kills, 1); assert.equal(g.score, 50); assert.equal(g.enemies.length, 0); assert.equal(g.bullets.length, 0)
  tick(g); assert.equal(g.kills, 1)
})
test('damage grants invulnerability, reduces firepower, and terminates at zero health', () => {
  const g = quiet(); g.guns = 10; g.x = 0
  const hit = () => { g.hazards = [{ id: g.nextId++, x: 0, at: g.distance + 0.2 }]; tick(g) }
  hit(); assert.equal(g.hp, 2); assert.equal(g.guns, 8)
  hit(); assert.equal(g.hp, 2)
  g.invincible = 0; hit(); assert.equal(g.hp, 1)
  g.invincible = 0; hit(); assert.equal(g.phase, 'lost'); assert.equal(g.hp, 0)
})
test('a full skilled run clears all gates and three bosses without exceeding pool budgets', () => {
  const g = createRun('playing')
  let maxBullets = 0, maxParticles = 0, maxEnemies = 0
  for (let frame = 0; frame < 60 * 180 && g.phase === 'playing'; frame++) {
    const gate = g.gates.find(gate => !gate.passed)
    const boss = g.enemies.find(e => e.boss && e.at - g.distance < 35)
    let target = 0
    if (gate && gate.at - g.distance < 48 && !boss) target = applyOperation(g.guns, gate.left) >= applyOperation(g.guns, gate.right) ? -2.6 : 2.6
    if (boss) {
      // Sweep the arena to evade aimed volleys while the formation keeps shooting.
      target = Math.sin(g.time * 1.25) * 3.5
    }
    tick(g, 0, target)
    maxBullets = Math.max(maxBullets, g.bullets.length); maxParticles = Math.max(maxParticles, g.particles.length); maxEnemies = Math.max(maxEnemies, g.enemies.length)
  }
  assert.equal(g.phase, 'won', JSON.stringify({ phase: g.phase, hp: g.hp, guns: g.guns, bosses: g.bosses, time: g.time, distance: g.distance }))
  assert.equal(g.bosses, 3); assert.equal(g.gates.filter(gate => gate.passed).length, 9)
  assert.ok(g.score > 10000); assert.ok(maxBullets <= 700); assert.ok(maxParticles <= 240); assert.ok(maxEnemies < 90)
})
test('fresh runs reset every mutable collection and prior runs cannot leak progress', () => {
  const previous = createRun('playing'); for (let i = 0; i < 250; i++) tick(previous)
  const fresh = createRun('playing'); assert.equal(fresh.guns, 3); assert.equal(fresh.distance, 0); assert.equal(fresh.score, 0)
  assert.ok(fresh.gates.every(g => !g.passed)); assert.notEqual(fresh.gates, previous.gates)
})
