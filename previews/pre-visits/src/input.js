export function controls(stick,toggle,moveTo,cancel){
  const thumb=stick.firstElementChild,stage=stick.parentElement
  let id=null,dx=0,dy=0
  window.addEventListener('keydown',e=>{
    if(e.code==='F2'){
      e.preventDefault()
      if(!e.repeat) toggle()
    }
    if(e.code==='Escape')cancel()
  })
  stage.addEventListener('pointerdown',e=>{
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
    if(id!==null)return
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
  const clear=()=>{cancel();release()}
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',clear)
  return ()=>[dx,dy]
}
