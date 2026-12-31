import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {PerspectiveCamera} from 'three'
import {makeMap,contains,slide} from '../src/navigation.js'
const field=JSON.parse(readFileSync(new URL('../assets/field.json',import.meta.url)))
const map=makeMap(new PerspectiveCamera(),field)
map.calibrate({fov:38,height:1.78,horizon:282})
const poly=field.walkable
for(const p of [...poly,field.spawn,field.farmer.feet]){
 const [x,y]=map.pixel(map.ground(p))
 assert(Math.hypot(p[0]-x,p[1]-y)<1e-6)
}
for(const p of [[342,591],[96,712],[1150,410],[855,602],[600,893],[1450,445]])assert(!contains(poly,p))
let seed=5
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
let feet=field.spawn
for(let n=0;n<50000;n++){
 if(n%50===0)feet=field.spawn
 const r=random()*2*Math.PI,s=random()*120
 const next=slide(poly,feet,Math.sin(r)*s,Math.cos(r)*s)
 assert(contains(poly,next))
 feet=next
}
for(const route of [
 [[710,620],[670,500],[580,442],[489,424],[327,413],[200,403]],
 [[816,698],[934,602],[1037,548],[1162,510],[1299,474],[1380,453]]
]){
 feet=field.spawn
 for(const dest of route){
  for(let i=0;i<1500;i++){
   const dx=dest[0]-feet[0],dy=dest[1]-feet[1],n=Math.hypot(dx,dy)
   if(n<4)break
   feet=map.advance(feet,dx/n,dy/n,1.32/60)
   assert(contains(poly,feet))
  }
  console.log(dest,feet)
  assert(Math.hypot(feet[0]-dest[0],feet[1]-dest[1])<4)
 }
}
for(const start of [field.spawn,[200,403],[1380,453]]){
 for(let i=0;i<1000;i++){
   const end=[180+random()*1230,397+random()*488]
   if(!contains(poly,end))continue
   const path=map.route(start,end)
   assert.deepEqual(path.at(-1),end)
   let a=start
   for(const b of path){
     for(let k=1;k<=100;k++)assert(contains(poly,a.map((x,j)=>x+(b[j]-x)*k/100)))
     a=b
   }
 }
}
console.log("Navigation OK")
