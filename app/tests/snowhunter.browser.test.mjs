import { test,before,after,beforeEach,afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
let server,browser,context,page,base
const errors=[],key='minigame-arcade:snowhunter:v1'
before(async()=>{server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'silent'});await server.listen();base=`http://127.0.0.1:${server.httpServer.address().port}`;browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader']})})
after(async()=>{await browser?.close();await server?.close()})
beforeEach(async()=>{errors.length=0;context=await browser.newContext({viewport:{width:1440,height:1080}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-12-04T04:00:00Z')});await page.clock.pauseAt(new Date('2026-12-04T04:00:01Z'));await page.addInitScript(()=>{window.requestAnimationFrame=cb=>window.setTimeout(()=>cb(performance.now()),1000/30);window.cancelAnimationFrame=id=>clearTimeout(id)})})
afterEach(async()=>{await context.close();assert.deepEqual(errors,[])})
const ready=()=>page.waitForFunction(()=>document.querySelector('.snow-viewport canvas')?.dataset.actors==='ready',null,{polling:100})
const goto=async()=>{await page.goto(`${base}/#/game/snowhunter`);await page.getByRole('dialog').waitFor();await ready();await page.clock.runFor(150)}
const stat=name=>page.locator('.snow-stage').getAttribute(`data-${name}`)
const shot=name=>page.screenshot({path:join(tmpdir(),`snowhunter-${name}.png`),fullPage:true})
const move=async(key,ms)=>{await page.keyboard.down(key);await page.clock.runFor(ms);await page.keyboard.up(key);await page.clock.runFor(120)}
const start=async()=>{await page.getByRole('button',{name:/^(사냥 시작|탐험 이어하기)$/}).click();await page.clock.runFor(150)}

test('held WASD survives clicks, dragging and pointer cancellation, and crossing the shop stays playable',async()=>{
  await goto();await start();const viewport=page.locator('.snow-viewport'),r=await viewport.boundingBox()
  await page.keyboard.down('d');await page.clock.runFor(500)
  await page.mouse.click(r.x+r.width*.45,r.y+r.height*.6);const clicked=Number(await stat('x'));await page.clock.runFor(400)
  assert.ok(Number(await stat('x'))>clicked+1.5,'click release must not clear the held keyboard key');assert.equal(await stat('phase'),'playing')
  await page.mouse.move(r.x+r.width*.5,r.y+r.height*.7);await page.mouse.down();await page.mouse.move(r.x+r.width*.5-80,r.y+r.height*.7)
  const dragged=Number(await stat('x')),z=Number(await stat('z'));await page.clock.runFor(350)
  assert.ok(Number(await stat('x'))>dragged+1.4,'keyboard must win over an opposite drag');assert.equal(Number(await stat('z')),z)
  await viewport.dispatchEvent('pointercancel',{pointerId:1});const cancelled=Number(await stat('x'));await page.clock.runFor(300)
  assert.ok(Number(await stat('x'))>cancelled+1);assert.equal(await stat('phase'),'playing')
  await page.keyboard.up('d');await page.mouse.up();await page.clock.runFor(200);const stopped=await stat('x');await page.clock.runFor(300);assert.equal(await stat('x'),stopped)
  await page.keyboard.down('w');await page.keyboard.down('a');await page.clock.runFor(300);await page.keyboard.up('a');await page.clock.runFor(150)
  const x=await stat('x'),before=Number(await stat('z'));await page.clock.runFor(300);assert.equal(await stat('x'),x);assert.ok(Number(await stat('z'))<before-1)
  await page.keyboard.up('w')
})

test('bear asset death blends from walking, stays grounded, settles and holds its final pose',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [T,{GLTFLoader},{createBear},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/src/pages/SnowHunterGame/bear.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const asset=await new GLTFLoader().loadAsync('/src/pages/SnowHunterGame/assets/polar-bear.glb'),actor=createBear(asset,2.5),b=engine.createState().bears[0]
    b.mode='walk';actor.update(b,.27)
    const meshes=[];actor.root.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)})
    const vertices=()=>meshes.flatMap(mesh=>{mesh.skeleton.update();return Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld))})
    const before=vertices();b.mode='dead';b.hp=0;b.timer=14;actor.update(b,0);const first=vertices()
    const entryJump=Math.max(...first.map((p,i)=>p.distanceTo(before[i]))),floors=[],heights=[];let previous=first,maxJump=0
    for(let i=1;i<=96;i++){b.timer=14-i/60;actor.update(b,1/60);const now=vertices();if(i>12)floors.push(Math.min(...now.map(p=>p.y)));heights.push(Math.max(...now.map(p=>p.y)));for(let j=0;j<now.length;j++)maxJump=Math.max(maxJump,now[j].distanceTo(previous[j]));previous=now}
    const resting=vertices().map(p=>p.toArray());actor.update(b,0);const paused=vertices().map(p=>p.toArray())
    b.timer=11.65;actor.update(b,.1);const fade=meshes[0].material.opacity;b.timer=11.2;actor.update(b,.1);const visible=actor.root.visible
    actor.dispose();return {entryJump,maxJump,floors,heights,resting,paused,fade,visible,clips:asset.animations.map(c=>c.name)}
  })
  assert.ok(result.clips.includes('Death'));assert.ok(result.entryJump<.001,'death starts from the currently displayed gait pose')
  assert.ok(result.maxJump<.5,`no large skin jump: ${result.maxJump}`)
  assert.ok(Math.min(...result.floors)>-.06,`no penetration: ${Math.min(...result.floors)}`);assert.ok(Math.max(...result.floors)<.08,'body remains on the snow')
  assert.ok(result.heights.at(-1)<result.heights[0]*.7,'bear must lie on its side');assert.deepEqual(result.resting,result.paused)
  assert.ok(result.fade>0&&result.fade<1);assert.equal(result.visible,false)
})

