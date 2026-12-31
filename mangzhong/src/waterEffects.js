import high from '../assets/Autumn/High.webp?url'
import wet from '../assets/Autumn/Irrigated.webp?url'

// All outlines share the 800 × 450 landscape frame. Pairs are matching
// points along the exposed bank and its submerged edge, not image warps.
const shore=[
 [0,165,0,151],[51,160,55,146],[102,149,75,137],[53,125,58,118],
 [17,103,15,96],[42,102,45,95],[115,94,110,90],[206,90,210,85],
 [185,104,191,100],[269,114,254,109],[291,130,297,118],[326,147,332,134],
 [356,161,369,151],[322,182,367,173],[355,192,365,190],[317,216,321,211],
 [308,237,320,231],[275,255,322,244],[325,274,350,263],[286,295,286,295],
 [211,327,259,309],[252,346,263,332],[311,370,343,354],[262,414,279,410],
 [223,450,224,450],[128,450,100,450],[126,413,88,406],[106,393,92,377],
 [180,358,116,345],[122,332,110,330],[88,314,88,314],[0,329,0,329],
 [0,263,0,240],[58,257,51,235],[114,239,81,224],[80,223,78,217],[0,185,0,185]
]
const islands=[
 [[43,113,49,111],[82,119,82,111],[125,114,113,108],[96,96,96,96],[62,98,62,98]],
 [[106,127,121,120],[149,132,149,123],[204,132,205,122],[276,129,260,119],[247,99,247,99],[184,91,184,91],[130,103,130,103]],
 [[211,165,236,152],[250,171,257,158],[286,174,287,159],[352,162,330,151],[315,132,315,132],[273,126,273,126],[241,143,241,143]]
]
function lakePath(level){
  const p=new Path2D()
  for(const row of [shore,...islands]){
    row.forEach(([x,y,u,v],i)=>p[i?'lineTo':'moveTo'](x+(u-x)*level,y+(v-y)*level))
    p.closePath()
  }
  return p
}
const fields=new Path2D('M451 163 L490 145 527 136 588 124 608 108 700 110 683 130 649 135 637 154 663 167 716 182 735 195 800 205 800 336 738 333 710 356 690 385 581 384 554 359 592 327 569 301 543 280 495 267 461 217 484 207 476 187 452 181Z')
const inlet=new Path2D('M445 202 L474 198 495 210 512 235 475 228Z')
const lanes=[
 ['M570 381 C557 358 653 343 682 316 Q711 292 687 287',26,0,.95],
 ['M687 287 Q735 290 746 266 C767 248 780 246 748 227 Q728 217 761 199',16,.7,1.85],
 ['M699 290 Q607 275 490 263',7,.83,1.56],
 ['M567 311 L583 277',6,1.17,1.64],
 ['M590 221 C622 204 513 204 598 188 S577 175 588 164 Q597 158 557 150 T548 136',10,1,2],
 ['M587 164 Q537 163 466 143',3,1.4,2],
 ['M548 136 Q585 134 606 124',3,1.55,2]
].map(([d,width,start,end])=>{
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',d)
  return {shape:new Path2D(d),length:path.getTotalLength(),width,start,end}
})
const unit=v=>Math.max(0,Math.min(1,v))
export function waterEffects(root,reduced){
  const ctx=root.querySelector('canvas').getContext('2d')
  const mask=document.createElement('canvas')
  mask.width=1600;mask.height=900
  const m=mask.getContext('2d')
  const images=[high,wet].map(src=>{const img=new Image();img.src=src;return img})
  const ready=Promise.all(images.map(i=>i.decode())).then(()=>true,()=>false)
  let frame,active=false,last=0,highlight='',current=[0,0],target=[0,0],start=[0,0],time=0
  const regions={reservoir:lakePath(1),plain:fields}
  function zone(x,y){
    if(ctx.isPointInPath(regions.reservoir,x,y,'evenodd'))return 'reservoir'
    if(ctx.isPointInPath(fields,x,y)||ctx.isPointInPath(inlet,x,y))return 'plain'
  }
  function composite(img,amount){
    m.globalCompositeOperation='source-in'
    m.globalAlpha=amount
    m.drawImage(img,0,0,800,450)
    m.globalAlpha=1
    m.globalCompositeOperation='source-over'
    ctx.drawImage(mask,0,0,800,450)
    m.clearRect(0,0,800,450)
  }
  function draw(now){
    if(!active)return
    ctx.setTransform(2,0,0,2,0,0)
    ctx.clearRect(0,0,800,450)
    m.setTransform(2,0,0,2,0,0)
    const [lake,farm]=current
    if(lake>0&&images[0].naturalWidth){
      m.filter='blur(3px)'
      m.fill(lakePath(lake/3),'evenodd')
      m.filter='none'
      composite(images[0],unit(lake*2))
    }
    if(farm>0&&images[1].naturalWidth){
      m.save()
      m.clip(fields)
      m.lineCap='round'
      m.filter='blur(2px)'
      for(const lane of lanes){
        const {shape,width,length,start,end}=lane
        const ratio=unit((farm-start)/(end-start))
        if(!ratio)continue
        m.lineWidth=width
        m.setLineDash([length*ratio,2000])
        m.stroke(shape)
      }
      if(farm>2){
        m.globalAlpha=unit(farm-2)*.92
        m.filter='blur(12px)'
        m.fill(fields)
      }
      m.restore()
      composite(images[1],unit(farm*4))
      if(now-time<1100&&!reduced()){
        ctx.save();ctx.clip(fields)
        ctx.strokeStyle='rgba(228,255,255,.6)';ctx.lineWidth=1
        ctx.setLineDash([5,17]);ctx.lineDashOffset=-(now-time)*.09
        for(const l of lanes)if(farm>=l.end)ctx.stroke(l.shape)
        ctx.restore()
      }
    }
    if(regions[highlight]){
      ctx.save()
      ctx.filter='blur(9px)'
      ctx.fillStyle='rgba(255,241,182,.14)';ctx.strokeStyle='rgba(255,243,189,.42)'
      const edge=highlight==='reservoir'?lakePath(lake/3):fields
      ctx.lineWidth=3
      ctx.fill(edge,'evenodd');ctx.stroke(edge)
      ctx.restore()
    }
    ctx.resetTransform()
  }
  function tick(now){
    const t=reduced()?1:unit((now-time)/900)
    current=target.map((v,i)=>start[i]+(v-start[i])*t*t*(3-2*t))
    if(t===1)current=[...target]
    if(now-last>=30||t===1){draw(now);last=now}
    if(active&&!reduced()&&now-time<1110)frame=requestAnimationFrame(tick)
  }
  return {zone,
    show(){active=true;ready.then(()=>draw(performance.now()))},
    hide(){active=false;cancelAnimationFrame(frame)},
    highlight(id){if(id!==highlight){highlight=id;draw(performance.now())}},
    update(a,instant=false){
      cancelAnimationFrame(frame)
      target=[Math.min(3,a.reservoirWater),Math.min(3,a.plainWater)]
      start=instant?target:[...current]
      time=performance.now()-(instant?1200:0)
      tick(performance.now())
    }
  }
}
