// Offline deterministic campaign, with a solution certificate for every board.
import { buildSync } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const code = buildSync({ entryPoints: ['src/pages/CatSortGame/engine.ts'], bundle: true, write: false, platform: 'node', format: 'esm' }).outputFiles[0].text
const { solve, isComplete, difficulty, canMove, moveCat, isWon } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
function verifySolution(level) {
  let board = level.board
  const rows = level.colors + 2
  if (board.length !== rows || board.filter(row => !row.length).length !== 2) throw new Error('Expected exactly two built-in empty shelves')
  for (const { from, to } of level.solution) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= rows || to >= rows || !canMove(board, from, to, level.capacity)) throw new Error('Solution requires an invalid or additional shelf')
    board = moveCat(board, from, to, level.capacity)
  }
  if (board.length !== rows || !isWon(board, level.capacity)) throw new Error('Solution does not clear the original board')
}
if (process.argv.includes('--refresh-solutions')) {
  const levels = JSON.parse(readFileSync(new URL('levels.json', import.meta.url), 'utf8'))
  for (const [index, level] of levels.entries()) {
    level.solution = solve(level.board, 200000, level.capacity)
    if (!level.solution) throw new Error(`No solution for level ${index + 1}`)
    verifySolution(level)
  }
  writeFileSync(new URL('levels.json', import.meta.url), JSON.stringify(levels) + '\n')
  process.exit(0)
}
let seed = 30122026
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
const chapters = [
  { capacity: 6, colors: [2,3,3,3,3,3,3,4,4,4], minimum: 4 },
  { capacity: 6, colors: [4,4,4,4,4,5,5,5,5,5], minimum: 14 },
  { capacity: 7, colors: [5,5,5,5,5,6,6,6,6,6], minimum: 24 },
  { capacity: 7, colors: [6,6,6,6,6,7,7,7,7,7], minimum: 32 },
  { capacity: 8, colors: [7,7,7,7,7,8,8,8,8,8], minimum: 44 },
  { capacity: 8, colors: [9,9,9,9,9,10,10,10,10,10], minimum: 58 },
]
const levels = []
let previousBound = 0
for (const [theme, chapter] of chapters.entries()) {
  for (const [step, colors] of chapter.colors.entries()) {
    const { capacity } = chapter
    const required = Math.max(previousBound, chapter.minimum + Math.floor(step / 3), Math.floor(colors * (capacity - 1) * .68))
    let best = null
    for (let attempt = 0; attempt < 1200; attempt++) {
      const cats = Array.from({ length: colors * capacity }, (_, i) => Math.floor(i / capacity))
      for (let i = cats.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cats[i], cats[j]] = [cats[j], cats[i]] }
      const board = Array.from({ length: colors }, (_, i) => cats.slice(i * capacity, (i + 1) * capacity)).concat([[], []])
      const measured = difficulty(board)
      if (board.some(row => isComplete(row, capacity)) || measured.lowerBound < required || measured.lowerBound > required + 1) continue
      const solution = solve(board, 25000, capacity)
      if (!solution) continue
      best = { board, solution, capacity, colors, theme, difficulty: measured }
      break
    }
    if (!best) throw new Error(`Could not build stage ${levels.length + 1}, lower bound ${required}`)
    verifySolution(best)
    levels.push(best)
    previousBound = best.difficulty.lowerBound
    console.log(`Stage ${levels.length}: ${colors} colors x ${capacity}, lower bound ${previousBound}, solution ${best.solution.length}`)
  }
}
writeFileSync(new URL('levels.json', import.meta.url), JSON.stringify(levels) + '\n')
