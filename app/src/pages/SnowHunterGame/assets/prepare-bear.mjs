// Bake a grounded skeletal collapse into the licensed bear GLB. Run from app/:
// node src/pages/SnowHunterGame/assets/prepare-bear.mjs
import {readFile,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const path=fileURLToPath(new URL('polar-bear.glb',import.meta.url)),raw=await readFile(path)
const jsonLength=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+jsonLength)),original=doc.extras?.snowHunterDeath??{
  bytes:doc.buffers[0].byteLength,views:doc.bufferViews.length,accessors:doc.accessors.length,
  sourceSha256:createHash('sha256').update(raw).digest('hex')
}
const server=await createServer({root:fileURLToPath(new URL('../../../../',import.meta.url)),server:{host:'127.0.0.1',port:0},logLevel:'silent'})
let browser,tracks
try{
  await server.listen();browser=await chromium.launch({headless:true})
  const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`)
  tracks=await page.evaluate(async()=>{
    const [T,{GLTFLoader}]=await Promise.all([import('/node_modules/.vite/deps/three.js'),import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')])
    const asset=await new GLTFLoader().loadAsync('/src/pages/SnowHunterGame/assets/polar-bear.glb'),model=asset.scene
    const bones=[],meshes=[];model.traverse(o=>{if(o.isBone)bones.push(o);if(o.isSkinnedMesh)meshes.push(o)})
    const rest=new Map(bones.map(b=>[b.name,{q:b.quaternion.clone(),p:b.position.clone()}])),root=model.getObjectByName('Root')
    const point=new T.Vector3(),rotation=new T.Quaternion()
    function bottom(){model.updateMatrixWorld(true);let y=Infinity;for(const mesh of meshes){mesh.skeleton.update();for(let i=0;i<mesh.geometry.attributes.position.count;i++)y=Math.min(y,mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y)}return y}
    const ground=bottom()
    // One continuous weight transfer: leading foreleg gives way, shoulders
    // descend before the pelvis, then a short impact and a relaxed head settle.
    const keys=[
      [0,0,0,0,0,0,0], [.14,-.025,.05,.2,.02,-.07,-.025], [.34,-.12,.12,.78,.14,.04,-.15],
      [.55,-.43,.1,1,.52,.13,-.23], [.82,-1.25,.03,1,1,.25,-.12],
      [.98,-1.34,.02,.98,1.03,.42,-.08], [1.16,-1.28,.015,1,1,.46,-.1],
      [1.5,-1.31,.015,1,1,.43,-.1], [1.9,-1.31,.015,1,1,.43,-.1]
    ]
    const times=Array.from({length:115},(_,i)=>i/60),out=bones.map(b=>({name:b.name,path:'rotation',times,values:[]}))
    const positions=['Root','Chest','Spine'].map(name=>({name,path:'translation',times,values:[]}));out.push(...positions)
    for(const time of times){
      let index=1;while(index<keys.length-1&&time>keys[index][0])index++
      const a=keys[index-1],b=keys[index],prev=keys[Math.max(0,index-2)],next=keys[Math.min(keys.length-1,index+1)],duration=b[0]-a[0],u=Math.max(0,Math.min(1,(time-a[0])/duration))
      const [roll,pitch,front,hind,head,shoulder]=a.slice(1).map((v,i)=>{const k=i+1,m0=index===1?0:(b[k]-prev[k])/(b[0]-prev[0]),m1=index===keys.length-1?0:(next[k]-a[k])/(next[0]-a[0]);return (2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*duration*m0+(-2*u**3+3*u*u)*b[k]+(u**3-u*u)*duration*m1})
      for(const bone of bones){bone.quaternion.copy(rest.get(bone.name).q);bone.position.copy(rest.get(bone.name).p)}
      function turn(name,x,y=0,z=0){model.getObjectByName(name).quaternion.multiply(rotation.setFromEuler(new T.Euler(x,y,z)))}
      turn('Root',0,0,roll);turn('Hips',pitch,0,-shoulder*.16);turn('Spine',pitch*.3,0,shoulder*.35);turn('Chest',pitch*.45,0,shoulder)
      model.getObjectByName('Chest').position.y-=front*.08;model.getObjectByName('Spine').position.y-=front*.035
      for(const [side,factor] of [['L',1],['R',.78]]){
        const buckle=side==='L'?front:Math.max(0,(front-.15)/.85)
        turn(`Front_Upper_${side}`,buckle*1.05*factor,0,buckle*(side==='L'?-.1:.2))
        turn(`Front_Lower_${side}`,-buckle*1.5*factor);turn(`Front_Pastern_${side}`,buckle*.3)
        turn(`Hind_Upper_${side}`,-hind*.7*factor,0,hind*(side==='L'?-.12:.16))
        turn(`Hind_Lower_${side}`,hind*1.08*factor);turn(`Hind_Pastern_${side}`,-hind*.25)
      }
      turn('Neck1',head*.65,0,head*.18);turn('Neck2',head*.35);turn('Head',head*.4,0,-head*.16)
      root.position.x+=front*.12;root.position.z+=front*.08
      // Keep the actual deformed skin on the snow, including the largest bears.
      root.position.y+=ground-bottom()
      for(let i=0;i<bones.length;i++)out[i].values.push(...bones[i].quaternion.toArray())
      for(const track of positions)track.values.push(...model.getObjectByName(track.name).position.toArray())
    }
    return out
  })
}finally{await browser?.close();await server.close()}

doc.bufferViews=doc.bufferViews.slice(0,original.views);doc.accessors=doc.accessors.slice(0,original.accessors)
doc.animations=doc.animations.filter(a=>a.name!=='Death');doc.extras={...doc.extras,snowHunterDeath:original}
let binary=Buffer.from(raw.subarray(28+jsonLength,28+jsonLength+original.bytes))
function accessor(values,type){
  const padding=Buffer.alloc((4-binary.length%4)%4),offset=binary.length+padding.length,data=Buffer.from(new Float32Array(values).buffer)
  binary=Buffer.concat([binary,padding,data]);const view=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})
  const id=doc.accessors.length,components=type==='VEC4'?4:type==='VEC3'?3:1
  doc.accessors.push({bufferView:view,componentType:5126,count:values.length/components,type,...(type==='SCALAR'?{min:[Math.min(...values)],max:[Math.max(...values)]}:{})});return id
}
const animation={name:'Death',samplers:[],channels:[]},time=accessor(tracks[0].times,'SCALAR')
for(const track of tracks){const node=doc.nodes.findIndex(n=>n.name===track.name);if(node<0)throw Error(`Missing bone ${track.name}`)
  const sampler=animation.samplers.length;animation.samplers.push({input:time,output:accessor(track.values,track.path==='rotation'?'VEC4':'VEC3'),interpolation:'LINEAR'});animation.channels.push({sampler,target:{node,path:track.path}})
}
doc.animations.push(animation);doc.buffers[0].byteLength=binary.length
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
const header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+binary.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16)
const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(binary.length);binHeader.writeUInt32LE(0x004e4942,4)
await writeFile(path,Buffer.concat([header,json,binHeader,binary]))
console.log(`Baked Death: ${tracks.length} tracks, ${tracks[0].times.length} poses, ${binary.length+json.length+28} bytes`)