test('physical WASD works with Korean IME and still animates with reduced motion enabled',async()=>{
  await page.emulateMedia({reducedMotion:'reduce'});await goto();await start()
  const press=(code,key,type)=>page.evaluate(({code,key,type})=>window.dispatchEvent(new KeyboardEvent(type,{code,key,bubbles:true,isComposing:true})),{code,key,type})
  const origin={x:Number(await stat('x')),z:Number(await stat('z'))}
  for(const [code,key,axis,sign] of [['KeyW','ㅈ','z',-1],['KeyS','ㄴ','z',1],['KeyA','ㅁ','x',-1],['KeyD','ㅇ','x',1]]){
    const before=Number(await stat(axis));await press(code,key,'keydown');await page.clock.runFor(400)
    assert.ok((Number(await stat(axis))-before)*sign>1,'physical key must move even when event.key is Korean')
    assert.match(await page.locator('.snow-viewport canvas').getAttribute('data-hunter-clip'),/Walking|Running/)
    await press(code,key,'keyup');await page.clock.runFor(450);const stopped=await stat(axis);await page.clock.runFor(250);assert.equal(await stat(axis),stopped)
  }
  assert.ok(Math.abs(Number(await stat('x'))-origin.x)<.2);assert.ok(Math.abs(Number(await stat('z'))-origin.z)<.2)
  await page.keyboard.press('p');await page.getByRole('button',{name:'계속 사냥하기',exact:true}).click();await page.keyboard.down('w');await page.clock.runFor(350)
  assert.ok(Number(await stat('z'))<origin.z-1);await page.keyboard.up('w')
})

