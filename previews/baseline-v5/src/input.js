export function controls(stick,toggle){
  const keys=new Set(), thumb=stick.firstElementChild
  const moves=['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
  let id=null,dx=0,dy=0
  window.addEventListener('keydown',e=>{
    if(e.code==='F2'){
      e.preventDefault()
      if(!e.repeat) toggle()
    }
    if(!moves.includes(e.code)||e.ctrlKey||e.altKey||e.metaKey) return
    if(e.target.matches('input')&&e.code.startsWith('Arrow')) return
    e.preventDefault()
    keys.add(e.code)
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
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
    id=e.pointerId
    stick.setPointerCapture(id)
    thumb.style.transition='none'
    drag(e)
  }
  stick.onpointermove=drag
  stick.onpointercancel=stick.onlostpointercapture=stick.onpointerup=e=>{
    if(id===e.pointerId)release()
  }
  const clear=()=>{keys.clear();release()}
  window.addEventListener('blur',clear)
  document.addEventListener('visibilitychange',clear)
  const on=(a,b)=>Number(keys.has(a)||keys.has(b))
  return ()=>{
    const x=dx+on('KeyD','ArrowRight')-on('KeyA','ArrowLeft')
    const y=dy+on('KeyS','ArrowDown')-on('KeyW','ArrowUp')
    const n=Math.max(1,Math.hypot(x,y))
    return [x/n,y/n]
  }
}
