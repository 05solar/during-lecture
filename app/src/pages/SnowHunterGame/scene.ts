// Snowbound outpost, licensed animated hunter and bears, and visible cargo transfers.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import bearUrl from './assets/polar-bear.glb?url'
import hunterUrl from './assets/hunter.glb?url'
import axeUrl from './assets/hunter-axe.glb?url'
import { SELL, SHOP, ZONES, capacity, distance, type State, type Bear } from './engine'
import { arc, cashCount, cashSlot, deathPose, flightProgress, meatSlot, smooth } from './animation'
import { createHunter } from './hunter'

export function createScene(host:HTMLElement) {
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1
  renderer.domElement.setAttribute('aria-label','설원 사냥꾼 3D 화면');host.appendChild(renderer.domElement)
  const scene=new THREE.Scene();scene.background=new THREE.Color('#c7dce5');scene.fog=new THREE.Fog('#c7dce5',48,110)
  const camera=new THREE.OrthographicCamera(-20,20,16,-16,.1,160)
  const light=new THREE.DirectionalLight('#fff2d9',3);light.castShadow=true;light.shadow.mapSize.set(1024,1024)
  Object.assign(light.shadow.camera,{left:-28,right:28,top:30,bottom:-30,near:1,far:95});light.shadow.bias=-.001;light.shadow.normalBias=.06
  scene.add(light,light.target,new THREE.HemisphereLight('#e3f6ff','#7b929f',1.8))
  const geometry:THREE.BufferGeometry[]=[],materials:THREE.Material[]=[],textures:THREE.Texture[]=[]
  const box=new THREE.BoxGeometry(1,1,1),round=new RoundedBoxGeometry(1,1,1,2,.12),sphere=new THREE.SphereGeometry(1,12,9),cylinder=new THREE.CylinderGeometry(1,1,1,12),cone=new THREE.ConeGeometry(1,1,7),rock=new THREE.DodecahedronGeometry(1),ring=new THREE.TorusGeometry(1,.055,5,40)
  geometry.push(box,round,sphere,cylinder,cone,rock,ring)
  const mat=(color:string,metalness=0)=>{const m=new THREE.MeshStandardMaterial({color,roughness:.78,metalness});materials.push(m);return m}
  const p={snow:mat('#edf1e7'),ground:mat('#dce6e5'),ice:mat('#a1cedc'),wood:mat('#8d6954'),woodDark:mat('#604b41'),red:mat('#bb6251'),navy:mat('#385e71'),dark:mat('#243b4b'),skin:mat('#e8b68c'),fur:mat('#eee7d4'),gold:mat('#e9b85c',.25),metal:mat('#99adb4',.5),meat:mat('#b66164'),fat:mat('#ead6c5'),green:mat('#39756e')}
  const mesh=(parent:THREE.Object3D,geo:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
  function label(text:string,width=3.6){const c=document.createElement('canvas');c.width=512;c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle='#f5f4e9';ctx.beginPath();ctx.roundRect(5,5,502,118,18);ctx.fill();ctx.fillStyle='#29485c';ctx.font='700 52px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,67);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;textures.push(t);const m=new THREE.SpriteMaterial({map:t,depthWrite:false,toneMapped:false});materials.push(m);const sprite=new THREE.Sprite(m);sprite.scale.set(width,width/4,1);scene.add(sprite);return sprite}
  mesh(scene,box,p.ground,0,-.4,-35,65,.7,160)
  for(let i=0;i<4;i++){const m=mat(ZONES[i].color);mesh(scene,round,m,0,-.03,-12-i*22,38,.15,21.8)}
  mesh(scene,cylinder,mat('#e3e3d8'),0,-.02,9,15,.14,12)
  mesh(scene,cylinder,p.ice,-13,.03,-12,3.6,.05,5.5)
  mesh(scene,cylinder,p.ice,14,.03,-56,2.7,.05,5)
  // Low snowdrifts and exposed grass break up the snow without obscuring hunting space.
  const drifts=new THREE.InstancedMesh(sphere,p.snow,40),grass=new THREE.InstancedMesh(cone,p.wood,96),detail=new THREE.Object3D()
  scene.add(drifts,grass);drifts.receiveShadow=true;grass.castShadow=true
  for(let i=0;i<40;i++){detail.position.set((i%2?1:-1)*(15.5+i%3*.6),.06,-3-i*2.2);detail.scale.set(1.2+i%3*.3,.2,1.9);detail.rotation.set(0,i*.8,0);detail.updateMatrix();drifts.setMatrixAt(i,detail.matrix)}
  for(let i=0;i<96;i++){const cluster=Math.floor(i/3);detail.position.set((cluster%2?1:-1)*(12+cluster%4*1.3)+(i%3)*.15,.2,-4-cluster*2.5);detail.rotation.set(0,i,((i%3)-1)*.3);detail.scale.set(.035,.4+i%3*.15,.035);detail.updateMatrix();grass.setMatrixAt(i,detail.matrix)}
  for(let i=0;i<9;i++)mesh(scene,round,p.snow,Math.sin(i)*.22,.04,6-i*.7,1.7,.08,.45)
  for(let region=0;region<4;region++){const x=region%2?16:-16,z=-12-region*22;mesh(scene,cylinder,p.woodDark,x,.5,z,.55,1,.55);mesh(scene,cylinder,p.snow,x,1.02,z,.58,.08,.58);const timber=mesh(scene,cylinder,p.wood,x+1,.3,z+1.2,.25,2.5,.25);timber.rotation.z=Math.PI/2;mesh(scene,round,p.snow,x+1,.5,z+1.2,2.5,.15,.5)}
  // Instanced snow-covered pines and shoreline rocks keep the world inexpensive.
  const dummy=new THREE.Object3D(),pinePositions=Array.from({length:44},(_,i)=>({x:(i%2?1:-1)*(20+(i*7%8)),z:18-Math.floor(i/2)*5.1,h:3.4+i%4*.6}))
  const trunks=new THREE.InstancedMesh(cylinder,p.wood,44),leaves=new THREE.InstancedMesh(cone,p.green,132),caps=new THREE.InstancedMesh(cone,p.snow,132)
  for(const inst of [trunks,leaves,caps]){inst.castShadow=true;inst.receiveShadow=true;scene.add(inst)}
  pinePositions.forEach((v,i)=>{dummy.position.set(v.x,v.h/3,v.z);dummy.scale.set(.22,v.h*.7,.22);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix)
    for(let layer=0;layer<3;layer++){const r=1.7-layer*.38,y=1.7+layer*.9;dummy.position.set(v.x,y,v.z);dummy.scale.set(r,v.h*.65,r);dummy.updateMatrix();leaves.setMatrixAt(i*3+layer,dummy.matrix);dummy.position.y+=.3;dummy.scale.multiplyScalar(.86);dummy.updateMatrix();caps.setMatrixAt(i*3+layer,dummy.matrix)}})
  const stones=new THREE.InstancedMesh(rock,p.ice,40);stones.castShadow=true;stones.receiveShadow=true;scene.add(stones)
  for(let i=0;i<40;i++){dummy.position.set((i%2?1:-1)*(20+i%4),.4,14-i*2.8);dummy.rotation.set(i*.3,i*.7,0);dummy.scale.set(1.3+i%3*.3,1.4+i%4*.5,1.7);dummy.updateMatrix();stones.setMatrixAt(i,dummy.matrix)}
  const groundRing=(x:number,z:number,r:number,m:THREE.Material)=>{const o=mesh(scene,ring,m,x,.08,z,r,r,r);o.rotation.x=-Math.PI/2;return o}
  groundRing(SELL.x,SELL.z,2.9,p.gold);groundRing(SHOP.x,SHOP.z,2.9,p.navy)
  const stallRoofs:{x:number;parts:THREE.Mesh[]}[]=[]
  // Trading stall and smithy face the camp's central lane.
  for(const [x,m] of [[SELL.x,p.red],[SHOP.x,p.navy]] as const){mesh(scene,round,p.wood,x,.25,10,4.8,.4,3);mesh(scene,round,p.woodDark,x,1.2,10.4,3.6,.4,1)
    for(const dx of [-1.9,1.9])mesh(scene,cylinder,p.wood,x+dx,1.8,11,.11,3.4,.11)
    const roof=mesh(scene,box,m,x,3.4,10.6,4.7,.22,2.8);roof.rotation.x=.15;const snowRoof=mesh(scene,box,p.snow,x,3.55,10.5,4.75,.12,2.8);stallRoofs.push({x,parts:[roof,snowRoof]})
  }
  for(let i=0;i<4;i++){mesh(scene,round,p.meat,-7+i*.65,1.55,10.4,.5,.15,.65);mesh(scene,box,p.fat,-7+i*.65,1.64,10.4,.15,.025,.5)}
  mesh(scene,round,p.metal,6,1.65,10.4,1.3,.5,.6);mesh(scene,box,p.wood,7,1.7,10.4,.13,.13,1.1);mesh(scene,round,p.metal,7,1.78,10.85,.6,.25,.3)
  const sellSign=label('고기 판매');sellSign.position.set(-6,4.35,10.5)
  const shopSign=label('장비 강화');shopSign.position.set(6,4.35,10.5)
  // Cabin, lanterns and a warm fire anchor the safe area.
  mesh(scene,round,p.wood,0,1.7,18,5.2,3.4,3.4);mesh(scene,box,p.woodDark,0,1.2,16.26,1.1,2.4,.12)
  const windowMat=mat('#f4cc80');windowMat.emissive.set('#f4a84e');windowMat.emissiveIntensity=.5
  for(const x of [-1.6,1.6])mesh(scene,box,windowMat,x,2,16.24,.8,.8,.12)
  for(const side of [-1,1]){const roof=mesh(scene,box,p.navy,side*1.45,3.65,18,3.3,.3,4.2);roof.rotation.z=-side*.42;const snow=mesh(scene,box,p.snow,side*1.45,3.85,18,3.35,.2,4.25);snow.rotation.z=-side*.42}
  mesh(scene,box,p.woodDark,1.6,4.7,18.5,.55,2,.55)
  for(let i=0;i<8;i++){const a=i*Math.PI/4;mesh(scene,rock,p.woodDark,Math.cos(a)*.85,.2,12+Math.sin(a)*.85,.35,.25,.35)}
  const flameMat=new THREE.MeshBasicMaterial({color:'#ffc879'});materials.push(flameMat)
  const flame=mesh(scene,cone,flameMat,0,.7,12,.5,1.2,.5),glow=new THREE.PointLight('#ffc276',6,8);glow.position.set(0,1.2,12);scene.add(glow)
  for(const x of [-10,10]){mesh(scene,cylinder,p.woodDark,x,1.5,4,.08,3,.08);mesh(scene,round,windowMat,x,3,4,.4,.65,.4)}
  const barriers:THREE.Group[]=[]
  for(let i=1;i<4;i++){const z=-2-i*22,gate=new THREE.Group();scene.add(gate);barriers.push(gate)
    for(const side of [-1,1]){for(let j=0;j<8;j++)mesh(scene,round,p.ice,side*(5+j*2),.8,z,2.2,1.6+(j%2)*.7,1.4);mesh(scene,round,p.navy,side*4.2,1.5,z,.35,3,.4)}
    mesh(gate,box,p.wood,0,1.2,z,8,.25,.25);mesh(gate,box,p.wood,0,2,z,8,.25,.25)
    const sign=label(`${ZONES[i].name} · ${ZONES[i].price}G`,5);sign.position.set(0,3.2,z);scene.remove(sign);gate.add(sign)
  }
  const regionSigns=ZONES.map((zone,i)=>{const o=label(zone.name,3.3);o.position.set(12,2,-3-i*22);return o})
  const carry=new THREE.Group(),money=new THREE.Group();scene.add(carry,money)
  const cargo=new THREE.InstancedMesh(round,p.meat,72),cargoFat=new THREE.InstancedMesh(box,p.fat,72);cargo.castShadow=true;carry.add(cargo,cargoFat)
  const cashMaterial=mat('#74a58a'),cash=new THREE.InstancedMesh(round,cashMaterial,192),cashBands=new THREE.InstancedMesh(box,p.fur,192);cash.castShadow=true;money.add(cash,cashBands)
  const flightMeat=new THREE.InstancedMesh(round,p.meat,200),flightFat=new THREE.InstancedMesh(box,p.fat,200),flightCash=new THREE.InstancedMesh(round,cashMaterial,100),flightBands=new THREE.InstancedMesh(box,p.fur,100)
  for(const o of [cargo,cargoFat,cash,cashBands,flightMeat,flightFat,flightCash,flightBands]){o.frustumCulled=false;o.count=0}scene.add(flightMeat,flightFat,flightCash,flightBands)
  const rangeRing=groundRing(0,0,2.9,p.navy);const rangeGeometry=new THREE.TorusGeometry(1,.008,5,64);geometry.push(rangeGeometry);rangeRing.geometry=rangeGeometry;rangeRing.visible=false
  const goalMarker=groundRing(0,0,1,p.gold);goalMarker.visible=false
  const bearViews=new Map<number,{root:THREE.Group;pivot:THREE.Group;model:THREE.Object3D;mixer:THREE.AnimationMixer;actions:Record<string,THREE.AnimationAction>;active:string;bar:THREE.Mesh;health:THREE.Group;warn:THREE.Mesh}>()
  let bearAsset:GLTF|null=null,hunter:ReturnType<typeof createHunter>|null=null,disposed=false
  const loadedAssets:GLTF[]=[]
  renderer.domElement.dataset.actors='loading'
  const load=(url:string)=>new GLTFLoader().loadAsync(url).then(asset=>{if(disposed)disposeAsset(asset);else loadedAssets.push(asset);return asset})
  const ready=Promise.all([load(bearUrl),load(hunterUrl),load(axeUrl)]).then(([bear,person,axe])=>{if(disposed)return;bearAsset=bear;hunter=createHunter(person,axe);scene.add(hunter.root);renderer.domElement.dataset.actors='ready'})
  function disposeAsset(asset:GLTF){const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>(),ts=new Set<THREE.Texture>();asset.scene.traverse(o=>{if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);for(const value of Object.values(m))if(value instanceof THREE.Texture)ts.add(value)}}if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose()});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose())}
  function bearView(b:Bear){const root=new THREE.Group(),pivot=new THREE.Group(),model=clone(bearAsset!.scene);model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),scale=(b.elite?2.5:1.55+b.tier*.17)/size.y
    model.scale.multiplyScalar(scale);pivot.position.y=.65;model.position.y=-bounds.min.y*scale-.65;pivot.add(model);root.add(pivot);scene.add(root)
    model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
    const mixer=new THREE.AnimationMixer(model),actions:Record<string,THREE.AnimationAction>={};bearAsset!.animations.forEach(clip=>{actions[clip.name]=mixer.clipAction(clip)})
    const deathTracks:THREE.KeyframeTrack[]=[]
    for(const [name,x,z] of [['Front_Upper_L',.7,.25],['Front_Upper_R',.8,-.15],['Front_Lower_L',-1.1,0],['Front_Lower_R',-1.2,0],['Hind_Upper_L',-.6,.1],['Hind_Upper_R',-.7,-.1],['Hind_Lower_L',.9,0],['Hind_Lower_R',1,0],['Neck1',.18,.2],['Head',.3,.2]] as const){const bone=model.getObjectByName(name);if(!bone)continue;const base=bone.quaternion.clone(),end=base.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,0,z)));deathTracks.push(new THREE.QuaternionKeyframeTrack(`${bone.uuid}.quaternion`,[0,.18,.62,1.85],[...base.toArray(),...base.clone().slerp(end,.3).toArray(),...end.toArray(),...end.toArray()]))}
    actions.Death=mixer.clipAction(new THREE.AnimationClip('Death',1.85,deathTracks))
    const health=new THREE.Group();scene.add(health);mesh(health,box,p.dark,0,0,0,2,.12,.1);const bar=mesh(health,box,p.red,0,0,.03,1.96,.1,.1)
    const warn=groundRing(b.x,b.z,b.elite?2.5:1.8,p.red);warn.visible=false
    const view={root,pivot,model,mixer,actions,active:'',bar,health,warn};bearViews.set(b.id,view);return view
  }
  function removeBear(id:number){const v=bearViews.get(id);if(!v)return;v.mixer.stopAllAction();v.mixer.uncacheRoot(v.model);v.model.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose()});scene.remove(v.root,v.health,v.warn);bearViews.delete(id)}
  const drops=new Map<number,THREE.Group>()
  const traceGeo=new THREE.BoxGeometry(.08,.08,1);geometry.push(traceGeo);const traceMat=new THREE.MeshBasicMaterial({color:'#edbd53',toneMapped:false});materials.push(traceMat)
  const tracePool=new THREE.InstancedMesh(traceGeo,traceMat,16);scene.add(tracePool);tracePool.frustumCulled=false
  const effectPool=new THREE.InstancedMesh(sphere,p.snow,160);scene.add(effectPool);effectPool.frustumCulled=false
  const footprintGeo=new THREE.CircleGeometry(.13,7);geometry.push(footprintGeo);const footprintMat=mat('#bfced0')
  const footprints=new THREE.InstancedMesh(footprintGeo,footprintMat,128);scene.add(footprints);let footIndex=0,footCount=0,lastFoot=0
  const flakesGeo=new THREE.BufferGeometry(),flakePositions=new Float32Array(240*3);flakesGeo.setAttribute('position',new THREE.BufferAttribute(flakePositions,3));geometry.push(flakesGeo)
  const flakeMat=new THREE.PointsMaterial({color:'#f7faf0',size:.08,transparent:true,opacity:.65,depthWrite:false});materials.push(flakeMat);const flakes=new THREE.Points(flakesGeo,flakeMat);flakes.frustumCulled=false;scene.add(flakes)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),focus=new THREE.Vector3(0,0,3)
  let lastState:State|null=null,lastTime=0
  const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;const aspect=w/h,span=Math.max(24,18/aspect);camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;camera.updateProjectionMatrix();renderer.setSize(w,h);if(lastState)renderer.render(scene,camera)}
  const observer=new ResizeObserver(resize);observer.observe(host);resize()
  function render(g:State){const dt=Math.min(.1,Math.max(0,g.time-lastTime));lastTime=g.time
    if(lastState!==g){for(const id of bearViews.keys())removeBear(id);for(const o of drops.values())scene.remove(o);drops.clear();footCount=0;footIndex=0;lastFoot=0;focus.set(g.x,0,g.z-4);money.position.set(g.x+1.7,0,g.z+.35);lastState=g}
    focus.lerp(new THREE.Vector3(g.x,0,g.z-4),g.phase==='ready'?1:1-Math.exp(-dt*7));camera.position.set(focus.x,24,focus.z+28);camera.lookAt(focus)
    light.position.set(focus.x-18,34,focus.z+17);light.target.position.copy(focus)
    for(const roof of stallRoofs)for(const part of roof.parts)part.visible=distance(g,{x:roof.x,z:8})>4
    if(hunter)renderer.domElement.dataset.hunterClip=hunter.update(g,dt,reduced.matches)
    carry.position.set(g.x,0,g.z);carry.rotation.y=hunter?.root.rotation.y??g.yaw;carry.rotation.z=reduced.matches||!g.moving?0:Math.sin(g.time*9)*.025
    const pendingMeat=reduced.matches?0:g.transfers.filter(t=>t.kind==='pickup').length,pendingCash=reduced.matches?0:g.transfers.reduce((n,t)=>n+(t.kind==='cash'?t.amount:0),0)
    const count=Math.max(0,Math.min(72,g.progress.bag-pendingMeat));cargo.count=count;cargoFat.count=count
    function instance(o:THREE.InstancedMesh,i:number,pos:{x:number;y:number;z:number},sx:number,sy:number,sz:number,rot=0){dummy.position.set(pos.x,pos.y,pos.z);dummy.rotation.set(0,rot,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();o.setMatrixAt(i,dummy.matrix)}
    for(let i=0;i<count;i++){const pos=meatSlot(i);instance(cargo,i,pos,.48,.17,.4);instance(cargoFat,i,{...pos,y:pos.y+.09},.12,.025,.39)}
    const moneyTarget=new THREE.Vector3(g.x+1.7,0,g.z+.35);if(money.position.distanceTo(moneyTarget)>8||reduced.matches)money.position.copy(moneyTarget);else money.position.lerp(moneyTarget,1-Math.exp(-dt*12))
    const bundles=cashCount(Math.max(0,g.progress.coins-pendingCash));cash.count=bundles;cashBands.count=bundles
    for(let i=0;i<bundles;i++){const pos=cashSlot(i);pos.y+=reduced.matches||!g.moving?0:Math.sin(g.time*9-i*.14)*.025;instance(cash,i,pos,.5,.105,.29);instance(cashBands,i,{...pos,y:pos.y+.055},.1,.015,.3)}
    let meatFlights=0,cashFlights=0;carry.updateMatrixWorld(true)
    if(!reduced.matches)for(const t of g.transfers){if(t.start>g.time)continue;const progress=flightProgress(t,g.time),slot=meatSlot(t.slot),top=cashSlot(Math.max(0,bundles)),end=new THREE.Vector3(slot.x,slot.y,slot.z);carry.localToWorld(end)
      if(t.kind==='cash'){const pos=arc({x:t.x,y:1.5,z:t.z},{x:money.position.x+top.x,y:top.y,z:money.position.z+top.z},progress,2);instance(flightCash,cashFlights,pos,.5,.105,.29,progress*Math.PI*2);instance(flightBands,cashFlights,{...pos,y:pos.y+.06},.1,.015,.3,progress*Math.PI*2);cashFlights++}
      else {const pos=t.kind==='pickup'?arc({x:t.x,y:.25,z:t.z},end,progress,1.8):arc({x:t.x+slot.x,y:slot.y,z:t.z+slot.z},{x:SELL.x,y:1.5,z:SELL.z+1.5},progress,1.2);instance(flightMeat,meatFlights,pos,.48,.17,.4,progress*Math.PI);instance(flightFat,meatFlights,{...pos,y:pos.y+.09},.12,.025,.39,progress*Math.PI);meatFlights++}
    }
    flightMeat.count=flightFat.count=meatFlights;flightCash.count=flightBands.count=cashFlights
    for(const o of [cargo,cargoFat,cash,cashBands,flightMeat,flightFat,flightCash,flightBands])o.instanceMatrix.needsUpdate=true
    renderer.domElement.dataset.cargo=String(count);renderer.domElement.dataset.cashBundles=String(bundles);renderer.domElement.dataset.flyingMeat=String(meatFlights);renderer.domElement.dataset.flyingCash=String(cashFlights);renderer.domElement.dataset.cashX=money.position.x.toFixed(2)
    barriers.forEach((o,i)=>o.visible=g.progress.zone<i+1);regionSigns.forEach((o,i)=>o.visible=i<=g.progress.zone)
    goalMarker.visible=g.phase==='playing'&&g.progress.bag>=capacity(g.progress);goalMarker.position.set(SELL.x,.1,SELL.z);goalMarker.scale.setScalar(2.9+(reduced.matches?0:Math.sin(g.time*4)*.12));goalMarker.rotation.x=-Math.PI/2
    rangeRing.visible=g.target>=0&&g.phase==='playing';rangeRing.position.set(g.x,.06,g.z);rangeRing.scale.setScalar(g.progress.levels.weapon>=3?7:2.9)
    let dying=0
    if(bearAsset)for(const b of g.bears){const dead=b.mode==='dead',age=14-b.timer,pose=deathPose(reduced.matches?1:age),visible=distance(g,b)<30&&(!dead||age<1.85);if(!visible){removeBear(b.id);continue}const v=bearViews.get(b.id)??bearView(b)
      v.root.position.set(b.x,dead?-pose.sink:b.hit>0?.06:0,b.z);v.root.rotation.y=b.yaw;v.pivot.rotation.z=dead?pose.roll:0;if(dead)dying++
      const animation=dead?'Death':b.mode==='warn'?'Roar':b.mode==='walk'?'Walk':'Idle';if(v.active!==animation){v.actions[v.active]?.stop();v.actions[animation]?.reset().setLoop(dead?THREE.LoopOnce:THREE.LoopRepeat,dead?1:Infinity).play();v.actions[animation].clampWhenFinished=dead;v.active=animation}
      if(dead){v.actions.Death.time=reduced.matches?1:age;v.mixer.update(0)}else if(reduced.matches){v.actions[animation].time=0;v.mixer.update(0)}else v.mixer.update(dt)
      v.health.visible=b.hp<b.maxHp&&b.hp>0;v.health.position.set(b.x,b.elite?3.4:2.6+b.tier*.2,b.z);v.bar.scale.x=1.96*Math.max(0,b.hp/b.maxHp)
      v.warn.visible=b.mode==='warn';v.warn.position.set(b.x,.08,b.z);v.warn.scale.setScalar((b.elite?2.5:1.8)*(1-b.timer*.3))
    }
    renderer.domElement.dataset.dyingBears=String(dying)
    const dropIds=new Set(g.drops.map(d=>d.id));for(const [id,o]of drops)if(!dropIds.has(id)){scene.remove(o);drops.delete(id)}
    for(const drop of g.drops){if(g.time<drop.readyAt)continue;let o=drops.get(drop.id);if(!o){o=new THREE.Group();for(let i=0;i<3;i++){mesh(o,round,p.meat,(i-1)*.38,.2+(i%2)*.13,0,.55,.2,.7);mesh(o,round,p.fat,(i-1)*.38,.31+(i%2)*.13,0,.16,.035,.5)}scene.add(o);drops.set(drop.id,o)}o.position.set(drop.x,reduced.matches?0:Math.sin(g.time*3+drop.id)*.08,drop.z);o.rotation.y=.5;o.scale.setScalar(reduced.matches?1:smooth((g.time-drop.readyAt)/.2))}
    tracePool.count=Math.min(16,g.traces.length);g.traces.slice(0,16).forEach((t,i)=>{dummy.position.set((t.x+t.tx)/2,1.25,(t.z+t.tz)/2);dummy.rotation.set(0,Math.atan2(t.tx-t.x,t.tz-t.z),0);dummy.scale.set(1,1,Math.hypot(t.tx-t.x,t.tz-t.z));dummy.updateMatrix();tracePool.setMatrixAt(i,dummy.matrix)});tracePool.instanceMatrix.needsUpdate=true
    effectPool.count=reduced.matches?0:Math.min(160,g.effects.length*6);const color=new THREE.Color();for(let i=0;i<effectPool.count;i++){const e=g.effects[Math.floor(i/6)],n=i%6,a=n*2.4,age=.6-e.life;dummy.position.set(e.x+Math.cos(a)*age*2,.4+Math.sin(age*4)*.8,e.z+Math.sin(a)*age*2);dummy.rotation.set(0,0,0);dummy.scale.setScalar(e.kind==='coin'?.13:.08);dummy.updateMatrix();effectPool.setMatrixAt(i,dummy.matrix);effectPool.setColorAt(i,color.set(e.kind==='coin'?'#efbd59':e.kind==='pickup'?'#c47773':'#eff9f5'))}effectPool.instanceMatrix.needsUpdate=true;if(effectPool.instanceColor)effectPool.instanceColor.needsUpdate=true
    if(g.moving&&g.time-lastFoot>.16){lastFoot=g.time;dummy.position.set(g.x+Math.cos(g.yaw)*(footIndex%2?.2:-.2),.065,g.z-Math.sin(g.yaw)*(footIndex%2?.2:-.2));dummy.rotation.set(-Math.PI/2,0,-g.yaw);dummy.scale.set(.7,1.4,1);dummy.updateMatrix();footprints.setMatrixAt(footIndex++%128,dummy.matrix);footCount=Math.min(128,footCount+1);footprints.instanceMatrix.needsUpdate=true}footprints.count=footCount
    flame.scale.y=reduced.matches?1.2:1.2+Math.sin(g.time*14)*.15;flakes.visible=!reduced.matches;for(let i=0;i<240;i++){flakePositions[i*3]=focus.x-23+(i*7.13+g.time*.22)%46;flakePositions[i*3+1]=14-(i*.37+g.time*.7)%14;flakePositions[i*3+2]=focus.z-25+(i*11.7)%50}flakesGeo.attributes.position.needsUpdate=true
    renderer.domElement.dataset.bears=String(bearViews.size);renderer.render(scene,camera)
  }
  const raycaster=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),0)
  function project(clientX:number,clientY:number){const rect=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1),camera);const hit=new THREE.Vector3();return raycaster.ray.intersectPlane(plane,hit)?{x:hit.x,z:hit.z}:null}
  function dispose(){disposed=true;observer.disconnect();renderer.setAnimationLoop(null);for(const id of bearViews.keys())removeBear(id);hunter?.dispose();loadedAssets.forEach(disposeAsset);geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());for(const i of [trunks,leaves,caps,stones,drifts,grass,cargo,cargoFat,cash,cashBands,flightMeat,flightFat,flightCash,flightBands,tracePool,effectPool,footprints])i.dispose();light.shadow.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()}
  return {renderer,ready,render,project,dispose}
}