test('reduced motion keeps authored walking and attacks deforming the visible character mesh',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{createHunter},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/src/pages/SnowHunterGame/hunter.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const loader=new GLTFLoader(),[person,axe]=await Promise.all([loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter.glb'),loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter-axe.glb')])
    const actor=createHunter(person,axe),g=engine.createState();g.yaw=0;g.bears=[];g.phase='playing';actor.update(g,0,true)
    let left,right,hand;actor.root.traverse(o=>{if(o.name==='footl')left=o;if(o.name==='footr')right=o;if(o.name==='handslotr')hand=o})
    const local=o=>actor.root.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
    const meshes=[];actor.root.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)})
    const vertices=()=>meshes.flatMap(mesh=>{mesh.skeleton.update();return Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>actor.root.worldToLocal(mesh.getVertexPosition(i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld)))})
    const initial=vertices(),ids=initial.flatMap((p,i)=>p.y<1?[i]:[]),legs=[],hands=[];let deformation=0
    for(let i=0;i<100;i++){
      g.z+=2/60;g.moving=true;g.swing=i>=50?Math.max(0,engine.attackDuration()-(i-50)/60):0;if(i===50)g.attackSerial++
      actor.update(g,1/60,true);legs.push(local(left).z-local(right).z);hands.push(local(hand).toArray())
      const current=vertices();for(const id of ids)deformation=Math.max(deformation,initial[id].distanceTo(current[id]))
    }
    const paused=vertices().map(p=>p.toArray());actor.update(g,0,true);const pausedAgain=vertices().map(p=>p.toArray());actor.dispose()
    return {legs,hands,deformation,paused,pausedAgain,clips:person.animations.map(c=>c.name),vertices:ids.length}
  })
  assert.ok(result.clips.includes('Walking_A'));assert.ok(result.vertices>30)
  assert.ok(Math.max(...result.legs)-Math.min(...result.legs)>.5,'both feet must visibly alternate even in reduced-motion mode')
  assert.ok(result.deformation>.25,'the skinned mesh must move, not only detached bones')
  assert.notDeepEqual(result.hands[55],result.hands[70]);assert.deepEqual(result.paused,result.pausedAgain)
})

