import { Vector3, Plane, Raycaster, MathUtils } from 'three'

const cross = (x,y,u,v) => x*v-y*u
const length = Math.hypot
export function contains(poly,[x,y]) {
  let inside=false
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[j], [c,d]=poly[i]
    if((b>y)!==(d>y) && x<(c-a)*(y-b)/(d-b)+a) inside=!inside
  }
  return inside
}

// Split a motion at every intersection. A concave corner may have two hits
// even if the whole step starts and ends inside.
function sweep(poly,point,dx,dy) {
  const [x,y]=point
  const hits=[]
  for(let i=0;i<poly.length;i++){
    const [a,b]=poly[i], [c,d]=poly[(i+1)%poly.length]
    const u=c-a,v=d-b, det=cross(dx,dy,u,v)
    if(Math.abs(det)<1e-11) continue
    const t=cross(a-x,b-y,u,v)/det, s=cross(a-x,b-y,dx,dy)/det
    if(t>=0 && t<=1 && s>=-1e-9 && s<=1+1e-9) hits.push({t,u,v})
  }
  hits.sort((a,b)=>a.t-b.t)
  const at=t=>[x+dx*t,y+dy*t]
  for(let i=0;i<hits.length;i++) {
    const {t,u,v}=hits[i], end=hits[i+1]?.t??1
    if(end-t>1e-10 && !contains(poly,at((t+end)*.5))){
      return {point:at(Math.max(0,t-.0001/length(dx,dy))),t,u,v}
    }
  }
  return {point:contains(poly,at(1))?at(1):point,t:1}
}

export function slide(poly,point,dx,dy) {
  for(let k=0;k<4;k++){
    const hit=sweep(poly,point,dx,dy)
    point=hit.point
    if(hit.t===1) break
    const {u,v,t}=hit
    const along=(1-t)*(dx*u+dy*v)/(u*u+v*v)
    dx=u*along;dy=v*along
    if(length(dx,dy)<.0001) break
  }
  return point
}

export function makeMap(camera,{imageSize:[w,h],walkable}) {
  const ray=new Raycaster(), floor=new Plane(new Vector3(0,1,0),0)
  function calibrate({fov,horizon,height}){
    camera.aspect=w/h
    camera.fov=fov
    camera.position.set(0,height,0)
    camera.rotation.x=-Math.atan((1-2*horizon/h)*Math.tan(MathUtils.degToRad(fov*.5)))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }
  function ground([x,y]){
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera)
    return ray.ray.intersectPlane(floor,new Vector3())
  }
  function pixel(pos){
    const p=pos.clone().project(camera)
    return [(p.x+1)*w*.5,(1-p.y)*h*.5]
  }
  function advance(feet,ux,uy,meters) {
    const [x,y]=feet, origin=ground(feet)
    const axis=ground([x+ux,y+uy]).sub(origin).normalize()
    const [a,b]=pixel(origin.clone().addScaledVector(axis,meters))
    let next=slide(walkable,feet,a-x,b-y)
    // A horizontal slide can become a long step in depth. Limit world speed.
    const delta=ground(next).sub(origin)
    if(delta.length()>meters+.00001){
      const [i,j]=pixel(delta.setLength(meters).add(origin))
      next=slide(walkable,feet,i-x,j-y)
    }
    return next
  }
  // Ground projection preserves straight segments. Test visibility in image
  // space, but measure route costs in metres so distant paths aren't favoured.
  const insideNear=([x,y])=>{
    for(const r of [2,.5,.02]){
      for(let i=0;i<32;i++){
        const a=i*Math.PI/16,p=[x+r*Math.cos(a),y+r*Math.sin(a)]
        if(contains(walkable,p))return p
      }
    }
  }
  const corners=walkable.map(insideNear).filter(Boolean)
  const visible=(a,b)=>sweep(walkable,a,b[0]-a[0],b[1]-a[1]).t===1
  function destination(p){
    if(contains(walkable,p))return p
    // Allow a small picking tolerance on the narrow bridge.
    let best=24,point
    walkable.forEach(([x,y],i)=>{
      const [u,v]=walkable[(i+1)%walkable.length],dx=u-x,dy=v-y
      const t=MathUtils.clamp(((p[0]-x)*dx+(p[1]-y)*dy)/(dx*dx+dy*dy),0,1)
      const q=[x+t*dx,y+t*dy],d=length(q[0]-p[0],q[1]-p[1])
      if(d<best){best=d;point=insideNear(q)}
    })
    return point
  }
  function route(start,click){
    const goal=destination(click)
    if(!goal)return []
    if(visible(start,goal))return [goal]
    const nodes=[start,goal,...corners],world=nodes.map(ground)
    const costs=nodes.map(()=>Infinity),prev=[],visited=new Set()
    costs[0]=0
    while(true){
      let i=-1
      for(let j=0;j<nodes.length;j++)
        if(!visited.has(j)&&costs[j]<(costs[i]??Infinity))i=j
      if(i<0)return []
      if(i===1)break
      visited.add(i)
      nodes.forEach((b,j)=>{
        if(visited.has(j))return
        const c=costs[i]+world[i].distanceTo(world[j])
        if(c<costs[j]&&visible(nodes[i],b)){costs[j]=c;prev[j]=i}
      })
    }
    const points=[]
    for(let i=1;i;i=prev[i])points.unshift(nodes[i])
    return points
  }
  return {calibrate,ground,pixel,advance,route}
}
