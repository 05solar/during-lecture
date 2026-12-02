import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
const compile = async path => {
  const code = buildSync({ entryPoints: [path], bundle: true, write: false, platform: 'node', format: 'esm' }).outputFiles[0].text
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}
const { canMove, moveCat, moveCount, groupSize, isWon, hasMoves, solve, isComplete, difficulty } = await compile('src/pages/CatSortGame/engine.ts')
const { fresh, reducer, restore, migrateLegacy, LEVELS } = await compile('src/pages/CatSortGame/state.ts')

test('all 60 puzzles have balanced cats, increasing complexity and legal grouped solutions at their actual capacity', () => {
  assert.equal(LEVELS.length, 60)
  let previousBound = 0, previousCapacity = 0, previousColors = 0
  for (const [index, level] of LEVELS.entries()) {
    let board = level.board
    let game = fresh(index + 1, 60)
    const originalRows = level.colors + 2
    assert.equal(board.length, originalRows)
    assert.equal(isWon(board, level.capacity), false)
    assert.equal(board.filter(row => row.length === 0).length, 2)
    assert.equal(new Set(board.flat()).size, level.colors)
    assert.deepEqual(difficulty(board), level.difficulty)
    assert.ok(level.difficulty.lowerBound >= previousBound)
    assert.ok(level.capacity >= previousCapacity && level.colors >= previousColors)
    previousBound = level.difficulty.lowerBound; previousCapacity = level.capacity; previousColors = level.colors
    for (const cat of new Set(board.flat())) assert.equal(board.flat().filter(value => value === cat).length, level.capacity)
    for (const { from, to } of level.solution) {
      assert.ok(from >= 0 && from < originalRows && to >= 0 && to < originalRows, 'only original shelves may be referenced')
      assert.equal(canMove(board, from, to, level.capacity), true, `level ${index + 1}: ${from} to ${to}`)
      board = moveCat(board, from, to, level.capacity)
      game = reducer(game, { type: 'move', from, to })
      assert.equal(game.board.length, originalRows, 'no extra shelf action is used')
      assert.deepEqual(game.board, board)
      assert.ok(board.every(row => row.length <= level.capacity))
    }
    assert.equal(isWon(board, level.capacity), true, `level ${index + 1}`)
    assert.equal(game.moves, level.solution.length)
    assert.equal(isWon(game.board, level.capacity), true)
  }
  assert.equal(LEVELS[59].colors, 10)
  assert.deepEqual([...new Set(LEVELS.map(level => level.capacity))], [6, 7, 8])
  assert.equal(LEVELS[59].capacity, 8)
  assert.ok(LEVELS[59].difficulty.lowerBound >= LEVELS[0].difficulty.lowerBound * 8)
  assert.equal(new Set(LEVELS.map(level => level.theme)).size, 6)
})

test('six/seven/eight-slot stages complete only at capacity, accept the remaining group and validate saves', () => {
  for (const capacity of [6, 7, 8]) {
    assert.equal(isComplete([0,0,0,0], capacity), false)
    assert.equal(isWon([[0,0,0,0],[]], capacity), false)
    const board = [[0,1,1],Array(capacity-1).fill(1),[]]
    assert.equal(moveCount(board,0,1,capacity),1)
    const next = moveCat(board,0,1,capacity)
    assert.equal(next[1].length,capacity)
    assert.equal(isComplete(next[1],capacity),true)
  }
  const game = fresh(60,60)
  assert.deepEqual(restore(JSON.stringify(game)),game)
  assert.deepEqual(restore(JSON.stringify({...game,board:game.board.map(row=>row.slice(0,4))})),fresh())
})

test('legacy migration preserves unlocks and compatible boards without reinterpreting old capacities', () => {
  const compatible = fresh()
  assert.deepEqual(migrateLegacy(JSON.stringify(compatible)),compatible)
  const old = { level:24,unlocked:24,board:Array.from({length:6},(_,i)=>[i,i,i,i]).concat([[],[]]),moves:5,history:[] }
  const migrated = migrateLegacy(JSON.stringify(old))
  assert.equal(migrated.unlocked,24)
  assert.equal(migrated.level,24)
  assert.deepEqual(migrated.board,LEVELS[23].board)
  const v2 = { level:60,unlocked:60,board:Array.from({length:10},(_,i)=>Array(6).fill(i)).concat([[],[]]),moves:42,history:[] }
  assert.deepEqual(migrateLegacy(JSON.stringify(v2), 60), fresh(60,60))
  assert.deepEqual(migrateLegacy('{bad'),fresh())
})

test('only the stack top at the shelf exit moves; wrong colors/full rows/self moves are rejected without mutation', () => {
  const board = [[0, 1], [1], [0], [1, 1, 1, 1], []]
  const original = structuredClone(board)
  for (const [from, to] of [[0, 2], [0, 3], [0, 0], [4, 0], [-1, 0], [0, 9]]) {
    assert.equal(canMove(board, from, to), false)
    assert.equal(moveCat(board, from, to), board)
  }
  assert.deepEqual(moveCat(board, 0, 1), [[0], [1, 1], [0], [1, 1, 1, 1], []])
  assert.deepEqual(moveCat(board, 0, 4), [[0], [1], [0], [1, 1, 1, 1], [1]])
  assert.deepEqual(board, original)
})

