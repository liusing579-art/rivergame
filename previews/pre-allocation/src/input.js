export function controls(stick,toggle,moveTo,cancel,enabled){
  const keys=new Set()
  const directions=['KeyW','ArrowUp','KeyS','ArrowDown','KeyA','ArrowLeft','KeyD','ArrowRight']
  const thumb=stick.firstElementChild,stage=stick.parentElement
  let id=null,dx=0,dy=0
  window.addEventListener('keydown',e=>{
    if(!enabled())return
    if(directions.includes(e.code)&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input')){
      e.preventDefault();cancel();keys.add(e.code)
    }
    if(e.code==='F2'){
      e.preventDefault()
      if(!e.repeat) toggle()
    }
    if(e.code==='Escape')cancel()
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  stage.addEventListener('pointerdown',e=>{
    if(!enabled())return
    if(e.pointerType!=='mouse'||e.button!==0||e.target!==stage||id!==null)return
    const box=stage.getBoundingClientRect()
    moveTo((e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height)
  })
  function drag(e){
    if(e.pointerId!==id)return
    const box=stick.getBoundingClientRect(), radius=box.width*.31
    const x=e.clientX-box.left-box.width/2, y=e.clientY-box.top-box.height/2
    const length=Math.hypot(x,y), factor=Math.max(length,radius)
    dx=length>radius*.08?x/factor:0
    dy=length>radius*.08?y/factor:0
    thumb.style.transform='translate('+dx*radius+'px,'+dy*radius+'px)'
  }
  function release(){
    dx=dy=0
    id=null
    thumb.style.transition='transform .13s ease-out'
    thumb.style.transform='none'
  }
  stick.onpointerdown=e=>{
    if(!enabled()||id!==null)return
    cancel()
    id=e.pointerId
    stick.setPointerCapture(id)
    thumb.style.transition='none'
    drag(e)
  }
  stick.onpointermove=drag
  stick.onpointercancel=stick.onlostpointercapture=stick.onpointerup=e=>{
    if(id===e.pointerId)release()
  }
  const clear=()=>{keys.clear();cancel();release()}
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',clear)
  const on=i=>Number(keys.has(directions[i])||keys.has(directions[i+1]))
  const input=()=>{
    const x=dx+on(6)-on(4),y=dy+on(2)-on(0),n=Math.max(1,Math.hypot(x,y))
    return [x/n,y/n]
  }
  input.clear=clear
  return input
}
