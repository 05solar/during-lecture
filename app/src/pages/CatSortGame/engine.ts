// 고양이 정렬 규칙. 배열은 선반 안쪽부터 출구 순으로 저장한다.
// 배열 끝 고양이가 출구에 있으며, 화면의 왼쪽 선반은 오른쪽 끝, 오른쪽 선반은 왼쪽 끝이다.
export const CAPACITY = 4
export type Board = number[][]
export type Move = { from: number; to: number }

export function isComplete(row: number[], capacity = CAPACITY): boolean {
  return row.length === capacity && row.every(cat => cat === row[0])
}

export function isWon(board: Board, capacity = CAPACITY): boolean {
  return board.length > 0 && board.some(row => row.length > 0) && board.every(row => !row.length || isComplete(row, capacity))
}

export function canMove(board: Board, from: number, to: number, capacity = CAPACITY): boolean {
  const source = board[from], target = board[to]
  return from !== to && !!source?.length && !!target && target.length < capacity &&
    (!target.length || source[source.length - 1] === target[target.length - 1])
}

/** Contiguous cats of the same color at the exit, never colors behind another cat. */
export function groupSize(row: number[]): number {
  if (!row.length) return 0
  let count = 1
  while (count < row.length && row[row.length - 1 - count] === row[row.length - 1]) count++
  return count
}

export function moveCount(board: Board, from: number, to: number, capacity = CAPACITY): number {
  return canMove(board, from, to, capacity) ? Math.min(groupSize(board[from]), capacity - board[to].length) : 0
}

export function moveCat(board: Board, from: number, to: number, capacity = CAPACITY): Board {
  const count = moveCount(board, from, to, capacity)
  if (!count) return board
  const next = board.map(row => [...row])
  next[to].push(...next[from].splice(-count))
  return next
}

export function hasMoves(board: Board, capacity = CAPACITY): boolean {
  return board.some((row, from) => !isComplete(row, capacity) && board.some((_, to) => canMove(board, from, to, capacity)))
}

export function difficulty(board: Board): { runs: number; lowerBound: number } {
  const colors = new Set(board.flat()).size
  const runs = board.reduce((sum, row) => sum + row.filter((cat, i) => i === 0 || cat !== row[i - 1]).length, 0)
  return { runs, lowerBound: runs - colors }
}

// Used by the offline level builder and verification, never by the rendering loop.
export function solve(board: Board, budget = 100000, capacity = CAPACITY): Move[] | null {
  const seen = new Map<string, number>()
  let visited = 0
  function search(current: Board, depth: number): Move[] | null {
    if (isWon(current, capacity)) return []
    if (++visited > budget || depth >= 160) return null
    const key = current.map(row => row.join(',')).sort().join('|')
    if ((seen.get(key) ?? Infinity) <= depth) return null
    seen.set(key, depth)
    const candidates: (Move & { priority: number })[] = []
    current.forEach((row, from) => {
      if (!row.length || isComplete(row, capacity)) return
      let triedEmpty = false
      current.forEach((target, to) => {
        if (!canMove(current, from, to, capacity)) return
        if (!target.length) {
          if (triedEmpty || row.every(cat => cat === row[0])) return
          triedEmpty = true
        }
        candidates.push({ from, to, priority: (target.length ? 20 : 0) + target.length * 2 + (groupSize(row) === row.length ? 8 : 0) })
      })
    })
    candidates.sort((a, b) => b.priority - a.priority)
    for (const { from, to } of candidates) {
      const rest = search(moveCat(current, from, to, capacity), depth + 1)
      if (rest) return [{ from, to }, ...rest]
      if (visited > budget) break
    }
    return null
  }
  return search(board, 0)
}
