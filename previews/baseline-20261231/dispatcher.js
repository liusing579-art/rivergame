import * as T from 'three'
import { fitCostume } from './tailoring.js'

const tau=2*Math.PI, stride=1.20
const {sin,cos,abs,min,max,sqrt}=Math
const {smoothstep:smooth,damp,lerp,clamp}=T.MathUtils
const vec=(...v)=>new T.Vector3(...v)
const quat=()=>new T.Quaternion()
const X=vec(1,0,0),Y=vec(0,1,0),Z=vec(0,0,1)
const rotation=(axis,a)=>quat().setFromAxisAngle(axis,a)
const fraction=n=>n-Math.floor(n)
const wrap=n=>Math.atan2(sin(n),cos(n))

function contact(scene){
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{strength:{value:1}},
    vertexShader:'varying vec2 p; void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;uniform float strength; void main(){float a=max(0.,1.-dot(p,p));gl_FragColor=vec4(.105,.06,.055,strength*a*a);}'
  })
  const blob=new T.Mesh(new T.PlaneGeometry(.38,.57).rotateX(-Math.PI/2),material)
  blob.renderOrder=2
  scene.add(blob)
  return blob
}

// The two leg segments point along each joint's local +Y. Solve in actor
// space, then recover local bone orientations without changing limb lengths.
function solveLeg(leg,hips){
  const {upper,lower,foot,ankle,thighOrigin,footQ}=leg
  const a=lower.position.length(), b=foot.position.length()
  const axis=ankle.clone().sub(thighOrigin),distance=axis.length()
  axis.normalize()
  const along=clamp((a*a-b*b+distance*distance)/(2*distance),0,a)
  const pole=vec(leg.sign*.09,0,1)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  const knee=axis.multiplyScalar(along).addScaledVector(pole,sqrt(max(0,a*a-along*along))).add(thighOrigin)
  const align=(original,target)=>quat().setFromUnitVectors(Y.clone().applyQuaternion(original),target.normalize()).multiply(original)
  const thighQ=align(leg.bindThigh,knee.clone().sub(thighOrigin))
  const shinQ=align(leg.bindShin,ankle.clone().sub(knee))
  upper.quaternion.copy(hips.quaternion).invert().multiply(thighQ)
  lower.quaternion.copy(thighQ).invert().multiply(shinQ)
  foot.quaternion.copy(shinQ).invert().multiply(footQ).multiply(leg.bindFoot)
}