test('home card opens a real 3D outpost; responsive menu and HUD fit desktop and mobile',async()=>{
  await page.goto(base);await page.locator('a.game-card[href="#/game/snowhunter"]').click();await ready();await page.clock.runFor(150)
  assert.ok(await page.locator('.snow-viewport canvas').evaluate(c=>!!c.getContext('webgl2')));await shot('menu-desktop');await start();await shot('camp-desktop')
  for(const width of [390,320,768]){await page.setViewportSize({width,height:844});await page.clock.runFor(150);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await shot(`camp-${width}`)}
  await page.getByRole('button',{name:'일시 정지',exact:true}).click();await shot('pause-mobile');assert.ok(await page.getByRole('link',{name:'vinish.dev'}).isVisible())
})
test('real inputs complete a hunt, collect meat, sell it, buy equipment and persist the upgrade',async()=>{
  await goto();await start();await move('a',750);await move('w',2200);await page.clock.runFor(4500)
  assert.ok(Number(await stat('kills'))>=1);assert.ok(Number(await stat('bag'))>0);await shot('first-hunt')
  await page.getByRole('button',{name:'캠프로 귀환',exact:true}).click();await page.clock.runFor(200);await move('a',1000);await page.clock.runFor(7000)
  assert.ok(Number(await stat('market-cash'))>0);await shot('market-cash-ready');await move('d',450);await move('s',650);await page.clock.runFor(800)
  assert.equal(Number(await stat('bag')),0);assert.ok(Number(await stat('coins'))>=44);await shot('traded')
  await move('d',1800);assert.equal(await stat('phase'),'playing');await page.keyboard.press('e');assert.equal(await stat('phase'),'shop');await shot('shop-desktop')
  await page.getByRole('button',{name:'무기 강화 24 골드',exact:true}).click();assert.equal(Number(await stat('weapon')),1)
  await page.getByRole('button',{name:'상점 닫기'}).click();await page.clock.runFor(500);assert.equal(await stat('phase'),'playing')
  await page.reload();await ready();await page.clock.runFor(150);assert.equal(Number(await stat('weapon')),1);assert.ok(await page.getByRole('button',{name:'탐험 이어하기'}).isVisible())
})
test('pause, focus loss, pointer cancellation and audio work without stuck movement',async()=>{
  await goto();await start();await page.getByRole('button',{name:'소리 켜기',exact:true}).click();assert.equal(await page.getByRole('button',{name:'소리 끄기',exact:true}).getAttribute('aria-pressed'),'true')
  await move('w',600);await page.keyboard.press('p');const z=await stat('z');await page.clock.runFor(2000);assert.equal(await stat('z'),z);await page.keyboard.press('Escape');await page.clock.runFor(200);assert.equal(await stat('phase'),'playing')
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal(await stat('phase'),'paused');await page.getByRole('button',{name:'계속 사냥하기',exact:true}).click()
  const viewport=page.locator('.snow-viewport'),r=await viewport.boundingBox();await page.mouse.move(r.x+r.width*.5,r.y+r.height*.7);await page.mouse.down();await page.mouse.move(r.x+r.width*.5,r.y+r.height*.7-65);await page.clock.runFor(800)
  await viewport.dispatchEvent('pointercancel',{pointerId:1});await page.clock.runFor(150);const afterCancel=await stat('z');await page.clock.runFor(800);assert.equal(await stat('z'),afterCancel);await page.mouse.up()
})
test('advanced saved progression unlocks all regions and keeps the shop usable on a narrow screen',async()=>{
  await page.addInitScript(({key})=>localStorage.setItem(key,JSON.stringify({version:1,coins:8000,bag:20,levels:{weapon:5,pack:3,boots:2,trade:2},zone:0,kills:40,sold:90,earned:6000,quest:6,sound:false})),{key})
  await goto();await start();await move('d',650);await page.getByRole('button',{name:'장비 강화 E',exact:true}).click();assert.equal(await stat('phase'),'shop')
  for(let n=1;n<4;n++){await page.getByRole('button',{name:/G · 사냥터 개척/}).click();assert.equal(Number(await stat('zone')),n)}
  await page.setViewportSize({width:320,height:844});await page.clock.runFor(150);await shot('shop-mobile');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  await page.getByRole('button',{name:'상점 닫기'}).click();await move('a',650);await move('w',5500);await shot('glacier-axe');assert.ok(Number(await stat('z'))<-24);assert.equal(await stat('weapon-kind'),'axe')
})
test('asset failure is recoverable and unavailable storage does not stop a hunt',async()=>{
  await page.route('**/*.glb',route=>route.abort());await page.goto(`${base}/#/game/snowhunter`);await page.getByRole('button',{name:'다시 시도'}).waitFor();assert.equal(await page.getByRole('button',{name:'사냥 시작',exact:true}).isDisabled(),true)
  await page.unroute('**/*.glb');await page.getByRole('button',{name:'다시 시도'}).click();await ready();await page.clock.runFor(150);await start()
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('storage disabled')};Storage.prototype.getItem=()=>{throw new Error('storage disabled')}});await move('a',750);await move('w',2200);await page.clock.runFor(4500);assert.ok(Number(await stat('kills'))>=1)
})

