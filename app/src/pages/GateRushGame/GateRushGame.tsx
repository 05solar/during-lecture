// 게이트 러시: 3D 자동 사격 러너의 화면, 입력, 고정 시간 루프와 점수 연동.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import GamePage from '../../components/GamePage/GamePage'
import { submitScore } from '../../lib/scoreStore'
import { createRun, FIXED_STEP, formatCount, gateLabel, stepRun, type RushState } from './engine'
import { createScene } from './scene'
import './GateRushGame.css'

function snapshot(g: RushState) {
  const boss = g.enemies.find(e => e.boss && e.at - g.distance < 65)
  const gate = g.gates.find(gate => !gate.passed)
  return { phase: g.phase, guns: g.guns, score: g.score, distance: g.distance, peak: g.peak, kills: g.kills,
    stage: g.stage.index + 1, gates: g.stage.gates.length, passed: g.stage.gates.filter(gate => gate.passed).length,
    progress: Math.round((g.distance - g.stage.start) / (g.stage.end - g.stage.start) * 100),
    bosses: g.bosses, time: g.time, x: g.x, notice: g.noticeTime > 0 ? g.notice : '',
    boss: boss ? { hp: boss.hp, percent: Number(boss.hp * 100n / boss.maxHp), sector: boss.sector, distance: Math.ceil(boss.at - g.distance) } : null,
    gate: gate ? { left: gateLabel(gate.left), right: gateLabel(gate.right), distance: Math.ceil(gate.at - g.distance) } : null }
}
export default function GateRushGame() {
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
  const game = useRef(createRun()), input = useRef({ left: false, right: false, target: null as number | null })
  const drag = useRef<{ id: number; start: number; x: number } | null>(null)
  const [ui, setUI] = useState(() => snapshot(game.current))
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [sound, setSound] = useState(false)
  const soundOn = useRef(false), audio = useRef<AudioContext | null>(null)
  const clearInput = () => { input.current = { left: false, right: false, target: null }; drag.current = null }
  const sync = () => setUI(snapshot(game.current))
  const pause = () => {
    if (game.current.phase === 'playing') { game.current.phase = 'paused'; clearInput(); sync() }
  }
  const resume = () => { if (game.current.phase === 'paused') { clearInput(); game.current.phase = 'playing'; sync(); stage.current?.focus() } }
  const start = () => { clearInput(); game.current = createRun('playing'); sync(); stage.current?.focus(); if (soundOn.current) void audio.current?.resume() }
  function tone(frequency: number, volume: number, duration: number) {
    const ctx = audio.current
    if (!soundOn.current || !ctx || ctx.state !== 'running') return
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'triangle'; osc.frequency.setValueAtTime(frequency, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(frequency * 0.45, ctx.currentTime + duration)
    gain.gain.setValueAtTime(volume, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
    osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + duration)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
  }
  const toggleSound = () => {
    const next = !soundOn.current
    if (next) {
      try { audio.current ??= new AudioContext(); void audio.current.resume() } catch { return }
    }
    soundOn.current = next; setSound(next)
  }
  useEffect(() => {
    let view: ReturnType<typeof createScene>
    setError('')
    try { view = createScene(host.current!) } catch {
      setError('3D 화면을 열 수 없어요. 브라우저의 하드웨어 가속을 켜거나 다른 브라우저에서 다시 시도해 주세요.')
      return
    }
    let previous = 0, accumulator = 0, lastUI = 0, saved = false, savedStage = 0, previousShot = 0, previousHit = 0
    view.renderer.setAnimationLoop((now: number) => {
      const elapsed = previous ? Math.min((now - previous) / 1000, 0.1) : 0; previous = now
      const g = game.current
      if (g.phase === 'playing') {
        accumulator += elapsed
        while (accumulator >= FIXED_STEP) {
          stepRun(g, FIXED_STEP, Number(input.current.right) - Number(input.current.left), input.current.target)
          accumulator -= FIXED_STEP
        }
        saved = false
      } else accumulator = 0
      if (g.distance < 1) savedStage = 0
      if (g.stage.index > savedStage) {
        try { submitScore('gaterush', g.score) } catch { /* Storage is optional. */ }
        savedStage = g.stage.index
      }
      if (g.phase === 'lost') {
        if (!saved) { try { submitScore('gaterush', g.score) } catch { /* A storage failure must not hide the result. */ } saved = true; sync() }
      }
      if (g.shotSerial !== previousShot) { previousShot = g.shotSerial; if (g.phase === 'playing') tone(260, 0.018, 0.06) }
      if (g.hitSerial !== previousHit) { previousHit = g.hitSerial; tone(95, 0.08, 0.2) }
      view.render(g)
      if (now - lastUI > 80) { sync(); lastUI = now }
    })
    const onKey = (event: KeyboardEvent) => {
      if (!stage.current?.contains(document.activeElement)) return
      const key = event.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
        event.preventDefault(); input.current.target = null
        if (key === 'arrowleft' || key === 'a') input.current.left = true
        else input.current.right = true
      }
      if ((key === 'p' || key === 'escape') && !event.repeat) { event.preventDefault(); game.current.phase === 'paused' ? resume() : pause() }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (['arrowleft', 'a'].includes(event.key.toLowerCase())) input.current.left = false
      if (['arrowright', 'd'].includes(event.key.toLowerCase())) input.current.right = false
    }
    const onBlur = () => { clearInput(); pause() }
    const onVisibility = () => { if (document.hidden) onBlur() }
    const onContextLost = (event: Event) => { event.preventDefault(); pause(); setError('3D 연결이 끊겼어요. 화면을 다시 열어 계속할 수 있습니다.') }
    view.renderer.domElement.addEventListener('webglcontextlost', onContextLost)
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', onVisibility)
      view.renderer.domElement.removeEventListener('webglcontextlost', onContextLost); view.dispose()
      clearInput()
    }
  }, [attempt])
  useEffect(() => () => { void audio.current?.close() }, [])
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (game.current.phase !== 'playing' || (event.target as HTMLElement).closest('button')) return
    stage.current?.focus(); event.currentTarget.setPointerCapture(event.pointerId)
    input.current.target = null; drag.current = { id: event.pointerId, start: event.clientX, x: game.current.x }
  }
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    input.current.target = current.x + (event.clientX - current.start) / event.currentTarget.clientWidth * 16
  }
  const release = () => { drag.current = null; input.current.target = null }
  const moveButton = (event: PointerEvent<HTMLButtonElement>, side: 'left' | 'right') => {
    if (game.current.phase !== 'playing') return
    event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); input.current.target = null; input.current[side] = true
  }
  const ended = ui.phase === 'lost'
  return (
    <GamePage gameId="gaterush" title="게이트 러시">
      <div className="gate-rush">
        <div className="gate-rush__stage" ref={stage} tabIndex={0} role="region" aria-label="게이트 러시 조작 영역"
          data-phase={ui.phase} data-guns={ui.guns.toString()} data-stage={ui.stage} data-distance={Math.floor(ui.distance)} data-x={ui.x.toFixed(2)}
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          <div className="gate-rush__canvas" ref={host} />
          <div className="gate-rush__top">
            <div className="gate-rush__sector"><span>STAGE {String(ui.stage).padStart(2, '0')}</span><strong>{['해안 진입로', '로봇 전초기지', '강철 방어선'][(ui.stage - 1) % 3]}</strong></div>
            <div className="gate-rush__actions">
              <button onClick={toggleSound} aria-label={sound ? '효과음 끄기' : '효과음 켜기'} aria-pressed={sound} title="효과음">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z" />{sound ? <path d="M16 8q5 4 0 8m3-11q7 7 0 14" /> : <path d="m17 9 5 6m0-6-5 6" />}</svg>
              </button>
              <button onClick={ui.phase === 'paused' ? resume : pause} disabled={ui.phase !== 'playing' && ui.phase !== 'paused'} aria-label={ui.phase === 'paused' ? '계속하기' : '일시정지'} title="일시정지 (P)">
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ui.phase === 'paused' ? <path d="m8 5 12 7-12 7Z" /> : <path d="M6 5h4v14H6zm8 0h4v14h-4z" />}</svg>
              </button>
            </div>
          </div>
          <div className="gate-rush__progress" role="progressbar" aria-label="현재 스테이지 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ui.progress}>
            <span style={{ width: `${ui.progress}%` }} />
          </div>
          <div className="gate-rush__stats">
            <div className="gate-rush__gate-count"><span>게이트</span><strong>{ui.passed} / {ui.gates}</strong></div>
            <div className="gate-rush__score"><span>SCORE</span><strong>{ui.score.toLocaleString('ko-KR')}</strong></div>
          </div>
          {ui.boss && ui.phase === 'playing' && <div className="gate-rush__boss" data-distance={ui.boss.distance}><div><span>수문장 {ui.boss.sector + 1}</span><b title={ui.boss.hp.toLocaleString('ko-KR')}>충돌 −{formatCount(ui.boss.hp)}정</b></div><progress value={ui.boss.percent} max={100} /><small>계속 전진 · {Math.max(0, ui.boss.distance)}m 앞</small></div>}
          {ui.notice && ui.phase === 'playing' && <div className="gate-rush__notice" role="status">{ui.notice}</div>}
          {ui.phase === 'playing' && <>
            <div className="gate-rush__arsenal"><span>FIREPOWER</span><div title={ui.guns.toLocaleString('ko-KR')}><strong>{formatCount(ui.guns)}</strong><b>정</b></div><small>자동 사격 중</small></div>
            {ui.gate && !ui.boss && <div className="gate-rush__next"><span>다음 게이트 · {ui.gate.distance}m</span><b>{ui.gate.left}<i />{ui.gate.right}</b></div>}
          </>}
          {(ui.phase === 'ready' || ui.phase === 'paused' || ended || error) && <div className="gate-rush__overlay">
            <div className="gate-rush__dialog" role="dialog" aria-modal="false" aria-labelledby="rush-title">
              <span className="gate-rush__eyebrow">{error ? '3D DISPLAY' : ended ? 'RUN COMPLETE' : ui.phase === 'paused' ? 'TAKE A BREATH' : 'AUTO FIRE · ENDLESS RUNNER'}</span>
              <h2 id="rush-title">{error ? '화면을 확인해 주세요' : ended ? ui.guns === 0n ? '다시, 더 강하게.' : '이번 기록' : ui.phase === 'paused' ? '잠시 쉬어가기' : <>게이트 <em>러시</em></>}</h2>
              <p>{error || (ended ? `스테이지 ${ui.stage}까지 전진했습니다.` : ui.phase === 'paused' ? '준비되면 달리기를 이어가세요.' : '게이트를 골라 끝없이 총을 늘리세요.\n충돌하면 적의 남은 숫자만큼 총을 잃습니다.')}</p>
              {ended ? <div className="gate-rush__results"><div><span>점수</span><strong>{ui.score.toLocaleString('ko-KR')}</strong></div><div><span>최대 총</span><strong title={ui.peak.toLocaleString('ko-KR')}>{formatCount(ui.peak)}<small>정</small></strong></div><div><span>격파</span><strong>{ui.kills}</strong></div></div> : ui.phase === 'ready' && !error ? <div className="gate-rush__tutorial"><span>+4</span><span>×3</span><span>−2</span><small>드래그 또는 ← → / A D로 이동<br />전진과 사격은 자동입니다</small></div> : null}
              <button className="gate-rush__primary" onClick={error ? () => setAttempt(n => n + 1) : ui.phase === 'paused' ? resume : start}>{error ? '화면 다시 열기' : ui.phase === 'paused' ? '계속 달리기' : ended ? '다시 도전' : '달리기 시작'}<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="m6 3 11 7-11 7Z" /></svg></button>
              {!error && ui.phase === 'paused' && <div className="gate-rush__pause-actions"><button className="gate-rush__restart" onClick={start}>처음부터 다시</button><button className="gate-rush__restart" onClick={() => { game.current.phase = 'lost'; sync() }}>기록 마치기</button></div>}
              {ui.phase === 'ready' && !error && <small className="gate-rush__mission">단계마다 더 많은 게이트 · 총이 0정이면 종료</small>}
            </div>
          </div>}
          <div className="gate-rush__controls">
            <button aria-label="왼쪽으로 이동" disabled={ui.phase !== 'playing'} onPointerDown={e => moveButton(e, 'left')} onPointerUp={() => { input.current.left = false }} onPointerCancel={() => { input.current.left = false }} onLostPointerCapture={() => { input.current.left = false }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg></button>
            <span>드래그로 이동 <i /> 자동 사격</span>
            <button aria-label="오른쪽으로 이동" disabled={ui.phase !== 'playing'} onPointerDown={e => moveButton(e, 'right')} onPointerUp={() => { input.current.right = false }} onPointerCancel={() => { input.current.right = false }} onLostPointerCapture={() => { input.current.right = false }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m10 6 6 6-6 6" /></svg></button>
          </div>
        </div>
        <div className="gate-rush__footer"><span>좋은 선택, 압도적인 화력.</span><span>이동 <kbd>←</kbd><kbd>→</kbd> <span className="gate-rush__desktop">또는 <kbd>A</kbd><kbd>D</kbd></span> · 일시정지 <kbd>P</kbd></span></div>
      </div>
    </GamePage>
  )
}
