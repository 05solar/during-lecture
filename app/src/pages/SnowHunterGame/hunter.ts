// KayKit's actual skeleton clips drive the hunter and hand-mounted equipment.
import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { attackDuration, attackImpact, type State } from './engine'
import { clamp01, smooth } from './animation'

export function createHunter(asset:GLTF,axeAsset:GLTF) {
  const root=new THREE.Group(),model=asset.scene
  model.updateMatrixWorld(true)
  const bounds=new THREE.Box3().setFromObject(model),scale=2.7/bounds.getSize(new THREE.Vector3()).y
  model.scale.multiplyScalar(scale);model.position.y=-bounds.min.y*scale;root.add(model)
  model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
  // The trailing cape covered both legs in the gameplay camera. Keep the
  // authored body/leg meshes unobstructed so the actual footwork is readable.
  const cape=model.getObjectByName('Rogue_Cape');if(cape)cape.visible=false
  const bone=(name:string)=>{let result:THREE.Object3D|undefined;model.traverse(o=>{if(o.name.replace(/[_.]/g,'').toLowerCase()===name)result=o});return result}
  const hand=bone('handslotr');if(!hand)throw new Error('Hunter right hand slot missing')
  const axe=axeAsset.scene;axe.name='hunter-axe';hand.add(axe);axe.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true})
  const rifle=new THREE.Group();rifle.name='hunter-rifle';hand.add(rifle)
  const geometry=new THREE.BoxGeometry(1,1,1),wood=new THREE.MeshStandardMaterial({color:'#785344',roughness:.65}),metal=new THREE.MeshStandardMaterial({color:'#2e424d',metalness:.6,roughness:.35}),steel=new THREE.MeshStandardMaterial({color:'#a7b8b8',metalness:.6,roughness:.4}),flashMat=new THREE.MeshBasicMaterial({color:'#ffe8a4',toneMapped:false})
  const part=(m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{const o=new THREE.Mesh(geometry,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;rifle.add(o);return o}
  // KayKit's weapons use +X as the barrel axis in the hand slot.
  part(wood,-.26,.02,0,.55,.15,.15);part(metal,.18,.06,0,.6,.13,.11);part(steel,.57,.07,0,.25,.07,.07);part(metal,.12,-.1,0,.13,.22,.1);part(wood,.23,-.02,0,.32,.08,.14)
  const muzzle=part(flashMat,.77,.07,0,.25,.13,.13);muzzle.name='hunter-muzzle';muzzle.castShadow=false
  // Separate bone masks keep gait running under aim/recoil/chop poses. Every mask
  // always has total weight one; no fade ever exposes the model's rest pose.
  const hips=bone('hips')!,spine=bone('spine')!,rigRoot=bone('root')!,restHips=hips.quaternion.clone(),restRoot=rigRoot.quaternion.clone()
  const mixer=new THREE.AnimationMixer(model),layers=new Map<string,{lower:THREE.AnimationAction;upper:THREE.AnimationAction;duration:number;hips?:THREE.QuaternionLinearInterpolant;root?:THREE.QuaternionLinearInterpolant}>()
  const upperTrack=(track:THREE.KeyframeTrack)=>/^(spine|chest|head|upperarm|lowerarm|wrist|hand|elbow)/i.test(track.name)
  const readyClip=asset.animations.find(c=>c.name==='1H_Melee_Attack_Chop')!.clone();readyClip.name='Melee_Ready'
  for(const clip of [...asset.animations,readyClip]){
    const lower=mixer.clipAction(new THREE.AnimationClip(`${clip.name}:legs`,clip.duration,clip.tracks.filter(t=>!upperTrack(t))))
    const upper=mixer.clipAction(new THREE.AnimationClip(`${clip.name}:upper`,clip.duration,clip.tracks.filter(upperTrack)))
    for(const action of [lower,upper])action.setEffectiveWeight(0).play()
    const rotation=(name:string)=>{const track=clip.tracks.find(t=>t.name===`${name}.quaternion`);return track?new THREE.QuaternionLinearInterpolant(track.times,track.values,4):undefined}
    layers.set(clip.name,{lower,upper,duration:clip.duration,hips:rotation(hips.name),root:rotation(rigRoot.name)})
  }
  const run=asset.animations.find(c=>c.name==='Running_A')!
  const backRun=mixer.clipAction(new THREE.AnimationClip('Running_Backwards:legs',run.duration,run.tracks.filter(t=>!upperTrack(t)))).setEffectiveWeight(0).play()
  const diagnostics={gaitPhase:0,moveWeight:0,attackWeight:0,speed:0,facing:0,lowerWeight:1,upperWeight:1}
  const locomotion={forward:1,back:0,left:0,right:0}
  let previous:State|null=null,px=0,pz=0,gaitPhase=0,poseTime=0,moveWeight=0,runWeight=0,aimWeight=0,combatWeight=0,measuredSpeed=0,facing=0,heldAim=0,lastAttack=-1,attackTarget=-1
  const approach=(a:number,b:number,rate:number,dt:number)=>a+(b-a)*(1-Math.exp(-rate*dt))
  const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
  const sample=(name:string,time:number,lowerWeight:number,upperWeight:number)=>{
    const layer=layers.get(name);if(!layer)throw new Error(`Missing hunter clip: ${name}`)
    layer.lower.time=layer.upper.time=Math.max(0,Math.min(layer.duration-.00001,time))
    layer.lower.setEffectiveWeight(lowerWeight);layer.upper.setEffectiveWeight(upperWeight)
  }
  const expectedParent=new THREE.Quaternion(),sourceParent=new THREE.Quaternion(),sourceHip=new THREE.Quaternion(),compensation=new THREE.Quaternion(),uncompensatedSpine=spine.quaternion.clone()
  function update(g:State,dt:number,reduced:boolean){
    const reset=previous!==g||Math.hypot(g.x-px,g.z-pz)>4
    if(reset){previous=g;px=g.x;pz=g.z;facing=g.yaw;heldAim=facing;gaitPhase=0;poseTime=0;moveWeight=0;measuredSpeed=0;runWeight=0;aimWeight=g.progress.levels.weapon>=3?1:0;combatWeight=0;lastAttack=-1;attackTarget=-1;Object.assign(locomotion,{forward:1,back:0,left:0,right:0})}
    const dx=g.x-px,dz=g.z-pz,travel=Math.hypot(dx,dz),velocity=dt>0?Math.min(12,travel/dt):0
    px=g.x;pz=g.z;poseTime+=dt
    measuredSpeed=approach(measuredSpeed,velocity,18,dt)
    moveWeight=approach(moveWeight,smooth((velocity-.08)/1.1),18,dt)
    runWeight=approach(runWeight,smooth((measuredSpeed-2.2)/2),12,dt)
    const ranged=g.progress.levels.weapon>=3,attacking=g.swing>0
    if(attacking&&lastAttack!==g.attackSerial)attackTarget=g.pendingHit?.target??g.target
    // Finish the current swing toward its own target, even after a kill or when
    // another bear becomes closer. Retarget only after recovery or a new swing.
    const target=g.bears.find(b=>b.id===(attacking?attackTarget:g.target)&&b.hp>0)
    if(target)heldAim=Math.atan2(target.x-g.x,target.z-g.z)
    else if(attacking&&lastAttack!==g.attackSerial)heldAim=g.yaw
    const desired=target||attacking?heldAim:travel>.001?Math.atan2(dx,dz):facing
    const turn=angle(facing,desired)*(1-Math.exp(-14*dt))
    facing+=Math.max(-9*dt,Math.min(9*dt,turn));lastAttack=g.attackSerial
    const side=travel>.001?(dx*Math.cos(facing)-dz*Math.sin(facing))/travel:0,forward=travel>.001?(dx*Math.sin(facing)+dz*Math.cos(facing))/travel:1
    const directions={forward:Math.max(0,forward),back:Math.max(0,-forward),left:Math.max(0,side),right:Math.max(0,-side)},sum=Object.values(directions).reduce((a,b)=>a+b,0)||1
    for(const key of Object.keys(locomotion) as (keyof typeof locomotion)[])locomotion[key]=approach(locomotion[key],directions[key]/sum,18,dt)
    // Distances calibrated from the authored feet during their planted phase.
    const stride=(1-runWeight)*1.45+runWeight*(3.2-.4*(locomotion.left+locomotion.right))
    // Locomotion and attack poses communicate gameplay. Reduced motion removes
    // decorative effects in scene.ts, never the character's actual footwork.
    gaitPhase=(gaitPhase+travel/stride)%1
    aimWeight=approach(aimWeight,ranged?1:0,14,dt)
    combatWeight=approach(combatWeight,attacking||target?1:0,10,dt)
    const duration=attackDuration(ranged),elapsed=duration-g.swing
    const attackWeight=attacking?smooth(elapsed/(ranged?.045:.09))*smooth(g.swing/(ranged?.09:.16)):0
    const plantedAttack=attackWeight*(1-moveWeight)*(ranged?0:.65)
    const upperBase=(1-attackWeight)*(1-aimWeight)*(1-combatWeight),lowerBase=1-plantedAttack
    for(const layer of layers.values()){layer.lower.setEffectiveWeight(0);layer.upper.setEffectiveWeight(0)}backRun.setEffectiveWeight(0)
    const phase=gaitPhase,walk=layers.get('Walking_A')!,running=layers.get('Running_A')!
    sample('Idle',poseTime%layers.get('Idle')!.duration,(1-moveWeight)*lowerBase,(1-moveWeight)*upperBase)
    sample('Walking_A',phase*walk.duration,moveWeight*locomotion.forward*(1-runWeight)*lowerBase,moveWeight*(1-runWeight)*upperBase)
    sample('Running_A',phase*running.duration,moveWeight*locomotion.forward*runWeight*lowerBase,moveWeight*runWeight*upperBase)
    // Align the support foot, measured from the posed rig, before blending
    // directions: half a walking cycle and a small reversed-run phase offset.
    sample('Walking_Backwards',((phase+.5)%1)*layers.get('Walking_Backwards')!.duration,moveWeight*locomotion.back*(1-runWeight)*lowerBase,0)
    backRun.time=((1.04-phase)%1)*run.duration;backRun.setEffectiveWeight(moveWeight*locomotion.back*runWeight*lowerBase)
    for(const [key,name] of [['left','Running_Strafe_Left'],['right','Running_Strafe_Right']] as const)sample(name,phase*layers.get(name)!.duration,moveWeight*locomotion[key]*lowerBase,0)
    sample('2H_Ranged_Aiming',layers.get('2H_Ranged_Aiming')!.duration*.55,0,(1-attackWeight)*aimWeight)
    sample('Melee_Ready',0,0,(1-attackWeight)*(1-aimWeight)*combatWeight)
    if(attacking){
      const name=ranged?'2H_Ranged_Shoot':'1H_Melee_Attack_Chop',clip=layers.get(name)!,impact=attackImpact(ranged)
      // Melee contact is at 60% of the source clip. Trim the gun's repeated
      // raise/lower section so each shot recoils from the existing aimed pose.
      const phase=ranged?(elapsed<impact?.22+.03*elapsed/impact:.25+.5*(elapsed-impact)/(duration-impact)):(elapsed<impact?.6*elapsed/impact:.6+.4*(elapsed-impact)/(duration-impact))
      sample(name,clamp01(phase)*clip.duration,plantedAttack,attackWeight)
    }
    // PropertyMixer can skip writes for an unchanged sample; remove last frame's
    // procedural correction first so a paused pose cannot drift.
    spine.quaternion.copy(uncompensatedSpine);mixer.update(0);uncompensatedSpine.copy(spine.quaternion)
    // The source upper-body poses were authored on rotated hips. Preserve that
    // orientation at the spine while the legs independently walk or strafe.
    let parentWeight=0
    for(const layer of layers.values()){const weight=layer.upper.getEffectiveWeight();if(weight<=0)continue
      if(layer.root)sourceParent.fromArray(layer.root.evaluate(layer.upper.time));else sourceParent.copy(restRoot)
      if(layer.hips)sourceHip.fromArray(layer.hips.evaluate(layer.upper.time));else sourceHip.copy(restHips)
      sourceParent.multiply(sourceHip)
      if(parentWeight===0)expectedParent.copy(sourceParent);else expectedParent.slerp(sourceParent,weight/(parentWeight+weight))
      parentWeight+=weight
    }
    compensation.copy(rigRoot.quaternion).multiply(hips.quaternion).invert().multiply(expectedParent)
    spine.quaternion.premultiply(compensation)
    root.position.set(g.x,0,g.z);root.rotation.y=facing;root.visible=g.phase!=='rescue'||reduced||Math.floor(g.rescueIn*8)%2===0
    axe.visible=!ranged;rifle.visible=ranged;muzzle.visible=g.traces.length>0
    root.updateMatrixWorld(true)
    Object.assign(diagnostics,{gaitPhase,moveWeight,attackWeight,speed:measuredSpeed,facing,lowerWeight:[...layers.values()].reduce((n,l)=>n+l.lower.getEffectiveWeight(),backRun.getEffectiveWeight()),upperWeight:[...layers.values()].reduce((n,l)=>n+l.upper.getEffectiveWeight(),0)})
    return attacking?(ranged?'2H_Ranged_Shoot':'1H_Melee_Attack_Chop'):moveWeight>.1?(runWeight>.5?'Running_A':'Walking_A'):ranged?'2H_Ranged_Aiming':'Idle'
  }
  function dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);geometry.dispose();[wood,metal,steel,flashMat].forEach(m=>m.dispose())}
  return {root,update,dispose,diagnostics}
}
