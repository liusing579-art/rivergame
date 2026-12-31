import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {story} from './story.js'

const cache=new Map()
async function picture(url){
  const img=new Image()
  img.src=url
  await img.decode()
  return img
}
export function loadVisit(id){
  if(!cache.has(id)){
    const s=story[id]
    const promise=Promise.all([picture(s.background),picture(s.portrait),new GLTFLoader().loadAsync(s.model)])
      .then(([background,portrait,gltf])=>{
        if(background.naturalWidth!==s.field.imageSize[0]||background.naturalHeight!==s.field.imageSize[1])throw Error('背景与坐标不匹配')
        return {background,portrait,npc:new NPCController(gltf,s.field.farmer.feet,id)}
      }).catch(e=>{cache.delete(id);throw e})
    cache.set(id,promise)
  }
  return cache.get(id)
}
export class NPCController{
  constructor(gltf,feet,id){
    this.id=id;this.feet=feet
    this.group=new T.Group()
    this.body=gltf.scene
    this.group.add(this.body)
    this.body.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false}})
    this.mixer=new T.AnimationMixer(this.body)
    const action=name=>{
      const clip=T.AnimationClip.findByName(gltf.animations,name).clone()
      const first=Math.min(...clip.tracks.map(t=>t.times[0]))
      clip.tracks.forEach(t=>t.shift(-first))
      clip.resetDuration()
      return this.mixer.clipAction(clip)
    }
    this.idle=action('Idle')
    this.wave=action('Wave').setLoop(T.LoopOnce,1)
    this.wave.clampWhenFinished=true
    this.height=id==='plain'?1.72:1.58
    this.facing=id==='plain'?-.62:-.46
    this.waves=0
    // Local soft contact shadow also covers distances beyond the moving sun map.
    const shadow=new T.Mesh(new T.PlaneGeometry(.88,.59).rotateX(-Math.PI/2),
      new T.ShaderMaterial({transparent:true,depthWrite:false,
        vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 p;void main(){float a=max(0.,1.-dot(p,p));gl_FragColor=vec4(.11,.07,.045,a*a*.61);}' }))
    shadow.position.set(.055,.002,.03)
    shadow.renderOrder=2
    this.group.add(shadow)
    this.reset()
  }
  reset(){
    this.near=false
    this.waving=false
    this.wave.stop()
    this.idle.reset().play()
    this.body.rotation.y=this.facing
  }
  place(map){
    const p=map.ground(this.feet)
    this.group.position.copy(p)
    const top=map.pixel(p.clone().add(new T.Vector3(0,this.height,0)))
    const el=document.querySelector('#villager')
    el.style.left=this.feet[0]/story[this.id].field.imageSize[0]*100+'%'
    el.style.top=top[1]/story[this.id].field.imageSize[1]*100+'%'
    el.style.height=(this.feet[1]-top[1])/story[this.id].field.imageSize[1]*100+'%'
    this.label=''
  }
  update(dt,pos){
    const dir=pos.clone().sub(this.group.position),d=dir.length()
    if(!this.near&&d<2.65){
      this.near=true
      if(!this.waving){
        this.wave.reset().play().crossFadeFrom(this.idle,.24,false)
        this.waving=true;this.waves++
      }
    }else if(this.near&&d>3.65)this.near=false
    if(this.waving&&this.wave.time>=this.wave.getClip().duration-.32){
      this.idle.reset().play().crossFadeFrom(this.wave,.3,false)
      this.waving=false
    }
    const angle=this.near&&d>.35?Math.atan2(dir.x,dir.z):this.facing
    const delta=angle-this.body.rotation.y
    this.body.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*4))
    this.mixer.update(dt)
    const label=this.near?(matchMedia('(any-pointer:coarse)').matches?'交谈':'[E] 交谈'):story[this.id].name
    if(this.label!==label){
      this.label=label
      document.querySelector('#npcTag').setAttribute('label',label)
      document.querySelector('#villager').classList.toggle('near',this.near)
    }
  }
}
