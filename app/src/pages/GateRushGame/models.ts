// Locally bundled CC0 Quaternius actors, independent skeletons and deterministic animation clocks.
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import heroUrl from './assets/models/hero.glb?url'
import mechUrl from './assets/models/mech.glb?url'
import scoutUrl from './assets/models/scout.glb?url'
import heavyUrl from './assets/models/heavy.glb?url'
import droneUrl from './assets/models/drone.glb?url'

type Kind = 'hero' | 'mech' | 'scout' | 'heavy' | 'drone'
const urls: Record<Kind,string> = { hero:heroUrl, mech:mechUrl, scout:scoutUrl, heavy:heavyUrl, drone:droneUrl }
export type Actor = { root: THREE.Group; update: (time:number, moving:boolean) => void; dispose: () => void }
export async function loadActors() {
  const loader = new GLTFLoader(), loaded: GLTF[] = []
  // Wait for every request to settle before releasing any partially loaded resources on failure.
  const results = await Promise.allSettled(Object.entries(urls).map(async ([kind,url]) => {
    const asset = await loader.loadAsync(url); loaded.push(asset); return [kind,asset] as const
  }))
  function dispose() {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
    loaded.forEach(asset => asset.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        geometries.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          materials.add(material)
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
        }
      }
      if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose()
    }))
    geometries.forEach(g=>g.dispose()); materials.forEach(m=>m.dispose()); textures.forEach(t=>t.dispose())
  }
  if (results.some(r=>r.status==='rejected')) { dispose(); throw new Error('Character assets failed to load') }
  const assets = Object.fromEntries(results.map(result => (result as PromiseFulfilledResult<readonly [string,GLTF]>).value)) as Record<Kind,GLTF>
  function create(kind:Kind, height:number, facing:number):Actor {
    const asset = assets[kind], model = clone(asset.scene), root = new THREE.Group()
    model.updateMatrixWorld(true)
    const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3())
    const scale = height / size.y
    model.scale.multiplyScalar(scale); model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale)
    const pivot = new THREE.Group(); pivot.add(model); pivot.rotation.y = facing; root.add(pivot)
    model.traverse(object => { if (object instanceof THREE.Mesh) { object.castShadow=true; object.receiveShadow=true; object.frustumCulled=false } })
    const mixer = new THREE.AnimationMixer(model)
    const idle = asset.animations.find(clip=>clip.name === (kind==='hero'?'Idle_Gun':'Idle')) ?? asset.animations.find(clip=>clip.name==='Flying_Idle') ?? asset.animations[0]
    const motion = asset.animations.find(clip=>clip.name === (kind==='hero'?'Run_Gun_Shoot':'Walk')) ?? asset.animations.find(clip=>clip.name==='Fast_Flying') ?? idle
    const idleAction = mixer.clipAction(idle).play(), moveAction = motion===idle ? idleAction : mixer.clipAction(motion).play()
    let lastMoving:boolean|null = null
    return { root, update(time,moving) {
      if (moving!==lastMoving) { idleAction.setEffectiveWeight(moving && moveAction!==idleAction ? 0 : 1); moveAction.setEffectiveWeight(moving || moveAction===idleAction ? 1 : 0); lastMoving=moving }
      mixer.setTime(time)
    }, dispose() { mixer.stopAllAction(); mixer.uncacheRoot(model); model.traverse(object=>{if(object instanceof THREE.SkinnedMesh)object.skeleton.dispose()}) } }
  }
  return {create,dispose}
}