export function createActor(gltf,scene){
  const root=new T.Group(),rig=gltf.scene,bones={},rest={}
  const secondary=fitCostume(rig)
  root.add(rig);scene.add(root)
  rig.traverse(o=>{
    if(o.isBone){bones[o.name]=o;rest[o.name]=o.quaternion.clone()}
  })
  const hips=bones.Hips,spine=bones.Spine,head=bones.Head
  root.updateMatrixWorld(true)
  const legs=['R','L'].map((side,i)=>{
    const boot=rig.getObjectByName('Boot'+side),foot=bones['Foot'+side]
    const upper=bones['Thigh'+side],lower=bones['Shin'+side]
    const ankle=foot.getWorldPosition(vec())
    const vertices=boot.geometry.attributes.position,sole=[]
    for(let j=0;j<vertices.count;j++){
      const v=vec().fromBufferAttribute(vertices,j)
      if(v.y<.055)sole.push(v.sub(ankle))
    }
    return {side,sign:i?1:-1,boot,foot,upper,lower,sole,ankle,blob:contact(scene),
      bindThigh:upper.getWorldQuaternion(quat()),bindShin:lower.getWorldQuaternion(quat()),
      bindFoot:foot.getWorldQuaternion(quat()),footQ:quat(),thighOrigin:vec(),lock:null}
  })
  const boots=legs.map(l=>l.boot)
  const clip=T.AnimationClip.findByName(gltf.animations,'Walk').clone()
  const start=min(...clip.tracks.map(t=>t.times[0]))
  clip.tracks.forEach(t=>t.shift(-start))
  clip.resetDuration()
  const mixer=new T.AnimationMixer(rig),walk=mixer.clipAction(clip)
  walk.play()
  for(const l of legs)l.armTrack=clip.tracks.find(track=>track.name==='Arm'+l.side+'.quaternion').createInterpolant()
  let travel=0,cycles=0,elapsed=0,lastYaw=null,phase=.22,weight=0,turn=0,look=0
  let hairX=0,hairVelocity=0,bagSwing=0,settle=1,leading=1
  function reset(){
    lastYaw=null;turn=look=hairX=hairVelocity=bagSwing=weight=0
    phase=.22
    settle=1
    for(const l of legs)l.lock=null
  }

  // Strike at phase 0, full support until heel rise, toe-off at .60.
  // On the ground the shoe pivots about its heel or toe without losing
  // contact. The foot anchor lives in world space during straight travel.
  function target(leg,p,scale,yaw,rate,turnAmount){
    const {sign,ankle,sole}=leg
    const swing=smooth(p,.60,1),lift=sin(Math.PI*clamp((p-.60)/.40,0,1))**2
    const length=clamp(stride/rate,.75,1.36)
    // During a stop put the free foot down first. Transfer weight to it,
    // then bring the trailing shoe under the body in a short closing step.
    const closing=settle<1 && leg.stop
    const progress=clamp((settle-(leg.sign===leading?0:.45))/.55,0,1)
    const close=closing?smooth(progress,0,1):0
    const step=weight*(1-.81*turnAmount)
    const heel=-.19*(1-smooth(p,0,.115)+smooth(p,.87,1))
    const push=.59*smooth(p,.39,.665)*(1-smooth(p,.665,.885))
    const pitch=closing?leg.stop.pitch*(1-close):(heel+push)*step
    leg.pitch=pitch
    // Retain the ideal stride velocity across the cycle boundary.
    const z=length*(.244-p+swing)
    const x=sign*lerp(.094,.058,weight)+sign*.013*lift*weight
    const base=vec(x,0,lerp(-sign*.044,z,step))
    if(closing)base.copy(leg.stop.base).lerp(vec(sign*.094,0,-sign*.044),close)
    leg.base=base.clone()
    const world=base.clone().multiplyScalar(scale).applyAxisAngle(Y,yaw).add(root.position)
    if(p>=.60 || weight<.9 || turnAmount>.16)leg.lock=null
    else{
      if(!leg.lock)leg.lock=world.clone()
      if(leg.lock.distanceTo(world)>.07*scale)leg.lock.lerp(world,.5)
      base.lerp(leg.lock.clone().sub(root.position).applyAxisAngle(Y,-yaw).divideScalar(scale),smooth(weight,.9,1))
    }
    const toeOut=sign*(.105-.06*weight)+.13*turn*lift
    leg.footQ.copy(rotation(Y,toeOut)).multiply(rotation(X,pitch))
    const c=cos(pitch),s=sin(pitch)
    let bottom=1
    for(const v of sole)bottom=min(bottom,c*v.y-s*v.z)
    const pivot=pitch>0?.166:-.056
    const roll=pivot*(1-c)+.099*s
    leg.clearance=(.058+.016*turnAmount)*lift*weight
    if(closing)leg.clearance=leg.stop.clearance*(1-close)+leg.stop.lift*sin(Math.PI*progress)**2
    ankle.set(base.x+sin(toeOut)*roll,-bottom+leg.clearance,base.z+cos(toeOut)*roll)
    leg.thighOrigin.copy(leg.upper.position).applyQuaternion(hips.quaternion).add(hips.position)
  }

  function animate(dt,meters,yaw,settings,headingError=0){
    const {scale,rate,shadow}=settings
    root.scale.setScalar(scale);root.rotation.y=yaw
    elapsed+=dt;travel+=meters
    const rotationStep=lastYaw===null?0:wrap(yaw-lastYaw)
    lastYaw=yaw
    const speed=dt?meters/(scale*dt):0,omega=dt?rotationStep/dt:0
    const turning=smooth(abs(omega),.8,6)
    turn=damp(turn,clamp(omega/6,-1,1),13,dt)
    look=damp(look,clamp(headingError*.48+turn*.28,-.72,.72),14,dt)
    const active=max(smooth(speed,.015,.59),turning)
    const braking=active<.67 && active<weight-.09
    if(active>.04 && (!braking && settle===1 || active>weight || active>.67)){
      settle=1
      for(const l of legs)l.stop=null
    }else if(weight>.08 && settle===1 && legs[0].base && (braking||active<.04)){
      settle=0
      leading=phase>.5?-1:1
      for(const l of legs){
        const lift=min(.035,abs(l.base.z+l.sign*.044)*.22)
        l.stop={base:l.base.clone(),clearance:l.clearance,pitch:l.pitch,lift}
      }
    }
    settle=min(1,settle+dt/.36)
    weight=damp(weight,active,active>weight?18:12,dt)
    if(weight<.001)weight=0
    const turns=meters*rate/(stride*scale)
    const pivot=max(0,abs(rotationStep)/Math.PI*.88-turns)*turning
    cycles+=turns
    phase=fraction(phase+turns+pivot)
    if(weight===0)phase=.22
    walk.setEffectiveWeight(weight)
    walk.time=phase*clip.duration
    mixer.update(0)
    const t=phase*tau,breath=sin(elapsed*1.82)*(1-weight)
    const strideWave=cos(t),load=sin(t-.19),bob=-cos(t*2-.13)
    const walkAmount=weight*(1-.6*abs(turn))
    // Right leg advances with the left shoulder. The head compensates for
    // the pelvis rotation and looks into the turn ahead of the torso.
    const hipYaw=.098*strideWave*walkAmount-.105*turn
    hips.position.set(-.031*load*weight+.018*(1-weight),.785-.014*weight+.016*bob*walkAmount,0)
    hips.quaternion.setFromEuler(new T.Euler(0,hipYaw,-.04*load*weight+.044*(1-weight),'YXZ'))
    for(const l of legs)target(l,fraction(phase+(l.sign>0?.5:0)),scale,yaw,rate,abs(turn))
    // Lower the pelvis only as far as needed for the more extended leg.
    let drop=0
    for(const l of legs){
      const d=l.thighOrigin.clone().sub(l.ankle)
      const reach=l.lower.position.length()+l.foot.position.length()-.003
      drop=max(drop,d.y-sqrt(max(0,reach*reach-d.x*d.x-d.z*d.z)))
    }
    hips.position.y-=drop
    for(const l of legs){l.thighOrigin.y-=drop;solveLeg(l,hips)}
    const chestYaw=-.103*cos(t-.27)*walkAmount+.48*look-.052*(1-weight)
    const lean=.046*walkAmount+.011*breath
    const chest=quat().setFromEuler(new T.Euler(lean,chestYaw,.033*load*weight-.067*turn-.012*(1-weight),'YXZ'))
    spine.quaternion.copy(hips.quaternion).invert().multiply(chest)
    spine.position.y=.15996+.003*breath
    head.quaternion.copy(chest).invert().multiply(quat().setFromEuler(
      new T.Euler(.011*sin(t*2-.4)*weight+.007*breath,look-.025*strideWave*weight-.10*(1-weight)+.035*sin(elapsed*.93),-.026*turn,'YXZ')))
    for(const {side,sign,armTrack} of legs){
      const arm=bones['Arm'+side],fore=bones['Forearm'+side],hand=bones['Hand'+side]
      // Use the actual Walk arm tracks, with a small phase lag in the
      // elbow and wrist. Do not accumulate offsets across mixer frames.
      const delta=quat().fromArray(armTrack.evaluate(walk.time)).multiply(rest[arm.name].clone().invert())
      const raise=-sign*cos(t-.23)
      const arc=2*Math.atan2(delta.x*Math.sign(delta.w),abs(delta.w))
      const swing=.073+(.83*arc+.092*raise)*walkAmount+.032*turn
      arm.quaternion.copy(rotation(Z,sign*(-.046+.03*weight+.03*turning)))
        .multiply(rotation(X,swing)).multiply(rest[arm.name])
      fore.quaternion.copy(rotation(X,-.17-.20*walkAmount+.14*raise*walkAmount-.073*sign*sin(t)*weight))
        .multiply(rest[fore.name])
      hand.quaternion.copy(rotation(X,.12+.086*sign*sin(t-.5)*weight)).multiply(rest[hand.name])
    }
    const aim=-.019*sin(t-.83)*weight-.052*turn+.003*breath
    for(let i=0;i<3;i++){
      hairVelocity+=((aim-hairX)*112-14*hairVelocity)*dt/3
      hairX+=hairVelocity*dt/3
    }
    bagSwing=damp(bagSwing,sin(t-.52)*weight+turn*.6,11,dt)
    secondary(weight*sin(2*t-1.4),hairX,bagSwing)

    rig.position.y=0
    root.updateMatrixWorld(true)
    let lowest=Infinity
    const point=vec()
    for(const l of legs){
      let y=Infinity
      for(let i=0;i<l.boot.geometry.attributes.position.count;i++){
        l.boot.getVertexPosition(i,point).applyMatrix4(l.boot.matrixWorld)
        y=min(y,point.y)
      }
      l.y=y;lowest=min(lowest,y)
    }
    rig.position.y=-lowest/scale
    for(const {blob,foot,y} of legs){
      blob.position.setFromMatrixPosition(foot.matrixWorld)
      blob.position.y=.001
      blob.rotation.y=yaw
      blob.scale.setScalar(scale)
      blob.translateZ(.055*scale)
      blob.material.uniforms.strength.value=min(1,shadow*1.7)*Math.exp(-17*(y-lowest)/scale)
    }
    root.updateMatrixWorld(true)
  }
  return {root,rig,boots,animate,reset,stats:()=>({travel,cycles,weight,phase,turn,look})}
}