test('partial monochrome rows do not win, empty boards do not win and dead ends are detected', () => {
  assert.equal(isWon([[0, 0], [0, 0], []]), false)
  assert.equal(isWon([[], []]), false)
  assert.equal(isWon([[0, 0, 0, 0], []]), true)
  assert.equal(hasMoves([[0, 1, 0, 1], [1, 0, 1, 0]]), false)
  assert.equal(hasMoves([[0, 1, 0, 1], [1, 0, 1, 0], []]), true)
  assert.equal(solve([[0, 1, 0, 1], [1, 0, 1, 0]]), null)
})

test('a consecutive exit group moves together, stops at another color, and fits remaining space', () => {
  assert.equal(groupSize([]), 0)
  assert.equal(groupSize([1, 0, 1, 1]), 2)
  assert.equal(groupSize([2, 2, 2, 2]), 4)
  const board = [[0, 1, 1, 1], [2, 2, 1], [], [0]]
  assert.equal(moveCount(board, 0, 1), 1)
  assert.deepEqual(moveCat(board, 0, 1), [[0, 1, 1], [2, 2, 1, 1], [], [0]])
  assert.equal(moveCount(board, 0, 2), 3)
  assert.deepEqual(moveCat(board, 0, 2), [[0], [2, 2, 1], [1, 1, 1], [0]])
  assert.equal(moveCount(board, 0, 3), 0)
  assert.deepEqual(board, [[0, 1, 1, 1], [2, 2, 1], [], [0]])
})

test('group moves count once, undo atomically, and round trip through existing saves', () => {
  const initial = { ...fresh(), board: [[0, 0, 0, 0, 1, 1], [0, 0, 1, 1, 1, 1], [], []] }
  const moved = reducer(initial, { type: 'move', from: 0, to: 3 })
  assert.deepEqual(moved.board, [[0, 0, 0, 0], [0, 0, 1, 1, 1, 1], [], [1, 1]])
  assert.equal(moved.moves, 1)
  assert.equal(moved.history.length, 1)
  assert.deepEqual(restore(JSON.stringify(moved)), moved)
  assert.deepEqual(reducer(moved, { type: 'undo' }), initial)
})

test('undo restores exact positions/move count; extra row can be undone and cannot be duplicated', () => {
  const original = fresh()
  let game = reducer(original, { type: 'move', ...LEVELS[0].solution[0] })
  assert.equal(game.moves, 1)
  assert.deepEqual(reducer(game, { type: 'undo' }), original)
  game = reducer(game, { type: 'extra' })
  assert.equal(game.moves, 1)
  assert.equal(game.board.length, original.board.length + 1)
  assert.equal(reducer(game, { type: 'extra' }), game)
  game = reducer(game, { type: 'undo' })
  assert.equal(game.board.length, original.board.length)
  assert.equal(game.moves, 1)
  assert.deepEqual(reducer(game, { type: 'reset' }), original)
})

test('finishing unlocks next level once, prevents post-win moves and preserves unlocked progress on reset', () => {
  let game = fresh()
  assert.equal(reducer(game, { type: 'level', level: 2 }), game)
  assert.equal(reducer(game, { type: 'complete' }), game)
  for (const move of LEVELS[0].solution) game = reducer(game, { type: 'move', ...move })
  assert.equal(isWon(game.board, LEVELS[0].capacity), true)
  assert.equal(reducer(game, { type: 'move', from: 0, to: 3 }), game)
  assert.equal(reducer(game, { type: 'extra' }), game)
  game = reducer(game, { type: 'complete' })
  assert.equal(game.unlocked, 2)
  assert.equal(reducer(game, { type: 'complete' }), game)
  assert.equal(reducer(game, { type: 'reset' }).unlocked, 2)
  assert.deepEqual(reducer(game, { type: 'level', level: 2 }), fresh(2, 2))
  assert.equal(reducer(game, { type: 'level', level: 1.5 }), game)
})

test('progress and undo history round trip; malformed/corrupt saves recover to a new game', () => {
  const game = reducer(reducer(fresh(8, 10), { type: 'extra' }), { type: 'move', ...LEVELS[7].solution[0] })
  assert.deepEqual(restore(JSON.stringify(game)), game)
  for (const raw of ['bad json', null, 'null', '{}', JSON.stringify({ ...game, level: 999 }),
    JSON.stringify({ ...game, unlocked: 1 }), JSON.stringify({ ...game, moves: -1 }),
    JSON.stringify({ ...game, board: [[], []] }), JSON.stringify({ ...game, history: [null] }),
    JSON.stringify({ ...game, board: [[7, 7, 7, 7], ...game.board.slice(1)] })]) {
    assert.deepEqual(restore(raw), fresh())
  }
})
