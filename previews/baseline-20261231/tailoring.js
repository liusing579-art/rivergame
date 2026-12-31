import * as T from 'three'

// Coordinates of the supplied bind pose in mm. Each row is a horizontal
// section [height, centre X, centre Z, half width, half depth, ...atlas data].
// The two halves share normals but have separate UV islands on nv sanshi.
const {sin,cos,PI,abs,pow}=Math
const {clamp,lerp,smoothstep:smooth}=T.MathUtils
const power=(a,n)=>Math.sign(a)*pow(abs(a),n)
const bell=(x,width)=>Math.exp(-(x*x)/(width*width))
const atlasY=y=>13+(1667-y)*.581
function tailor(mesh,uniform){
  const name=mesh.name,sign=name.endsWith('L')?1:-1
  const positions=[],uv=[],weights=[],joints=[],colors=[],indices=[],seams=[],profile=[]
  const joint=Object.fromEntries(mesh.skeleton.bones.map((b,i)=>[b.name,i]))
  const limb=k=>joint[k+name.at(-1)]
  function loft(rows,fit,{count=20,steps=2,shape=1}={}){
    const start=positions.length/3
    const last=(rows.length-1)*steps
    for(let i=0;i<=last;i++){
      const n=Math.min(rows.length-2,Math.floor(i/steps)),t=i/steps-n
      const r=rows[n].map((a,k)=>T.MathUtils.lerp(a,rows[n+1][k],t))
      const [y,cx,cz,rx,rz]=r
      for(const front of [1,-1]){
        for(let j=0;j<=count;j++){
          const angle=j*PI/count
          const u=power(cos(angle),shape),v=front*power(sin(angle),shape)
          const p={x:cx+rx*u,y,z:cz+rz*v,u,v,front:front>0,angle:angle*front,
            shade:1,skin:[0],s:0,t:atlasY(y)}
          fit(p,r)
          const [a,b=0,m=0]=p.skin
          joints.push(a,b,0,0);weights.push(1-m,m,0,0)
          positions.push(p.x*.001,p.y*.001,p.z*.001)
          uv.push(p.s/1536,p.t/1024)
          profile.push((p.sideS??p.s)/1536,(p.sideT??p.t)/1024,p.mix??0)
          colors.push(p.shade,p.shade,p.shade)
          const k=positions.length/3-1,h=k-2*(count+1)
          if(i && j){
            if(front>0) indices.push(h-1,h,k,h-1,k,k-1)
            else indices.push(h-1,k,h,h-1,k-1,k)
          }
        }
      }
      const base=start+i*(count+1)*2
      seams.push([base,base+count+1],[base+count,base+count*2+1])
    }
  }

  if(name.startsWith('Sleeve')){
    // Custom cuff, elbow folds and rounded shoulder cap. Sample the full
    // sleeve on both the front and rear of the turnaround.
    const rows=[
      [1394,153,0,7,11,240,250],[1378,160,0,40,48,222,252],
      [1347,172,0,56,65,214,247],[1290,186,0,59,68,201,237],
      [1180,216,0,52,55,185,232],[1154,222,-3,55,59,182,226],
      [1133,225,-4,51,53,179,222],[1115,230,-5,55,55,174,220],
      [1086,238,-3,53,54,167,210],[1066,242,0,54,52,163,204],
      [985,261,0,46,49,152,188],[948,271,0,49,45,146,179],
      [923,275,0,40,39,143,172],[918,276,0,43,41,141,172],
      [887,283,0,41,38,141,164],[883,283,0,39,35,142,164],
      [882,283,0,6,6,147,153]]
    loft(rows,(p,[y,cx,z,rx,rz,lo,hi])=>{
      const flex=(1-smooth(y,1040,1200)),s=p.u
      const wrinkle=(bell(y-1110,70)+bell(y-973,43))*sin(y*.144+p.v*2.3+s)*2.8
      p.x=p.x*sign+p.u*wrinkle
      p.z+=p.v*wrinkle
      p.y+=smooth(1040-y,0,92)*s*8
      const a=(lo+hi)/2-(hi-lo)*s*.5
      p.s=p.front?(sign>0?626-a:a):(sign>0?909+a:1536-a)
      p.t=Math.min(464,Math.max(183,p.t))
      if(p.t<207){
        const edge=226-(p.t-183)*.67
        if(p.front)p.s=sign<0?Math.max(edge,p.s):Math.min(625-edge,p.s)
        else p.s=sign<0?Math.min(1533-edge,p.s):Math.max(912+edge,p.s)
      }
      if(p.t>296 && p.t<404 && !p.front){
        const edge=1138-(p.t-330)*.41
        p.s=sign>0?Math.min(p.s,edge):Math.max(p.s,1536-(edge-910))
      }
      p.skin=[limb('Arm'),limb('Forearm'),flex]
      p.shade=.88+.12*smooth(s,-.9,-.1)
    })
  }
  if(name==='Jacket'){
    loft([
      [1452,0,0,65,64],[1449,0,0,69,69],[1414,0,0,78,76],[1403,0,0,85,79],
      [1386,0,0,140,95],[1368,0,0,172,105],[1340,0,0,178,111],
      [1300,0,3,172,119],[1250,0,9,164,129],[1208,0,7,157,121],
      [1150,0,0,147,112],[1101,0,0,143,106],[1086,0,0,147,111],
      [1072,0,0,144,105],[1059,0,0,148,108],[1002,0,0,168,123],
      [931,0,0,182,135],[919,0,0,185,136],[901,0,0,185,136],[900,0,0,1,1]
    ],p=>{
      const f=bell(p.y-1110,100)*sin(p.y*.092+p.u*3.5)*3+sin(p.angle*14+.02*p.y)*1.3
      p.x+=f*p.u;p.z+=f*p.v
      p.skin=[joint.Hips,joint.Spine,smooth(p.y,918,1170)]
      p.s=p.front?315+p.x*.546:1224-p.x*.543
      p.t=Math.min(457,p.t)
      if(p.y>=1400 && p.front)p.t=Math.max(161,p.t+14)
      if(p.y>=1400 && !p.front)p.t=Math.max(160,p.t)
      if(p.t<193){
        const w=38+smooth(p.t,165,193)*52
        const center=p.front?315:1224
        p.s=center+clamp(p.s-center,-w,w)
      }
      if(p.t>275){
        const w=clamp(63+.52*(p.t-338),64,94)
        const center=p.front?315:1224
        const width=lerp(84,w,smooth(p.t,275,318))
        p.s=center+clamp(p.s-center,-width,width)
        // On the turnaround the pouch overlaps the hem. Sample clean
        // fabric across the zip underneath the separate animated bag.
        if(p.front && p.s<285){
          p.mix=smooth(p.t,380,406)*smooth(285-p.s,0,14)
          p.sideS=351+p.v*24
        }
        if(!p.front && p.s>1284)p.s=Math.min(p.s,1290)
      }
      if(abs(p.u)>.74){
        const mask=smooth(abs(p.u),.74,.94)*smooth(p.t,281,314)
        p.mix=Math.max(p.mix??0,mask)
        p.sideS=353+18*p.v
      }
      p.shade=.98-.21*bell(p.y-1080,8)-.16*bell(p.y-1400,10)
      if(!p.front)p.shade-=.34*bell(p.x,53)*bell(p.y-1380,121)
    },{count:32,shape:.87})
  }
  if(name.startsWith('Trousers')){
    loft([
      [959,81,0,70,73,328,394],[902,82,-3,90,101,327,405],
      [860,84,-5,93,113,327,409],[805,87,-3,91,114,328,410],
      [712,90,1,90,107,331,412],[689,91,1,90,106,332,412],
      [624,93,1,84,97,338,409],[567,95,4,76,81,341,404],
      [517,97,8,70,78,346,400],[494,98,9,74,82,348,403],
      [470,99,10,72,78,349,404],[439,100,5,76,79,350,405],
      [416,101,2,73,75,351,406],[358,104,-3,76,79,351,410],
      [273,108,-2,69,74,355,410],[209,111,-1,68,71,357,409],
      [173,113,0,72,75,358,408],[156,114,-3,76,73,359,409],
      [132,115,-1,69,70,361,410],[113,116,0,66,67,365,406],[112,116,0,5,6,372,379]
    ],(p,[y,cx,z,rx,rz,lo,hi])=>{
      const s=p.u
      const amount=3*bell(y-464,65)+3.8*bell(y-165,66)+1.25
      const f=amount*(sin(y*.11+p.u*3.1+sign)*.76+cos(p.angle*9+y*.017)*.5)
      p.x=p.x*sign+p.u*f;p.z+=p.v*f
      const a=(lo+hi)*.5+s*(hi-lo)*.5
      p.s=p.front?(sign>0?a:627-a):(sign>0?1536-a:910+a)
      p.t=Math.max(464,Math.min(p.t,911))
      if(sign<0 && p.t<560){
        const k=1-smooth(p.t,514,555)
        p.s=lerp(p.s,p.front?286-15*s:1262+20*s,k)
      }
      p.shade=(.76+.24*smooth(s,-1,-.29))*(1-.28*bell(y-902,35))
      p.skin=y>775?[joint.Hips,limb('Thigh'),1-smooth(y,775,917)]:[limb('Thigh'),limb('Shin'),1-smooth(y,392,546)]
    },{shape:.91})
    // Welt and flap of each cargo pocket, weighted to the thigh.
    loft([[711,174,1,5,60],[701,177,1,10,66],[663,175,1,9,65],[657,174,1,6,62],
      [650,171,1,8,62],[541,164,1,8,58],[533,161,1,4,55]],p=>{
      p.x*=sign;p.skin=[limb('Thigh')]
      p.s=768-p.v*31;p.t=555+(711-p.y)*.49
      p.shade=.82
    },{shape:.4,count:10})
  }
  if(name.startsWith('Boot')){
    loft([[150,117,0,51,57],[110,117,1,54,63],[90,117,8,55,79],[72,117,35,57,112],
      [62,117,47,58,119],[47,117,57,59,128],[34,117,57,60,130],[31,117,57,61,131],
      [16,117,57,61,131],[7,117,57,59,129],[5,117,57,54,121],[5,117,57,1,1]],p=>{
      p.skin=[limb('Foot')]
      p.x*=sign
      p.s=p.front?(sign>0?389:232)+p.u*24:(sign>0?1144:1303)-p.u*24
      p.t=Math.min(978,atlasY(p.y))
      p.sideS=765-p.z*.466
      p.sideT=clamp(978-p.y*.51,929,977)
      p.mix=smooth(abs(p.u),.38,.85)
      p.y+=smooth(p.z,125,190)*11+smooth(-p.z,50,75)*4
      if(p.y<32)p.shade=.78
    },{shape:.8,steps:1})
  }
  if(name.startsWith('Palm')){
    // Thumb opposition and a progressively curled row of four fingers.
    const skin=p=>{
      p.skin=[limb('Hand')]
      p.x*=sign
      p.s=146+5*p.u;p.t=489+6*p.v
      p.shade=.92+.08*p.v
    }
    loft([[912,281,0,22,25],[875,285,0,23,28],[844,289,2,20,36],
      [814,290,3,17,37],[804,290,4,11,32]],skin,{count:10})
    for(let d=0;d<4;d++){
      const bottom=[750,735,739,750][d],z=-23+d*17
      loft([[822,291,z,10,9],[801,290,z,9.7,8.1],[777,287,z+1,8.8,7.8],
        [bottom+9,280,z+3,7.1,6.7],[bottom+3,277,z+4,6.2,5.6],[bottom,275,z+4,2,2]],skin,{count:6,steps:1})
    }
    loft([[858,282,21,11,9],[836,279,36,12,12],[812,276,44,10,10],[790,273,46,9,9],
      [783,271,45,6,5],[782,271,45,1,1]],skin,{count:7})
  }
  if(name==='Satchel'){
    // Move the bag to the rear of the right hip so that the swinging hand
    // clears the flap. The worn canvas, straps and clasps come from the atlas.
    loft([[999,0,0,68,28,412],[987,0,0,79,41,419],[955,0,0,82,46,438],
      [925,0,0,81,46,454],[918,0,0,82,44,458],[908,0,0,81,42,463],
      [822,0,0,78,41,508],[807,0,0,70,36,515],[802,0,0,52,29,518],[801,0,0,1,1,519]],(p,r)=>{
      const x=p.x,z=p.z
      p.x=-176+x*.83+z*.558+(p.y-900)*.105
      p.z=-108-x*.558+z*.83
      p.skin=[joint.Hips]
      p.s=212+p.u*(p.y<824?22:29)
      p.t=r[5]
      p.mix=smooth(abs(p.u),.88,.995)
      p.sideS=220+p.v*16
      p.sideT=420+(998-p.y)*.36
      p.shade=p.front?.68:1
    },{shape:.39})
  }
  if(name==='Head_1'){
    loft([[1678,0,0,1,1,13],[1670,0,0,36,45,17],[1652,0,-1,61,72,26],
      [1620,0,0,79,93,44],[1583,0,1,84,101,65],[1557,0,1,82,99,80],
      [1542,0,4,81,100,88],[1525,0,9,77,94,98],[1517,0,13,74,90,103],
      [1506,0,17,70,85,110],[1494,0,24,66,78,116],[1478,0,31,55,68,125],
      [1462,0,46,40,52,134],[1455,0,64,28,29,137],[1451,0,65,2,2,138]],(p,r)=>{
      p.skin=[joint.Head]
      if(p.front){
        const y=p.y,x=p.x
        p.z+=bell(x,13)*(bell(y-1521,10)*15+bell(y-1536,19)*6)
          +3*bell(y-1494,7)*bell(x,21)-5*bell(abs(x)-28,18)*bell(y-1555,11)
        p.s=313+x*.557
      }else p.s=1223-p.x*.546
      p.t=r[5]
      const u=abs(p.u)
      const width=p.t<42?Math.min(39,9+(p.t-13)*1.52):44-21*smooth(p.t,91,123)
      const center=p.front?313:1223
      p.s=clamp(p.s,center-width,center+width)
      p.sideS=clamp(758-p.z*.55,706+6*smooth(p.t,94,135),799)
      p.sideT=clamp(p.t,24,131)
      p.mix=smooth(u,.62,.96)*smooth(p.t,28,50)
    },{count:36,steps:3})
    loft([[1503,0,8,52,48],[1460,0,5,49,48],[1426,0,5,48,51],[1390,0,3,59,56]],p=>{
      p.skin=[joint.Head,joint.Spine,1-smooth(p.y,1400,1480)]
      p.s=315+p.u*14;p.t=142+p.v*4;p.shade=.8
    })
    for(const side of [-1,1]){
      loft([[1550,77,3,3,4],[1544,78,4,9,15],[1523,77,5,8,13],[1511,75,8,3,7]],p=>{
        p.x*=side;p.s=760-7*p.v;p.t=81+(1550-p.y)*.55
        p.skin=[joint.Head];p.shade=.84
      },{count:8})
    }
  }
  if(name==='Ponytail'){
    loft([[1557,0,-83,11,13],[1543,0,-101,23,22],[1528,0,-115,16,17],
      [1516,0,-124,19,20],[1504,0,-132,31,27],[1467,2,-151,42,36],
      [1410,3,-163,42,34],[1362,5,-166,34,30],[1310,2,-165,24,20],[1268,-4,-162,2,3]],p=>{
      const y=p.y
      p.x+=sin(p.angle*8+.029*y)*2
      p.z+=sin(p.angle*12-.016*y)*2
      p.t=84+(1557-y)*.536
      p.s=1224-p.x*.46
      p.skin=[joint.Head]
      p.shade=bell(y-1524,7)*.78+1
    },{count:24,steps:4})
  }
  if(!positions.length)throw Error('Unexpected dispatcher part '+name)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('profile',new T.Float32BufferAttribute(profile,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const normals=g.attributes.normal,vec=new T.Vector3(),other=new T.Vector3()
  for(const [a,b] of seams){
    vec.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize()
    normals.setXYZ(a,vec.x,vec.y,vec.z);normals.setXYZ(b,vec.x,vec.y,vec.z)
  }
  mesh.geometry=g
  mesh.material=uniform.clone()
  const mat=mesh.material
  mat.vertexColors=true
  mat.map.anisotropy=8
  mat.roughness=.78
  if(name==='Head_1'||name==='Jacket'||name.startsWith('Boot')||name==='Satchel'){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec3 profile; varying vec3 alt;\n'+shader.vertexShader
        .replace('#include <uv_vertex>','#include <uv_vertex>\nalt=profile;')
      shader.fragmentShader='varying vec3 alt;\n'+shader.fragmentShader
        .replace('#include <map_fragment>','diffuseColor *= mix(texture2D(map,vMapUv),texture2D(map,alt.xy),alt.z);')
    }
  }
  if(/Sleeve|Jacket/.test(name))mat.color.setRGB(.82,1.08,1.24)
  if(name.startsWith('Trousers'))mat.color.setRGB(.93,1.01,1.21)
  if(name==='Ponytail'){mat.roughness=.52;mat.color.setRGB(.84,.87,.9)}
  if(name==='Satchel')mat.color.setRGB(1.12,1.08,.94)
  mesh.castShadow=true
  mesh.frustumCulled=false
}

export function fitCostume(rig){
  const uniform=rig.getObjectByName('Jacket').material
  const parts={}
  rig.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return
    tailor(mesh,uniform)
    parts[mesh.name]=mesh
  })
  const locks=parts.Ponytail.geometry.attributes.position
  const hair=locks.array.slice()
  const pack=parts.Satchel.geometry.attributes.position
  const bag=pack.array.slice()
  // Secondary movement in bind space, before the parent skin transform.
  return (bounce,drift,swing)=>{
    for(let i=0;i<locks.count;i++){
      const y=hair[i*3+1],w=smooth(1.53-y,0,.285)
      locks.setXYZ(i,hair[i*3]+drift*w,y+.009*w*bounce,hair[i*3+2]-.012*w*(bounce+1))
    }
    locks.needsUpdate=true
    for(let i=0;i<pack.count;i++){
      const y=bag[i*3+1],w=smooth(1-y,0,.21)
      pack.setXYZ(i,bag[i*3]+.009*swing*w,y+.006*bounce,bag[i*3+2]-.012*swing*w)
    }
    pack.needsUpdate=true
  }
}
