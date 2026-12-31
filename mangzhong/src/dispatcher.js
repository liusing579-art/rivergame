import * as T from 'three'
import { fitCostume } from './tailoring.js'

const tau=2*Math.PI, stride=1.30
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
    const arm=bones['Arm'+side],fore=bones['Forearm'+side],hand=bones['Hand'+side]
    return {side,sign:i?1:-1,boot,foot,upper,lower,sole,ankle,blob:contact(scene),
      arm,fore,hand,bindArm:arm.getWorldQuaternion(quat()),bindFore:fore.getWorldQuaternion(quat()),
      bindHand:hand.getWorldQuaternion(quat()),shoulder:arm.position.clone(),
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
  let hairX=0,hairVelocity=0,bagSwing=0,settle=1,leading=1,trail=0,prevSpeed=0
  let pivotBlend=0,loadShift=0,armEnergy=0
  function reset(){
    lastYaw=null;turn=look=hairX=hairVelocity=bagSwing=weight=0
    armEnergy=pivotBlend=loadShift=prevSpeed=trail=0
    phase=.22
    settle=1
    for(const l of legs)l.lock=l.planted=l.stop=l.base=null
  }

  // Heel strike at phase 0. Transfer weight to the toes before swing.
  // On the ground the shoe pivots about its heel or toe without losing
  // contact. The foot anchor lives in world space during straight travel.
  function target(leg,p,scale,yaw,rate,turnAmount){
    const {sign,ankle,sole}=leg
    const air=clamp((p-.58)/.42,0,1)
    const swing=smooth(air,0,1),lift=sin(Math.PI*(air+.052*sin(Math.PI*air)))**2
    const length=clamp(stride/rate,.75,1.36)
    // During a stop put the free foot down first. Transfer weight to it,
    // then bring the trailing shoe under the body in a short closing step.
    const closing=settle<1 && leg.stop
    const progress=clamp((settle-(leg.sign===leading?0:.46))/.54,0,1)
    const close=closing?smooth(progress,0,1):0
    const step=weight*(1-.88*turnAmount)
    const heel=-.205*(1-smooth(p,0,.105)+smooth(p,.87,.987))
    const push=.67*smooth(p,.365,.64)*(1-smooth(p,.64,.897))
    const pitch=closing?leg.stop.pitch*(1-close):(heel+push)*step
    leg.pitch=pitch
    // Retain the ideal stride velocity across the cycle boundary.
    const z=length*(.232-p+swing)
    const x=sign*lerp(.094,.052,step)+sign*(.012+.019*turnAmount)*lift*weight
    const base=vec(x,0,lerp(-sign*.044,z,step))
    if(closing){
      // The trailing boot stays planted through deceleration until its own
      // closing step starts. Transform its contact back into current rig space.
      base.copy(leg.stop.world).sub(root.position).applyAxisAngle(Y,-yaw).divideScalar(scale)
        .lerp(vec(sign*.094,0,-sign*.044),close)
    }
    const world=base.clone().multiplyScalar(scale).applyAxisAngle(Y,yaw).add(root.position)
    let swivel=0
    if(p>=.58 || weight===0 || closing)leg.lock=null
    else{
      if(!leg.lock){
        leg.starting=weight<.5&&!!leg.planted
        leg.lock=(leg.starting?leg.planted:world).clone();leg.yaw=yaw
      }
      // Keep the supporting foot on the ground while the pelvis rotates.
      // Limit torsion at the ankle and release the heel as the toe rolls off.
      const blend=(leg.starting?1:smooth(weight,.32,.87))*(1-smooth(p,.41,.58))
      const slack=lerp(.082,.052,turnAmount)*scale
      const diff=leg.lock.clone().sub(world)
      if(diff.length()>slack)leg.lock.copy(world).add(diff.setLength(slack))
      swivel=clamp(wrap(leg.yaw-yaw),-.56,.56)*blend
      base.lerp(leg.lock.clone().sub(root.position).applyAxisAngle(Y,-yaw).divideScalar(scale),blend)
    }
    leg.base=base.clone()
    leg.planted=base.clone().multiplyScalar(scale).applyAxisAngle(Y,yaw).add(root.position)
    const toeOut=sign*(.115-.065*weight)+swivel+.24*turn*lift
    leg.footQ.copy(rotation(Y,toeOut)).multiply(rotation(X,pitch))
    const c=cos(pitch),s=sin(pitch)
    let bottom=1
    for(const v of sole)bottom=min(bottom,c*v.y-s*v.z)
    const pivot=pitch>0?.166:-.056
    const roll=pivot*(1-c)+.099*s
    leg.clearance=(.056-.011*turnAmount)*lift*weight
    if(closing)leg.clearance=leg.stop.clearance*(1-close)+leg.stop.lift*sin(Math.PI*progress)**2
    ankle.set(base.x+sin(toeOut)*roll,-bottom+leg.clearance,base.z+cos(toeOut)*roll)
    leg.thighOrigin.copy(leg.upper.position).applyQuaternion(hips.quaternion).add(hips.position)
  }

  // Construct the three segments in chest space. The elbow bends forward
  // independently of each arm's mirrored bind axes. The hand trails the elbow.
  function swingArm(l,t,amplitude,breath){
    const {arm,fore,hand,side,sign,armTrack,bindArm,bindFore,bindHand}=l
    const delta=quat().fromArray(armTrack.evaluate(walk.time)).multiply(rest[arm.name].clone().invert())
    const arc=2*Math.atan2(delta.x*Math.sign(delta.w),abs(delta.w))
    const drive=sign*cos(t-.21)
    const reach=sign*cos(t-.52)
    const lag=sign*sin(t-.25)
    const relaxed=sin(elapsed*1.53+sign*.69)*(1-weight)
    // Shoulder leads the elbow. The forearm carries through the reversal
    // before the wrist follows. Keep the bag-side swing slightly shorter.
    const swing=amplitude*(side==='R'?.95:1)
    const pitch=.087+(.57*arc-.151*drive+.014*sin(2*t-.6)+.032)*swing
      +.03*turn*sign+.009*relaxed
    const flex=.22+(.126+.09*reach+.043*lag+.022*sin(2*t-.9))*swing+.07*abs(turn)
    // Lateral clearance follows the arm's actual angle, independent of gain.
    const clearance=side==='R'?.103+(.06+.021*weight)*smooth(.02-pitch,-.19,.12):0
    const out=-.061+clearance+.036*abs(turn)+.014*swing*(1-drive)
    arm.position.copy(l.shoulder)
    arm.position.y+=.004*drive*swing+.002*breath
    arm.position.z+=.01*drive*swing
    const upper=rotation(Z,sign*out).multiply(rotation(X,pitch)).multiply(bindArm)
    const lower=rotation(Z,sign*(out-.055-.055*max(0,reach)*swing))
      .multiply(rotation(X,pitch-flex)).multiply(bindFore)
    const wrist=rotation(Z,sign*(out-.084)).multiply(rotation(X,pitch-.57*flex-.084*lag*swing))
      .multiply(rotation(Y,sign*(.20+.085*reach*swing))).multiply(bindHand)
    arm.quaternion.copy(upper)
    fore.quaternion.copy(upper).invert().multiply(lower)
    hand.quaternion.copy(lower).invert().multiply(wrist)
  }

  function animate(dt,meters,yaw,settings,headingError=0){
    const {scale,rate,shadow}=settings
    root.scale.setScalar(scale);root.rotation.y=yaw
    elapsed+=dt;travel+=meters
    const rotationStep=lastYaw===null?0:wrap(yaw-lastYaw)
    lastYaw=yaw
    const speed=dt?meters/(scale*dt):0,omega=dt?rotationStep/dt:0
    const turning=smooth(abs(omega),.65,5.8)
    turn=damp(turn,clamp(omega/6,-1,1),12,dt)
    pivotBlend=damp(pivotBlend,turning,turning>pivotBlend?18:11,dt)
    look=damp(look,clamp(headingError*.72+turn*.25,-.76,.76),16,dt)
    const accel=dt?clamp((speed-prevSpeed)/dt,-6,6):0
    loadShift=damp(loadShift,accel/6,9,dt)
    prevSpeed=speed
    const active=max(smooth(speed,.008,.53),turning)
    const braking=active<.67 && active<weight-.09
    if(active>.04 && (!braking && settle===1 || active>weight || active>.67)){
      settle=1
      for(const l of legs)l.stop=null
    }else if(weight>.08 && settle===1 && legs[0].base && (braking||active<.04)){
      settle=0
      leading=phase>.5?-1:1
      for(const l of legs){
        const lift=min(.052,l.base.distanceTo(vec(l.sign*.094,0,-l.sign*.044))*.27)
        l.stop={world:l.planted.clone(),clearance:l.clearance,pitch:l.pitch,lift}
      }
    }
    settle=min(1,settle+dt/.43)
    weight=damp(weight,active,active>weight?13:10,dt)
    if(weight<.001)weight=0
    const turns=meters*rate/(stride*scale)
    const pivot=max(0,abs(rotationStep)/Math.PI*1.18-turns)*turning
    cycles+=turns
    phase=fraction(phase+turns+pivot)
    if(weight===0)phase=.22
    walk.setEffectiveWeight(weight)
    walk.time=phase*clip.duration
    mixer.update(0)
    const t=phase*tau,breath=sin(elapsed*1.82)*(1-weight)
    const strideWave=cos(t-.13),load=sin(t-.08),bob=-cos(t*2-.40)
    const walkAmount=weight*(1-.64*pivotBlend)
    // Right leg advances with the left shoulder. The head compensates for
    // the pelvis rotation and looks into the turn ahead of the torso.
    const hipYaw=.128*strideWave*walkAmount-.075*turn
    hips.position.set(-.034*load*weight+(.016+.003*sin(elapsed*.93))*(1-weight),
      .786-.020*weight+.018*bob*walkAmount-.011*pivotBlend,.008*sin(2*t-.62)*walkAmount)
    hips.quaternion.setFromEuler(new T.Euler(.018*weight,hipYaw,-.052*load*weight+.041*(1-weight),'YXZ'))
    for(const l of legs)target(l,fraction(phase+(l.sign>0?.5:0)),scale,yaw,rate,pivotBlend)
    // Lower the pelvis only as far as needed for the more extended leg.
    let drop=0
    for(const l of legs){
      const d=l.thighOrigin.clone().sub(l.ankle)
      const reach=l.lower.position.length()+l.foot.position.length()-.003
      const excess=d.y-sqrt(max(0,reach*reach-d.x*d.x-d.z*d.z))
      drop=max(drop,excess>.014?excess:Math.max(0,excess+.014)**2/.056)
    }
    hips.position.y-=drop
    for(const l of legs){l.thighOrigin.y-=drop;solveLeg(l,hips)}
    const chestYaw=-.127*cos(t-.38)*walkAmount+.38*look-.046*(1-weight)
    const lean=(.064+.011*sin(t*2-.6))*walkAmount+.012*breath+.048*loadShift
    const chest=quat().setFromEuler(new T.Euler(lean,chestYaw,.042*sin(t-.27)*weight-.075*turn-.017*(1-weight),'YXZ'))
    spine.quaternion.copy(hips.quaternion).invert().multiply(chest)
    spine.position.y=.15996+.003*breath
    head.quaternion.copy(chest).invert().multiply(quat().setFromEuler(
      new T.Euler(.011*sin(t*2-.4)*weight+.007*breath,look-.025*strideWave*weight-.10*(1-weight)+.035*sin(elapsed*.93),-.026*turn,'YXZ')))
    const effort=clamp(speed/1.68,0,1.1)*(1-.75*pivotBlend)
    armEnergy=damp(armEnergy,effort,effort>armEnergy?10:8,dt)
    const amplitude=armEnergy*(settings.armSwing??1)*smooth(weight,0,.25)
    for(const l of legs)swingArm(l,t,amplitude,breath)
    const aim=-.032*sin(t-.83)*weight-.071*turn+.004*breath
    for(let i=0;i<3;i++){
      hairVelocity+=((aim-hairX)*112-14*hairVelocity)*dt/3
      hairX+=hairVelocity*dt/3
    }
    trail=damp(trail,.017*walkAmount+.027*loadShift+.013*abs(turn),8,dt)
    bagSwing=damp(bagSwing,sin(t-.52)*weight+turn*.6-loadShift*.48,11,dt)
    secondary(weight*sin(2*t-1.4),hairX,bagSwing,trail,walkAmount*cos(t-.35))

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
