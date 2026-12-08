// Snow Hunter rules: free movement, hunting, collection, trading and persistent progression.
export type Upgrade = 'weapon' | 'pack' | 'boots' | 'trade'
export type Phase = 'ready' | 'playing' | 'paused' | 'shop' | 'rescue'
export type Progress = { version:1; coins:number; bag:number; marketStock:number; marketCash:number; levels:Record<Upgrade,number>; zone:number; kills:number; sold:number; earned:number; quest:number; sound:boolean }
export type Bear = { id:number; tier:number; x:number; z:number; homeX:number; homeZ:number; hp:number; maxHp:number; yaw:number; mode:'idle'|'walk'|'warn'|'dead'; timer:number; hit:number; elite:boolean }
export type Drop = { id:number; x:number; z:number; count:number; readyAt:number }
export type Transfer = { id:number; kind:'pickup'|'sale'|'cash'|'order'|'payment'; x:number; z:number; start:number; slot:number; amount:number; customerId?:number }
export type Customer = { id:number; x:number; z:number; yaw:number; mode:'queue'|'receiving'|'leaving'; timer:number; meat:number }
export type Effect = { x:number; z:number; life:number; kind:'snow'|'coin'|'pickup' }
export type State = { phase:Phase; progress:Progress; time:number; x:number; z:number; yaw:number; hp:number; moving:boolean; attackIn:number; swing:number; attackSerial:number; pendingHit:{target:number;at:number}|null; target:number; invincible:number; recallIn:number; rescueIn:number; sellIn:number; shopLatch:boolean; bears:Bear[]; drops:Drop[]; transfers:Transfer[]; effects:Effect[]; customers:Customer[]; nextCustomerId:number; nextId:number; notice:string; noticeTime:number; revision:number; shotSerial:number; sellSerial:number; hitSerial:number }
export const transferDuration = (kind:Transfer['kind']) => kind==='sale'||kind==='order'?.4:kind==='cash'?.65:kind==='payment'?.5:.7
export const attackDuration = () => .68
export const attackImpact = () => .4
export const SAVE_KEY = 'minigame-arcade:snowhunter:v1'
export const STEP = 1/60
export const BEAR_LOOT_DELAY = .9
export const SELL = {x:-6,z:8}, SHOP = {x:6,z:8}, CAMP = {x:0,z:7}
export const CASH_DESK = {x:-3,z:10.5}
export const queueSlot = (index:number) => ({x:-8.6-index*2.05,z:7.8-index*.3})
export const ZONES = [
  {name:'눈빛 초원',subtitle:'FROST MEADOW',price:0,weapon:0,color:'#dce9e9'},
  {name:'푸른 빙하',subtitle:'BLUE GLACIER',price:140,weapon:1,color:'#cbe3e9'},
  {name:'바람 협곡',subtitle:'WIND CANYON',price:480,weapon:3,color:'#d6dfe9'},
  {name:'오로라 고원',subtitle:'AURORA RIDGE',price:1400,weapon:5,color:'#d8e2e2'},
]
export const UPGRADES: {id:Upgrade;name:string;max:number;base:number}[] = [
  {id:'weapon',name:'무기',max:8,base:24},{id:'pack',name:'가방',max:10,base:20},
  {id:'boots',name:'이동 속도',max:8,base:28},{id:'trade',name:'판매 단가',max:8,base:36},
]
export const freshProgress = ():Progress => ({version:1,coins:0,bag:0,marketStock:0,marketCash:0,levels:{weapon:0,pack:0,boots:0,trade:0},zone:0,kills:0,sold:0,earned:0,quest:0,sound:false})
export const capacity = (p:Progress) => 12+p.levels.pack*6
export const damage = (p:Progress) => 9+p.levels.weapon*6+Math.floor(p.levels.weapon**2*1.5)
export const speed = (p:Progress) => 5.3+p.levels.boots*.45
export const meatPrice = (p:Progress) => 4+p.levels.trade
export const weaponName = (p:Progress) => p.levels.weapon>=6?'빙하 도끼':p.levels.weapon>=3?'강철 전투도끼':p.levels.weapon>=1?'강철 도끼':'손도끼'
export const upgradeCost = (p:Progress,id:Upgrade) => Math.round(UPGRADES.find(u=>u.id===id)!.base*1.72**p.levels[id])
export const zoneAt = (z:number) => Math.max(0,Math.min(3,Math.floor((-z-2)/22)))
export const distance = (a:{x:number;z:number},b:{x:number;z:number}) => Math.hypot(a.x-b.x,a.z-b.z)
export const nearShop = (g:State) => distance(g,SHOP)<3
export const QUESTS = [
  {title:'첫 사냥',target:1,reward:12,value:(p:Progress)=>p.kills},
  {title:'고기 12개 판매',target:12,reward:30,value:(p:Progress)=>p.sold},
  {title:'무기 2단계 강화',target:2,reward:50,value:(p:Progress)=>p.levels.weapon},
  {title:'푸른 빙하 개척',target:1,reward:80,value:(p:Progress)=>p.zone},
  {title:'고기 80개 판매',target:80,reward:120,value:(p:Progress)=>p.sold},
  {title:'강철 전투도끼 제작',target:3,reward:150,value:(p:Progress)=>p.levels.weapon},
  {title:'바람 협곡 개척',target:2,reward:220,value:(p:Progress)=>p.zone},
  {title:'곰 40마리 사냥',target:40,reward:300,value:(p:Progress)=>p.kills},
  {title:'오로라 고원 개척',target:3,reward:500,value:(p:Progress)=>p.zone},
  {title:'설원의 사냥꾼',target:100,reward:1000,value:(p:Progress)=>p.kills},
]
export function restoreProgress(raw:string|null):Progress {
  const p=freshProgress()
  try {
    const v=JSON.parse(raw??'null'); if(!v||v.version!==1)return p
    const integer=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max
    for(const key of ['coins','kills','sold','earned','marketStock','marketCash'] as const)if(integer(v[key],1e12))p[key]=v[key]
    for(const u of UPGRADES)if(integer(v.levels?.[u.id],u.max))p.levels[u.id]=v.levels[u.id]
    if(integer(v.zone,3))p.zone=v.zone
    if(integer(v.quest,QUESTS.length))p.quest=v.quest
    if(integer(v.bag,capacity(p)))p.bag=v.bag
    if(typeof v.sound==='boolean')p.sound=v.sound
  } catch { /* Corrupt storage starts a new expedition. */ }
  return p
}
export function loadProgress(){try{return restoreProgress(localStorage.getItem(SAVE_KEY))}catch{return freshProgress()}}
export function saveProgress(p:Progress){try{localStorage.setItem(SAVE_KEY,JSON.stringify(p))}catch{/* Keep playing in memory. */}}
function spawnZone(g:State,tier:number) {
  const points=[[-4,-6],[7,-10],[-10,-17],[9,-20]]
  points.forEach(([x,z],i)=>{const elite=tier===3&&i===3,maxHp=(32+tier*54)*(elite?2.3:1)
    g.bears.push({id:g.nextId++,tier,x,z:z-tier*22,homeX:x,homeZ:z-tier*22,hp:maxHp,maxHp,yaw:Math.PI,mode:'idle',timer:i*.6,hit:0,elite})})
}
export function createState(progress=freshProgress(),phase:Phase='ready'):State {
  const g:State={phase,progress:structuredClone(progress),time:0,...CAMP,yaw:Math.PI,hp:100,moving:false,attackIn:0,swing:0,attackSerial:0,pendingHit:null,target:-1,invincible:0,recallIn:0,rescueIn:0,sellIn:0,shopLatch:false,bears:[],drops:[],transfers:[],effects:[],customers:Array.from({length:4},(_,id)=>({id,...queueSlot(id),yaw:0,mode:'queue',timer:0,meat:0})),nextCustomerId:4,nextId:1,notice:'',noticeTime:0,revision:0,shotSerial:0,sellSerial:0,hitSerial:0}
  for(let tier=0;tier<=progress.zone;tier++)spawnZone(g,tier)
  return g
}
function tell(g:State,text:string){g.notice=text;g.noticeTime=2.5}
function checkQuests(g:State){let q=QUESTS[g.progress.quest];while(q&&q.value(g.progress)>=q.target){g.progress.coins+=q.reward;g.progress.earned+=q.reward;g.progress.quest++;g.revision++;tell(g,`${q.title} +${q.reward}G`);q=QUESTS[g.progress.quest]}}
function updateMarket(g:State,dt:number){
  const waiting=g.customers.filter(c=>c.mode!=='leaving')
  for(const c of g.customers){
    c.timer=Math.max(0,c.timer-dt)
    if(c.mode==='receiving'){if(c.timer<=0)c.mode='leaving';else continue}
    const destination=c.mode==='leaving'?(c.z<12?{x:-10,z:13}:{x:-20,z:13}):queueSlot(waiting.indexOf(c))
    const dx=destination.x-c.x,dz=destination.z-c.z,d=Math.hypot(dx,dz),travel=Math.min(d,dt*2.8)
    if(d>.03){c.x+=dx/d*travel;c.z+=dz/d*travel;c.yaw=Math.atan2(dx,dz)}
    else if(c.mode==='queue')c.yaw=Math.atan2(SELL.x-c.x,10.2-c.z)
  }
  g.customers=g.customers.filter(c=>c.mode!=='leaving'||c.x>-19.5)
  const head=waiting[0],pending=g.transfers.filter(t=>t.kind==='sale').reduce((n,t)=>n+t.amount,0)
  if(head?.mode==='queue'&&distance(head,queueSlot(0))<.1&&g.progress.marketStock>pending){
    const amount=Math.min(3,g.progress.marketStock-pending),value=amount*meatPrice(g.progress)
    g.progress.marketStock-=amount;g.progress.marketCash+=value;g.progress.sold+=amount;g.progress.earned+=value;g.sellSerial++;g.revision++
    head.mode='receiving';head.timer=.95;head.meat=amount
    g.transfers.push({id:g.nextId++,kind:'order',x:SELL.x,z:10.1,start:g.time,slot:0,amount,customerId:head.id},{id:g.nextId++,kind:'payment',x:head.x,z:head.z,start:g.time+.4,slot:0,amount:value,customerId:head.id});checkQuests(g)
  }
  if(g.customers.filter(c=>c.mode!=='leaving').length<4)g.customers.push({id:g.nextCustomerId++,x:-18,z:6.4,yaw:Math.PI/2,mode:'queue',timer:0,meat:0})
  if(distance(g,CASH_DESK)<1.35&&g.progress.marketCash>0){
    const inFlight=g.transfers.filter(t=>t.kind==='payment').reduce((n,t)=>n+t.amount,0),amount=Math.max(0,g.progress.marketCash-inFlight)
    if(amount){g.progress.marketCash-=amount;g.progress.coins+=amount;g.revision++;g.transfers.push({id:g.nextId++,kind:'cash',...CASH_DESK,start:g.time,slot:0,amount})}
  }
}
export function buyUpgrade(g:State,id:Upgrade):boolean {
  if(g.phase!=='shop'||!nearShop(g))return false
  const u=UPGRADES.find(u=>u.id===id);if(!u||g.progress.levels[id]>=u.max)return false
  const price=upgradeCost(g.progress,id);if(g.progress.coins<price)return false
  g.progress.coins-=price;g.progress.levels[id]++;g.revision++;checkQuests(g);return true
}
export function unlockZone(g:State):boolean {
  const next=ZONES[g.progress.zone+1]
  if(g.phase!=='shop'||!nearShop(g)||!next||g.progress.coins<next.price||g.progress.levels.weapon<next.weapon)return false
  g.progress.coins-=next.price;g.progress.zone++;spawnZone(g,g.progress.zone);g.revision++;checkQuests(g);return true
}
export function openShop(g:State){if(g.phase==='playing'&&nearShop(g)){g.phase='shop';g.moving=false;g.shopLatch=true;return true}return false}
export function recall(g:State){if(g.phase!=='playing'||g.recallIn>0)return false;g.x=CAMP.x;g.z=CAMP.z;g.recallIn=8;g.target=-1;g.moving=false;g.pendingHit=null;g.swing=0;g.transfers=[];return true}
function kill(g:State,b:Bear){b.hp=0;b.mode='dead';b.timer=14;g.progress.kills++;g.revision++;const count=8+b.tier*6+(b.elite?16:0);g.drops.push({id:g.nextId++,x:b.x,z:b.z,count,readyAt:g.time+BEAR_LOOT_DELAY});g.effects.push({x:b.x,z:b.z,life:.6,kind:'snow'});checkQuests(g)}
export function step(g:State,dt:number,mx=0,mz=0):void {
  if(!['playing','rescue'].includes(g.phase)||!Number.isFinite(dt)||dt<=0)return
  dt=Math.min(dt,.05);g.time+=dt;g.noticeTime=Math.max(0,g.noticeTime-dt);g.recallIn=Math.max(0,g.recallIn-dt)
  g.swing=Math.max(0,g.swing-dt);g.invincible=Math.max(0,g.invincible-dt)
  g.effects=g.effects.filter(e=>(e.life-=dt)>0)
  g.transfers=g.transfers.filter(t=>g.time<t.start+transferDuration(t.kind))
  updateMarket(g,dt)
  if(g.phase==='rescue'){g.rescueIn-=dt;if(g.rescueIn<=0){g.x=0;g.z=7;g.hp=100;g.invincible=2;g.phase='playing';g.shopLatch=false}return}
  mx=Number.isFinite(mx)?mx:0;mz=Number.isFinite(mz)?mz:0
  const length=Math.hypot(mx,mz),factor=length>1?1/length:1
  g.moving=length>.08
  if(g.moving){const oldZ=g.z;g.x=Math.max(-18,Math.min(18,g.x+mx*factor*speed(g.progress)*dt));g.z=Math.max(-23-g.progress.zone*22,Math.min(18,g.z+mz*factor*speed(g.progress)*dt));g.yaw=Math.atan2(mx,mz)
    for(let i=1;i<=g.progress.zone;i++){const wall=-2-i*22;if(Math.abs(g.x)>3.4&&Math.abs(g.z-wall)<1.2)g.z=oldZ>wall?wall+1.2:wall-1.2}
  }
  if(g.z>1)g.hp=Math.min(100,g.hp+18*dt)
  if(!nearShop(g))g.shopLatch=false
  g.sellIn-=dt
  if(distance(g,SELL)<3&&g.progress.bag>0&&g.sellIn<=0){g.progress.bag--;g.progress.marketStock++;g.sellIn=.085;g.revision++;
    g.transfers.push({id:g.nextId++,kind:'sale',x:g.x,z:g.z,start:g.time,slot:g.progress.bag,amount:1})}
  g.attackIn-=dt
  const range=2.9
  const target=g.bears.filter(b=>b.hp>0&&distance(g,b)<range).sort((a,b)=>distance(g,a)-distance(g,b))[0]
  g.target=target?.id??-1
  if(target&&g.attackIn<=0&&!g.pendingHit){g.attackIn=Math.max(.7,.78-g.progress.levels.weapon*.015);g.swing=attackDuration();g.attackSerial++;g.pendingHit={target:target.id,at:g.time+attackImpact()};g.yaw=Math.atan2(target.x-g.x,target.z-g.z)}
  if(g.pendingHit&&g.time>=g.pendingHit.at){const hit=g.bears.find(b=>b.id===g.pendingHit!.target&&b.hp>0);g.pendingHit=null
    if(hit&&distance(g,hit)<3.4){g.shotSerial++;g.yaw=Math.atan2(hit.x-g.x,hit.z-g.z);hit.hp-=damage(g.progress);hit.hit=.18
      g.effects.push({x:hit.x,z:hit.z,life:.25,kind:'snow'});if(hit.hp<=0)kill(g,hit)
    }
  }
  for(const b of g.bears){b.hit=Math.max(0,b.hit-dt);b.timer-=dt
    if(b.mode==='dead'){if(b.timer<=0&&distance(g,b)>6){b.x=b.homeX;b.z=b.homeZ;b.hp=b.maxHp;b.mode='idle';b.timer=1}continue}
    const d=distance(g,b),chase=g.z<0&&d<7+b.tier
    if(b.mode==='warn'){if(b.timer<=0){if(d<2.5&&g.invincible<=0&&g.z<0){g.hp-=10+b.tier*5+(b.elite?8:0);g.invincible=.7;g.hitSerial++}b.mode='idle';b.timer=1.2}continue}
    if(chase&&d<1.9&&b.timer<=0){b.mode='warn';b.timer=.7;b.yaw=Math.atan2(g.x-b.x,g.z-b.z);continue}
    let tx=b.homeX+Math.sin(g.time*.22+b.id)*1.8,tz=b.homeZ+Math.cos(g.time*.17+b.id)*1.5
    if(chase&&d>1.6){tx=g.x;tz=g.z}
    const dx=tx-b.x,dz=tz-b.z,l=Math.hypot(dx,dz)
    if(l>.3&&(!chase||d>1.6)){const v=(chase?1.6+b.tier*.24:.55)*dt;b.x+=dx/l*v;b.z=Math.min(-1.7,b.z+dz/l*v);b.yaw=Math.atan2(dx,dz);b.mode='walk'}else b.mode='idle'
  }
  if(g.hp<=0){g.hp=0;g.phase='rescue';g.rescueIn=1.8;g.moving=false;g.pendingHit=null;g.swing=0;g.transfers=[];const lost=Math.ceil(g.progress.bag*.25);g.progress.bag-=lost;g.revision++;tell(g,`캠프 구조 · 고기 −${lost}`);return}
  for(let i=0;i<g.drops.length;i++){const drop=g.drops[i];if(drop.readyAt>g.time||drop.count<=0)continue
    for(let j=i+1;j<g.drops.length;j++){const other=g.drops[j];if(other.readyAt<=g.time&&other.count>0&&distance(drop,other)<4){drop.count+=other.count;other.count=0}}
    if(distance(g,drop)<2.7&&g.progress.bag<capacity(g.progress)){const amount=Math.min(drop.count,capacity(g.progress)-g.progress.bag),first=g.progress.bag;g.progress.bag+=amount;drop.count-=amount;g.revision++
      for(let n=0;n<amount;n++)g.transfers.push({id:g.nextId++,kind:'pickup',x:drop.x,z:drop.z,start:g.time+n*.035,slot:first+n,amount:1})
    }
  }
  g.drops=g.drops.filter(d=>d.count>0)
  // No expiry: full backpacks can return for the remaining meat after selling.
}
