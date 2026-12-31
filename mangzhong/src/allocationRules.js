export const ids=['pool','plain','reservoir']
export const chapter={
  title:'第一篇 · 分水有度',
  knowledge:['分配水资源时，应当统筹考虑平原和丘陵地区的用水需求。','丘陵灌区主要在夏季、秋季提前蓄水。'],
  basis:['《四川省都江堰水利工程管理条例》','第三十一条第一款、第三款。']
}
export const outcomes={
  3:['秋收有余','平原用水3滴，水库蓄水2滴。','今年的秋收收益增加，冬季可维修2项工程。'],
  2:['蓄水备春','平原用水2滴，水库蓄水3滴。','为来年春灌储备了更多水，冬季可维修1项工程。']
}
export function valid(drops){
  return Array.isArray(drops)&&drops.length===5&&drops.every((d,i)=>d?.id===i+1&&ids.includes(d.location))
}
export function count(drops){
  if(!valid(drops))throw Error('水滴数据异常')
  const n=place=>drops.filter(d=>d.location===place).length
  const plainWater=n('plain'),reservoirWater=n('reservoir'),remainingWater=n('pool')
  return {totalWater:5,plainWater,reservoirWater,remainingWater,
    canConfirm:remainingWater===0&&plainWater>=2&&reservoirWater>=2&&plainWater+reservoirWater===5}
}
export function autumnState(saved){
  const drops=valid(saved?.drops)?saved.drops.map(({id,location})=>({id,location})):
    Array.from({length:5},(_,i)=>({id:i+1,location:'pool'}))
  const totals=count(drops)
  const confirmed=saved?.confirmed===true&&totals.canConfirm
  const phase=confirmed?(['book','complete'].includes(saved.phase)?saved.phase:'result'):'draft'
  return {autumn:{drops,...totals,confirmed,phase,
    repairSlots:confirmed?(totals.plainWater===3?2:1):0,
    storedWater:confirmed?totals.reservoirWater:0,
    history:!confirmed&&Array.isArray(saved?.history)?saved.history.filter(valid):[]},
    lawBook:{unlockedChapters:confirmed?[1]:[]}}
}
export function move(a,id,location){
  if(a.confirmed||!ids.includes(location)||!a.drops.some(d=>d.id===id&&d.location!==location))return false
  a.history.push(a.drops)
  a.drops=a.drops.map(d=>d.id===id?{id,location}:d)
  Object.assign(a,count(a.drops))
  return true
}
export function undo(a){
  if(a.confirmed||!a.history.length)return false
  a.drops=a.history.pop()
  Object.assign(a,count(a.drops))
  return true
}
export function confirmWater(state){
  const a=state.autumn
  if(a.confirmed||!count(a.drops).canConfirm)return false
  Object.assign(state,autumnState({drops:a.drops,confirmed:true}))
  return true
}
