// Three.js scene, shared geometry, bounded instance pools, and explicit GPU cleanup.
import * as THREE from 'three'
import { formation, formationLayout, formatCount, gateLabel, type RushState } from './engine'

export function createScene(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.25
  renderer.domElement.setAttribute('aria-label', '게이트 러시 3D 게임 화면')
  host.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#bedde6')
  scene.fog = new THREE.Fog('#bedde6', 55, 125)
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 180)
  const hemi = new THREE.HemisphereLight('#e5f9ff', '#678895', 2.6)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight('#fff1d7', 3.2)
  sun.position.set(-16, 30, 12); sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 35, bottom: -20, near: 1, far: 100 })
  sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.04
  sun.target.position.set(0, 0, -15); scene.add(sun, sun.target)
  const geometries: THREE.BufferGeometry[] = []
  const textures: THREE.Texture[] = []
  const materials: THREE.Material[] = []
  const labelMaterials = new Set<THREE.SpriteMaterial>()
  const box = new THREE.BoxGeometry(1, 1, 1); geometries.push(box)
  const sphere = new THREE.SphereGeometry(1, 10, 8); geometries.push(sphere)
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12); geometries.push(cylinder)
  const mat = (color: string | number, metalness = 0, roughness = 0.65) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness }); materials.push(m); return m
  }
  const palette = {
    road: mat('#e3e9e7'), edge: mat('#fafff6'), dark: mat('#20394a', 0.35), blue: mat('#3979e2', 0.3),
    cyan: mat('#7af3ef', 0.2), white: mat('#f1f7ee'), orange: mat('#f46f51', 0.1), yellow: mat('#ffcf68'),
    water: mat('#77b9c7', 0.35, 0.4), side: mat('#8da5aa'), teal: mat('#2cbea3'), red: mat('#ed796d'),
  }
  function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number, shadow = true) {
    const object = new THREE.Mesh(geometry, material)
    object.position.set(x, y, z); object.scale.set(sx, sy, sz); object.castShadow = shadow; object.receiveShadow = true
    parent.add(object); return object
  }
  function label(text: string, color = '#ffffff', width = 3.6, height = 1.6) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 192
    const ctx = canvas.getContext('2d')!
    ctx.font = `900 ${text.length > 6 ? 74 : text.length > 4 ? 100 : 138}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillStyle = color; ctx.fillText(text, 256, 103)
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }); labelMaterials.add(material)
    const sprite = new THREE.Sprite(material); sprite.scale.set(width, height, 1); sprite.userData.text = text; return sprite
  }
  function updateLabel(sprite: THREE.Sprite, text: string) {
    if (sprite.userData.text === text) return
    const canvas = sprite.material.map!.image as HTMLCanvasElement, ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, 512, 192); ctx.font = `900 ${text.length > 6 ? 74 : text.length > 4 ? 100 : 138}px system-ui, sans-serif`
    ctx.fillText(text, 256, 103); sprite.material.map!.needsUpdate = true; sprite.userData.text = text
  }
  function removeObject(object: THREE.Object3D) {
    object.traverse(child => {
      if (child instanceof THREE.Sprite && labelMaterials.has(child.material)) {
        child.material.map?.dispose(); child.material.dispose(); labelMaterials.delete(child.material)
      }
    })
    scene.remove(object)
  }
  // A suspended causeway, with visibly moving seams and side scenery.
  mesh(scene, box, palette.water, 0, -2.5, -40, 240, 0.5, 240, false)
  mesh(scene, box, palette.side, 0, -0.7, -40, 12.5, 1.3, 120)
  mesh(scene, box, palette.road, 0, -0.05, -40, 12, 0.2, 120)
  for (const x of [-6.15, 6.15]) {
    mesh(scene, box, palette.edge, x, 0.18, -40, 0.3, 0.5, 120)
    mesh(scene, box, palette.teal, x, -0.15, -40, 0.34, 0.15, 120)
  }
  const seams = new THREE.Group(); scene.add(seams)
  for (let i = 0; i < 26; i++) {
    mesh(seams, box, palette.white, 0, 0.065, -i * 4.5, 0.1, 0.025, 1.6, false)
    for (const x of [-5.65, 5.65]) mesh(seams, box, palette.yellow, x, 0.08, -i * 4.5, 0.18, 0.04, 1.2, false)
  }
  const decor: THREE.Group[] = []
  for (let i = 0; i < 18; i++) {
    const group = new THREE.Group(); const side = i % 2 ? 1 : -1
    group.position.x = side * (11 + (i % 3) * 4)
    mesh(group, cylinder, palette.side, 0, -1.9, 0, 2 + i % 2, 0.7, 2 + i % 2)
    const h = 2.5 + i % 4 * 1.5
    mesh(group, box, i % 3 ? palette.white : palette.teal, 0, h / 2 - 1.7, 0, 1.8, h, 2)
    mesh(group, box, palette.dark, 0, h - 2, 1.02, 1.3, 0.35, 0.06)
    mesh(group, box, palette.yellow, 0, h - 1.5, 0, 2, 0.2, 2.2)
    scene.add(group); decor.push(group)
  }
  const player = new THREE.Group(); scene.add(player)
  const plate = mesh(player, cylinder, palette.blue, 0, 0.18, 0.9, 1.65, 0.24, 2.3)
  const underPlate = mesh(player, cylinder, palette.dark, 0, 0.08, 0.9, 1.5, 0.15, 2.1)
  const leader = new THREE.Group(); player.add(leader)
  mesh(leader, box, palette.blue, 0, 0.63, 1.8, 0.58, 0.7, 0.4)
  mesh(leader, sphere, palette.white, 0, 1.23, 1.8, 0.38, 0.39, 0.36)
  mesh(leader, box, palette.dark, 0, 1.26, 1.48, 0.48, 0.17, 0.13)
  for (const x of [-0.22, 0.22]) mesh(leader, box, palette.dark, x, 0.26, 1.8, 0.18, 0.4, 0.22)
  // Every cannon is visible, but each shared part takes one draw call for the entire formation.
  const gunParts = [
    { geometry: box, material: palette.blue, y: 0.43, z: 0, scale: [0.34, 0.38, 0.4] },
    { geometry: box, material: palette.white, y: 0.7, z: -0.1, scale: [0.31, 0.2, 0.5] },
    { geometry: box, material: palette.dark, y: 0.72, z: -0.48, scale: [0.13, 0.14, 0.45] },
    { geometry: box, material: palette.cyan, y: 0.72, z: -0.73, scale: [0.18, 0.18, 0.12] },
    { geometry: sphere, material: palette.yellow, y: 0.73, z: -0.88, scale: [0.15, 0.15, 0.3] },
  ].map((part, index) => {
    const instances = new THREE.InstancedMesh(part.geometry, part.material, 64)
    instances.frustumCulled = false; instances.castShadow = index < 4; instances.receiveShadow = index < 4
    player.add(instances); return { ...part, instances }
  })
  const gates = new Map<number, THREE.Group>()
  const enemies = new Map<number, THREE.Group>()
  const panelMat = (positive: boolean) => {
    const m = new THREE.MeshStandardMaterial({ color: positive ? '#2ac7a4' : '#f47c6e', transparent: true, opacity: 0.58, roughness: 0.4, depthWrite: false, side: THREE.DoubleSide })
    materials.push(m); return m
  }
  const positivePanel = panelMat(true), negativePanel = panelMat(false)
  function buildGate(gate: RushState['gates'][number]) {
    const group = new THREE.Group()
    for (const [x, op] of [[-3, gate.left], [3, gate.right]] as const) {
      const positive = op.kind === 'add' || op.kind === 'multiply'
      const trim = positive ? palette.teal : palette.red
      mesh(group, box, positive ? positivePanel : negativePanel, x, 2, 0, 5.65, 3.7, 0.1, false)
      for (const edge of [-2.8, 2.8]) mesh(group, box, trim, x + edge, 1.9, 0, 0.14, 3.8, 0.22)
      mesh(group, box, trim, x, 3.83, 0, 5.75, 0.18, 0.25)
      mesh(group, box, trim, x, 0.14, 0, 5.75, 0.15, 0.25)
      const text = label(gateLabel(op), '#ffffff', 3.9, 1.6); text.position.set(x, 2.55, 0.18); group.add(text)
      // Inlaid direction chevron on the road.
      for (const s of [-1, 1]) {
        const arrow = mesh(group, box, trim, x + s * 0.22, 0.09, 2, 0.13, 0.035, 0.7, false); arrow.rotation.y = s * 0.65
      }
    }
    scene.add(group); gates.set(gate.id, group); return group
  }
  function buildEnemy(boss: boolean) {
    const group = new THREE.Group(), body = new THREE.Group(); group.add(body)
    mesh(body, box, palette.orange, 0, 0.8, 0, 0.8, 0.85, 0.7)
    mesh(body, box, palette.dark, 0, 1.2, 0.13, 0.83, 0.3, 0.6)
    mesh(body, box, palette.yellow, 0, 1.22, 0.45, 0.57, 0.095, 0.07)
    mesh(body, box, palette.white, 0, 0.73, 0.38, 0.28, 0.22, 0.08)
    for (const x of [-0.55, 0.55]) {
      mesh(body, box, palette.orange, x, 0.74, 0, 0.25, 0.57, 0.3)
      mesh(group, box, palette.dark, x * 0.45, 0.23, 0, 0.24, 0.4, 0.34)
    }
    if (boss) {
      group.scale.setScalar(3)
      for (const x of [-0.7, 0.7]) {
        mesh(body, box, palette.dark, x, 1.25, 0.12, 0.35, 0.35, 1.1)
        mesh(body, box, palette.yellow, x, 1.25, 0.7, 0.26, 0.26, 0.13)
        const fin = mesh(body, box, palette.orange, x, 1.65, -0.2, 0.16, 0.7, 0.4); fin.rotation.z = -x * 0.4
      }
    } else group.scale.setScalar(1.3)
    const tag = label('', '#20394a', boss ? 1.6 : 1.25, boss ? 0.48 : 0.45)
    tag.position.set(0, boss ? 2.05 : 1.8, 0); group.add(tag); group.userData.hpLabel = tag
    scene.add(group); return group
  }
  const bulletGeo = new THREE.BoxGeometry(0.085, 0.085, 0.65); geometries.push(bulletGeo)
  const bulletMat = new THREE.MeshBasicMaterial({ color: '#f9e9a0', toneMapped: false }); materials.push(bulletMat)
  let bullets = new THREE.InstancedMesh(bulletGeo, bulletMat, 256); bullets.frustumCulled = false; scene.add(bullets)
  const particleMat = new THREE.MeshBasicMaterial({ color: '#ffffff' }); materials.push(particleMat)
  const particles = new THREE.InstancedMesh(box, particleMat, 240); particles.frustumCulled = false; scene.add(particles)
  const dummy = new THREE.Object3D(), color = new THREE.Color()
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h); camera.aspect = w / h
    // Keep the complete two-lane road in portrait and landscape.
    camera.fov = camera.aspect < 0.7 ? 57 : 48
    camera.position.set(0, camera.aspect < 0.7 ? 23 : 19, camera.aspect < 0.7 ? 26 : 23)
    camera.lookAt(0, 0.5, -20); camera.updateProjectionMatrix()
    renderer.domElement.dataset.cameraHeight = String(camera.position.y)
  }
  const observer = new ResizeObserver(resize); observer.observe(host); resize()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  function render(g: RushState) {
    seams.position.z = g.distance % 4.5 + 8
    decor.forEach((object, i) => { object.position.z = 15 - ((i * 7.2 + 115 - g.distance % 115) % 115) })
    player.position.x = g.x
    player.position.y = reducedMotion.matches ? 0 : Math.sin(g.time * 10) * 0.035
    const layout = formationLayout(g.guns), depth = Math.max(1.4, layout.rows * layout.spacing * 1.1)
    plate.scale.set(Math.max(0.8, layout.width / 2 + 0.25), 0.24, depth / 2 + 0.65)
    plate.position.z = depth / 2
    underPlate.scale.set(plate.scale.x * 0.95, 0.15, plate.scale.z * 0.95); underPlate.position.z = plate.position.z
    leader.position.z = Math.max(0, depth - 1.25)
    renderer.domElement.dataset.formationWidth = layout.width.toFixed(3)
    renderer.domElement.dataset.gunModels = String(layout.count)
    gunParts.forEach((part, index) => {
      if (part.instances.instanceMatrix.count < layout.count) {
        player.remove(part.instances); part.instances.dispose()
        part.instances = new THREE.InstancedMesh(part.geometry, part.material, 2 ** Math.ceil(Math.log2(layout.count)))
        part.instances.frustumCulled = false; part.instances.castShadow = index < 4; part.instances.receiveShadow = index < 4; player.add(part.instances)
      }
      part.instances.count = layout.count
      part.instances.visible = index < 4 || (g.phase === 'playing' && g.fireIn > 0.175 && !reducedMotion.matches)
      for (let i = 0; i < layout.count; i++) {
        const offset = formation(i, layout), scale = layout.scale
        dummy.position.set(offset.x, part.y * scale + 0.2, offset.back + part.z * scale + (g.fireIn > 0.16 ? 0.07 * scale : 0))
        dummy.scale.set(part.scale[0] * scale, part.scale[1] * scale, part.scale[2] * scale); dummy.rotation.set(0, 0, 0); dummy.updateMatrix()
        part.instances.setMatrixAt(i, dummy.matrix)
      }
      part.instances.instanceMatrix.needsUpdate = true
    })
    const gateIds = new Set(g.gates.map(gate => gate.id))
    for (const [id, object] of gates) if (!gateIds.has(id)) { removeObject(object); gates.delete(id) }
    for (const gate of g.gates) {
      if (gate.at - g.distance > 88) continue
      const object = gates.get(gate.id) ?? buildGate(gate)
      object.position.z = g.distance - gate.at
      object.visible = !gate.passed && gate.at - g.distance < 88
    }
    const ids = new Set(g.enemies.map(e => e.id))
    for (const [id, object] of enemies) if (!ids.has(id)) { removeObject(object); enemies.delete(id) }
    for (const enemy of g.enemies) {
      let object = enemies.get(enemy.id)
      if (!object) { object = buildEnemy(enemy.boss); enemies.set(enemy.id, object) }
      object.position.set(enemy.x, 0, g.distance - enemy.at)
      object.rotation.z = reducedMotion.matches ? 0 : Math.sin(g.time * (enemy.boss ? 4 : 10) + enemy.id) * 0.045
      object.children[0].position.y = enemy.flash > 0 ? 0.08 : 0
      if (g.time >= (object.userData.nextLabel ?? 0)) {
        updateLabel(object.userData.hpLabel, formatCount(enemy.hp)); object.userData.nextLabel = g.time + 0.12
      }
    }
    if (bullets.instanceMatrix.count < g.bullets.length) {
      scene.remove(bullets); bullets.dispose()
      bullets = new THREE.InstancedMesh(bulletGeo, bulletMat, 2 ** Math.ceil(Math.log2(g.bullets.length))); bullets.frustumCulled = false; scene.add(bullets)
    }
    bullets.count = g.bullets.length
    for (let i = 0; i < bullets.count; i++) {
      const b = g.bullets[i]; dummy.position.set(b.x, 0.73, g.distance - b.at)
      dummy.scale.set(1, 1, 1); dummy.rotation.set(0, -Math.atan2(b.vx, 62), 0); dummy.updateMatrix(); bullets.setMatrixAt(i, dummy.matrix)
    }
    bullets.instanceMatrix.needsUpdate = true
    particles.count = reducedMotion.matches ? 0 : Math.min(g.particles.length, 240)
    for (let i = 0; i < particles.count; i++) {
      const p = g.particles[i]; dummy.position.set(p.x, Math.max(0.1, p.y), g.distance - p.at); dummy.scale.setScalar(Math.min(0.18, p.life * 0.4)); dummy.rotation.set(p.life * 8, p.life * 3, 0); dummy.updateMatrix()
      particles.setMatrixAt(i, dummy.matrix); particles.setColorAt(i, color.setHex(p.color))
    }
    particles.instanceMatrix.needsUpdate = true
    if (particles.instanceColor) particles.instanceColor.needsUpdate = true
    renderer.domElement.dataset.labelTextures = String(labelMaterials.size)
    renderer.render(scene, camera)
  }
  function dispose() {
    observer.disconnect(); renderer.setAnimationLoop(null)
    geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose())
    labelMaterials.forEach(m => { m.map?.dispose(); m.dispose() }); labelMaterials.clear()
    gunParts.forEach(part => part.instances.dispose())
    bullets.dispose(); particles.dispose(); sun.shadow.dispose()
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove()
  }
  return { render, dispose, renderer }
}
