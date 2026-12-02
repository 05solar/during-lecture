// Deterministic 3D runner rules. World distance is independent of rendering.
export type Phase = 'ready' | 'playing' | 'paused' | 'won' | 'lost'
export type Operation = { kind: 'add' | 'multiply' | 'subtract' | 'divide'; value: number }
export type Gate = { id: number; at: number; left: Operation; right: Operation; passed: boolean }
export type Enemy = { id: number; x: number; at: number; hp: number; maxHp: number; boss: boolean; sector: number; flash: number; attack: number }
export type Bullet = { id: number; x: number; at: number; vx: number }
export type Hazard = { id: number; x: number; at: number }
export type Particle = { x: number; at: number; y: number; vx: number; vz: number; vy: number; life: number; color: number }
export type RushState = {
  phase: Phase; distance: number; time: number; x: number; guns: number; peak: number; hp: number;
  score: number; kills: number; bosses: number; gates: Gate[]; enemies: Enemy[]; bullets: Bullet[];
  hazards: Hazard[]; particles: Particle[]; nextId: number; nextWave: number; nextBoss: number;
  fireIn: number; invincible: number; notice: string; noticeTime: number; shotSerial: number; hitSerial: number;
}
export const MAX_GUNS = 48
export const ROAD_LIMIT = 4.25
export const COURSE_LENGTH = 720
export const FIXED_STEP = 1 / 60
const add = (value: number): Operation => ({ kind: 'add', value })
const mul = (value: number): Operation => ({ kind: 'multiply', value })
const sub = (value: number): Operation => ({ kind: 'subtract', value })
const div = (value: number): Operation => ({ kind: 'divide', value })
export const gateLabel = (op: Operation) => `${{ add: '+', multiply: '×', subtract: '−', divide: '÷' }[op.kind]}${op.value}`
export function applyOperation(guns: number, op: Operation): number {
  const value = op.kind === 'add' ? guns + op.value : op.kind === 'multiply' ? guns * op.value : op.kind === 'subtract' ? guns - op.value : Math.floor(guns / op.value)
  return Math.min(MAX_GUNS, Math.max(1, value))
}
export function formation(index: number, count: number): { x: number; back: number } {
  const columns = Math.min(count, 6)
  const row = Math.floor(index / columns)
  const inRow = Math.min(columns, count - row * columns)
  return { x: (index % columns - (inRow - 1) / 2) * 0.43, back: row * 0.48 }
}
export function createRun(phase: Phase = 'ready'): RushState {
  const specs: [number, Operation, Operation][] = [
    [34, add(4), sub(2)], [91, add(3), mul(2)], [157, mul(3), sub(5)],
    [255, div(2), add(8)], [316, mul(2), add(5)], [379, sub(12), mul(3)],
    [477, add(12), div(2)], [539, mul(2), sub(8)], [601, sub(15), add(10)],
  ]
  return { phase, distance: 0, time: 0, x: -2.7, guns: 3, peak: 3, hp: 3, score: 0, kills: 0, bosses: 0,
    gates: specs.map(([at, left, right], id) => ({ id, at, left, right, passed: false })),
    enemies: [], bullets: [], hazards: [], particles: [], nextId: 1, nextWave: 0, nextBoss: 0,
    fireIn: 0, invincible: 0, notice: '', noticeTime: 0, shotSerial: 0, hitSerial: 0 }
}
const waveAt = [60, 79, 116, 136, 180, 199, 280, 300, 341, 361, 402, 422, 502, 523, 564, 585, 628, 649]
const bossAt = [222, 444, 700]
function burst(g: RushState, x: number, at: number, color: number, amount = 10) {
  for (let i = 0; i < amount; i++) {
    const angle = i * 2.39996 + g.nextId
    g.particles.push({ x, at, y: 0.8, vx: Math.cos(angle) * (2 + i % 3), vz: Math.sin(angle) * 3, vy: 3 + i % 4, life: 0.45 + (i % 4) * 0.1, color })
  }
  if (g.particles.length > 220) g.particles.splice(0, g.particles.length - 220)
}
function damage(g: RushState, x: number) {
  if (g.invincible > 0 || g.phase !== 'playing') return
  g.hp--; g.guns = Math.max(1, g.guns - Math.ceil(g.guns * 0.2)); g.invincible = 1.2; g.hitSerial++
  g.notice = '피격! 대열을 지켜요'; g.noticeTime = 1.4
  burst(g, x, g.distance, 0xff7466, 16)
  if (g.hp <= 0) g.phase = 'lost'
}
function spawnAhead(g: RushState) {
  while (g.nextWave < waveAt.length && waveAt[g.nextWave] - g.distance < 80) {
    const at = waveAt[g.nextWave], sector = Math.floor(g.nextWave / 6)
    const count = 8 + sector * 6
    for (let i = 0; i < count; i++) {
      const hp = 4 + sector * 5
      g.enemies.push({ id: g.nextId++, x: ((i * 3 + g.nextWave * 2) % 9 - 4) * 1.03, at: at + Math.floor(i / 5) * 3.2, hp, maxHp: hp, boss: false, sector, flash: 0, attack: 0 })
    }
    g.nextWave++
  }
  if (g.nextBoss < 3 && bossAt[g.nextBoss] - g.distance < 78) {
    const sector = g.nextBoss, hp = [330, 680, 1050][sector]
    g.enemies.push({ id: g.nextId++, x: 0, at: bossAt[sector], hp, maxHp: hp, boss: true, sector, flash: 0, attack: 2.3 })
    g.nextBoss++
  }
}
/** Mutates one simulation owned by the game loop. Only fixed dt steps are used by the UI. */
export function stepRun(g: RushState, dt: number, direction = 0, target: number | null = null): void {
  if (g.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return
  dt = Math.min(dt, 0.05)
  g.time += dt; g.invincible = Math.max(0, g.invincible - dt); g.noticeTime = Math.max(0, g.noticeTime - dt)
  if (direction) g.x += direction * 9 * dt
  else if (target !== null) g.x += Math.max(-12 * dt, Math.min(12 * dt, target - g.x))
  g.x = Math.max(-ROAD_LIMIT, Math.min(ROAD_LIMIT, g.x))
  const activeBoss = g.enemies.find(e => e.boss && e.at - g.distance < 27)
  g.distance += activeBoss ? 0 : (9 + g.bosses * 0.8) * dt
  spawnAhead(g)
  for (const gate of g.gates) {
    if (!gate.passed && gate.at <= g.distance) {
      gate.passed = true
      const op = g.x < 0 ? gate.left : gate.right, before = g.guns
      g.guns = applyOperation(g.guns, op); g.peak = Math.max(g.peak, g.guns)
      g.score += Math.max(0, g.guns - before) * 15
      g.notice = `${gateLabel(op)}  ·  ${g.guns}정${g.guns === MAX_GUNS ? ' MAX' : ''}`; g.noticeTime = 1.5
      burst(g, g.x, g.distance, g.guns >= before ? 0x59eed4 : 0xff7466, 18)
    }
  }
  g.fireIn -= dt
  if (g.fireIn <= 0) {
    g.fireIn += 0.22; g.shotSerial++
    for (let i = 0; i < g.guns; i++) {
      const offset = formation(i, g.guns), x = g.x + offset.x
      const targetEnemy = g.enemies.filter(e => e.hp > 0 && e.at > g.distance + 1 && e.at < g.distance + 40 && Math.abs(e.x - x) < (e.boss ? 7 : 3.3))
        .sort((a, b) => a.at - b.at)[0]
      const vx = targetEnemy ? (targetEnemy.x - x) / Math.max(0.15, (targetEnemy.at - g.distance + offset.back) / 62) : 0
      g.bullets.push({ id: g.nextId++, x, at: g.distance - offset.back + 0.5, vx })
    }
  }
  for (const bullet of g.bullets) {
    const prev = bullet.at
    bullet.at += 62 * dt; bullet.x += bullet.vx * dt
    for (const enemy of g.enemies) {
      const radius = enemy.boss ? 1.9 : 0.7
      if (enemy.hp > 0 && enemy.at + radius >= prev && enemy.at - radius <= bullet.at && Math.abs(enemy.x - bullet.x) < radius) {
        enemy.hp--; enemy.flash = 0.08; bullet.at = Infinity
        if (enemy.hp <= 0) {
          g.kills++; g.score += enemy.boss ? 1200 * (enemy.sector + 1) : 50 + enemy.sector * 25
          burst(g, enemy.x, enemy.at, enemy.boss ? 0xffcf68 : 0xff7466, enemy.boss ? 36 : 7)
          if (enemy.boss) {
            g.bosses++; g.hp = Math.min(3, g.hp + 1); g.hazards = []
            g.notice = `보스 격파!${g.hp < 3 ? ' 체력 +1' : ''}`; g.noticeTime = 2
            if (g.bosses === 3) { g.phase = 'won'; g.score += g.guns * 100 + g.hp * 500 }
          }
        }
        break
      }
    }
  }
  g.bullets = g.bullets.filter(b => Number.isFinite(b.at) && b.at - g.distance < 44 && Math.abs(b.x) < 9)
  for (const enemy of g.enemies) {
    enemy.flash = Math.max(0, enemy.flash - dt)
    if (enemy.hp <= 0) continue
    if (enemy.boss) {
      enemy.x = Math.sin(g.time * 0.65) * 2.4
      if (enemy.at - g.distance < 32) {
        enemy.attack -= dt
        if (enemy.attack <= 0) {
          enemy.attack = 2.25 - enemy.sector * 0.25
          for (let j = -1; j <= 1; j++) g.hazards.push({ id: g.nextId++, x: Math.max(-4.5, Math.min(4.5, g.x + j * 2.4)), at: enemy.at - 2 })
        }
      }
    } else {
      enemy.at -= (1.8 + enemy.sector * 0.7) * dt
      if (Math.abs(enemy.at - g.distance) < 0.8 && Math.abs(enemy.x - g.x) < 1.35) { damage(g, enemy.x); enemy.hp = 0 }
    }
  }
  for (const hazard of g.hazards) {
    const before = hazard.at - g.distance
    hazard.at -= 19 * dt
    if (before >= -0.7 && hazard.at - g.distance <= 0.7 && Math.abs(hazard.x - g.x) < 0.8) { damage(g, hazard.x); hazard.at = -100 }
  }
  g.enemies = g.enemies.filter(e => e.hp > 0 && e.at > g.distance - 4)
  g.hazards = g.hazards.filter(h => h.at > g.distance - 5)
  for (const p of g.particles) { p.life -= dt; p.x += p.vx * dt; p.at += p.vz * dt; p.y += p.vy * dt; p.vy -= 16 * dt }
  g.particles = g.particles.filter(p => p.life > 0)
}
