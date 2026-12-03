// Repackage the official, self-contained Quaternius glTF downloads as local binary GLB assets.
// Usage: node scripts/pack-gaterush-models.mjs <download-directory>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
const input = process.argv[2]
if (!input) throw new Error('Supply the directory containing the five original glTF downloads.')
const output = resolve('src/pages/GateRushGame/assets/models')
mkdirSync(output, {recursive:true})
for (const name of ['hero','mech','scout','heavy','drone']) {
  const gltf = JSON.parse(readFileSync(join(input,`${name}.gltf`),'utf8'))
  if (gltf.buffers.length !== 1 || !gltf.buffers[0].uri.startsWith('data:')) throw new Error('Expected one embedded buffer')
  const binary = Buffer.from(gltf.buffers[0].uri.split(',')[1],'base64')
  delete gltf.buffers[0].uri
  const json = Buffer.from(JSON.stringify(gltf)), jsonSize = Math.ceil(json.length/4)*4, binarySize = Math.ceil(binary.length/4)*4
  const result = Buffer.alloc(12+8+jsonSize+8+binarySize)
  result.writeUInt32LE(0x46546c67,0); result.writeUInt32LE(2,4); result.writeUInt32LE(result.length,8)
  result.writeUInt32LE(jsonSize,12); result.writeUInt32LE(0x4e4f534a,16); result.fill(0x20,20,20+jsonSize); json.copy(result,20)
  result.writeUInt32LE(binarySize,20+jsonSize); result.writeUInt32LE(0x004e4942,24+jsonSize); binary.copy(result,28+jsonSize)
  writeFileSync(join(output,`${name}.glb`),result)
  console.log(`${name}: ${result.length} bytes, ${gltf.animations?.length??0} animation clips`)
}
