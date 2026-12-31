import plain from '../assets/field.json'
import {autumnState} from './allocationRules.js'
import reservoir from '../assets/Reservoir/Reservoir.json'
import fieldImage from '../assets/field.png?url'
import lakeImage from '../assets/Reservoir/Reservoir.png?url'
import farmer from '../assets/Farmer/Farmer.glb?url'
import portrait from '../assets/Farmer/Dialogue.png?url'
import grandma from '../assets/Reservoir/Grandma.glb?url'
import lakePortrait from '../assets/Reservoir/ReservoirDialogue.png?url'

// The reservoir kit supplies the second conversation. Keep each line in one place.
const files={'Grandma.glb':grandma,'ReservoirDialogue.png':lakePortrait}
export const story={
  plain:{field:plain,location:'平原灌区',name:'平原农户',background:fieldImage,model:farmer,portrait,
    lines:['调度员，你来啦！你看，今年的稻子长得多好。','趁着还有水，再浇一次，今年就能多收些粮食！'],
    needs:['平原农田 · 至少需要2滴水','额外用水可增加秋收收益'],
    button:'前往丘陵灌区',next:'reservoir',voice:[null,null],ambient:null},
  reservoir:{field:reservoir,location:'黑龙滩水库',name:'丘陵农户',background:lakeImage,
    model:files[reservoir.farmer.model],portrait:files[reservoir.farmer.dialogueImage],
    lines:reservoir.farmer.lines,needs:['黑龙滩水库 · 至少需要2滴水','额外蓄水可增加来年春灌储备'],
    button:reservoir.farmer.button,next:'allocation',voice:[null,null],ambient:null}
}
export const sounds={button:null,transition:null}
const channels=new Map()
export function play(channel,url){
  channels.get(channel)?.pause()
  channels.delete(channel)
  if(!url)return
  try{
    const a=new Audio(url)
    a.loop=channel==='ambient'
    channels.set(channel,a)
    a.play().catch(()=>{})
  }catch{}
}

const key='mangzhong.visits.v1'
export function fresh(){
  return {...autumnState(),currentScene:'plain',gameMode:'exploration',plainVisited:true,reservoirVisited:false,
    plainDialogueCompleted:false,reservoirDialogueCompleted:false,currentDialogueIndex:0,playerPositions:{}}
}
export const state=fresh()
try{
  const data=JSON.parse(localStorage.getItem(key))
  if(data&&['plain','reservoir','allocation','autumnSettlement','winter'].includes(data.currentScene)){
    Object.assign(state,autumnState(data.autumn))
    for(const k of Object.keys(state))if(typeof state[k]==='boolean')state[k]=data[k]===true
    state.currentScene=!state.autumn.confirmed&&['winter','autumnSettlement'].includes(data.currentScene)?'allocation':data.currentScene
    state.playerPositions=data.playerPositions||{}
  }
}catch{}
export function save(){
  try{localStorage.setItem(key,JSON.stringify(state))}catch{}
}
