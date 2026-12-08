// Render between fixed physics steps without changing combat or saved progress.
import { attackDuration, type State } from './engine'

export function createPresentation() {
  let source:State|undefined,previous:State|undefined,display:State|undefined
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t
  const angle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
  function beforeStep(g:State) {
    if(source!==g){source=g;display=undefined}
    previous={...g,bears:g.bears.map(b=>({...b})),customers:g.customers.map(c=>({...c}))}
  }
  function sample(g:State,alpha:number) {
    if(source!==g){source=g;previous=undefined;display=undefined}
    const frozen=g.phase==='paused'||g.phase==='shop'
    // Freeze the exact visible pose, including a partially completed physics step.
    if(display&&frozen){display.phase=g.phase;display.progress=g.progress;return display}
    if(!display)display={...g}
    Object.assign(display,g)
    const old=previous
    if(!old||old.phase!==g.phase||g.time<=old.time||Math.hypot(g.x-old.x,g.z-old.z)>4)return display
    const t=Math.max(0,Math.min(1,alpha))
    display.time=mix(old.time,g.time,t);display.x=mix(old.x,g.x,t);display.z=mix(old.z,g.z,t)
    display.yaw=angle(old.yaw,g.yaw,t)
    display.swing=old.attackSerial===g.attackSerial?mix(old.swing,g.swing,t):attackDuration()
    display.customers=g.customers.map(c=>{const from=old.customers.find(p=>p.id===c.id);return from?{...c,x:mix(from.x,c.x,t),z:mix(from.z,c.z,t),yaw:angle(from.yaw,c.yaw,t),timer:from.mode===c.mode?mix(from.timer,c.timer,t):c.timer}:c})
    display.bears=g.bears.map(b=>{
      const from=old.bears.find(p=>p.id===b.id)
      if(!from||from.mode==='dead'&&b.mode!=='dead')return b
      return {...b,x:mix(from.x,b.x,t),z:mix(from.z,b.z,t),yaw:angle(from.yaw,b.yaw,t),timer:from.mode===b.mode?mix(from.timer,b.timer,t):b.timer}
    })
    return display
  }
  return {beforeStep,sample}
}
