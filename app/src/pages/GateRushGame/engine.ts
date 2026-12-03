// Deterministic campaign and endless rules. BigInt preserves uncapped gun counts and damage.
import { getMission, type Mission } from './campaign'
export type Phase = 'ready' | 'playing' | 'paused' | 'lost' | 'cleared'
export type Operation = { kind: 'add' | 'multiply' | 'subtract' | 'divide'; value: bigint }
export type Gate = { id: number; at: number; left: Operation; right: Operation; passed: boolean; stage: number }
export type Enemy = { id: number; x: number; at: number; hp: bigint; maxHp: bigint; boss: boolean; sector: number; flash: number; kind?: number }
export type Bullet = { id: number; x: number; at: number; vx: number; damage: bigint }
export type Particle = { x: number; at: number; y: number; vx: number; vz: number; vy: number; life: number; color: number }
export type Wave = { at: number; hp: bigint; stage: number; boss: boolean; pattern?: number; kind?: number }
export type Stage = { index: number; start: number; end: number; gates: Gate[]; waves: Wave[]; expectedGuns: bigint }
export type RushState = {
  phase: Phase; distance: number; time: number; x: number; guns: bigint; peak: bigint;
  score: number; kills: number; bosses: number; stage: Stage; nextStage: Stage; gates: Gate[];
  pending: Wave[]; enemies: Enemy[]; bullets: Bullet[]; particles: Particle[]; nextId: number;
  fireIn: number; impact: number; notice: string; noticeTime: number; shotSerial: number; hitSerial: number;
  mode: 'endless' | 'campaign'; mission: Mission | null; collisions: number;
}
export const ROAD_LIMIT = 4.25
export const FIXED_STEP = 1 / 60
// Rendering/trajectory resolution, never a cap on gun count or aggregate shot damage.
export const VOLLEY_SAMPLES = 192
export const MODEL_SAMPLES = 1536
const add = (value: bigint): Operation => ({ kind: 'add', value })
const mul = (value: bigint): Operation => ({ kind: 'multiply', value })
const sub = (value: bigint): Operation => ({ kind: 'subtract', value })
const div = (value: bigint): Operation => ({ kind: 'divide', value })
const max = (a: bigint, b: bigint) => a > b ? a : b
export const gateLabel = (op: Operation) => `${{ add: '+', multiply: '×', subtract: '−', divide: '÷' }[op.kind]}${op.value >= 10000n ? formatCount(op.value) : op.value}`
export function formatCount(value: bigint): string {
  if (value < 10000n) return value.toLocaleString('ko-KR')
  const units: [bigint, string][] = [[1000000000000n, '조'], [100000000n, '억'], [10000n, '만']]
  if (value < 10000000000000000n) {
    const [unit, name] = units.find(([unit]) => value >= unit)!
    return `${value / unit}.${value % unit * 10n / unit}${name}`
  }
  const digits = value.toString()
  return `${digits[0]}.${digits.slice(1, 3)}×10^${digits.length - 1}`
}
export function applyOperation(guns: bigint, op: Operation): bigint {
  const value = op.kind === 'add' ? guns + op.value : op.kind === 'multiply' ? guns * op.value : op.kind === 'subtract' ? guns - op.value : guns / op.value
  return max(0n, value)
}
export function formationLayout(guns: bigint) {
  const count = Number(guns > BigInt(MODEL_SAMPLES) ? BigInt(MODEL_SAMPLES) : guns)
  const columns = Math.min(count, Math.ceil(Math.sqrt(count * 6))) || 1
  const digits = guns.toString()
  const log = guns > 0n ? digits.length - 1 + Math.log10(Number(digits.slice(0, 8)) / 10 ** (Math.min(8, digits.length) - 1)) : 0
  const width = guns > BigInt(MODEL_SAMPLES) ? 2.5 + log * 2 : Math.min(count * 0.43, 2.5 + log * 2)
  const spacing = width / columns
  return { count, columns, width, spacing, scale: spacing / 0.43, rows: Math.ceil(count / columns) }
}
export function formation(index: number, layout: ReturnType<typeof formationLayout>): { x: number; back: number } {
  const row = Math.floor(index / layout.columns)
  const inRow = Math.min(layout.columns, layout.count - row * layout.columns)
  return { x: (index % layout.columns - (inRow - 1) / 2) * layout.spacing, back: row * layout.spacing * 1.1 }
}
/** More gates each stage; larger positive additions and multipliers as stages advance. */
export function buildStage(index: number, start = 0, startingGuns = 3n): Stage {
  const level = BigInt(index + 1), count = index + 3
  const gates: Gate[] = [], waves: Wave[] = []
  let expectedGuns = startingGuns
  for (let j = 0; j < count; j++) {
    let left: Operation, right: Operation
    if (j % 3 === 0) { left = add(4n * level * level + BigInt(j) * level); right = sub(2n * level + BigInt(j)) }
    else if (j % 3 === 1) { left = add(3n * level + BigInt(j - 1) * level); right = mul(2n + level / 3n) }
    else { left = mul(2n + (level + 1n) / 2n); right = div(2n) }
    if (j === count - 1) { left = mul(2n + (level + 1n) / 2n); right = add(3n * level) }
    if (j === count - 2 || (j % 5 === 3 && j < count - 1)) {
      left = sub(max(1n, expectedGuns / BigInt(4 + j % 3))); right = div(2n + BigInt(index % 2))
    }
    if (index % 2) [left, right] = [right, left]
    const at = start + 34 + j * 34
    gates.push({ id: index * (index + 5) / 2 + j, at, left, right, passed: false, stage: index })
    expectedGuns = max(applyOperation(expectedGuns, left), applyOperation(expectedGuns, right))
    waves.push({ at: at + 20, hp: max(3n, expectedGuns / 80n + level * 2n), stage: index, boss: false })
  }
  const end = start + count * 34 + 100
  waves.push({ at: end - 22, hp: max(90n, expectedGuns * 8n), stage: index, boss: true })
  return { index, start, end, gates, waves, expectedGuns }
}
export function createRun(phase: Phase = 'ready'): RushState {
  const stage = buildStage(0), nextStage = buildStage(1, stage.end, stage.expectedGuns)
  return { phase, distance: 0, time: 0, x: -2.7, guns: 3n, peak: 3n, score: 0, kills: 0, bosses: 0, stage, nextStage,
    gates: [...stage.gates, ...nextStage.gates], pending: [...stage.waves, ...nextStage.waves], enemies: [], bullets: [],
    particles: [], nextId: 1, fireIn: 0, impact: 0, notice: '', noticeTime: 0, shotSerial: 0, hitSerial: 0,
    mode: 'endless', mission: null, collisions: 0 }
}
export function buildCampaignStage(mission: Mission): Stage {
  let seed = mission.seed >>> 0
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const gates: Gate[] = [], waves: Wave[] = []
  let expectedGuns = mission.startingGuns
  for (let j = 0; j < mission.gateCount; j++) {
    const gain = BigInt(4 + mission.chapter * 4 + mission.local + j * (mission.chapter + 1) + Math.floor(random() * 4))
    let left = j % 3 === 2 ? mul(BigInt(2 + Math.floor(mission.chapter / 3) + Number(mission.local >= 10))) : add(gain)
    let right = j % 3 === 1 ? mul(2n + BigInt(mission.chapter >= 5)) : j % 3 === 2 ? div(2n) : sub(BigInt(2 + Math.floor(random() * (mission.local + 3))))
    if (j === mission.gateCount - 2 || (j % 5 === 3 && j < mission.gateCount - 1)) {
      left = sub(max(1n, expectedGuns / BigInt(4 + mission.local % 3))); right = div(2n + BigInt(mission.chapter % 2))
    }
    if (random() > 0.5) [left, right] = [right, left]
    const at = 30 + j * mission.spacing
    gates.push({ id: j, at, left, right, passed: false, stage: mission.id - 1 })
    expectedGuns = max(applyOperation(expectedGuns, left), applyOperation(expectedGuns, right))
    waves.push({ at: at + 19 + Math.floor(random() * 5), hp: max(2n, expectedGuns / 100n + BigInt(2 + Math.floor(mission.chapter / 2))),
      stage: mission.chapter, boss: false, pattern: (mission.pattern + j) % 5, kind: (j + mission.local) % 3 })
  }
  const end = mission.gateCount * mission.spacing + 88
  waves.push({ at: end - 22, hp: max(60n, expectedGuns * BigInt(5 + Math.floor(mission.local / 5))), stage: mission.chapter, boss: true, kind: Math.floor(mission.local / 5) })
  return { index: mission.id - 1, start: 0, end, gates, waves, expectedGuns }
}
export function createCampaignRun(id: number, phase: Phase = 'ready'): RushState {
  const mission = getMission(id), stage = buildCampaignStage(mission), g = createRun(phase)
  return { ...g, mode: 'campaign', mission, stage, nextStage: stage, guns: mission.startingGuns, peak: mission.startingGuns,
    gates: [...stage.gates], pending: [...stage.waves], x: 0 }
}
function burst(g: RushState, x: number, at: number, color: number, amount = 10) {
  for (let i = 0; i < amount; i++) {
    const angle = i * 2.39996 + g.nextId
    g.particles.push({ x, at, y: 0.8, vx: Math.cos(angle) * (2 + i % 3), vz: Math.sin(angle) * 3, vy: 3 + i % 4, life: 0.45 + (i % 4) * 0.1, color })
  }
  if (g.particles.length > 220) g.particles.splice(0, g.particles.length - 220)
}
function collide(g: RushState, enemy: Enemy) {
  const loss = enemy.hp < g.guns ? enemy.hp : g.guns
  g.guns -= loss; enemy.hp = 0n; g.impact = 0.35; g.hitSerial++; g.collisions++
  g.notice = `충돌 −${formatCount(loss)}정`; g.noticeTime = 1.5
  burst(g, enemy.x, g.distance, 0xff7466, 16)
  if (g.guns === 0n) g.phase = 'lost'
}
function spawnAhead(g: RushState) {
  while (g.pending.length && g.pending[0].at - g.distance < 76) {
    const wave = g.pending.shift()!
    const count = wave.boss ? 1 : wave.pattern === undefined ? 10 : 6 + (wave.pattern % 3) * 2
    for (let i = 0; i < count; i++) g.enemies.push({
      id: g.nextId++, x: wave.boss ? 0 : wave.pattern === 1 ? (i % 2 ? 2.8 : -2.8) + (Math.floor(i / 2) % 2) * 0.4
        : wave.pattern === 2 ? (i % 3 - 1) * 1.2 : wave.pattern === 3 ? (i % 2 ? 3.8 : -3.8)
        : ((i * (wave.pattern === 4 ? 3 : 7) + wave.stage * 2) % 10 - 4.5) * 0.9,
      at: wave.at + Math.floor(i / 5) * 2.6, hp: wave.hp, maxHp: wave.hp,
      boss: wave.boss, sector: wave.stage, flash: 0, kind: wave.kind ?? 0,
    })
  }
}
function awardKill(g: RushState, enemy: Enemy) {
  g.kills++; g.score += enemy.boss ? 1200 * (enemy.sector + 1) : 50 + enemy.sector * 25
  burst(g, enemy.x, enemy.at, enemy.boss ? 0xffcf68 : 0xff7466, enemy.boss ? 36 : 7)
  if (enemy.boss) { g.bosses++; g.notice = '보스 격파! 계속 전진'; g.noticeTime = 1.6 }
}
export function stepRun(g: RushState, dt: number, direction = 0, target: number | null = null): void {
  if (g.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return
  if (g.guns <= 0n) { g.guns = 0n; g.phase = 'lost'; return }
  dt = Math.min(dt, 0.05)
  g.time += dt; g.impact = Math.max(0, g.impact - dt); g.noticeTime = Math.max(0, g.noticeTime - dt)
  if (direction) g.x += direction * 9 * dt
  else if (target !== null) g.x += Math.max(-12 * dt, Math.min(12 * dt, target - g.x))
  g.x = Math.max(-ROAD_LIMIT, Math.min(ROAD_LIMIT, g.x))
  const previousDistance = g.distance
  g.distance += (g.mission?.speed ?? (9 + Math.min(5, g.stage.index * 0.6))) * dt
  if (g.distance >= g.stage.end) {
    if (g.mode === 'campaign') {
      g.distance = g.stage.end; g.phase = 'cleared'; g.score += 1000 * (1 + (g.mission?.chapter ?? 0)); return
    }
    g.stage = g.nextStage
    g.nextStage = buildStage(g.stage.index + 1, g.stage.end, g.stage.expectedGuns)
    g.gates.push(...g.nextStage.gates); g.pending.push(...g.nextStage.waves)
    g.score += 1000 * g.stage.index
    g.notice = `스테이지 ${g.stage.index + 1} · 게이트 ${g.stage.gates.length}개`; g.noticeTime = 2
  }
  spawnAhead(g)
  for (const gate of g.gates) {
    if (!gate.passed && gate.at <= g.distance) {
      gate.passed = true
      const op = g.x < 0 ? gate.left : gate.right, before = g.guns
      g.guns = applyOperation(g.guns, op); g.peak = max(g.peak, g.guns)
      if (g.guns > before) g.score += 100 * (gate.stage + 1)
      g.notice = `${gateLabel(op)} · ${formatCount(g.guns)}정`; g.noticeTime = 1.5
      burst(g, g.x, g.distance, g.guns >= before ? 0x59eed4 : 0xff7466, 18)
      if (g.guns === 0n) { g.phase = 'lost'; return }
    }
  }
  g.gates = g.gates.filter(gate => gate.at > g.distance - 8)
  g.fireIn -= dt
  if (g.fireIn <= 0) {
    g.fireIn += 0.22; g.shotSerial++
    const count = Number(g.guns > BigInt(VOLLEY_SAMPLES) ? BigInt(VOLLEY_SAMPLES) : g.guns)
    const perShot = g.guns / BigInt(count), remainder = Number(g.guns % BigInt(count))
    const layout = formationLayout(g.guns)
    const targets = g.enemies.filter(e => e.hp > 0n && e.at > g.distance + 1 && e.at < g.distance + 42).sort((a, b) => a.at - b.at)
    for (let i = 0; i < count; i++) {
      const offset = formation(Math.floor(i * layout.count / count), layout), x = g.x + offset.x
      const targetEnemy = targets.find(e => Math.abs(e.x - x) < (e.boss ? 12 : 4))
      const vx = targetEnemy ? (targetEnemy.x - x) / Math.max(0.15, (targetEnemy.at - g.distance + offset.back) / 62) : 0
      g.bullets.push({ id: g.nextId++, x, at: g.distance - offset.back + 0.5, vx, damage: perShot + (i < remainder ? 1n : 0n) })
    }
  }
  // Grouped trajectories carry every gun's damage, including counts beyond Number.MAX_SAFE_INTEGER.
  for (const bullet of g.bullets) {
    const prev = bullet.at
    bullet.at += 62 * dt; bullet.x += bullet.vx * dt
    for (const enemy of g.enemies) {
      const radius = enemy.boss ? 1.9 : 0.7
      if (enemy.hp > 0n && enemy.at + radius >= prev && enemy.at - radius <= bullet.at && Math.abs(enemy.x - bullet.x) < radius) {
        const damage = bullet.damage < enemy.hp ? bullet.damage : enemy.hp
        enemy.hp -= damage; bullet.damage -= damage; enemy.flash = 0.08
        if (enemy.hp === 0n) awardKill(g, enemy)
        if (bullet.damage === 0n) break
      }
    }
  }
  g.bullets = g.bullets.filter(b => b.damage > 0n && b.at - g.distance < 46)
  for (const enemy of g.enemies) {
    enemy.flash = Math.max(0, enemy.flash - dt)
    if (enemy.hp <= 0n) continue
    const before = enemy.at - previousDistance
    if (enemy.boss) enemy.x = Math.sin(g.time * 0.65) * 2.4
    else enemy.at -= (1.8 + Math.min(2, enemy.sector * 0.35)) * dt
    if (before >= 0 && enemy.at <= g.distance && Math.abs(enemy.x - g.x) < (enemy.boss ? 2.8 : 1.2)) {
      collide(g, enemy)
      if (g.guns === 0n) break
    }
  }
  g.enemies = g.enemies.filter(e => e.hp > 0n && e.at > g.distance - 4)
  for (const p of g.particles) { p.life -= dt; p.x += p.vx * dt; p.at += p.vz * dt; p.y += p.vy * dt; p.vy -= 16 * dt }
  g.particles = g.particles.filter(p => p.life > 0)
}
