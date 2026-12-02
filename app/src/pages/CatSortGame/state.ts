// Versioned, validated browser progress. Storage failures never prevent playing.
import levels from './levels.json'
import { canMove, isWon, moveCat, type Board } from './engine'

export const LEVELS = levels
export const SAVE_KEY = 'minigame-arcade:catsort:v3'
export type Snapshot = { board: Board; moves: number }
export type GameState = Snapshot & { level: number; unlocked: number; history: Snapshot[] }
export type Action = { type: 'move'; from: number; to: number } | { type: 'undo' | 'reset' | 'extra' | 'complete' } | { type: 'level'; level: number }
export const fresh = (level = 1, unlocked = 1): GameState => ({
  level, unlocked, board: LEVELS[level - 1].board.map(row => [...row]), moves: 0, history: [],
})
const remember = (state: GameState) => [...state.history.slice(-99), { board: state.board, moves: state.moves }]

export function reducer(state: GameState, action: Action): GameState {
  const capacity = LEVELS[state.level - 1].capacity
  switch (action.type) {
    case 'move':
      if (isWon(state.board, capacity) || !canMove(state.board, action.from, action.to, capacity)) return state
      return { ...state, board: moveCat(state.board, action.from, action.to, capacity), moves: state.moves + 1, history: remember(state) }
    case 'undo': {
      const previous = state.history[state.history.length - 1]
      if (!previous || isWon(state.board, capacity)) return state
      return { ...state, ...previous, history: state.history.slice(0, -1) }
    }
    case 'reset': return fresh(state.level, state.unlocked)
    case 'extra':
      if (isWon(state.board, capacity) || state.board.length > LEVELS[state.level - 1].board.length) return state
      return { ...state, board: [...state.board, []], history: remember(state) }
    case 'complete': {
      const unlocked = Math.max(state.unlocked, Math.min(LEVELS.length, state.level + 1))
      return isWon(state.board, capacity) && unlocked !== state.unlocked ? { ...state, unlocked } : state
    }
    case 'level':
      return Number.isInteger(action.level) && action.level >= 1 && action.level <= state.unlocked
        ? fresh(action.level, state.unlocked) : state
  }
}

function validSnapshot(value: unknown, level: number): value is Snapshot {
  if (!value || typeof value !== 'object') return false
  const { board, moves } = value as Snapshot
  const { colors, capacity } = LEVELS[level - 1]
  if (!Number.isSafeInteger(moves) || moves < 0 || !Array.isArray(board) || board.length < colors + 2 || board.length > colors + 3) return false
  const counts = Array<number>(colors).fill(0)
  for (const row of board) {
    if (!Array.isArray(row) || row.length > capacity) return false
    for (const cat of row) {
      if (!Number.isInteger(cat) || cat < 0 || cat >= colors) return false
      counts[cat]++
    }
  }
  return counts.every(count => count === capacity)
}

export function restore(raw: string | null): GameState {
  try {
    const state = JSON.parse(raw ?? 'null') as GameState | null
    if (!state || !Number.isInteger(state.level) || state.level < 1 || state.level > LEVELS.length ||
      !Number.isInteger(state.unlocked) || state.unlocked < state.level || state.unlocked > LEVELS.length ||
      !validSnapshot(state, state.level) || !Array.isArray(state.history) || state.history.length > 100 ||
      !state.history.every(snapshot => validSnapshot(snapshot, state.level))) return fresh()
    return state
  } catch { return fresh() }
}

export function load(): GameState {
  try {
    const current = localStorage.getItem(SAVE_KEY)
    if (current) return restore(current)
    const previous = localStorage.getItem('minigame-arcade:catsort:v2')
    if (previous) return migrateLegacy(previous, 60)
    return migrateLegacy(localStorage.getItem('minigame-arcade:catsort:v1'))
  } catch { return fresh() }
}

export function migrateLegacy(raw: string | null, maxLevel = 24): GameState {
  try {
    const old = JSON.parse(raw ?? 'null') as GameState | null
    if (!old || !Number.isInteger(old.level) || old.level < 1 || old.level > maxLevel ||
      !Number.isInteger(old.unlocked) || old.unlocked < old.level || old.unlocked > maxLevel) return fresh()
    // Preserve a compatible in-progress puzzle; otherwise preserve level unlocks
    // and start the corresponding new layout. Never reinterpret an old capacity.
    if (validSnapshot(old, old.level) && Array.isArray(old.history) && old.history.length <= 100 &&
      old.history.every((snapshot: unknown) => validSnapshot(snapshot, old.level))) return old
    return fresh(old.level, old.unlocked)
  } catch { return fresh() }
}
