// Normalize physical and fallback key events without depending on IME language.
const aliases:Record<string,string>={w:'w',a:'a',s:'s',d:'d','ㅈ':'w','ㅁ':'a','ㄴ':'s','ㅇ':'d',arrowup:'arrowup',arrowleft:'arrowleft',arrowdown:'arrowdown',arrowright:'arrowright'}
const codes:Record<string,string>={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',ArrowUp:'arrowup',ArrowLeft:'arrowleft',ArrowDown:'arrowdown',ArrowRight:'arrowright'}
const legacy:Record<number,string>={87:'w',65:'a',83:'s',68:'d',38:'arrowup',37:'arrowleft',40:'arrowdown',39:'arrowright'}
export function movementKey(e:Pick<KeyboardEvent,'code'|'key'|'keyCode'>){
  if(e.code&&e.code!=='Unidentified')return codes[e.code]??null
  return aliases[e.key.toLowerCase()]??legacy[e.keyCode]??null
}
export function movementVector(keys:ReadonlySet<string>,dx:number,dz:number){
  // Opposite keys deliberately cancel; a pointer must not override that stop.
  return keys.size?{x:Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft')),z:Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))}:{x:dx,z:dz}
}
