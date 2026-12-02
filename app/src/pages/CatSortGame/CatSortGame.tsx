// 고양이 정렬: 10종 × 6포즈, 60단계 캠페인, 스테이지별 배경과 칸 수.
import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties } from 'react'
import GamePage from '../../components/GamePage/GamePage'
import { submitScore } from '../../lib/scoreStore'
import { canMove, groupSize, moveCount, hasMoves, isComplete, isWon } from './engine'
import { animateCats, type Flight } from './motion'
import { LEVELS, SAVE_KEY, load, reducer, type Action } from './state'
import CatSprite from './CatSprite'
import { CAT_ART, CAT_NAMES, preloadCats } from './catArt'
import theme0 from './assets/theme-0.svg'
import theme1 from './assets/theme-1.svg'
import theme2 from './assets/theme-2.svg'
import theme3 from './assets/theme-3.svg'
import theme4 from './assets/theme-4.svg'
import theme5 from './assets/theme-5.svg'
import './CatSortGame.css'

const THEMES = [theme0, theme1, theme2, theme3, theme4, theme5]

function Icon({ name }: { name: 'undo' | 'reset' | 'extra' | 'check' }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'undo' && <path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3" />}
    {name === 'reset' && <path d="M5 8a8 8 0 1 1-1 7M5 3v5h5" />}
    {name === 'extra' && <path d="M3 16h18M5 16v4m14-4v4M12 3v9M8 7h8" />}
    {name === 'check' && <path d="m5 12 4 4L19 6" />}
  </svg>
}

