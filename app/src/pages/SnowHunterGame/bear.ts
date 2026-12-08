// The asset contains a grounded Death clip; retain the current pose at entry.
import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Bear } from './engine'
import { deathPose } from './animation'

export function createBear(asset:GLTF,height:number){
  const root=new THREE.Group(),model=clone(asset.scene);model.updateMatrixWorld(true)
  const bounds=new THREE.Box3().setFromObject(model),scale=height/bounds.getSize(new THREE.Vector3()).y
  model.scale.multiplyScalar(scale);model.position.y=-bounds.min.y*scale;root.add(model)
  const materials:THREE.Material[]=[]
  model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true
    const copy=(material:THREE.Material)=>{const m=material.clone();materials.push(m);return m}
    o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material)
  }})
  const mixer=new THREE.AnimationMixer(model),actions:Record<string,THREE.AnimationAction>={}
  for(const clip of asset.animations)actions[clip.name]=mixer.clipAction(clip)
  if(!actions.Death)throw new Error('Polar bear Death animation missing')
  let active=''
  function update(b:Bear,dt:number){
    const dead=b.mode==='dead',age=Math.max(0,14-b.timer),pose=deathPose(age)
    const next=dead?'Death':b.mode==='warn'?'Roar':b.mode==='walk'?'Walk':'Idle'
    if(active!==next){
      const previous=actions[active],action=actions[next];action.reset().setEffectiveWeight(1).setLoop(dead?THREE.LoopOnce:THREE.LoopRepeat,dead?1:Infinity);action.clampWhenFinished=dead;action.play()
      if(previous){if(dead)previous.paused=true;previous.fadeOut(dead?.28:.16);action.fadeIn(dead?.28:.16)}
      active=next
    }
    if(dead)actions.Death.time=Math.max(0,Math.min(actions.Death.getClip().duration,age)-dt)
    mixer.update(dt)
    root.position.set(b.x,0,b.z);root.rotation.y=b.yaw;root.visible=!dead||pose.visible
    for(const material of materials){const faded=dead&&pose.opacity<1;if(material.transparent!==faded){material.transparent=faded;material.depthWrite=!faded;material.needsUpdate=true}material.opacity=dead?pose.opacity:1}
    root.updateMatrixWorld(true)
    return next
  }
  function dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);materials.forEach(m=>m.dispose());model.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose()})}
  return {root,model,update,dispose}
}
