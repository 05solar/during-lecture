// Shared deterministic timing and layouts for cargo flights and bear collapse.
import { transferDuration, type Transfer } from './engine'
export const clamp01=(n:number)=>Math.max(0,Math.min(1,n))
export const smooth=(n:number)=>{const t=clamp01(n);return t*t*(3-2*t)}
export function meatSlot(index:number){return {x:(index%2-.5)*.52,y:2.85+Math.floor(index/4)*.19,z:(Math.floor(index/2)%2-.5)*.44}}
export function cashCount(coins:number){return coins<=0?0:Math.min(192,coins<=256?Math.ceil(coins/4):64+Math.ceil(Math.log2(coins/256)*12))}
export function cashSlot(index:number){return {x:(index%2-.5)*.53,y:.23+Math.floor(index/6)*.12,z:(Math.floor(index/2)%3-1)*.32}}
export function flightProgress(t:Transfer,time:number){return clamp01((time-t.start)/transferDuration(t.kind))}
export function arc(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},progress:number,height:number){const t=smooth(progress);return {x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t+Math.sin(t*Math.PI)*height,z:from.z+(to.z-from.z)*t}}
export function deathPose(age:number){return {roll:-Math.PI*.47*smooth((age-.08)/.58),fold:smooth(age/.55),sink:smooth((age-1.25)/.6)*3.4,visible:age<1.85}}
