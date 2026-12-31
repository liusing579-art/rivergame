const entries=[
 ['scale','人物缩放',1,.65,1.24,.01],['speed','移动 m/s',1.68,.4,3,.02],
 ['rate','步频倍率',1,.5,1.6,.01],['turn','转向 rad/s',8.5,2,16,.1],
 ['armSwing','摆臂倍率',1,.6,1.3,.05],
 ['fov','垂直视角 °',38,26,60,.5],['height','机位高度 m',1.78,1.4,3.2,.01],
 ['horizon','地平线 px',282,190,340,1],['ambient','环境光',.87,0,3,.01],
 ['sun','方向光',3.05,0,6,.05],['shadow','投影浓度',.46,0,.9,.01],
 ['bounds','碰撞边界',false],['motion','局部环境',true]
]
const key='mangzhong.field.v1'
const defaults=Object.fromEntries(entries.map(([k,,v])=>[k,v]))
export const settings={...defaults}
try {
  const stored=JSON.parse(localStorage.getItem(key))
  for(const [k,,v,min,max] of entries){
    if(typeof stored?.[k]===typeof v && (min===undefined||stored[k]>=min&&stored[k]<=max))settings[k]=stored[k]
  }
}catch{}
export function setupDebug(field,apply,home){
  const $=s=>document.querySelector(s)
  const panel=$('aside'),border=$('#bounds'),dot=$('circle')
  border.setAttribute('viewBox','0 0 '+field.imageSize.join(' '))
  $('polygon').setAttribute('points',field.walkable.join(' '))
  const writers=entries.map(([k,label,v,min,max,step])=>{
    const row=document.createElement('label'), input=document.createElement('input')
    const result=document.createElement('span')
    row.append(label,input,result)
    $('section').append(row)
    input.id='param-'+k
    const checkbox=typeof v==='boolean'
    if(checkbox) input.type='checkbox'
    else Object.assign(input,{type:'range',min,max,step})
    function sync(){
      if(checkbox)input.checked=settings[k]
      else result.textContent=input.value=settings[k]
    }
    input.oninput=()=>{
      settings[k]=checkbox?input.checked:input.valueAsNumber
      sync()
      update()
    }
    sync()
    return sync
  })
  function update(){
    border.toggleAttribute('hidden',!settings.bounds)
    apply()
  }
  $('#save').onclick=()=>{
    try{localStorage.setItem(key,JSON.stringify(settings));$('#save').textContent='已保存'}
    catch{$('#save').textContent='保存失败'}
    setTimeout(()=>$('#save').textContent='保存参数',1200)
  }
  $('#reset').onclick=()=>{
    Object.assign(settings,defaults)
    writers.forEach(write=>write())
    try{localStorage.removeItem(key)}catch{}
    update()
  }
  $('#home').onclick=home
  update()
  return {
    toggle(){panel.hidden=!panel.hidden;if(panel.hidden)document.activeElement.blur()},
    report([x,y],pos,fps){
      if(settings.bounds){dot.setAttribute('cx',x);dot.setAttribute('cy',y)}
      if(!panel.hidden)$('output').textContent='脚底  '+x.toFixed(1)+' , '+y.toFixed(1)+' px     '+fps+' FPS\n地面  '+pos.x.toFixed(2)+' , '+pos.z.toFixed(2)+' m'
    }
  }
}