test('animation frames show authored attacks, a falling bear, arcing meat, cash flights and a moving spendable stack',async()=>{
  await page.goto(base)
  await page.evaluate(async()=>{
    const [{createScene},engine]=await Promise.all([import('/src/pages/SnowHunterGame/scene.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    document.getElementById('root').hidden=true
    const host=document.createElement('div');host.style.cssText='width:1280px;height:800px;position:relative;margin:auto';document.body.appendChild(host)
    const view=createScene(host);await view.ready;const g=engine.createState(engine.freshProgress(),'playing');g.x=-6;g.z=-5;g.bears=g.bears.slice(0,1);g.bears[0].hp=1
    window.animationFixture={view,g,engine,advance(seconds,x=0,z=0){let frame=0;for(let t=0;t<seconds;t+=engine.STEP){engine.step(g,engine.STEP,x,z);if(frame++%3===0)view.render(g)}view.render(g)}}
    view.render(g)
  })
  const canvas=page.locator('canvas'),read=key=>canvas.getAttribute(`data-${key}`)
  await page.evaluate(()=>animationFixture.advance(.05));assert.equal(await read('hunter-clip'),'1H_Melee_Attack_Chop')
  await page.evaluate(()=>animationFixture.advance(.13));await shot('animation-axe-windup')
  await page.evaluate(()=>animationFixture.advance(.4));assert.equal(await read('dying-bears'),'1');await shot('animation-bear-fall')
  await page.evaluate(()=>animationFixture.advance(.3));await shot('animation-bear-shoulder')
  await page.evaluate(()=>animationFixture.advance(.5));assert.ok(Number(await read('flying-meat'))>0);await shot('animation-meat-flight')
  await page.evaluate(()=>animationFixture.advance(.55));await shot('animation-bear-resting')
  await page.evaluate(()=>animationFixture.advance(1.25));assert.equal(await read('flying-meat'),'0');assert.equal(await read('cargo'),'8');assert.equal(await read('dying-bears'),'0')
  await page.evaluate(()=>{const f=animationFixture;Object.assign(f.g,f.engine.SELL);f.advance(1.1)})
  assert.ok(Number(await read('flying-cash'))>0);assert.ok(Number(await read('flying-meat'))>0);await shot('animation-sale')
  await page.evaluate(()=>animationFixture.advance(1));assert.ok(Number(await read('leaving-customers'))>0);await shot('market-customer-parcel')
  await page.evaluate(()=>animationFixture.advance(6));assert.equal(await read('cargo'),'0');assert.equal(await read('cash-bundles'),'3');assert.equal(await read('till-bundles'),'8');assert.equal(await read('market-stock'),'0');await shot('market-payment-stack')
  await page.evaluate(()=>{const f=animationFixture;Object.assign(f.g,f.engine.CASH_DESK);f.advance(1)})
  assert.equal(await read('cash-bundles'),'11');assert.equal(await read('till-bundles'),'0');assert.equal(await read('flying-cash'),'0')
  const before=Number(await read('cash-x'));await page.evaluate(()=>animationFixture.advance(.8,1,0));assert.ok(Number(await read('cash-x'))>before+1);await shot('animation-cash-carried')
  await page.evaluate(()=>{const f=animationFixture;Object.assign(f.g,f.engine.SHOP);f.g.phase='shop';f.engine.buyUpgrade(f.g,'weapon');f.view.render(f.g)})
  assert.equal(await read('cash-bundles'),'5')
  await page.evaluate(()=>{const f=animationFixture;f.g=f.engine.createState(f.engine.restoreProgress(JSON.stringify(f.g.progress)));f.view.render(f.g)})
  assert.equal(await read('cash-bundles'),'5');await page.evaluate(()=>animationFixture.view.dispose())
})

test('the imported skeleton moves its limbs and higher upgrades retain the authored axe swing',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{createHunter},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/src/pages/SnowHunterGame/hunter.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const loader=new GLTFLoader(),[person,axe]=await Promise.all([loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter.glb'),loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter-axe.glb')])
    const actor=createHunter(person,axe),g=engine.createState(engine.freshProgress(),'playing');g.yaw=0
    const hand=()=>{let hand;actor.root.traverse(o=>{if(o.name.replace(/[_.]/g,'')==='handslotr')hand=o});return hand.getWorldPosition(new THREE.Vector3()).toArray()}
    actor.update(g,0,false);g.moving=true;g.z+=.53;actor.update(g,.1,false);const first=hand();g.z+=1.59;actor.update(g,.3,false);const second=hand()
    g.moving=false;g.progress.levels.weapon=3;g.target=1;g.bears=[{...g.bears[0],id:1,x:g.x,z:g.z+5}];actor.update(g,.2,false);actor.update(g,.3,false)
    const rifle=!!actor.root.getObjectByName('hunter-rifle');g.progress.levels.weapon=8;g.attackSerial++;g.swing=.5;const clip=actor.update(g,.2,true),swing=hand();g.swing=.25;actor.update(g,.25,true);const still=hand();actor.update(g,0,true);const stillAgain=hand();actor.dispose();return {first,second,rifle,clip,swing,still,stillAgain}
  })
  assert.notDeepEqual(result.first,result.second);assert.equal(result.rifle,false);assert.equal(result.clip,'1H_Melee_Attack_Chop');assert.notDeepEqual(result.swing,result.still);assert.deepEqual(result.still,result.stillAgain)
})

