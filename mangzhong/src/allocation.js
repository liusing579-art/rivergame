import {state,save,story} from './story.js'
import {autumnState,chapter,confirmWater,move,outcomes,undo} from './allocationRules.js'
import {waterEffects} from './waterEffects.js'
import dropImage from '../assets/Autumn/Drop.webp?url'

export function allocationScene(enterScene,reduced){
  const root=document.querySelector('#allocation')
  const $=selector=>root.querySelector(selector)
  const effects=waterEffects(root,reduced)
  const menu=$('#allocationOptions'),book=$('#bookView'),result=$('#result'),settlement=$('#settlement')
  const demand=$('#demand'),warning=$('#warning'),goal=$('#goal')
  const slots={pool:$('#pool'),reservoir:$('#reservoir .assigned'),plain:$('#plain .assigned')}
  const drops=Array.from({length:5},(_,i)=>{
    const btn=document.createElement('button')
    btn.className='drop'
    btn.dataset.id=i+1
    btn.setAttribute('aria-label','第'+(i+1)+'滴水')
    const image=new Image()
    image.src=dropImage;image.alt='';image.draggable=false
    btn.append(image)
    return btn
  })
  let selected=null,drag=null,timer,automatic=false,warningTimer,lastWarning='',active=false,consume=false
  let tap=null
  const visible=()=>active&&state.gameMode==='allocation'&&menu.hidden&&book.hidden&&settlement.hidden
  const editable=()=>visible()&&!state.autumn.confirmed
  const animate=(el,frames,ms=300)=>{
    if(!reduced())el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.68,.25,1)'})
  }
  function select(btn){
    selected?.classList.remove('selected')
    selected=btn
    selected?.classList.add('selected')
  }
  function feedback(id){
    for(const el of root.querySelectorAll('[data-area]'))el.classList.toggle('highlight',el.dataset.area===id)
    effects.highlight(id)
  }
  function ripple(x,y){
    if(reduced())return
    const ring=document.createElement('div')
    ring.className='ripple'
    ring.style.left=x/8+'%';ring.style.top=y/4.5+'%'
    root.append(ring)
    setTimeout(()=>ring.remove(),900)
  }
  function redraw(instant=false,origin){
    const a=state.autumn
    const old=drops.map(el=>el.getBoundingClientRect())
    const last=a.plainWater===2&&a.reservoirWater===2&&a.remainingWater===1
    root.classList.toggle('last',last)
    root.classList.toggle('eligible',a.canConfirm)
    root.classList.toggle('frozen',a.confirmed)
    const tip=last?'最后一滴水，你想留给谁？':a.canConfirm?'两地用水需求已满足':'将5滴秋水分配给平原农田和水库'
    if(goal.textContent!==tip){
      goal.textContent=tip
      if(!instant)animate(goal,[{opacity:.1},{opacity:1}])
    }
    $('#plain .count').textContent='已分'+a.plainWater+'滴'
    $('#reservoir .count').textContent='已蓄'+a.reservoirWater+'滴'
    $('#undoWater').disabled=!a.history.length||a.confirmed
    $('#confirmWater').disabled=!a.canConfirm||a.confirmed
    $('#redo').hidden=a.confirmed
    $('#dragHint').textContent=a.remainingWater?'拖动水滴，分配秋水':'拖动水滴，可重新分配'
    const short=a.plainWater>3?'reservoir':a.reservoirWater>3?'plain':''
    $('#plain').classList.toggle('short',short==='plain')
    $('#reservoir').classList.toggle('short',short==='reservoir')
    if(lastWarning!==short||instant){
      clearTimeout(warningTimer)
      warning.hidden=!short
      warning.textContent=short==='reservoir'?'“我们明年春天的水还没有着落呢！”\n丘陵地区蓄水不足':'平原农田的基本用水需求尚未满足'
      if(short==='reservoir')warningTimer=setTimeout(()=>warning.textContent='丘陵地区蓄水不足',3600)
      lastWarning=short
    }
    for(const {id,location} of a.drops){
      const el=drops[id-1]
      el.getAnimations().forEach(anim=>anim.cancel())
      el.disabled=a.confirmed
      slots[location].append(el)
    }
    if(!instant&&!a.confirmed)drops.forEach((el,i)=>{
      const before=origin?.el===el?origin.rect:old[i],after=el.getBoundingClientRect()
      const x=before.x+before.width/2-after.x-after.width/2
      const y=before.y+before.height/2-after.y-after.height/2
      if(after.width&&before.width&&(x||y||before.width!==after.width)){
        animate(el,[{transform:'translate('+x+'px,'+y+'px) scale('+before.width/after.width+')'}, {transform:'none'}],310)
      }
    })
    effects.update(a,instant)
  }
  function change(fn,origin){
    if(!editable())return
    demand.hidden=true;select(null)
    if(fn())save()
    redraw(false,origin)
  }
  function coords(x,y){
    const r=root.getBoundingClientRect()
    return [(x-r.left)/r.width*800,(y-r.top)/r.height*450]
  }
  function destination(x,y){
    const [u,v]=coords(x,y)
    if(u<0||u>800||v<0||v>450)return
    const hit=document.elementFromPoint(x,y)
    if(!hit||!root.contains(hit)||hit.closest('#autumnTools,#confirmWater,#undoWater'))return
    const label=hit.closest('[data-area]')
    if(label)return label.dataset.area
    if(v>357&&u>163&&u<637)return 'pool'
    return effects.zone(u,v)
  }
  function moveDrop(el,where,x,y,rect){
    const id=Number(el.dataset.id)
    if(where&&where!=='pool'&&where!==state.autumn.drops[id-1].location)ripple(...coords(x,y))
    change(()=>move(state.autumn,id,where),rect?{el,rect}:null)
  }
  function cancel(){
    tap=null
    if(drag){
      const {el,copy,id}=drag
      drag=null
      copy?.remove();el.classList.remove('ghost')
      if(root.hasPointerCapture(id))root.releasePointerCapture(id)
    }
    feedback('')
    select(null)
  }
  function follow(e){
    const d=drag
    if(!d||e.pointerId!==d.id)return
    if(!d.copy&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<5)return
    if(!d.copy){
      d.copy=d.el.cloneNode(true)
      d.copy.removeAttribute('data-id')
      d.copy.className='drop moving'
      d.copy.tabIndex=-1
      d.copy.setAttribute('aria-hidden','true')
      root.append(d.copy)
      d.el.classList.add('ghost')
    }
    const box=root.getBoundingClientRect()
    d.copy.style.left=e.clientX-box.left+'px'
    d.copy.style.top=e.clientY-box.top-(e.pointerType==='touch'?26:0)+'px'
    feedback(destination(e.clientX,e.clientY))
  }
  root.addEventListener('pointerdown',e=>{
    if(!active||drag||e.button!==0||!e.isPrimary)return
    consume=false
    const el=e.target.closest('[data-id]')
    if(e.pointerType==='touch'&&!el)tap={id:e.pointerId,x:e.clientX,y:e.clientY,target:e.target}
    if(!editable())return
    if(e.target.closest('#autumnTools,#confirmWater,#undoWater'))return
    if(el){
      consume=true
      e.preventDefault()
      demand.hidden=true
      const wasSelected=selected===el
      select(el)
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,el,wasSelected}
      root.setPointerCapture(e.pointerId)
    }else if(selected){
      tap=null
      consume=true
      e.preventDefault()
      root.setPointerCapture(e.pointerId)
      moveDrop(selected,destination(e.clientX,e.clientY),e.clientX,e.clientY)
    }
  })
  root.addEventListener('pointermove',follow)
  // Touch browsers may suppress the compatibility click just after a drag.
  // Handle a stationary release once and suppress the extra native activation.
  root.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
  root.addEventListener('pointerup',e=>{
    if(tap?.id===e.pointerId){
      const hit=tap
      tap=null
      if(Math.hypot(e.clientX-hit.x,e.clientY-hit.y)<12){
        const btn=hit.target.closest('button')
        if(btn)btn.click()
        else hit.target.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:e.clientX,clientY:e.clientY,detail:1}))
      }
      return
    }
    if(!drag||drag.id!==e.pointerId)return
    follow(e)
    const {el,copy,wasSelected}=drag
    const rect=copy?.getBoundingClientRect()
    const where=destination(e.clientX,e.clientY)
    cancel()
    if(copy)moveDrop(el,where,e.clientX,e.clientY,rect)
    else if(!wasSelected)select(el)
  })
  for(const type of ['pointercancel','lostpointercapture'])root.addEventListener(type,e=>{
    if(drag?.id===e.pointerId||tap?.id===e.pointerId)cancel()
  })
  for(const type of ['resize','blur'])window.addEventListener(type,()=>{if(active)cancel()})
  document.addEventListener('visibilitychange',()=>{if(active&&document.hidden)cancel()})

  function showDemand(id,reason){
    const a=state.autumn
    const title=reason?'黑龙滩水库':story[id].name
    const text=reason?'丘陵地区离水源较远，提前蓄水可以减轻来年春灌的供水压力。':'“'+story[id].lines[1]+'”'
    const stats=id==='plain'?'平原用水：'+a.plainWater+'滴':'当前蓄水：'+a.reservoirWater+'滴'
    demand.innerHTML='<strong>'+title+'</strong><br>'+text+(reason?'':'<div>'+stats+'<br>基本需求：2滴</div>')
    demand.hidden=false
  }
  root.addEventListener('click',e=>{
    if(!editable()||drag||selected||consume||e.target===root&&e.detail===0)return
    if(e.target.closest('[data-id],#autumnTools, #undoWater, #confirmWater'))return
    const district=e.target.closest('.district')
    if(e.target.closest('.face'))showDemand(district.id,false)
    else if(district?.id==='reservoir'||effects.zone(...coords(e.clientX,e.clientY))==='reservoir')showDemand('reservoir',true)
    else demand.hidden=true
  })
  $('#undoWater').onclick=()=>{cancel();change(()=>undo(state.autumn))}
  $('#autumnMenu').onclick=()=>{
    cancel();menu.hidden=false;demand.hidden=true
  }
  $('#backBoard').onclick=()=>menu.hidden=true
  $('#redo').onclick=()=>{
    menu.hidden=true
    change(()=>{Object.assign(state,autumnState());return true})
  }
  $('#startOver').onclick=()=>enterScene('plain',true)
  $('#again').onclick=()=>{
    if(!active||state.gameMode!=='allocation')return
    Object.assign(state,autumnState())
    enterScene('allocation')
  }
  function openBook(unlock=false){
    clearTimeout(timer);cancel()
    demand.hidden=true
    automatic=unlock
    const has=state.lawBook.unlockedChapters.includes(1)
    $('#bookProgress').textContent='治水法典　'+(has?'1':'0')+'/5'
    $('#lawTitle').textContent=has?chapter.title:'未收录'
    $('#knowledge').textContent=has?chapter.knowledge.join('\n'):''
    $('#lawBasis').textContent=has?'法律依据\n'+chapter.basis.join('\n'):''
    $('#bookNext').textContent=unlock?'继续':'关闭'
    if(unlock){
      state.autumn.phase='book'
      save()
    }
    result.hidden=true
    book.classList.toggle('unlock',unlock)
    book.hidden=false
  }
  function closeBook(){
    if(book.hidden)return
    book.hidden=true
    if(automatic){
      automatic=false
      state.autumn.phase='complete'
      save()
      enterScene('autumnSettlement')
    }
  }
  function showResult(){
    const [title,...lines]=outcomes[state.autumn.plainWater]
    $('.resultTitle').textContent=title
    $('.summary').textContent=lines.join('\n')
    result.hidden=false
    timer=setTimeout(()=>openBook(true),2600)
  }
  $('#confirmWater').onclick=()=>{
    if(!editable()||drag||!confirmWater(state))return
    save();cancel();demand.hidden=true
    redraw(true);showResult()
  }
  $('#readLaw').onclick=()=>openBook(true)
  $('#codex').onclick=()=>{
    if(!result.hidden)openBook(true)
    else openBook()
  }
  $('#reviewLaw').onclick=()=>openBook()
  $('#bookNext').onclick=$('.closeBook').onclick=closeBook
  document.addEventListener('keydown',e=>{
    if(!active||e.key!=='Escape')return
    if(!book.hidden)closeBook()
    else{cancel();menu.hidden=true;demand.hidden=true}
  })
  function showSettlement(){
    const a=state.autumn
    $('#figures').textContent='平原用水：'+a.plainWater+'滴\n水库蓄水：'+a.reservoirWater+'滴\n冬修名额：'+a.repairSlots+'项\n治水法典：1/5'
    settlement.hidden=false
  }
  return {
    pause(){
      cancel();clearTimeout(timer);clearTimeout(warningTimer)
      active=false;effects.hide()
    },
    display(id){
      active=['allocation','winter','autumnSettlement'].includes(id)
      root.hidden=!active
      if(!active)return
      book.hidden=result.hidden=menu.hidden=settlement.hidden=demand.hidden=true
      effects.show()
      redraw(true)
      const a=state.autumn
      if(id!=='allocation'||a.phase==='complete')showSettlement()
      else if(a.phase==='result')showResult()
      else if(a.phase==='book')openBook(true)
    }
  }
}
