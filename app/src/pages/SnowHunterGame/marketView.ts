// Animated customers queue at the counter, receive meat and leave with a parcel.
import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { State, Customer } from './engine'

export function createMarketView(asset:GLTF){
  const root=new THREE.Group(),template=clone(asset.scene),views=new Map<number,ReturnType<typeof customerView>>()
  const box=new THREE.BoxGeometry(.55,.22,.42),band=new THREE.BoxGeometry(.1,.235,.43),meat=new THREE.MeshStandardMaterial({color:'#b66164'}),fat=new THREE.MeshStandardMaterial({color:'#ead6c5'})
  let state:State|null=null
  function customerView(c:Customer){
    const person=clone(template),group=new THREE.Group(),materials:THREE.Material[]=[];person.updateMatrixWorld(true)
    const bounds=new THREE.Box3().setFromObject(person),scale=(2.05+(c.id%3)*.08)/bounds.getSize(new THREE.Vector3()).y
    person.scale.multiplyScalar(scale);person.position.y=-bounds.min.y*scale;group.add(person);root.add(group)
    person.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;const tint=(m:THREE.Material)=>{const n=m.clone();if(n instanceof THREE.MeshStandardMaterial)n.color.multiply(new THREE.Color(['#d5e2f0','#f4d8b7','#d8e2ce','#e7c9ca'][c.id%4]));materials.push(n);return n};o.material=Array.isArray(o.material)?o.material.map(tint):tint(o.material)}})
    const cape=person.getObjectByName('Rogue_Cape');if(cape)cape.visible=false
    const parcel=new THREE.Group();parcel.add(new THREE.Mesh(box,meat),new THREE.Mesh(band,fat));parcel.position.set(.12,0,0);parcel.scale.setScalar(1/scale);person.getObjectByName('handslotr')!.add(parcel)
    const mixer=new THREE.AnimationMixer(person),idle=mixer.clipAction(asset.animations.find(a=>a.name==='Idle')!),walk=mixer.clipAction(asset.animations.find(a=>a.name==='Walking_A')!),receive=mixer.clipAction(asset.animations.find(a=>a.name==='PickUp')!)
    for(const a of [idle,walk,receive])a.play().setEffectiveWeight(0)
    let x=c.x,z=c.z,phase=0,walkWeight=0
    function update(c:Customer,time:number,dt:number){
      const distance=Math.hypot(c.x-x,c.z-z);x=c.x;z=c.z;phase=(phase+distance/1.5)%1
      walkWeight+=(Number(dt>0&&distance/dt>.1)-walkWeight)*(1-Math.exp(-16*dt))
      const taking=c.mode==='receiving',progress=taking?Math.min(1,(.95-c.timer)/.95):0
      const weight=taking?Math.sin(progress*Math.PI):0
      idle.time=time%idle.getClip().duration;walk.time=phase*walk.getClip().duration;receive.time=progress*receive.getClip().duration
      idle.setEffectiveWeight((1-walkWeight)*(1-weight));walk.setEffectiveWeight(walkWeight*(1-weight));receive.setEffectiveWeight(weight);mixer.update(0)
      group.position.set(c.x,0,c.z);const angle=Math.atan2(Math.sin(c.yaw-group.rotation.y),Math.cos(c.yaw-group.rotation.y));group.rotation.y+=angle*(1-Math.exp(-14*dt))
      parcel.visible=c.meat>0&&(c.mode==='leaving'||taking&&c.timer<.55)
      group.updateMatrixWorld(true)
    }
    function dispose(){mixer.stopAllAction();mixer.uncacheRoot(person);materials.forEach(m=>m.dispose());person.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose()});root.remove(group)}
    return {update,dispose,group}
  }
  function update(g:State,dt:number){
    if(state!==g){for(const v of views.values())v.dispose();views.clear();state=g}
    const ids=new Set(g.customers.map(c=>c.id));for(const [id,v]of views)if(!ids.has(id)){v.dispose();views.delete(id)}
    for(const c of g.customers){let v=views.get(c.id);if(!v){v=customerView(c);views.set(c.id,v)}v.update(c,g.time,dt)}
  }
  function dispose(){for(const v of views.values())v.dispose();template.traverse(o=>{if(o instanceof THREE.SkinnedMesh)o.skeleton.dispose()});box.dispose();band.dispose();meat.dispose();fat.dispose()}
  return {root,update,dispose}
}
