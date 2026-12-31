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
      // Stay within each sleeve silhouette, including the negative space
      // between elbow and torso. Each pair gives the safe limits at this row.
      if(p.t>=195){
        const ranges=[
          [195,218,250,362,410,1127,1170,1278,1320],
          [260,198,235,390,428,1106,1156,1290,1339],
          [310,182,230,398,440,1093,1143,1310,1354],
          [340,176,218,402,445,1090,1134,1317,1364],
          [380,161,205,416,459,1076,1119,1335,1375],
          [420,149,185,436,473,1061,1099,1353,1389],
          [464,139,165,453,480,1055,1082,1373,1398]]
        const row=ranges.findIndex(v=>v[0]>=p.t)
        const hi=ranges[row],lo=ranges[Math.max(0,row-1)]
        const k=p.front?(sign<0?1:3):(sign>0?5:7)
        const f=(p.t-lo[0])/(hi[0]-lo[0]||1)
        p.s=clamp(p.s,lerp(lo[k],hi[k],f),lerp(lo[k+1],hi[k+1],f))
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
      const f=bell(p.y-1110,104)*sin(p.y*.092+p.u*3.5)*3.8+sin(p.angle*14+.02*p.y)*1.6
      p.x+=f*p.u;p.z+=f*p.v
      p.skin=[joint.Hips,joint.Spine,smooth(p.y,918,1170)]
      p.s=p.front?315+p.x*.546:1224-p.x*.543
      // Keep the alternate UV island continuous even at zero blend weight.
      // Otherwise interpolation crosses the atlas background along the seam.
      p.sideS=353+18*p.v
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
        if(!p.front && p.s>1278 && p.t>385){
          p.mix=smooth(p.t,385,407)*smooth(p.s,1278,1290)
        }
      }
      if(abs(p.u)>.74){
        const mask=smooth(abs(p.u),.74,.94)*smooth(p.t,281,314)
        p.mix=Math.max(p.mix??0,mask)
      }
      p.shade=1-.18*bell(p.y-1080,8)-.16*bell(p.y-1400,10)-.13*bell(p.y-920,5)
      if(p.front)p.shade-=.25*bell(p.x+142,69)*bell(p.y-963,78)
      if(!p.front)p.shade-=.34*bell(p.x,53)*bell(p.y-1380,121)
    },{count:32,shape:.87})
    // Collar binding and waist adjusters follow the same two joints as the shell.
    loft([[1454,0,0,65,64],[1451,0,0,70,68],[1446,0,0,70,68],[1444,0,0,68,66]],p=>{
      p.skin=[joint.Spine]
      p.s=1223+p.u*29;p.t=157+p.v*4;p.shade=.8
      p.y-=p.front?8*p.v:0
    },{count:26,steps:1})
    for(const side of [-1,1]){
      loft([[1100,146,7,6,37],[1097,146,7,10,39],[1075,146,7,10,39],[1072,146,7,5,36]],p=>{
        p.x*=side;p.skin=[joint.Hips,joint.Spine,smooth(p.y,918,1170)]
        p.s=719+p.v*9;p.t=343+(1100-p.y)*.52;p.shade=.64
      },{count:10,shape:.45,steps:1})
    }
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
      const curl=smooth(820-p.y,0,88)
      p.x-=sign*(.22*Math.max(0,817-p.y)+4*curl)
      p.z+=curl*6
      p.shade=.94+.11*p.v-.17*bell(p.y-884,16)-.08*bell(p.y-785,5)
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
    // The flap faces diagonally forward, just below the end of the cross-body belt.
    loft([[999,0,0,68,28,412],[987,0,0,79,41,419],[955,0,0,82,46,438],
      [925,0,0,81,46,454],[918,0,0,82,44,458],[908,0,0,81,42,463],
      [822,0,0,78,41,508],[807,0,0,70,36,515],[802,0,0,52,29,518],[801,0,0,1,1,519]],(p,r)=>{
      const x=p.x,z=p.z
      p.x=-161+x*.88-z*.475+(p.y-900)*.09
      p.z=125+x*.475+z*.88
      p.skin=[joint.Hips]
      p.s=212+p.u*(p.y<824?22:29)
      p.t=r[5]
      p.mix=smooth(abs(p.u),.88,.995)
      p.sideS=220+p.v*16
      p.sideT=420+(998-p.y)*.36
      p.shade=(p.front?1.03:.75)-.23*bell(p.y-913,6)-.12*bell(p.y-986,12)
    },{shape:.39})
    // Narrow return strap around the outside of the right hip.
    loft([[1048,-95,-99,20,5],[1029,-113,-98,20,7],[1007,-139,-88,19,9],
      [982,-168,-66,17,15],[966,-185,-34,10,24],[964,-193,8,9,27],
      [967,-202,52,9,26],[955,-211,93,11,17]],p=>{
      p.skin=[joint.Hips,joint.Spine,smooth(p.y,918,1170)]
      p.y+=p.v*16
      p.s=327+p.u*5;p.t=260+p.v*3;p.shade=.86
    },{shape:.57,count:10})
  }
  if(name==='Head_1'){
    loft([[1678,0,0,1,1,13],[1670,0,0,36,45,17],[1652,0,-1,61,72,26],
      [1620,0,-5,81,98,44],[1583,0,-4,85,104,65],[1557,0,-4,82,101,80],
      [1542,0,-2,79,99,88],[1525,0,4,76,94,98],[1517,0,10,74,86,103],
      [1506,0,15,70,80,110],[1494,0,22,64,74,116],[1485,0,28,58,64,121],
      [1478,0,35,51,56,125],[1465,0,49,38,45,132],
      [1457,0,61,25,28,136],[1453,0,67,2,2,138]],(p,r)=>{
      p.skin=[joint.Head]
      if(p.front){
        const y=p.y,x=p.x
        p.z+=bell(x,12)*(bell(y-1521,8)*17+bell(y-1536,18)*8)
          +(5*bell(y-1498,4)+4*bell(y-1490,4))*bell(x,20)-5*bell(abs(x)-28,18)*bell(y-1555,11)
          +3*bell(abs(x)-37,16)*bell(y-1523,16)
        p.s=313+x*.575
      }else p.s=1223-p.x*.546
      p.t=r[5]
      const u=abs(p.u)
      const width=6+38*smooth(p.t,11,54)-21*smooth(p.t,91,123)
      const center=p.front?313:1223
      p.s=clamp(p.s,center-width,center+width)
      const hairEdge=711+25*(1-smooth(p.t,24,57))
      p.sideS=clamp(758-p.z*.55,hairEdge+3*smooth(p.t,94,135),791)
      p.sideT=clamp(p.t,24,131)
      p.mix=smooth(u,.64,.92)*smooth(p.t,40,61)
      p.shade=1.02-.22*bell(p.y-1452,14)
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
      // Loose temple strands and tapered wisps in front of the ear.
      for(const offset of [0,1]){
        loft([[1622,51,68,8,7],[1592,66,61,10,9],[1564,72,50,7,6],
          [1539,76,42,4,4],[1512,80,35,2.8,3],[1491,78,43,1.7,2],[1477,73,48,.4,.4]],p=>{
          p.x=(p.x*.954+offset*3)*side;p.z-=offset*10+6;p.y+=offset*10
          p.x+=side*(p.u*2+2)*smooth(1580-p.y,0,60)
          p.s=1208+p.u*6;p.t=48+p.v*8;p.shade=.71+.2*p.v
          p.skin=[joint.Head]
        },{count:6})
      }
    }
  }
  if(name==='Ponytail'){
    loft([[1557,0,-83,11,13],[1543,0,-101,23,22],[1528,0,-115,16,17],
      [1516,0,-124,21,20],[1504,0,-132,32,27],[1467,2,-151,43,36],
      [1410,3,-162,45,35],[1362,5,-160,38,30],[1310,2,-151,26,20],[1283,-5,-143,12,11],[1263,-11,-134,2,3]],p=>{
      const y=p.y
      p.x+=sin(p.angle*8+.029*y)*2
      p.z+=sin(p.angle*12-.016*y)*2
      p.t=84+(1557-y)*.536
      p.s=1224-p.x*.46
      p.skin=[joint.Head]
      p.shade=1+.18*cos(p.angle*11+.02*y)+.08*sin(29*p.angle+.037*y)
    },{count:24,steps:4})
    loft([[1544,0,-105,22,20],[1540,0,-109,26,23],[1527,0,-114,24,23],
      [1524,0,-115,19,19]],p=>{
      p.skin=[joint.Head];p.s=1225+p.u*6;p.t=97+p.v*5;p.shade=.55
    },{count:16})
    for(const side of [-1,1]){
      loft([[1477,24,-147,8,16],[1424,38,-170,10,18],[1377,41,-172,8,16],
        [1325,30,-171,6,12],[1295,26,-172,4,6],[1279,19,-164,.6,1]],p=>{
        p.x*=side;p.y+=side*6;p.s=1225+p.u*9;p.t=134+(1477-p.y)*.35
        p.skin=[joint.Head];p.shade=.84+.21*p.v
      },{count:7})
    }
  }
  if(name==='Ponytail'){
    // Separate tapered locks break up the silhouette below the hair tie.
    for(let i=0;i<9;i++){
      const a=i*2*PI/9
      loft([[1509,0,-128,5,6],[1464,0,-153,8,7],[1412,0,-164,9,8],
        [1368,0,-165,7,6],[1309,0,-151,3,3],[1251+11*((i*3)%5),0,-134,.35,.35]],p=>{
        const w=smooth(1509-p.y,0,210),radius=24+16*bell(p.y-1410,74)-16*w
        const angle=a+.27*sin(p.y*.027+i)
        p.x+=radius*cos(angle)-7*w
        p.z+=.8*radius*sin(angle)+w*6*sin(i)
        p.s=1224+p.u*6+9*cos(a);p.t=119+(1509-p.y)*.43
        p.shade=.85+.19*p.v+.09*cos(i);p.skin=[joint.Head]
      },{count:6,steps:3})
    }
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
  if(/^(Head_1|Jacket|Boot|Satchel|Sleeve|Trousers|Ponytail)/.test(name)){
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec3 profile; varying vec3 alt;\n'+shader.vertexShader
        .replace('#include <uv_vertex>','#include <uv_vertex>\nalt=profile;')
      shader.fragmentShader='varying vec3 alt;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          vec4 cloth=texture2D(map,vMapUv);
          // Retain the fine weave and facial detail in the nearest mip levels.
          vec2 dp=vec2(1.15/1536.,1.15/1024.);
          vec3 soft=(texture2D(map,vMapUv+vec2(dp.x,0.)).rgb+
                     texture2D(map,vMapUv-vec2(dp.x,0.)).rgb+
                     texture2D(map,vMapUv+vec2(0.,dp.y)).rgb+
                     texture2D(map,vMapUv-vec2(0.,dp.y)).rgb)*.25;
          cloth.rgb+=.48*clamp(cloth.rgb-soft,-cloth.rgb*.45,cloth.rgb*.45);
          diffuseColor *= mix(cloth,texture2D(map,alt.xy),alt.z);
        `)
    }
  }
  if(/Sleeve|Jacket/.test(name)){
    mat.color.setRGB(.83,1.055,1.20)
    mat.roughness=.91
  }
  if(name.startsWith('Trousers'))mat.color.setRGB(1,1.08,1.24)
  if(name==='Head_1'){mat.roughness=.70;mat.color.setRGB(1.06,1.04,1.03)}
  if(name==='Ponytail'){mat.roughness=.51;mat.color.setRGB(.87,.91,.96)}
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
  // Only the loose hem responds to the advancing thigh. Keep the waist,
  // straps and upper-body skinning fixed to avoid stretching the zipper.
  const jacket=parts.Jacket.geometry.attributes.position
  const hem=[]
  for(let i=0;i<jacket.count;i++){
    const x=jacket.getX(i),y=jacket.getY(i),z=jacket.getZ(i)
    if(y<1.04)hem.push({i,x,y,z,free:smooth(1.04-y,0,.14),
      fold:sin(x*73+z*31),side:Math.tanh(16*x),front:Math.tanh(20*z)})
  }
  // Secondary movement in bind space, before the parent skin transform.
  return (bounce,drift,swing,trail,strideWave)=>{
    for(const {i,x,y,z,free,fold,side,front} of hem){
      const advance=Math.max(0,-strideWave*side*front)
      jacket.setXYZ(i,x,y+free*(.006*advance+.002*fold*bounce),
        z+front*free*(.012*advance+.003*fold*strideWave+.002*bounce))
    }
    jacket.needsUpdate=true
    for(let i=0;i<locks.count;i++){
      const y=hair[i*3+1],w=smooth(1.53-y,0,.285)
      locks.setXYZ(i,hair[i*3]+drift*w*w,y+.009*w*bounce+.5*drift*drift*w,
        hair[i*3+2]-(.014*(bounce+1)+trail)*w*w)
    }
    locks.needsUpdate=true
    for(let i=0;i<pack.count;i++){
      const y=bag[i*3+1],w=smooth(1-y,0,.21)
      pack.setXYZ(i,bag[i*3]-.008*swing*w,y+.006*bounce*w,bag[i*3+2]+.019*swing*w)
    }
    pack.needsUpdate=true
  }
}
