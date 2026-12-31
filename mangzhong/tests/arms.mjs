// CPU-only regression check for wrist travel. No screenshots or texture decoding.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {createActor} from '../src/dispatcher.js'
import {settings as cfg} from '../src/debug.js'
globalThis.self=globalThis
const loader=new GLTFLoader()
loader.register(()=>({name:'TestTexture',loadTexture:async()=>new T.Texture()}))
const b=fs.readFileSync(new URL('../assets/Dispatcher.glb',import.meta.url))
const gltf=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
const actor=createActor(gltf,new T.Scene()),rig=actor.rig
const v=()=>new T.Vector3()
const obj=name=>rig.getObjectByName(name)
const pos=name=>obj(name).getWorldPosition(v()).sub(actor.root.position)


function sample(speed,armSwing){
  actor.reset()
  const settings={...cfg,armSwing}
  actor.animate(1/60,0,0,settings)
  const left=[],right=[]
  for(let i=0;i<60+Math.ceil(60*1.30/speed);i++){
    const d=speed/60
    actor.root.position.z+=d
    actor.animate(1/60,d,0,settings)
    if(i>=60){
      left.push(pos('HandL').z)
      right.push(pos('HandR').z)
    }
  }
  const span=a=>Math.max(...a)-Math.min(...a)
  const L=span(left),R=span(right)
  assert(Math.abs(L-R)<.025)
  assert(span(left.map((x,i)=>x+right[i]))<.25*(L+R))
  console.log({speed,armSwing,L,R})
  return (L+R)/2
}
const slow=sample(.65,1),fast=sample(1.68,1)
assert(slow<fast*.65&&fast>.31&&fast<.40)
assert(sample(1.68,.6)<fast&&sample(1.68,1.3)>fast)