test('locomotion continues under attacks, conserves pose weights and turns without a snap',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{clone},{createHunter},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/node_modules/three/examples/jsm/utils/SkeletonUtils.js'),import('/src/pages/SnowHunterGame/hunter.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const loader=new GLTFLoader(),[person,axe]=await Promise.all([loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter.glb'),loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter-axe.glb')])
    const make=()=>createHunter({...person,scene:clone(person.scene)},{...axe,scene:clone(axe.scene)}),a=make(),b=make(),g=engine.createState(),control=engine.createState();g.yaw=control.yaw=0;g.bears=[];control.bears=[];g.phase=control.phase='playing';a.update(g,0,false);b.update(control,0,false)
    const pose=(actor,name)=>{let bone;actor.root.traverse(o=>{if(o.name.replace(/[_.]/g,'')===name)bone=o});return bone.getWorldPosition(new THREE.Vector3()).sub(actor.root.position)}
    const tick=()=>{g.z+=5.3/60;control.z=g.z;g.moving=control.moving=true;a.update(g,1/60,false);b.update(control,1/60,false)}
    for(let i=0;i<60;i++)tick()
    const feet=[],hands=[],weights=[],phases=[];g.attackSerial++;g.swing=engine.attackDuration()
    for(let i=0;i<41;i++){g.swing=Math.max(0,engine.attackDuration()-i/60);tick();feet.push(pose(a,'footl').distanceTo(pose(b,'footl')));hands.push(pose(a,'handslotr').distanceTo(pose(b,'handslotr')));weights.push([a.diagnostics.lowerWeight,a.diagnostics.upperWeight]);phases.push(a.diagnostics.gaitPhase)}
    g.swing=0;let maxTurn=0,previous=a.root.rotation.y
    for(let i=0;i<45;i++){g.z-=5.3/60;a.update(g,1/60,false);const difference=Math.atan2(Math.sin(a.root.rotation.y-previous),Math.cos(a.root.rotation.y-previous));maxTurn=Math.max(maxTurn,Math.abs(difference));previous=a.root.rotation.y}
    const paused=pose(a,'handslotr').toArray(),phase=a.diagnostics.gaitPhase;a.update(g,0,false);const pausedAgain=pose(a,'handslotr').toArray(),phaseAgain=a.diagnostics.gaitPhase
    g.moving=false;for(let i=0;i<60;i++)a.update(g,1/60,false);const stopped=a.diagnostics.moveWeight
    a.dispose();b.dispose();return {feet,hands,weights,phases,maxTurn,paused,pausedAgain,phase,phaseAgain,stopped}
  })
  assert.ok(Math.max(...result.feet)<.003,'attacks must not interrupt moving legs');assert.ok(Math.max(...result.hands)>.2,'attack must still move upper body')
  for(const [lower,upper] of result.weights){assert.ok(Math.abs(lower-1)<1e-6);assert.ok(Math.abs(upper-1)<1e-6)}
  for(let i=1;i<result.phases.length;i++)assert.ok((result.phases[i]-result.phases[i-1]+1)%1<.04,'continuous gait phase')
  assert.ok(result.maxTurn<=9/60+.0001);assert.deepEqual(result.paused,result.pausedAgain);assert.equal(result.phase,result.phaseAgain);assert.ok(result.stopped<.001)
})

