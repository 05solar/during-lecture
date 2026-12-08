import test from 'node:test'
import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
const source=buildSync({entryPoints:['src/pages/SnowHunterGame/engine.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text
const {createState,freshProgress,restoreProgress,STEP,step,capacity,buyUpgrade,upgradeCost,unlockZone,recall,SELL,SHOP,ZONES,UPGRADES,openShop,transferDuration,CASH_DESK,weaponName}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const run=(g,seconds,x=0,z=0)=>{for(let t=0;t<seconds;t+=STEP)step(g,STEP,x,z)}
const live=()=>createState(freshProgress(),'playing')

const inputSource=buildSync({entryPoints:['src/pages/SnowHunterGame/input.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text
const {movementKey,movementVector}=await import(`data:text/javascript;base64,${Buffer.from(inputSource).toString('base64')}`)
test('movement recognizes physical keys, Korean fallback and legacy events without remapping unrelated physical keys',()=>{
  for(const [code,key,keyCode,expected] of [['KeyW','Process',229,'w'],['','ㅁ',229,'a'],['Unidentified','ㅇ',229,'d'],['','Process',83,'s'],['KeyQ','a',65,null],['ArrowUp','ArrowUp',38,'arrowup']])assert.equal(movementKey({code,key,keyCode}),expected)
})
test('keyboard directions override a pointer; opposite keys and independent arrow keys release correctly',()=>{
  assert.deepEqual(movementVector(new Set(['d']),-1,-1),{x:1,z:0})
  assert.deepEqual(movementVector(new Set(['w','s']),1,1),{x:0,z:0})
  const held=new Set(['w','arrowup']);held.delete('w');assert.deepEqual(movementVector(held,1,1),{x:0,z:-1})
  held.clear();assert.deepEqual(movementVector(held,.3,.7),{x:.3,z:.7})
})

const presentationSource=buildSync({entryPoints:['src/pages/SnowHunterGame/presentation.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text
const {createPresentation}=await import(`data:text/javascript;base64,${Buffer.from(presentationSource).toString('base64')}`)
test('presentation advances on every display frame at 60/90/120/144 Hz and irregular cadence',()=>{
  for(const intervals of [[1/60],[1/90],[1/120],[1/144],[.007,.019,.011,.024,.008]]){
    const g=live(),view=createPresentation();g.bears=[];let acc=0,elapsed=0,previous
    view.sample(g,0)
    for(let i=0;i<120;i++){
      const dt=intervals[i%intervals.length];acc+=dt;elapsed+=dt
      while(acc>=STEP){view.beforeStep(g);step(g,STEP,0,-1);acc-=STEP}
      const shown=view.sample(g,acc/STEP),z=shown.z
      if(previous!==undefined&&i>3)assert.ok(Math.abs((previous-z)-5.3*dt)<1e-9,'display must never hold then jump at a physics boundary')
      if(i>3)assert.ok(Math.abs(shown.time-(elapsed-STEP))<1e-9)
      previous=z
    }
  }
})
test('presentation preserves visible pause pose, interpolates attacks and snaps teleports without changing gameplay',()=>{
  const g=live(),view=createPresentation();view.sample(g,0);g.bears=[];g.swing=.5;g.attackSerial=1
  view.beforeStep(g);step(g,STEP,0,-1)
  const shown=view.sample(g,.25),before={x:shown.x,z:shown.z,time:shown.time,swing:shown.swing},actual={z:g.z,time:g.time,swing:g.swing}
  assert.ok(shown.z>g.z);assert.ok(shown.swing>g.swing)
  g.phase='paused';view.beforeStep(g);step(g,STEP,1,0);const paused=view.sample(g,.9)
  for(const key of Object.keys(before))assert.equal(paused[key],before[key])
  assert.deepEqual({z:g.z,time:g.time,swing:g.swing},actual)
  g.phase='playing';view.beforeStep(g);g.x=12;g.z=-20;g.time+=STEP
  assert.equal(view.sample(g,.3).x,12);assert.equal(view.sample(g,.3).z,-20)
  const replacement=createState();assert.notEqual(view.sample(replacement,0),shown)
})

test('first hunt yields meat and quest gold; trading earns coins and permits a real upgrade',()=>{
  const g=live();g.x=-4;g.z=-5;run(g,5)
  assert.ok(g.progress.kills>=1);assert.ok(g.progress.bag>0);assert.equal(g.progress.quest,1)
  assert.ok(g.hp>0);const meat=g.progress.bag,coins=g.progress.coins
  assert.equal(recall(g),true);assert.equal(recall(g),false);Object.assign(g,SELL);run(g,8);assert.ok(g.progress.marketCash>0);Object.assign(g,CASH_DESK);run(g,1)
  assert.equal(g.progress.bag,0);assert.equal(g.progress.sold,meat);assert.equal(g.progress.coins,coins+meat*4)
  Object.assign(g,SHOP);run(g,STEP);assert.equal(openShop(g),true);assert.equal(g.phase,'shop')
  assert.equal(buyUpgrade(g,'weapon'),true);assert.equal(g.progress.levels.weapon,1);assert.equal(g.progress.coins,coins+meat*4-24)
})
test('full bags retain uncollected meat, nearby drops merge, and selling frees capacity',()=>{
  const g=live();g.progress.levels.weapon=8;g.progress.bag=capacity(g.progress);g.x=-4;g.z=-5;run(g,3)
  assert.equal(g.progress.bag,capacity(g.progress));assert.ok(g.drops.length>0)
  const pile=g.drops[0],b=g.bears.find(b=>b.mode==='dead');b.mode='idle';b.hp=1;b.x=pile.x;b.z=pile.z;g.attackIn=0;run(g,1.6)
  assert.equal(g.drops.length,1);assert.ok(pile.count>=16)
  g.progress.bag=0;g.x=pile.x;g.z=pile.z;step(g,STEP);assert.equal(g.progress.bag,capacity(g.progress));assert.ok(g.drops[0].count>0)
})
test('shop purchases are atomic, require proximity and cannot exceed equipment levels',()=>{
  const g=live();g.progress.coins=1e7
  assert.equal(buyUpgrade(g,'weapon'),false);g.phase='shop';assert.equal(buyUpgrade(g,'weapon'),false)
  Object.assign(g,SHOP)
  for(const u of UPGRADES){for(let n=0;n<u.max;n++)assert.equal(buyUpgrade(g,u.id),true);const coins=g.progress.coins;assert.equal(buyUpgrade(g,u.id),false);assert.equal(g.progress.coins,coins)}
  g.progress.levels.weapon=0;g.progress.coins=23;assert.equal(buyUpgrade(g,'weapon'),false);assert.equal(g.progress.coins,23);assert.equal(upgradeCost(g.progress,'weapon'),24)
})
test('four regions unlock sequentially with both gold and weapon requirements',()=>{
  const g=live();Object.assign(g,SHOP);openShop(g);g.progress.coins=10000
  assert.equal(unlockZone(g),false)
  for(let n=1;n<4;n++){g.progress.levels.weapon=ZONES[n].weapon;assert.equal(unlockZone(g),true);assert.equal(g.progress.zone,n);assert.equal(g.bears.length,(n+1)*4)}
  assert.equal(unlockZone(g),false);assert.equal(g.bears.filter(b=>b.elite).length,1)
})
test('closed regions block travel and open passages respect the ice walls',()=>{
  const g=live();g.x=0;g.z=-22;g.bears=[];run(g,2,0,-1);assert.equal(g.z,-23)
  g.progress.zone=1;run(g,1,0,-1);assert.ok(g.z<-24)
  g.x=10;g.z=-22;run(g,1,0,-1);assert.ok(g.z>=-22.8)
  const a=live(),b=live();a.bears=[];b.bears=[];run(a,1,1,-1);run(b,1,0,-1)
  assert.ok(Math.abs(Math.hypot(a.x,a.z-7)-Math.abs(b.z-7))<1e-6)
})
test('walking through the shop never interrupts movement; explicit shopping and pause freeze simulation',()=>{
  const g=live();run(g,2,1,0);assert.equal(g.phase,'playing');assert.ok(g.x>10)
  Object.assign(g,SHOP);assert.equal(openShop(g),true);const saved=structuredClone(g);run(g,5,1,1);assert.deepEqual(g,saved)
  g.phase='playing';step(g,STEP);assert.equal(g.phase,'playing');g.x=0;step(g,STEP);Object.assign(g,SHOP);step(g,STEP);assert.equal(g.phase,'playing');assert.equal(openShop(g),true)
  g.phase='paused';const time=g.time;run(g,4);assert.equal(g.time,time)
})
test('failed hunts rescue the player, lose only a quarter of carried meat, and camp heals safely',()=>{
  const g=live();g.x=-4;g.z=-5;g.progress.bag=12;g.hp=1;g.attackIn=100
  const b=g.bears[0];b.x=g.x;b.z=g.z;b.mode='warn';b.timer=0;step(g,STEP)
  assert.equal(g.phase,'rescue');assert.equal(g.progress.bag,9);run(g,2);assert.equal(g.phase,'playing');assert.equal(g.hp,100);assert.equal(g.z,7)
  g.hp=70;run(g,2);assert.equal(g.hp,100)
})
test('every upgrade retains melee axe range and bears respawn only after the hunter leaves',()=>{
  for(const level of [0,3,8]){const g=live();g.progress.levels.weapon=level;g.bears=g.bears.slice(0,1);g.x=-4;g.z=-1;g.bears[0].x=-4;g.bears[0].z=-6;run(g,.5);assert.equal(g.pendingHit,null);assert.equal(g.shotSerial,0);assert.ok(!('traces' in g));assert.ok(weaponName(g.progress).length>0)}
  const g=live();g.progress.levels.weapon=8;g.x=-4;g.z=-5;run(g,2);const b=g.bears.find(b=>b.mode==='dead');assert.ok(b);g.x=b.x;g.z=b.z;run(g,16);assert.equal(b.mode,'dead');recall(g);run(g,1);assert.notEqual(b.mode,'dead');assert.equal(b.hp,b.maxHp)
})

test('saves roundtrip and reject corrupt, non-integer and out-of-range fields',()=>{
  const p=freshProgress();p.coins=400;p.zone=2;p.levels.weapon=4;p.bag=10;p.sound=true
  assert.deepEqual(restoreProgress(JSON.stringify(p)),p)
  assert.deepEqual(restoreProgress('{oops'),freshProgress());assert.deepEqual(restoreProgress(null),freshProgress())
  const restored=restoreProgress(JSON.stringify({...p,coins:-5,zone:99,bag:99,levels:{weapon:Infinity,boots:4.2,trade:100,pack:-1},quest:900}))
  assert.equal(restored.coins,0);assert.equal(restored.zone,0);assert.equal(restored.bag,0);assert.deepEqual(restored.levels,freshProgress().levels)
})

test('a fresh expedition can fund all four regions and complete all ten objectives through play',()=>{
  const g=live();let mode='hunt'
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
  function walk(target){
    let tx=target.x,tz=target.z
    for(let i=1;i<=g.progress.zone;i++){const wall=-2-i*22;if((g.z-wall)*(tz-wall)<0&&Math.abs(g.x)>2.7){tx=0;tz=g.z;break}}
    const dx=tx-g.x,dz=tz-g.z,d=Math.hypot(dx,dz);step(g,STEP,d>.3?dx/d:0,d>.3?dz/d:0)
  }
  for(let n=0;n<60*3600&&g.progress.quest<10;n++){
    const p=g.progress
    if(g.phase==='rescue'){step(g,STEP);mode='sell';continue}
    if(g.phase==='shop'){
      while(p.levels.weapon<[2,3,5,7][p.zone]&&buyUpgrade(g,'weapon')){}
      if(!unlockZone(g))for(const id of ['pack','trade','boots'])if(p.levels[id]<(id==='boots'?2:3)&&p.coins>=upgradeCost(p,id)*2)buyUpgrade(g,id)
      g.phase='playing';mode='hunt'
    }
    if(mode==='hunt'&&(p.bag>=capacity(p)||g.hp<30)){if(recall(g))mode='sell';else walk({x:0,z:7});continue}
    if(mode==='sell'){walk(SELL);if(distance(g,SELL)<2.8&&p.bag===0)mode='collect';continue}
    if(mode==='collect'){walk(CASH_DESK);if(distance(g,CASH_DESK)<1.2&&p.marketStock===0&&p.marketCash===0)mode='shop';continue}
    if(mode==='shop'){walk(SHOP);if(distance(g,SHOP)<2.8)openShop(g);continue}
    const drop=g.drops.filter(d=>d.count>0).sort((a,b)=>distance(g,a)-distance(g,b))[0]
    const bear=g.bears.filter(b=>b.hp>0).sort((a,b)=>distance(g,a)-distance(g,b))[0]
    if(drop)walk(drop);else if(bear)walk(bear);else {recall(g);mode='sell';step(g,STEP)}
  }
  assert.equal(g.progress.quest,10,JSON.stringify(g.progress));assert.equal(g.progress.zone,3);assert.ok(g.progress.kills>=100);assert.ok(g.progress.sold>=80);assert.ok(g.progress.coins>=0)
})

test('melee damage waits for impact; death precedes collectible meat and pickup transfers reserve exactly once',()=>{
  const g=live();g.x=-4;g.z=-5;g.bears=g.bears.slice(0,1);const b=g.bears[0];b.hp=1
  step(g,STEP);assert.equal(b.hp,1);assert.ok(g.pendingHit);assert.equal(g.attackSerial,1)
  run(g,.3);assert.equal(b.hp,1);run(g,.15);assert.equal(b.mode,'dead');assert.equal(g.progress.bag,0);assert.ok(g.drops[0].readyAt>g.time)
  run(g,.95);assert.equal(g.progress.bag,8);assert.equal(g.transfers.filter(t=>t.kind==='pickup').length,8)
  assert.equal(new Set(g.transfers.map(t=>t.id)).size,8);assert.deepEqual(g.transfers.map(t=>t.slot),[0,1,2,3,4,5,6,7])
  const events=structuredClone(g.transfers),time=g.time;g.phase='paused';run(g,5);assert.deepEqual(g.transfers,events);assert.equal(g.time,time)
  g.phase='playing';run(g,2);assert.equal(g.progress.bag,8);assert.equal(g.transfers.length,0)
})
test('customers buy delivered meat, leave with parcels and pay a persistent pile before collection',()=>{
  const g=live();g.progress.bag=6;g.progress.quest=10;g.bears=[];Object.assign(g,SELL);step(g,STEP)
  assert.equal(g.progress.marketStock,1);assert.equal(g.progress.coins,0);assert.equal(g.progress.sold,0);run(g,.2);assert.equal(g.progress.sold,0)
  run(g,8);assert.equal(g.progress.bag,0);assert.equal(g.progress.marketStock,0);assert.equal(g.progress.sold,6);assert.equal(g.progress.marketCash,24);assert.equal(g.progress.coins,0)
  assert.equal(g.customers.filter(c=>c.mode!=='leaving').length,4);assert.ok(g.nextCustomerId>4)
  const restored=createState(restoreProgress(JSON.stringify(g.progress)),'playing');Object.assign(restored,CASH_DESK);step(restored,STEP)
  assert.equal(restored.progress.coins,24);assert.equal(restored.progress.marketCash,0);run(restored,2);assert.equal(restored.progress.coins,24);assert.equal(restored.progress.sold,6)
})
test('market stock and reserved payments survive reload; empty stock cannot pay twice and pause freezes the queue',()=>{
  const g=live();g.progress.marketStock=12;g.progress.quest=10;g.bears=[];step(g,STEP)
  assert.equal(g.progress.marketStock,9);assert.equal(g.progress.sold,3);assert.equal(g.progress.marketCash,12);assert.equal(g.progress.coins,0)
  assert.ok(g.transfers.some(t=>t.kind==='order'));assert.ok(g.transfers.some(t=>t.kind==='payment'))
  g.phase='paused';const snapshot=structuredClone(g);run(g,5);assert.deepEqual(g,snapshot)
  const restored=createState(restoreProgress(JSON.stringify(g.progress)),'playing');restored.bears=[];run(restored,15)
  assert.equal(restored.progress.sold,12);assert.equal(restored.progress.marketCash,48);assert.equal(restored.progress.marketStock,0);run(restored,30);assert.equal(restored.progress.marketCash,48);assert.ok(restored.customers.length<=8)
  Object.assign(restored,CASH_DESK);run(restored,1);assert.equal(restored.progress.coins,48);assert.equal(restored.progress.marketCash,0)
})
