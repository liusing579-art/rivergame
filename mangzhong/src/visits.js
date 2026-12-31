import './plate.js'
import {story,state,fresh,save,play,sounds} from './story.js'
import {loadVisit} from './npc.js'
import {allocationScene} from './allocation.js'

const $=s=>document.querySelector(s)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const reduced=()=>$('#reduce').checked||matchMedia('(prefers-reduced-motion:reduce)').matches
const delay=ms=>sleep(reduced()?65:ms)
export function visits(world){
  const stage=$('#stage'),curtain=$('#curtain'),dialog=$('#dialogue'),next=$('#next')
  const options=$('#options'),marker=$('#villager')
  let timer,coverTimer,typing=false,closing=false,busy=false,ready=false
  const current=()=>story[state.currentScene]
  const allocation=allocationScene(enterScene,reduced)
  function mode(value){
    state.gameMode=stage.dataset.mode=value
    world.stop()
    $('aside').hidden=true
  }
  function remember(){
    if(ready&&current())state.playerPositions[state.currentScene]=world.position()
    save()
  }
  function available(){return !busy&&state.gameMode==='exploration'&&options.hidden}
  function sound(){play('button',sounds.button)}
  function setReduced(){
    stage.classList.toggle('reduced',$('#reduce').checked)
    try{localStorage.setItem('mangzhong.reduce',String($('#reduce').checked))}catch{}
  }
  try{$('#reduce').checked=localStorage.getItem('mangzhong.reduce')==='true'}catch{}
  setReduced()
  $('#reduce').onchange=setReduced
  $('#openSettings').onclick=()=>{
    if(!available())return
    world.stop();options.hidden=false
  }
  $('#resume').onclick=()=>options.hidden=true
  function finish(){
    clearInterval(timer);typing=false
    const s=current(),i=state.currentDialogueIndex
    $('#line').textContent=s.lines[i]
    const last=i===s.lines.length-1
    dialog.classList.toggle('final',last)
    $('#needs').hidden=!last
    next.textContent=last?s.button:'继续'
    if(last){
      $('#needs strong').textContent=s.needs[0]
      $('#needs span').textContent=s.needs[1]
      state[state.currentScene+'DialogueCompleted']=true
      save()
    }
  }
  function showLine(){
    clearInterval(timer)
    const s=current(),i=state.currentDialogueIndex
    play('voice',s.voice[i])
    next.textContent='继续'
    $('#line').textContent=''
    typing=true
    let count=0
    if(reduced())return finish()
    timer=setInterval(()=>{
      $('#line').textContent=s.lines[i].slice(0,++count)
      if(count>=s.lines[i].length)finish()
    },56)
  }
  function talk(){
    if(!available())return
    remember()
    mode('dialogue')
    state.currentDialogueIndex=0
    $('#speaker').setAttribute('label',current().name)
    $('#needs').hidden=true
    dialog.hidden=false
    dialog.className=''
    void dialog.offsetWidth
    dialog.classList.add('show')
    coverTimer=setTimeout(()=>dialog.classList.add('opaque'),510)
    document.activeElement.blur()
    showLine()
  }
  async function close(){
    if(closing||busy||state.gameMode!=='dialogue')return
    closing=true;clearInterval(timer);play('voice')
    clearTimeout(coverTimer)
    dialog.classList.remove('show','opaque')
    await delay(490)
    dialog.hidden=true
    state.currentDialogueIndex=0
    mode('exploration')
    closing=false
  }
  function advance(explicit){
    if(closing||busy||state.gameMode!=='dialogue')return
    if(typing)return finish()
    if(state.currentDialogueIndex<current().lines.length-1){
      state.currentDialogueIndex++
      showLine()
    }else if(explicit)enterScene(current().next)
  }
  dialog.onclick=e=>{
    if(e.target.closest('#closeTalk'))return close()
    advance(!!e.target.closest('#next'))
  }
  marker.onclick=talk
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
    if(state.gameMode==='dialogue'){
      if(e.code==='Escape')close()
      if(e.code==='Space'||e.key==='Enter'){
        e.preventDefault()
        if(e.target.closest('#closeTalk'))close()
        else advance(true)
      }
    }else if(e.code==='KeyE'&&world.near()&&available())talk()
    else if(e.code==='Escape')options.hidden=true
  })
  stage.addEventListener('click',sound,true)
  function display(id,data){
    if(data){
      world.activate(id,data,state.playerPositions[id])
      state[id+'Visited']=true
      $('#location').textContent=story[id].location
      $('#npcHit').setAttribute('aria-label','与'+story[id].name+'交谈')
      $('#portrait').src=data.portrait.src
    }
    state.currentScene=id
    allocation.display(id)
    state.currentDialogueIndex=0
    play('ambient',story[id]?.ambient)
    ready=true;save()
  }
  async function enterScene(id,restart=false){
    if(busy||closing||!['plain','reservoir','allocation','autumnSettlement','winter'].includes(id))return
    if(['autumnSettlement','winter'].includes(id)&&!state.autumn.confirmed)return
    busy=true
    allocation.pause()
    remember()
    if(restart)Object.assign(state,fresh())
    clearInterval(timer);clearTimeout(coverTimer);play('voice');play('transition',sounds.transition)
    options.hidden=true
    mode('transition')
    const target=story[id]
    const load=()=>target?loadVisit(id).catch(()=>null):Promise.resolve(null)
    const pending=load()
    if(!dialog.hidden){dialog.classList.add('depart');await delay(190)}
    $('#curtain b').textContent=id==='reservoir'?'丘陵灌区':id==='plain'?'平原灌区':''
    $('#curtain span').textContent=id==='reservoir'?'黑龙滩水库':''
    curtain.hidden=false;void curtain.offsetWidth;curtain.classList.add('show')
    await delay(490)
    dialog.hidden=true;dialog.className=''
    const waiting=setTimeout(()=>$('#curtain span').textContent='正在载入场景…',250)
    let data=await pending
    clearTimeout(waiting)
    while(target&&!data){
      $('#curtain span').textContent='场景载入失败，请重试'
      $('#retry').hidden=false
      await new Promise(r=>$('#retry').onclick=r)
      $('#retry').hidden=true
      $('#curtain span').textContent='正在载入场景…'
      data=await load()
    }
    display(id,data)
    $('#curtain span').textContent=id==='reservoir'?'黑龙滩水库':''
    await delay(240)
    curtain.classList.remove('show')
    await delay(490)
    curtain.hidden=true
    busy=false
    mode(target?'exploration':'allocation')
    remember()
    window.dispatchEvent(new CustomEvent('mangzhong:scene',{detail:structuredClone(state)}))
  }
  $('#toPlain').onclick=()=>enterScene('plain')
  $('#toLake').onclick=()=>enterScene('reservoir')
  $('#leave').onclick=()=>enterScene('allocation')
  $('#restart').onclick=$('#newGame').onclick=()=>enterScene('plain',true)
  window.addEventListener('pagehide',remember)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()})
  return {
    available,remember,
    async init(){
      const id=state.currentScene
      display(id,story[id]?await loadVisit(id):null)
      mode(story[id]?'exploration':'allocation')
      window.enterScene=id=>enterScene(id)
      window.getVisitState=()=>structuredClone(state)
      const preload=()=>loadVisit('reservoir').catch(()=>{})
      if('requestIdleCallback' in window)requestIdleCallback(preload,{timeout:1500})
      else setTimeout(preload,600)
    }
  }
}