test('forward and backward locomotion share the planted foot through direction blends',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{clone},{createHunter},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/node_modules/three/examples/jsm/utils/SkeletonUtils.js'),import('/src/pages/SnowHunterGame/hunter.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const loader=new GLTFLoader(),[person,axe]=await Promise.all([loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter.glb'),loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter-axe.glb')])
    const tracks=[]
    for(const velocity of [1.5,5.3]){
      const rows=[]
      for(const direction of [1,-1]){
        const actor=createHunter({...person,scene:clone(person.scene)},{...axe,scene:clone(axe.scene)}),g=engine.createState();g.yaw=0;g.phase='playing';g.target=g.bears[0].id
        let left,right;actor.root.traverse(o=>{if(o.name==='footl')left=o;if(o.name==='footr')right=o});actor.update(g,0,false);const heights=[]
        for(let i=0;i<360;i++){g.z+=direction*velocity/120;g.bears[0].x=g.x;g.bears[0].z=g.z+2;actor.update(g,1/120,false);if(i>120)heights.push(left.getWorldPosition(new THREE.Vector3()).y-right.getWorldPosition(new THREE.Vector3()).y)}
        rows.push(heights);actor.dispose()
      }
      tracks.push(rows)
    }
    return tracks
  })
  for(const [forward,back] of result){
    const avg=a=>a.reduce((s,n)=>s+n,0)/a.length,mf=avg(forward),mb=avg(back)
    const f=forward.map(n=>n-mf),b=back.map(n=>n-mb),dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0)
    const correlation=dot(f,b)/Math.sqrt(dot(f,f)*dot(b,b))
    assert.ok(correlation>.8,`opposite direction clips must plant the same foot, correlation ${correlation}`)
  }
})

test('actual rig keeps moving between physics ticks and finishes a swing toward its original target',async()=>{
  await page.goto(base)
  const result=await page.evaluate(async()=>{
    const [THREE,{GLTFLoader},{createHunter},{createPresentation},engine]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js'),import('/src/pages/SnowHunterGame/hunter.ts'),import('/src/pages/SnowHunterGame/presentation.ts'),import('/src/pages/SnowHunterGame/engine.ts')])
    const loader=new GLTFLoader(),[person,axe]=await Promise.all([loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter.glb'),loader.loadAsync('/src/pages/SnowHunterGame/assets/hunter-axe.glb')])
    const actor=createHunter(person,axe),g=engine.createState(),view=createPresentation();g.phase='playing';g.bears=[];g.yaw=0
    actor.update(view.sample(g,0),0,false);let acc=0,lastTime=0,lastZ=g.z,lastHand,stalls=0,poseStalls=0,maxGap=0
    let hand;actor.root.traverse(o=>{if(o.name==='handslotr')hand=o})
    for(let i=0;i<432;i++){
      acc+=1/144
      while(acc>=engine.STEP){view.beforeStep(g);g.time+=engine.STEP;g.z+=5.3*engine.STEP;g.moving=true;g.swing=Math.max(0,g.swing-engine.STEP);if(g.time>.6&&g.attackSerial===0){g.attackSerial++;g.swing=engine.attackDuration()}acc-=engine.STEP}
      const shown=view.sample(g,acc/engine.STEP);actor.update(shown,shown.time-lastTime,false);lastTime=shown.time
      const position=hand.getWorldPosition(new THREE.Vector3()).sub(actor.root.position)
      if(i>20){if(Math.abs(actor.root.position.z-lastZ)<1e-8)stalls++;if(lastHand.distanceTo(position)<1e-8)poseStalls++;maxGap=Math.max(maxGap,actor.root.position.z-lastZ)}
      lastZ=actor.root.position.z;lastHand=position
    }
    const target={...engine.createState().bears[0],id:10,x:g.x,z:g.z+2},other={...target,id:11,z:g.z-2};g.bears=[target,other];g.target=10;g.attackSerial++;g.swing=.68;actor.update(g,1/60,false)
    const first=actor.root.rotation.y;g.target=11;g.bears[0].hp=0;for(let i=0;i<20;i++){g.swing-=1/60;actor.update(g,1/60,false)}
    const turn=Math.abs(actor.root.rotation.y-first);actor.dispose();return {stalls,poseStalls,maxGap,turn}
  })
  assert.equal(result.stalls,0);assert.equal(result.poseStalls,0);assert.ok(result.maxGap<.037);assert.ok(result.turn<.001,'a kill must not redirect the unfinished swing')
})