export default function CatSortGame() {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  const [selected, setSelected] = useState<number | null>(null)
  const [flight, setFlight] = useState<Flight | null>(null)
  const [invalid, setInvalid] = useState<number | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [celebrating, setCelebrating] = useState<number[]>([])
  const stage = useRef<HTMLDivElement>(null)
  const nextButton = useRef<HTMLButtonElement>(null)
  const { capacity, colors, theme } = LEVELS[state.level - 1]
  const won = isWon(state.board, capacity)
  const done = state.board.filter(row => isComplete(row, capacity)).length
  const previousComplete = useRef({ level: state.level, rows: state.board.flatMap((row, index) => isComplete(row, capacity) ? [index] : []) })
  const stuck = !won && !hasMoves(state.board, capacity)
  const score = state.level * 1000 + Math.max(0, 500 - state.moves * 5)

  useEffect(() => { preloadCats(colors) }, [colors])

  useLayoutEffect(() => {
    if (flight) return
    const rows = state.board.flatMap((row, index) => isComplete(row, capacity) ? [index] : [])
    const added = previousComplete.current.level === state.level
      ? rows.filter(index => !previousComplete.current.rows.includes(index)) : []
    previousComplete.current = { level: state.level, rows }
    if (added.length) setCelebrating(added)
  }, [state.board, state.level, capacity, flight])

  useEffect(() => {
    if (!celebrating.length) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => setCelebrating([]), reduced ? 0 : 1500)
    return () => window.clearTimeout(timer)
  }, [celebrating])

  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)) } catch { /* Private mode / full storage. */ }
  }, [state])

  useEffect(() => {
    if (!won) return
    try { submitScore('catsort', score) } catch { /* Keep the result playable if storage is unavailable. */ }
    dispatch({ type: 'complete' })
  }, [won, score])

  useEffect(() => {
    if (!won || flight || celebrating.length) return
    nextButton.current?.focus({ preventScroll: true })
  }, [won, flight, celebrating])

  useLayoutEffect(() => {
    if (!flight) return
    const root = stage.current
    if (!root) { setFlight(null); return }
    return animateCats(root, flight, () => setFlight(null))
  }, [flight])

  useEffect(() => {
    if (invalid === null) return
    const timer = window.setTimeout(() => setInvalid(null), 350)
    return () => window.clearTimeout(timer)
  }, [invalid])

  function act(action: Action) {
    if (flight) return
    setSelected(null)
    setInvalid(null)
    setAnnouncement('')
    setCelebrating([])
    dispatch(action)
  }

  function choose(index: number) {
    if (flight || won) return
    if (selected === index) { setSelected(null); return }
    if (selected === null) {
      if (state.board[index].length) setSelected(index)
      return
    }
    if (!canMove(state.board, selected, index, capacity)) {
      setInvalid(index)
      setAnnouncement('빈 줄이나 같은 색 고양이 옆으로 옮길 수 있어요.')
      // Selecting a different full row changes the source without an extra cancel tap.
      if (state.board[index].length) setSelected(index)
      return
    }
    const source = state.board[selected]
    const slot = state.board[index].length
    const root = stage.current
    const count = moveCount(state.board, selected, index, capacity)
    const cats: Flight['cats'] = []
    for (let i = 0; i < count; i++) {
      const start = root?.querySelector(`[data-row="${selected}"] [data-slot="${source.length - 1 - i}"] img`)?.getBoundingClientRect()
      if (start) cats.push({ slot: slot + i, start: { x: start.x, y: start.y, width: start.width, height: start.height } })
    }
    if (cats.length === count) setFlight({ color: source[source.length - 1], target: index, cats })
    dispatch({ type: 'move', from: selected, to: index })
    setSelected(null)
    setCelebrating([])
    setAnnouncement(`${index + 1}번 줄로 ${CAT_NAMES[source[source.length - 1]]} 고양이 ${count}마리 이동`)
  }

  return <GamePage gameId="catsort" title="고양이 정렬">
    <section className="catsort" data-theme={theme} data-capacity={capacity} style={{ '--capacity': capacity } as CSSProperties} aria-label="고양이 정렬 퍼즐" onKeyDown={event => {
      if (event.key === 'Escape') setSelected(null)
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !(event.target instanceof HTMLSelectElement)) {
        event.preventDefault(); act({ type: 'undo' })
      }
    }}>
      <header className="catsort__hud">
        <label className="catsort__level"><span>레벨</span>
          <select aria-label="레벨 선택" value={state.level} disabled={!!flight} onChange={event => act({ type: 'level', level: Number(event.target.value) })}>
            {LEVELS.map((_, index) => <option key={index} value={index + 1} disabled={index + 1 > state.unlocked}>{String(index + 1).padStart(2, '0')}</option>)}
          </select>
        </label>
        <div className="catsort__progress" aria-label={`${colors}줄 중 ${done}줄 완성`}>
          {Array.from({ length: colors }, (_, index) => <span key={index} className={index < done ? 'is-done' : ''}><Icon name="check" /></span>)}
        </div>
        <div className="catsort__moves"><span>이동</span><strong data-testid="cat-moves">{state.moves}</strong></div>
      </header>

      <div className="catsort__stage" ref={stage} style={{ backgroundImage: `url(${THEMES[theme]})` }}>
        <div className="catsort__rows" aria-label="고양이 선반">
          {state.board.map((row, rowIndex) => {
            // Stored rows run from the back to the exit. Right-hand shelves
            // mirror their visual slots, so the stack top is the leftmost cat.
            // Keep this direction on mobile too, including saved games.
            const rightShelf = rowIndex % 2 === 1
            const complete = isComplete(row, capacity)
            const settled = complete && flight?.target !== rowIndex
            const cheering = settled && celebrating.includes(rowIndex)
            const target = selected !== null && canMove(state.board, selected, rowIndex, capacity)
            return <button type="button" key={rowIndex} data-row={rowIndex}
              className={`catsort__row${rightShelf ? ' is-right' : ''}${selected === rowIndex ? ' is-selected' : ''}${target ? ' is-target' : ''}${settled ? ' is-complete' : ''}${cheering ? ' is-celebrating' : ''}${invalid === rowIndex ? ' is-invalid' : ''}`}
              aria-label={`${rowIndex + 1}번 줄: ${row.length ? (rightShelf ? [...row].reverse() : row).map(cat => CAT_NAMES[cat]).join(', ') : '빈 줄'}${complete ? ', 완성' : ''}`}
              aria-pressed={selected === rowIndex} aria-disabled={won || !!flight} onClick={() => choose(rowIndex)}>
              <span className="catsort__slots">
                {Array.from({ length: capacity }, (_, slot) => {
                  const cat = row[slot]
                  const arriving = flight?.target === rowIndex && flight.cats.some(cat => cat.slot === slot)
                  const lifted = selected === rowIndex && slot < row.length && slot >= row.length - groupSize(row)
                  return <span className={`catsort__slot${lifted ? ' is-lifted' : ''}${arriving ? ' is-arriving' : ''}`} key={slot} data-slot={slot} style={{ gridColumn: rightShelf ? capacity - slot : slot + 1, gridRow: 1, '--cat-index': slot } as CSSProperties}>
                    {cat !== undefined ? <CatSprite color={cat} seed={rowIndex * capacity + slot} pose={cheering ? 'happy' : settled ? 'rest' : lifted ? 'selected' : 'idle'} /> : <span className="catsort__empty" />}
                  </span>
                })}
              </span>
              <span className="catsort__shelf" />
              <span className="catsort__row-status" aria-hidden="true">{complete ? <Icon name="check" /> : <span>{String(rowIndex + 1).padStart(2, '0')}</span>}</span>
            </button>
          })}
        </div>
        {flight && flight.cats.map((cat, index) => <div className="catsort__traveler" key={index}>
          <img className="catsort__flight" data-flight={index} data-cat={flight.color} data-pose="idle" src={CAT_ART[flight.color][0]} alt="" style={{ width: cat.start.width, height: cat.start.height }} />
          <span className="catsort__landing" data-landing={index} aria-hidden="true"><i /><i /><i /></span>
        </div>)}
        {won && !flight && !celebrating.length && <div className="catsort__result" role="dialog" aria-modal="false" aria-labelledby="cat-result-title">
          <div className="catsort__result-inner">
            <div className="catsort__result-cats" aria-hidden="true">{[0, 1, 2].map(cat => <span key={cat}><CatSprite color={cat} pose="happy" /></span>)}</div>
            <h2 id="cat-result-title">{state.level === LEVELS.length ? '모두 모았다!' : '가지런하냥!'}</h2>
            <p>{state.moves}번 이동 <span>·</span> {score.toLocaleString('ko-KR')}점</p>
            <button ref={nextButton} className="catsort__primary" onClick={() => act(state.level < LEVELS.length ? { type: 'level', level: state.level + 1 } : { type: 'reset' })}>
              {state.level < LEVELS.length ? '다음 레벨' : '다시 하기'}
            </button>
          </div>
        </div>}
      </div>
      <footer className="catsort__toolbar">
        <button onClick={() => act({ type: 'undo' })} disabled={!state.history.length || won || !!flight} title="되돌리기 (Ctrl+Z)"><Icon name="undo" /><span>되돌리기</span></button>
        <button onClick={() => act({ type: 'reset' })} disabled={!!flight} title="현재 레벨 다시 시작"><Icon name="reset" /><span>다시 하기</span></button>
        <button onClick={() => act({ type: 'extra' })} disabled={state.board.length > colors + 2 || won || !!flight} title="빈 줄 하나 추가"><Icon name="extra" /><span>빈 줄 추가</span></button>
      </footer>
      {stuck && <p className="catsort__stuck" role="status">움직일 곳이 없어요. 되돌리거나 빈 줄을 추가해 주세요.</p>}
      <p className="catsort__sr" aria-live="polite" aria-atomic="true">{announcement}</p>
    </section>
  </GamePage>
}
