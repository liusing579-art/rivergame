import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { makeMap, contains } from './navigation.js'
import { settings as cfg, setupDebug } from './debug.js'
import { createActor } from './dispatcher.js'
import { controls } from './input.js'
import { environment } from './environment.js'
import {story,state} from './story.js'
import {visits} from './visits.js'
import {loadVisit} from './npc.js'

const $=s=>document.querySelector(s)
const plate=$('#plate'), stage=$('#stage')
function progress(n){
  const bar=$('progress')
  bar.value=Math.max(bar.value,Math.round(n))
  $('#loading span').textContent='正在载入 · '+bar.value+'%'
}
async function start(){
  progress(5)
  const renderer=new T.WebGLRenderer({canvas:$('#world'),alpha:true,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,16/9,.05,150)
  const phone=matchMedia('(any-pointer:coarse)').matches
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  function resize(){
    const {width,height}=stage.getBoundingClientRect()
    renderer.setPixelRatio(Math.min(devicePixelRatio,phone?1.6:2,(phone?1536:2304)/width))
    renderer.setSize(width,height,false)
  }
  new ResizeObserver(resize).observe(stage)
  resize()
  const model=new URL('../assets/Dispatcher.glb',import.meta.url).href
  let field=story.plain.field,npc,location='plain'
  plate.src=story.plain.background
  const [gltf]=await Promise.all([
    new GLTFLoader().loadAsync(model,e=>progress(10+50*(e.total?e.loaded/e.total:.4))),
    plate.decode(),document.fonts.load('30px Brush').catch(()=>{}),loadVisit('plain')
  ])
  if(plate.naturalWidth!==field.imageSize[0]||plate.naturalHeight!==field.imageSize[1])throw Error('原画与坐标尺寸不一致')
  progress(75)
  let map=makeMap(camera,field)
  const actor=createActor(gltf,scene)
  const glow=new T.AmbientLight(0xfff6ed)
  const sky=new T.HemisphereLight(0xe3f0ff,0xedd5bd,1.98)
  const rim=new T.DirectionalLight(0xffe2b7,1.38)
  rim.position.set(-5,2,-1)
  const sun=new T.DirectionalLight(0xffe1ac)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(phone?512:1024)
  Object.assign(sun.shadow.camera,{left:-2.4,right:2.4,top:2.4,bottom:-2.4,near:.1,far:16})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.00045
  sun.shadow.normalBias=.004
  const receiver=new T.Mesh(new T.PlaneGeometry(6,6),new T.ShadowMaterial({color:0x251d2b,depthWrite:false}))
  receiver.rotation.x=-Math.PI/2
  receiver.receiveShadow=true
  receiver.renderOrder=1
  scene.add(glow,sky,rim,sun,sun.target,receiver)
  const effects=environment(stage,(await loadVisit('plain')).background,renderer)
  let feet=[...field.spawn],yaw=Math.PI, velocity=new T.Vector2(),fps=0
  let yawSpeed=0
  let path=[],pace=0
  const marker=document.createElement('div')
  marker.id='destination'
  marker.hidden=true
  stage.insertBefore(marker,$('aside'))
  function cancel(){
    path=[];pace=0;marker.hidden=true
  }
  function moveTo(u,v){
    const [w,h]=field.imageSize
    const points=map.route(feet,[u*w,v*h])
    if(!points.length)return
    path=points
    velocity.set(0,0)
    const [x,y]=path.at(-1)
    marker.style.left=x/w*100+'%'
    marker.style.top=y/h*100+'%'
    marker.hidden=false
  }
  const place=(p,angle=Math.PI)=>{
    cancel()
    if(!contains(field.walkable,p))throw Error('位置越界')
    feet=[...p];yaw=angle;velocity.set(0,0)
    actor.reset()
    yawSpeed=0
  }
  function calibrate(){
    const lake=location==='reservoir'
    map.calibrate(lake?{fov:cfg.fov+4,height:cfg.height+.28,horizon:cfg.horizon-30}:cfg)
    glow.intensity=cfg.ambient*(lake?1.13:1)
    sun.intensity=cfg.sun*(lake?.85:1)
    sun.color.setHex(lake?0xffecd3:0xffe1ac)
    receiver.material.opacity=cfg.shadow*(lake?.78:1)
    npc?.place(map)
  }
  const debug=setupDebug(field,calibrate,()=>place(field.spawn))
  const input=controls($('#stick'),debug.toggle,moveTo,cancel,()=>manager?.available())
  const target=new T.Vector2()
  const offset=new T.Vector3(-4.6,5.4,-3.55)
  let time=0,saveAt=0
  const manager=visits({
    stop(){input.clear();velocity.set(0,0);yawSpeed=0},
    position:()=>[...feet],near:()=>npc?.near,
    activate(id,data,saved){
      if(npc)scene.remove(npc.group)
      location=id
      npc=data.npc;npc.reset();scene.add(npc.group)
      field=story[id].field
      plate.src=data.background.src
      map=makeMap(camera,field)
      $('#bounds polygon').setAttribute('points',field.walkable.join(' '))
      if(id==='reservoir')offset.set(-5.3,5.9,-1.8)
      else offset.set(-4.6,5.4,-3.55)
      calibrate()
      place(Array.isArray(saved)&&saved.length===2&&saved.every(Number.isFinite)&&contains(field.walkable,saved)?saved:field.spawn)
      step(0,[0,0]);draw()
    }
  })
  function step(dt,control){
    time+=dt
    target.set(...control)
    velocity.lerp(target,1-Math.exp(-dt*(target.lengthSq()?11:14)))
    if(velocity.length()<.008)velocity.set(0,0)
    const from=map.ground(feet)
    if(state.gameMode==='dialogue'&&npc){
      const dir=npc.group.position.clone().sub(from)
      const a=Math.atan2(dir.x,dir.z)-yaw
      yaw+=Math.atan2(Math.sin(a),Math.cos(a))*(1-Math.exp(-dt*9))
    }
    const n=velocity.length()
    let headingError=0
    if(path.length||n>0){
      const next=path[0]??map.advance(feet,velocity.x/n,velocity.y/n,cfg.speed*n*dt)
      const dir=map.ground(next).sub(from)
      if(path.length&&dir.lengthSq()<=1e-11){
        path.shift()
        if(!path.length)cancel()
      }
      if(dir.lengthSq()>1e-11){
        const delta=Math.atan2(dir.x,dir.z)-yaw
        let angle=Math.atan2(Math.sin(delta),Math.cos(delta))
        // Keep the chosen pivot direction through a near-180 degree reversal.
        if(Math.abs(angle)>3.04 && Math.abs(yawSpeed)>.5)angle=Math.sign(yawSpeed)*Math.abs(angle)
        const wanted=cfg.turn*Math.tanh(angle*9/cfg.turn)
        yawSpeed=T.MathUtils.damp(yawSpeed,wanted,18,dt)
        const change=T.MathUtils.clamp(yawSpeed*dt,-Math.abs(angle),Math.abs(angle))
        yaw+=change
        headingError=angle-change
        const turnFactor=Math.max(0,Math.cos(headingError))**2
        if(path.length){
          const remaining=dir.length()
          const limit=path.length===1?Math.sqrt(2*5*remaining):cfg.speed
          pace=Math.min(cfg.speed,pace+dt*5.6,limit)
          const distance=pace*turnFactor*dt
          if(distance>=remaining){
            feet=path.shift()
            if(!path.length){cancel();yawSpeed=0}
          }else if(distance>0){
            feet=map.pixel(from.clone().addScaledVector(dir,distance/remaining))
          }
        }else feet=turnFactor>.999?next:map.advance(feet,velocity.x/n,velocity.y/n,cfg.speed*n*dt*turnFactor)
      }
    }else yawSpeed=0
    const pos=map.ground(feet)
    actor.root.position.copy(pos)
    actor.animate(dt,from.distanceTo(pos),yaw,cfg,headingError)
    receiver.position.copy(pos)
    sun.position.copy(pos).add(offset)
    sun.target.position.copy(pos)
    npc?.update(dt,pos)
    if(time>saveAt&&state.gameMode==='exploration'){manager.remember();saveAt=time+1}
    debug.report(feet,pos,fps)
  }
  function draw(){
    effects(time,feet,cfg.motion&&!stage.classList.contains('reduced')&&!reducedMotion.matches,location==='plain')
    renderer.render(scene,camera)
  }
  const reducedMotion=matchMedia('(prefers-reduced-motion:reduce)')
  await manager.init()
  progress(90)
  await renderer.compileAsync(scene,camera)
  draw()
  progress(100)
  $('#loading').hidden=true
  let last=performance.now(),sample=last,frames=0,paused=false
  function frame(now){
    const dt=Math.min(.085,Math.max(0,(now-last)/1000))
    last=now
    if(paused)return
    if(state.gameMode==='allocation'||state.gameMode==='transition'||!$('#options').hidden||$('#dialogue').classList.contains('opaque'))return
    if(++frames && now-sample>=500){
      fps=Math.round(frames*1000/(now-sample))
      frames=0;sample=now
    }
    // Resolve short foot contacts and direction changes even on slower displays.
    const control=input(),substeps=Math.max(1,Math.ceil(dt*60-.05))
    for(let i=0;i<substeps;i++)step(dt/substeps,control)
    draw()
  }
  renderer.setAnimationLoop(frame)
  // Deterministic controls for local regression checks only, removed by Vite in production.
  if(import.meta.env.DEV && window.location.search.includes('qa')){
    window.qa={
      actor,camera,get map(){return map},get field(){return field},get npc(){return npc},scene,renderer,cfg,input,
      pause(v=true){paused=v},
      place,
      run(n=1,x=0,y=0){for(let i=0;i<n;i++) step(1/60,[x,y]);draw()},
      state:()=>({feet,yaw,fps,remaining:path.length,...actor.stats(),pos:actor.root.position.toArray()})
    }
  }
}
start().catch(error=>{
  console.error(error)
  $('#loading span').textContent='载入失败，请检查 WebGL 2 和本地资源 · '+error.message
  $('#reload').hidden=false
  $('#reload').onclick=()=>location.reload()
})
