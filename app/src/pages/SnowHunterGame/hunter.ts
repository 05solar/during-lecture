// KayKit's actual skeleton clips drive the hunter and hand-mounted equipment.
import * as THREE from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { attackDuration, type State } from './engine'

export function createHunter(asset:GLTF,axeAsset:GLTF) {
  const root=new THREE.Group(),model=asset.scene
  model.updateMatrixWorld(true)
  const bounds=new THREE.Box3().setFromObject(model),scale=2.7/bounds.getSize(new THREE.Vector3()).y
  model.scale.multiplyScalar(scale);model.position.y=-bounds.min.y*scale;root.add(model)
  model.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=true;o.receiveShadow=true}})
  const bone=(name:string)=>{let result:THREE.Object3D|undefined;model.traverse(o=>{if(o.name.replace(/[_.]/g,'').toLowerCase()===name)result=o});return result}
  const hand=bone('handslotr');if(!hand)throw new Error('Hunter right hand slot missing')
  const axe=axeAsset.scene;axe.name='hunter-axe';hand.add(axe);axe.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=true})
  const rifle=new THREE.Group();rifle.name='hunter-rifle';hand.add(rifle)
  const geometry=new THREE.BoxGeometry(1,1,1),wood=new THREE.MeshStandardMaterial({color:'#785344',roughness:.65}),metal=new THREE.MeshStandardMaterial({color:'#2e424d',metalness:.6,roughness:.35}),steel=new THREE.MeshStandardMaterial({color:'#a7b8b8',metalness:.6,roughness:.4}),flashMat=new THREE.MeshBasicMaterial({color:'#ffe8a4',toneMapped:false})
  const part=(m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number)=>{const o=new THREE.Mesh(geometry,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;rifle.add(o);return o}
  // KayKit's weapons use +X as the barrel axis in the hand slot.
  part(wood,-.26,.02,0,.55,.15,.15);part(metal,.18,.06,0,.6,.13,.11);part(steel,.57,.07,0,.25,.07,.07);part(metal,.12,-.1,0,.13,.22,.1);part(wood,.23,-.02,0,.32,.08,.14)
  const muzzle=part(flashMat,.77,.07,0,.25,.13,.13);muzzle.name='hunter-muzzle';muzzle.castShadow=false
  const mixer=new THREE.AnimationMixer(model),actions:Record<string,THREE.AnimationAction>={}
  for(const clip of asset.animations)actions[clip.name]=mixer.clipAction(clip)
  let active='',lastAttack=-1
  function update(g:State,dt:number,reduced:boolean){
    root.position.set(g.x,0,g.z);root.rotation.y=g.yaw;root.visible=g.phase!=='rescue'||reduced||Math.floor(g.rescueIn*8)%2===0
    const ranged=g.progress.levels.weapon>=3,attacking=g.swing>0
    const name=attacking?(ranged?'2H_Ranged_Shooting':'1H_Melee_Attack_Chop'):g.moving?'Running_A':ranged&&g.target>=0?'2H_Ranged_Aiming':'Idle'
    const repeat=attacking&&lastAttack!==g.attackSerial
    if(active!==name||repeat){
      const previous=actions[active],action=actions[name];if(!action)throw new Error(`Missing hunter clip: ${name}`)
      if(previous!==action)previous?.fadeOut(.1)
      action.reset().setEffectiveWeight(1).setEffectiveTimeScale(attacking?action.getClip().duration/attackDuration(ranged):g.moving?1.15:1).setLoop(attacking?THREE.LoopOnce:THREE.LoopRepeat,attacking?1:Infinity)
      action.clampWhenFinished=attacking;action.fadeIn(.08).play();active=name
    }
    lastAttack=g.attackSerial
    if(reduced){for(const [name,action] of Object.entries(actions))if(name!==active)action.stop();actions[active].stopFading().setEffectiveWeight(1);actions[active].time=attacking?actions[active].getClip().duration*.45:0;mixer.update(0)}else mixer.update(dt)
    axe.visible=!ranged;rifle.visible=ranged;muzzle.visible=g.traces.length>0
    root.updateMatrixWorld(true)
    return active
  }
  function dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);geometry.dispose();[wood,metal,steel,flashMat].forEach(m=>m.dispose())}
  return {root,update,dispose}
}
