// Gate Rush: campaign command room, fixed-step 3D runner, saved progression and accessible game menus.
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import GamePage from '../../components/GamePage/GamePage'
import { submitScore } from '../../lib/scoreStore'
import { createRun, createCampaignRun, FIXED_STEP, formatCount, gateLabel, stepRun, type RushState } from './engine'
import { createScene } from './scene'
import { WORLDS, CAMPAIGN_SIZE, getMission, missionCode } from './campaign'
import { loadProgress, saveProgress, recordMission, starRating, campaignTotals, isUnlocked, type Progress, type Settings } from './progress'
import CampaignMenu, { Stars } from './CampaignMenu'
import './GateRushGame.css'

function snapshot(g: RushState) {
  const boss = g.enemies.find(e => e.boss && e.at - g.distance < 65), gate = g.gates.find(gate => !gate.passed)
  return { phase: g.phase, guns: g.guns, score: g.score, distance: g.distance, peak: g.peak, kills: g.kills, collisions: g.collisions,
    stage: g.stage.index + 1, gates: g.stage.gates.length, passed: g.stage.gates.filter(gate => gate.passed).length,
    progress: Math.min(100, Math.round((g.distance - g.stage.start) / (g.stage.end - g.stage.start) * 100)),
    bosses: g.bosses, time: g.time, x: g.x, notice: g.noticeTime > 0 ? g.notice : '',
    boss: boss ? { hp: boss.hp, percent: Number(boss.hp * 100n / boss.maxHp), distance: Math.ceil(boss.at - g.distance) } : null,
    gate: gate ? { left: gateLabel(gate.left), right: gateLabel(gate.right), distance: Math.ceil(gate.at - g.distance) } : null }
}
type Dialog = 'settings' | 'help' | 'records' | null
export default function GateRushGame() {
  const [progress, setProgress] = useState(loadProgress), progressRef = useRef(progress)
  const [selected, setSelected] = useState(progress.selected), [mode, setMode] = useState<'campaign' | 'endless'>('campaign')
  const [screen, setScreen] = useState<'menu' | 'game'>('menu'), [dialog, setDialog] = useState<Dialog>(null)
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), modal = useRef<HTMLDialogElement>(null)
  const game = useRef(createCampaignRun(selected)), savedRun = useRef<RushState | null>(null)
  const input = useRef({ left: false, right: false, target: null as number | null }), drag = useRef<{ id: number; start: number; x: number } | null>(null)
  const [ui, setUI] = useState(() => snapshot(game.current)), [error, setError] = useState(''), [attempt, setAttempt] = useState(0)
  const audio = useRef<AudioContext | null>(null), mission = getMission(selected), totals = campaignTotals(progress)
  const persist = (next: Progress) => { progressRef.current = next; setProgress(next); saveProgress(next) }
  const clearInput = () => { input.current = { left: false, right: false, target: null }; drag.current = null }
  const sync = () => setUI(snapshot(game.current))
  const pause = () => { if (game.current.phase === 'playing') { game.current.phase = 'paused'; clearInput(); sync() } }
  const resume = () => { if (game.current.phase === 'paused') { clearInput(); game.current.phase = 'playing'; sync(); stage.current?.focus() } }
  const enableAudio = () => { if (progressRef.current.settings.sound) { try { audio.current ??= new AudioContext(); void audio.current.resume().catch(() => {}) } catch { /* Optional audio. */ } } }
  const start = (id = selected) => {
    if (mode === 'campaign' && !isUnlocked(id, progressRef.current)) return
    clearInput(); setSelected(id); game.current = mode === 'campaign' ? createCampaignRun(id, 'playing') : createRun('playing')
    savedRun.current = null; persist({ ...progressRef.current, selected: id }); sync(); setScreen('game'); enableAudio()
    requestAnimationFrame(() => stage.current?.focus())
  }
  const select = (id: number) => { setSelected(id); game.current = createCampaignRun(id); sync() }
  const toMenu = () => {
    if (game.current.mode === 'endless') { try { submitScore('gaterush', game.current.score) } catch { /* Storage is optional. */ } }
    clearInput(); game.current = createCampaignRun(selected); sync(); setScreen('menu')
  }
  const settings = (patch: Partial<Settings>) => { persist({ ...progressRef.current, settings: { ...progressRef.current.settings, ...patch } }); enableAudio() }
  function tone(frequency: number, volume: number, duration: number) {
    const ctx = audio.current, prefs = progressRef.current.settings
    if (!prefs.sound || !ctx || ctx.state !== 'running') return
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'triangle'; osc.frequency.setValueAtTime(frequency, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(frequency * .45, ctx.currentTime + duration)
    gain.gain.setValueAtTime(Math.max(.0001, volume * prefs.volume), ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + duration)
    osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + duration)
    osc.onended = () => { osc.disconnect(); gain.disconnect() }
  }
  useEffect(() => {
    let view: ReturnType<typeof createScene>
    setError('')
    try { view = createScene(host.current!, { preview: screen === 'menu', quality: progressRef.current.settings.quality, world: getMission(selected).chapter }) }
    catch { setError('3D 화면을 열 수 없습니다. 브라우저의 하드웨어 가속을 켜고 다시 시도해 주세요.'); return }
    let previous = 0, accumulator = 0, lastUI = 0, previousShot = 0, previousHit = 0, savedStage = 0
    view.renderer.setAnimationLoop((now: number) => {
      const elapsed = previous ? Math.min((now - previous) / 1000, .1) : 0; previous = now
      const g = game.current
      if (g.phase === 'playing') {
        accumulator += elapsed
        while (accumulator >= FIXED_STEP) { stepRun(g, FIXED_STEP, Number(input.current.right) - Number(input.current.left), input.current.target); accumulator -= FIXED_STEP }
      } else { accumulator = 0; if (screen === 'menu') g.time += elapsed }
      if (g.mode === 'endless' && g.stage.index > savedStage) { try { submitScore('gaterush', g.score) } catch { /* Optional storage. */ } savedStage = g.stage.index }
      if ((g.phase === 'cleared' || g.phase === 'lost') && savedRun.current !== g) {
        savedRun.current = g
        try { submitScore('gaterush', g.score) } catch { /* Optional storage. */ }
        if (g.phase === 'cleared' && g.mission) {
          persist(recordMission(progressRef.current, g.mission.id, { stars: starRating(g.bosses, g.collisions), score: g.score, seconds: g.time, peak: g.peak.toString() }))
          tone(640, .12, .5)
        }
        sync()
      }
      if (g.shotSerial !== previousShot) { previousShot = g.shotSerial; if (g.phase === 'playing') tone(260, .045, .06) }
      if (g.hitSerial !== previousHit) { previousHit = g.hitSerial; tone(95, .2, .2) }
      view.render(g)
      if (screen === 'game' && now - lastUI > 80) { sync(); lastUI = now }
    })
    const onKey = (event: KeyboardEvent) => {
      if (!stage.current?.contains(document.activeElement) || modal.current?.open) return
      const key = event.key.toLowerCase()
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(key) && game.current.phase === 'playing') {
        event.preventDefault(); input.current.target = null
        if (key === 'arrowleft' || key === 'a') input.current.left = true; else input.current.right = true
      }
      if ((key === 'p' || key === 'escape') && !event.repeat) { event.preventDefault(); game.current.phase === 'paused' ? resume() : pause() }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (['arrowleft', 'a'].includes(event.key.toLowerCase())) input.current.left = false
      if (['arrowright', 'd'].includes(event.key.toLowerCase())) input.current.right = false
    }
    const onBlur = () => { clearInput(); pause() }, onVisibility = () => { if (document.hidden) onBlur() }
    const onContextLost = (event: Event) => { event.preventDefault(); pause(); setError('3D 연결이 끊겼습니다. 화면을 다시 열어 계속할 수 있습니다.') }
    view.renderer.domElement.addEventListener('webglcontextlost', onContextLost)
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur); document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); document.removeEventListener('visibilitychange', onVisibility)
      view.renderer.domElement.removeEventListener('webglcontextlost', onContextLost); view.dispose(); clearInput()
    }
  }, [screen, attempt, progress.settings.quality])
  useEffect(() => () => { void audio.current?.close() }, [])
  useEffect(() => { if (dialog) modal.current?.showModal(); else modal.current?.close() }, [dialog])
  useEffect(() => { if (['paused', 'cleared', 'lost'].includes(ui.phase)) stage.current?.querySelector<HTMLButtonElement>('.gate-rush__dialog button')?.focus() }, [ui.phase])
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (game.current.phase !== 'playing' || (event.target as HTMLElement).closest('button')) return
    stage.current?.focus(); event.currentTarget.setPointerCapture(event.pointerId); input.current.target = null; drag.current = { id: event.pointerId, start: event.clientX, x: game.current.x }
  }
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (current?.id === event.pointerId) input.current.target = current.x + (event.clientX - current.start) / event.currentTarget.clientWidth * 16
  }
  const release = () => { drag.current = null; input.current.target = null }
  const moveButton = (event: PointerEvent<HTMLButtonElement>, side: 'left' | 'right') => {
    if (game.current.phase !== 'playing') return
    event.preventDefault(); stage.current?.focus(); event.currentTarget.setPointerCapture(event.pointerId); input.current.target = null; input.current[side] = true
  }
  const ended = ui.phase === 'lost' || ui.phase === 'cleared', cleared = ui.phase === 'cleared'
  const worldIndex = mode === 'campaign' ? mission.chapter : (mission.chapter + Math.floor((ui.stage - 1) / 5)) % WORLDS.length
  const preview = <><div className="gate-rush__canvas" ref={host}/>{error && <div className="rush-preview__error"><p>{error}</p><button onClick={() => setAttempt(n => n + 1)}>화면 다시 열기</button></div>}</>
  return <GamePage gameId="gaterush" title="게이트 러시"><div className="gate-rush">
    {screen === 'menu' ? <CampaignMenu selected={selected} progress={progress} mode={mode} preview={preview} onSelect={select} onMode={setMode} onStart={() => start()} onDialog={setDialog}/> : <>
      <div className="gate-rush__stage" ref={stage} tabIndex={0} role="region" aria-label="게이트 러시 조작 영역"
        data-phase={ui.phase} data-guns={ui.guns.toString()} data-stage={ui.stage} data-distance={Math.floor(ui.distance)} data-x={ui.x.toFixed(2)}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <div className="gate-rush__canvas" ref={host}/>
        <div className="gate-rush__top"><div className="gate-rush__sector"><span>{mode === 'campaign' ? `OPERATION ${missionCode(mission)}` : `ENDLESS / STAGE ${String(ui.stage).padStart(2,'0')}`}</span><strong>{mode === 'campaign' ? mission.title : '무한 돌파'}</strong></div><div className="gate-rush__actions">
          <button onClick={() => settings({ sound: !progress.settings.sound })} aria-label={progress.settings.sound ? '효과음 끄기' : '효과음 켜기'} aria-pressed={progress.settings.sound}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Z"/>{progress.settings.sound ? <path d="M16 8q5 4 0 8m3-11q7 7 0 14"/> : <path d="m17 9 5 6m0-6-5 6"/>}</svg></button>
          <button onClick={ui.phase === 'paused' ? resume : pause} disabled={ended} aria-label={ui.phase === 'paused' ? '계속하기' : '일시정지'}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ui.phase === 'paused' ? <path d="m8 5 12 7-12 7Z"/> : <path d="M6 5h4v14H6zm8 0h4v14h-4z"/>}</svg></button>
        </div></div>
        <div className="gate-rush__progress" role="progressbar" aria-label="현재 스테이지 진행" aria-valuemin={0} aria-valuemax={100} aria-valuenow={ui.progress}><span style={{ width: `${ui.progress}%` }}/></div>
        <div className="gate-rush__stats"><div className="gate-rush__gate-count"><span>게이트</span><strong>{ui.passed} / {ui.gates}</strong></div><div className="gate-rush__score"><span>SCORE</span><strong>{ui.score.toLocaleString('ko-KR')}</strong></div></div>
        {ui.boss && ui.phase === 'playing' && <div className="gate-rush__boss" data-distance={ui.boss.distance}><div><span>{mode === 'campaign' ? mission.boss : '수문장'}</span><b>충돌 −{formatCount(ui.boss.hp)}정</b></div><progress value={ui.boss.percent} max={100}/><small>계속 전진 · {Math.max(0,ui.boss.distance)}m 앞</small></div>}
        {ui.notice && ui.phase === 'playing' && <div className="gate-rush__notice" role="status">{ui.notice}</div>}
        {ui.phase === 'playing' && <><div className="gate-rush__arsenal"><span>FIREPOWER</span><div title={ui.guns.toLocaleString('ko-KR')}><strong>{formatCount(ui.guns)}</strong><b>정</b></div><small>자동 사격 중</small></div>{ui.gate && !ui.boss && <div className="gate-rush__next"><span>다음 게이트 · {ui.gate.distance}m</span><b>{ui.gate.left}<i/>{ui.gate.right}</b></div>}</>}
        {(ui.phase === 'paused' || ended || error) && <div className="gate-rush__overlay"><div className="gate-rush__dialog" role="dialog" aria-labelledby="rush-result-title">
          <span className="gate-rush__eyebrow">{error ? '3D DISPLAY' : cleared ? 'OPERATION COMPLETE' : ended ? 'RUN ENDED' : 'PAUSED'}</span>
          <h2 id="rush-result-title">{error ? '화면 복구' : cleared ? '작전 성공' : ended ? '다시, 더 강하게.' : '잠시 쉬어가기'}</h2>
          <p>{error || (cleared ? `${WORLDS[mission.chapter].name} · ${missionCode(mission)} 완료` : ended ? '총을 모두 잃었습니다. 다음에는 다른 길을 골라보세요.' : '준비되면 출격을 이어가세요.')}</p>
          {cleared && <div className="rush-completion"><Stars value={starRating(ui.bosses,ui.collisions)}/><p>목표 도달 · {ui.bosses ? '수문장 격파' : '수문장 미격파'} · {ui.collisions ? `충돌 ${ui.collisions}회` : '무충돌 돌파'}</p></div>}
          {ended && <div className="gate-rush__results"><div><span>점수</span><strong>{ui.score.toLocaleString()}</strong></div><div><span>최대 화력</span><strong>{formatCount(ui.peak)}<small>정</small></strong></div><div><span>전진 시간</span><strong>{Math.floor(ui.time)}<small>초</small></strong></div></div>}
          <button className="gate-rush__primary" onClick={error ? () => setAttempt(n => n + 1) : ui.phase === 'paused' ? resume : cleared && selected < CAMPAIGN_SIZE ? () => start(selected + 1) : cleared ? toMenu : () => start()}>{error ? '화면 다시 열기' : ui.phase === 'paused' ? '계속 달리기' : cleared ? selected < CAMPAIGN_SIZE ? '다음 작전' : '캠페인 선택으로' : '다시 도전'}</button>
          <div className="gate-rush__pause-actions">{ui.phase === 'paused' ? <button className="gate-rush__restart" onClick={() => setDialog('settings')}>설정</button> : cleared && <button className="gate-rush__restart" onClick={() => start()}>기록 갱신 도전</button>}<button className="gate-rush__restart" onClick={toMenu}>스테이지 선택</button></div>
        </div></div>}
        <div className="gate-rush__controls">{(['left','right'] as const).map((side,index) => <button key={side} aria-label={index ? '오른쪽으로 이동' : '왼쪽으로 이동'} disabled={ui.phase !== 'playing'} onPointerDown={e => moveButton(e,side)} onPointerUp={() => { input.current[side] = false }} onPointerCancel={() => { input.current[side] = false }} onLostPointerCapture={() => { input.current[side] = false }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={index ? 'm10 6 6 6-6 6' : 'm14 6-6 6 6 6'}/></svg></button>)}<span>드래그로 이동 <i/> 자동 사격</span></div>
      </div><div className="gate-rush__footer"><span>{WORLDS[worldIndex].name} · {mode === 'campaign' ? '캠페인' : '무한 돌파'}</span><span>이동 <kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd> · 일시정지 <kbd>P</kbd></span></div>
    </>}
    <dialog className="rush-modal" ref={modal} onCancel={() => setDialog(null)} onClose={() => setDialog(null)} aria-labelledby="rush-modal-title">
      <header><span className="gate-rush__eyebrow">GATE RUSH / COMMAND ROOM</span><h2 id="rush-modal-title">{dialog === 'settings' ? '설정' : dialog === 'help' ? '플레이 가이드' : '기록실'}</h2><button aria-label="닫기" onClick={() => setDialog(null)}>×</button></header>
      {dialog === 'settings' ? <div className="rush-settings"><label><span>효과음<small>사격, 충돌, 작전 완료 알림</small></span><input type="checkbox" checked={progress.settings.sound} onChange={e => settings({sound:e.target.checked})}/></label><label><span>효과음 크기 <b>{Math.round(progress.settings.volume*100)}%</b></span><input aria-label="효과음 크기" type="range" min="0" max="1" step=".05" value={progress.settings.volume} onChange={e => settings({volume:+e.target.value})}/></label><label><span>그래픽 품질<small>끊김이 있다면 낮음을 선택하세요.</small></span><select aria-label="그래픽 품질" value={progress.settings.quality} onChange={e => settings({quality:e.target.value as Settings['quality']})}><option value="auto">자동</option><option value="low">낮음</option><option value="high">높음</option></select></label><p>설정은 자동 저장됩니다. 이동 중에는 P 또는 Esc로 잠시 멈출 수 있습니다.</p></div>
        : dialog === 'help' ? <div className="rush-guide"><section><b>01 / 이동만 직접</b><p>키보드 ← → 또는 A D, 화면 드래그, 하단 방향 버튼으로 좌우 이동합니다. 전진과 사격은 자동입니다.</p></section><section><b>02 / 좋은 게이트 선택</b><p>+는 총을 더하고, ×는 배로 늘립니다. −와 ÷는 총을 줄입니다. 두 영역 중 하나를 골라 통과하세요. 총 개수에는 상한이 없습니다.</p></section><section><b>03 / 총이 곧 생존</b><p>적 위 숫자는 남은 내구도입니다. 충돌하면 그 숫자만큼 총을 잃고, 0정이면 종료됩니다. 보스 앞에서도 멈추지 않으니 화력이 부족하면 옆으로 피하세요.</p></section><section><b>04 / 120개 작전과 별 360개</b><p>목표 지점 도달, 수문장 격파, 무충돌 돌파로 별을 하나씩 얻습니다. 각 구역의 첫 작전은 바로 열려 있고, 클리어하면 다음 작전을 선택할 수 있습니다.</p></section></div>
        : <div className="rush-records"><dl><div><dt>완료한 작전</dt><dd>{totals.cleared} / 120</dd></div><div><dt>획득한 별</dt><dd>{totals.stars} / 360</dd></div><div><dt>캠페인 최고 기록 합계</dt><dd>{totals.score.toLocaleString()}점</dd></div></dl>{totals.cleared ? <div className="rush-records__list">{Object.entries(progress.records).sort(([a],[b]) => +a - +b).map(([id,r]) => <button key={id} onClick={() => { setDialog(null); setMode('campaign'); select(+id) }}><span>{missionCode(getMission(+id))} {getMission(+id).title}</span><Stars value={r.stars}/><b>{r.score.toLocaleString()}</b></button>)}</div> : <p>첫 작전을 완료하면 이곳에 기록이 남습니다.</p>}<small>기록은 현재 브라우저에 저장됩니다. 브라우저 데이터를 삭제하면 기록도 지워집니다.</small></div>}
      <button className="gate-rush__primary" onClick={() => setDialog(null)}>확인</button>
    </dialog>
  </div></GamePage>
}
