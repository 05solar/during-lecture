// Snow Hunter: an explorable 3D hunting outpost with trading and persistent equipment.
import { useCallback, useEffect, useRef, useState } from 'react'
import GamePage from '../../components/GamePage/GamePage'
import { submitScore } from '../../lib/scoreStore'
import { createScene } from './scene'
import { createPresentation } from './presentation'
import { movementKey, movementVector } from './input'
import { STEP, QUESTS, ZONES, UPGRADES, buyUpgrade, capacity, createState, damage, freshProgress, loadProgress, meatPrice, nearShop, openShop, recall, saveProgress, speed, step, unlockZone, upgradeCost, weaponName, zoneAt, type State, type Upgrade } from './engine'
import './SnowHunterGame.css'

type IconName = 'coin'|'bag'|'sound'|'mute'|'pause'|'home'|'close'|'axe'
function Icon({name}:{name:IconName}) {
  const paths:Record<IconName,React.ReactNode>={
    coin:<><circle cx="12" cy="12" r="8"/><path d="M14.5 8.5h-4a2 2 0 000 4h3a2 2 0 010 4h-4M12 7v11"/></>,
    bag:<><path d="M8 7V5a4 4 0 018 0v2M6 7h12l2 14H4L6 7zM5 13h14M9 12v3m6-3v3"/></>,
    sound:<><path d="M4 9h4l5-4v14l-5-4H4zM17 8a6 6 0 010 8m3-11a10 10 0 010 14"/></>,
    mute:<><path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6l-5 6"/></>,
    pause:<><path d="M8 5v14M16 5v14" strokeWidth="4"/></>,
    home:<><path d="M3 11l9-8 9 8M6 9v12h12V9M10 21v-7h4v7"/></>,
    close:<path d="M6 6l12 12M18 6L6 18"/>,
    axe:<><path d="M6 21L16 3M11 7l5-4 5 3-2 6-8-5z"/></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
const snapshot=(g:State)=>({...g,progress:structuredClone(g.progress)})
// Physical key locations work with Korean IME, Caps Lock and other layouts.
const keyboardKey=(e:KeyboardEvent)=>(e.code.startsWith('Key')?e.code.slice(3):e.key).toLowerCase()
export default function SnowHunterGame() {
  const game=useRef<State>();if(!game.current)game.current=createState(loadProgress())
  const [ui,setUi]=useState(()=>snapshot(game.current!)),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[reset,setReset]=useState(false)
  const host=useRef<HTMLDivElement>(null),stage=useRef<HTMLDivElement>(null),panel=useRef<HTMLDivElement>(null),view=useRef<ReturnType<typeof createScene>>(),audio=useRef<AudioContext>()
  const input=useRef({keys:new Set<string>(),dx:0,dz:0,pointer:-1,ox:0,oy:0,moved:false,target:null as null|{x:number;z:number}})
  const [stick,setStick]=useState<{x:number;y:number;dx:number;dy:number}|null>(null)
  const sync=useCallback(()=>setUi(snapshot(game.current!)),[])
  const clearPointer=useCallback(()=>{const i=input.current,pointer=i.pointer;i.dx=0;i.dz=0;i.pointer=-1;i.target=null;setStick(null);if(pointer>=0&&host.current?.hasPointerCapture(pointer))host.current.releasePointerCapture(pointer)},[])
  const clear=useCallback(()=>{input.current.keys.clear();clearPointer()},[clearPointer])
  const persist=useCallback(()=>{const p=game.current!.progress;saveProgress(p);try{submitScore('snowhunter',p.earned+p.kills*10)}catch{/* Optional storage must never interrupt a hunt. */}},[])
  const tone=useCallback((kind:'shot'|'sell'|'hit')=>{
    if(!game.current!.progress.sound||!audio.current||audio.current.state!=='running')return
    const ctx=audio.current,o=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime
    o.type=kind==='shot'?'triangle':'sine';o.frequency.setValueAtTime(kind==='sell'?820:kind==='hit'?130:220,at);o.frequency.exponentialRampToValueAtTime(kind==='sell'?1200:50,at+.09)
    gain.gain.setValueAtTime(.055,at);gain.gain.exponentialRampToValueAtTime(.001,at+.1);o.connect(gain);gain.connect(ctx.destination);o.start();o.stop(at+.11);o.onended=()=>{o.disconnect();gain.disconnect()}
  },[])
  const wakeAudio=()=>{if(!audio.current)try{audio.current=new AudioContext()}catch{/* Audio is optional. */}void audio.current?.resume().catch(()=>{})}
  const resume=()=>{clear();game.current!.phase='playing';setReset(false);sync();stage.current?.focus();if(game.current!.progress.sound)wakeAudio()}
  const pause=useCallback(()=>{if(game.current!.phase==='playing'){game.current!.phase='paused';clear();persist();sync()}},[clear,persist,sync])

  useEffect(()=>{
    const presentation=createPresentation()
    let alive=true,scene:ReturnType<typeof createScene>|undefined,ready=false,last=0,acc=0,lastUi=0,lastSave=0,savedRevision=-1,previousPhase=game.current!.phase
    setLoaded(false);setError('')
    const lost=(event:Event)=>{event.preventDefault();ready=false;clear();setLoaded(false);setError('3D 화면 연결이 끊겼습니다. 다시 시도하면 진행 기록을 이어갑니다.')}
    try{
      scene=createScene(host.current!);view.current=scene
      scene.renderer.domElement.addEventListener('webglcontextlost',lost)
      void scene.ready.then(()=>{if(alive){ready=true;setLoaded(true)}}).catch(()=>{if(alive)setError('캐릭터 모델을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.')})
      scene.renderer.setAnimationLoop((now:number)=>{
        const g=game.current!,elapsed=last?Math.min((now-last)/1000,.1):0;last=now
        const shots=g.shotSerial,sales=g.sellSerial,hits=g.hitSerial
        if(ready){
          acc+=elapsed
          while(acc>=STEP){
            const i=input.current,v=movementVector(i.keys,i.dx,i.dz);let dx=v.x,dz=v.z
            if(i.target&&dx===0&&dz===0){const x=i.target.x-g.x,z=i.target.z-g.z,d=Math.hypot(x,z);if(d<.25)i.target=null;else{dx=x/d;dz=z/d}}
            presentation.beforeStep(g);step(g,STEP,dx,dz);if(g.phase==='ready')g.time+=STEP;acc-=STEP
          }
        }
        if(previousPhase!==g.phase){previousPhase=g.phase;if(g.phase!=='playing')clear();sync()}
        if(g.shotSerial!==shots)tone('shot');if(g.sellSerial!==sales)tone('sell');if(g.hitSerial!==hits)tone('hit')
        scene!.render(presentation.sample(g,acc/STEP))
        if(now-lastUi>100){sync();lastUi=now}
        if(g.revision!==savedRevision&&now-lastSave>1000){persist();savedRevision=g.revision;lastSave=now}
      })
    }catch{setError('3D 화면을 시작할 수 없습니다. WebGL을 지원하는 브라우저에서 다시 시도해 주세요.')}
    const blur=()=>pause(),hidden=()=>{if(document.hidden)pause()},save=()=>persist()
    window.addEventListener('blur',blur);document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',save)
    return()=>{alive=false;persist();window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',save);scene?.renderer.domElement.removeEventListener('webglcontextlost',lost);scene?.dispose();view.current=undefined}
  },[attempt,clear,pause,persist,sync,tone])
  useEffect(()=>()=>{void audio.current?.close().catch(()=>{})},[])
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return
      const key=keyboardKey(e),move=movementKey(e),g=game.current!
      if(move&&g.phase==='playing'){e.preventDefault();input.current.keys.add(move);clearPointer();return}
      if((key==='p'||key==='escape')&&!e.repeat){e.preventDefault();if(g.phase==='playing')pause();else if(g.phase==='paused'||g.phase==='shop'){g.phase='playing';clear();sync();stage.current?.focus()}}
      if(key==='e'&&g.phase==='playing'&&openShop(g)){e.preventDefault();clear();sync()}
      if(key==='tab'&&panel.current){const nodes=panel.current.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]'),first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}
    }
    const up=(e:KeyboardEvent)=>{const move=movementKey(e);if(move)input.current.keys.delete(move)}
    window.addEventListener('keydown',down,true);window.addEventListener('keyup',up,true)
    return()=>{window.removeEventListener('keydown',down,true);window.removeEventListener('keyup',up,true)}
  },[clear,clearPointer,pause,sync])
  useEffect(()=>{if(['ready','shop','paused'].includes(ui.phase))panel.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus()},[ui.phase,loaded,reset])

  const p=ui.progress,q=QUESTS[p.quest],next=ZONES[p.zone+1],modal=['ready','paused','shop'].includes(ui.phase)
  const buy=(id:Upgrade)=>{if(buyUpgrade(game.current!,id)){tone('sell');persist();sync()}}
  const detail=(id:Upgrade)=>id==='weapon'?`${weaponName(p)} · 공격 ${damage(p)} → ${damage({...p,levels:{...p.levels,weapon:p.levels.weapon+1}})}`:id==='pack'?`${capacity(p)} → ${capacity(p)+6}개`:id==='boots'?`${speed(p).toFixed(1)} → ${(speed(p)+.45).toFixed(1)} m/s`:`고기 하나 ${meatPrice(p)} → ${meatPrice(p)+1}G`
  return <GamePage gameId="snowhunter" title="설원 사냥꾼" scoreUnit="탐험 기록">
    <section className="snow-hunter">
      <div className="snow-stage" ref={stage} tabIndex={0} aria-label="설원 사냥터. WASD 또는 방향키로 이동" data-phase={ui.phase} data-x={ui.x.toFixed(2)} data-z={ui.z.toFixed(2)} data-coins={p.coins} data-bag={p.bag} data-kills={p.kills} data-zone={p.zone} data-weapon={p.levels.weapon} data-weapon-kind="axe" data-market-cash={p.marketCash} data-stock={p.marketStock}>
        <div className="snow-viewport" ref={host}
          onPointerDown={e=>{if(game.current!.phase!=='playing'||!loaded||e.button!==0)return;e.preventDefault();stage.current?.focus();e.currentTarget.setPointerCapture(e.pointerId);const i=input.current;i.pointer=e.pointerId;i.ox=e.clientX;i.oy=e.clientY;i.moved=false;i.target=null;const r=e.currentTarget.getBoundingClientRect();setStick({x:e.clientX-r.left,y:e.clientY-r.top,dx:0,dy:0})}}
          onPointerMove={e=>{const i=input.current;if(i.pointer!==e.pointerId)return;const dx=e.clientX-i.ox,dy=e.clientY-i.oy,l=Math.hypot(dx,dy);i.moved||=l>7;const scale=55/Math.max(55,l);i.dx=dx*scale/55;i.dz=dy*scale/55;setStick(s=>s?{...s,dx:dx*scale,dy:dy*scale}:null)}}
          onPointerUp={e=>{const i=input.current;if(i.pointer!==e.pointerId)return;const target=!i.moved&&!i.keys.size?view.current?.project(e.clientX,e.clientY):null;clearPointer();if(target)input.current.target=target}}
          onPointerCancel={clearPointer} onLostPointerCapture={()=>{input.current.dx=0;input.current.dz=0;input.current.pointer=-1;setStick(null)}}/>
        {stick&&<div className="snow-stick" style={{left:stick.x,top:stick.y}}><i style={{transform:`translate(${stick.dx}px, ${stick.dy}px)`}}/></div>}
        {!modal&&<>
          <div className="snow-hud">
            <div className="snow-wallet"><span><Icon name="coin"/><strong>{p.coins.toLocaleString()}</strong><small>G</small></span><span className={p.bag>=capacity(p)?'is-full':''}><Icon name="bag"/><strong>{p.bag}</strong><small>/ {capacity(p)}</small></span></div>
            <div className="snow-controls"><button aria-label={p.sound?'소리 끄기':'소리 켜기'} aria-pressed={p.sound} onClick={()=>{game.current!.progress.sound=!p.sound;wakeAudio();persist();sync()}}><Icon name={p.sound?'sound':'mute'}/></button><button aria-label="일시 정지" onClick={pause}><Icon name="pause"/></button></div>
          </div>
          <div className="snow-health" role="meter" aria-label="체력" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ui.hp)}><i style={{width:`${ui.hp}%`}}/></div>
          <div className="snow-region"><span>{ZONES[zoneAt(ui.z)].subtitle}</span><strong>{ui.z>1?'베이스캠프':ZONES[zoneAt(ui.z)].name}</strong></div>
          <div className="snow-bottom"><div className="snow-objective">{p.bag>=capacity(p)?<><b>가방이 가득 찼어요</b><span>캠프 왼쪽 원에서 고기 판매</span></>:q?<><b>{q.title}</b><span>{Math.min(q.target,q.value(p))} / {q.target} <em>+{q.reward}G</em></span></>:<><b>설원의 개척자</b><span>모든 목표 달성 · 자유롭게 사냥하세요</span></>}</div><button className="snow-recall" aria-label="캠프로 귀환" disabled={ui.recallIn>0||ui.phase!=='playing'} onClick={()=>{clear();recall(game.current!);sync()}}><Icon name="home"/><span>{ui.recallIn>0?`${Math.ceil(ui.recallIn)}초`:'캠프'}</span></button></div>
          {nearShop(ui)&&ui.phase==='playing'&&<button className="snow-shop-open" onClick={()=>{openShop(game.current!);sync()}}>장비 강화 <kbd>E</kbd></button>}
          {ui.noticeTime>0&&<div className="snow-notice" role="status">{ui.notice}</div>}
          {ui.phase==='rescue'&&<div className="snow-rescue" role="status"><strong>캠프로 구조 중</strong><span>체력을 회복하고 다시 출발합니다.</span></div>}
        </>}
        {modal&&<div className={`snow-overlay ${ui.phase==='ready'?'snow-overlay--ready':''}`}><div className={`snow-panel snow-panel--${ui.phase}`} ref={panel} role="dialog" aria-modal="true" aria-label={ui.phase==='shop'?'캠프 장비 상점':ui.phase==='paused'?'일시 정지':'설원 사냥꾼 시작'}>
          {ui.phase==='ready'?<>
            <span className="snow-eyebrow">SNOWBOUND / HUNT & BUILD</span><h2>설원 사냥꾼</h2><p>사냥하고, 짊어지고, 더 멀리.</p><div className="snow-intro"><Icon name="axe"/><span>곰을 사냥해 고기를 팔고<br/>나만의 장비와 사냥터를 키워보세요.</span></div>
            <button className="snow-primary" disabled={!loaded||!!error} onClick={resume}>{p.kills||p.earned?'탐험 이어하기':'사냥 시작'}</button>
            <small>WASD / 방향키 · 드래그로 이동<br/>고기는 판매대에 · 대금은 옆 돈 더미에서 수거</small>
            {p.kills>0&&<span className="snow-save-note">{ZONES[p.zone].name} · {weaponName(p)} · {p.coins.toLocaleString()}G</span>}
          </>:ui.phase==='shop'?<>
            <div className="snow-panel-head"><div><span className="snow-eyebrow">BASECAMP / EQUIPMENT</span><h2>장비 강화</h2></div><button aria-label="상점 닫기" className="snow-icon-button" onClick={resume}><Icon name="close"/></button></div>
            <div className="snow-shop-balance"><span>보유 골드</span><b><Icon name="coin"/>{p.coins.toLocaleString()} G</b></div>
            <div className="snow-upgrades">{UPGRADES.map(u=>{const max=p.levels[u.id]>=u.max,cost=upgradeCost(p,u.id);return <div className="snow-upgrade" key={u.id}><div><b>{u.name}<small>Lv. {p.levels[u.id]}</small></b><span>{max?'최고 단계':detail(u.id)}</span></div><button aria-label={`${u.name} 강화 ${max?'최고 단계':`${cost} 골드`}`} disabled={max||p.coins<cost} onClick={()=>buy(u.id)}>{max?'MAX':`${cost.toLocaleString()} G`}</button></div>})}</div>
            <div className="snow-expansion"><span className="snow-eyebrow">NEXT FRONTIER</span><h3>{next?next.name:'모든 사냥터 개척 완료'}</h3>{next?<><p>더 강한 곰 · 더 많은 고기<br/>무기 Lv. {next.weapon} 이상 필요</p><button className="snow-primary" disabled={p.coins<next.price||p.levels.weapon<next.weapon} onClick={()=>{if(unlockZone(game.current!)){tone('sell');persist();sync()}}}>{next.price.toLocaleString()} G · 사냥터 개척</button></>:<p>북쪽 오로라 고원에서 거대한 곰을 만나보세요.</p>}</div>
          </>:<>
            <span className="snow-eyebrow">TAKE A BREATHER</span><h2>잠시 쉬어가기</h2><p>{weaponName(p)} · 사냥 {p.kills}마리 · 판매 {p.sold}개</p>
            {reset?<><p>현재 골드, 장비, 사냥터를 초기화합니다.<br/>아케이드 최고 기록은 유지됩니다.</p><button className="snow-primary" onClick={()=>{game.current=createState(freshProgress(),'playing');persist();resume()}}>처음부터 시작하기</button><button className="snow-secondary" onClick={()=>setReset(false)}>취소</button></>:<><button className="snow-primary" onClick={resume}>계속 사냥하기</button><button className="snow-secondary" onClick={()=>{game.current!.progress.sound=!p.sound;wakeAudio();persist();sync()}}>효과음 {p.sound?'켜짐':'꺼짐'}</button><button className="snow-secondary" onClick={()=>setReset(true)}>새 탐험</button></>}
            <p className="snow-guide">이동: WASD / 방향키 / 드래그<br/>도끼 사냥·수집: 자동 · 휴식: 캠프<br/>고기 적재: 왼쪽 판매대 · 대금 수거: 옆 돈 더미<br/>강화: 오른쪽 파란 원에서 E</p>
            <small className="snow-credits">Hunter & axe: <a href="https://kaylousberg.itch.io/kaykit-adventurers" target="_blank" rel="noreferrer">KayKit / Kay Lousberg</a> · CC0<br/>Polar Bear by <a href="https://vinish.dev/free-3d-models/bears#polar-bear" target="_blank" rel="noreferrer">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a><br/>게임에서 크기·애니메이션 조정, 곰 사망 동작 추가</small>
          </>}
        </div></div>}
        {(!loaded||error)&&<div className={`snow-loading ${error?'snow-loading--error':''}`} role="status">{error?<><p>{error}</p><button onClick={()=>setAttempt(n=>n+1)}>다시 시도</button></>:<><i/>설원을 준비하고 있어요</>}</div>}
      </div>
    </section>
  </GamePage>
}
