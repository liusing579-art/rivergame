const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const tag=process.argv[2]||String(Date.now())
assert(/^[a-z0-9-]+$/i.test(tag))
const dir='../previews/'+tag
fs.mkdirSync(dir)
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 for(const mobile of [false,true]){
 const p=await b.newPage({viewport:mobile?{width:844,height:390}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,offline:!!process.env.OFFLINE})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message.slice(0,180))})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))})
 const shot=async name=>{
   await p.waitForTimeout(100)
   const file=dir+'/'+(mobile?'touch-':'')+name+'.jpg'
   const img=await p.screenshot({type:'jpeg',quality:74,path:file})
   assert(img.length<500000)
 }
 const click=async id=>{const l=p.locator(id);await l[mobile?'tap':'click']({timeout:4000})}
 const mode=async m=>p.waitForFunction(m=>document.querySelector('#stage').dataset.mode===m,m,{timeout:7000})
 const state=()=>p.evaluate(()=>getVisitState())
 const wait=n=>p.waitForTimeout(n)
 const load=async()=>{
   await p.goto(process.env.OFFLINE?pathToFileURL(process.env.OFFLINE).href:'http://127.0.0.1:5186/?qa')
   await p.waitForSelector('#loading',{state:'hidden',timeout:18000})
   await p.evaluate(()=>document.fonts.ready)
 }
 await load()
 await shot('01-plain')
 if(process.env.OFFLINE){
   await click('#npcHit');await mode('dialogue');await wait(600);await shot('offline')
   await p.evaluate(()=>enterScene('reservoir'));await mode('exploration');await shot('offline-lake')
   await click('#leave');await mode('allocation');assert.deepEqual(errors,[]);await p.close();continue
 }
 const feet=()=>p.evaluate(()=>qa.state().feet)
 const original=await feet()
 if(mobile){
   const r=await p.locator('#stick').boundingBox()
   const c=await p.context().newCDPSession(p)
   await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+6}]})
   await wait(450)
   await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 }else{
   await p.keyboard.down('w');await wait(400);await p.keyboard.up('w')
 }
 await wait(400);assert((await feet())[1]<original[1])
 const saved=await feet()
 await click('#npcHit');await mode('dialogue');await wait(560)
 await click('#closeTalk');await mode('exploration')
 assert.deepEqual(await feet(),saved)
 for(const [id,base] of [['plain',2],['reservoir',6]]){
   if(id==='reservoir')await shot('05-lake')
   const isPlain=id==='plain'
   const goal=isPlain?[1220,499]:[1030,600]
   if(!mobile){
     const r=await p.locator('#stage').boundingBox()
     await p.mouse.click(r.x+goal[0]*r.width/1672,r.y+goal[1]*r.height/941)
     await p.evaluate(()=>{qa.pause();for(let i=0;i<100&&qa.state().remaining;i++)qa.run(10);qa.pause(false)})
   }else await p.evaluate(pt=>qa.place(pt),goal)
   await wait(350)
   console.log(id,mobile,await feet(),await p.evaluate(()=>[qa.npc.near,qa.npc.waves,qa.npc.wave.time]))
   await p.waitForSelector('#villager.near',{timeout:2500})
   assert(await p.evaluate(()=>document.querySelector('#npcTag svg').getBoundingClientRect().right <
     document.querySelector('#npcTag').shadowRoot.querySelector('span b').getBoundingClientRect().left))
   await wait(650);await shot('0'+base+'-talk')
   const waves=await p.evaluate(()=>{qa.pause();const n=qa.npc.waves;qa.run(220);qa.pause(false);return [n,qa.npc.waves,qa.npc.waving]})
   assert(waves[0]>0&&waves[0]===waves[1]&&!waves[2])
   if(!mobile&&isPlain)await p.keyboard.press('e')
   else await click('#npcTag')
   await mode('dialogue');await wait(1350)
   await shot('0'+(base+1)+'-dialogue')
   console.log(await p.locator('#line').textContent())
   if(mobile)await click('#next')
   else await p.keyboard.press('Space')
   assert.equal((await state()).currentDialogueIndex,1)
   if(mobile)await click('#next')
   else await p.keyboard.press('Enter')
   await wait(340);assert((await state())[id+'DialogueCompleted'])
   await shot('0'+(base+2)+'-next')
   await click('#next');await mode(isPlain?'exploration':'allocation')
 }
 await shot('09-allocation')
 const done=await state()
 assert(done.plainVisited&&done.reservoirVisited)
 await click('#autumnMenu')
 await click('#toLake');await mode('exploration')
 assert.deepEqual(await feet(),done.playerPositions.reservoir)
 await click('#npcHit');await wait(560);await click('#closeTalk');await mode('exploration')
 await click('#leave');await mode('allocation')
 await click('#autumnMenu');await click('#newGame');await mode('exploration')
 assert(!(await state()).plainDialogueCompleted)
 await click('#leave');await mode('allocation')
 await click('#autumnMenu');await click('#toLake');await mode('exploration')
 await click('#leave');await mode('allocation')
 assert(!(await state()).reservoirDialogueCompleted)
 await p.reload();await mode('allocation')
 await click('#autumnMenu');await click('#toPlain');await mode('exploration')
 assert.deepEqual(errors,[])
 console.log('Passed',mobile?'touch':'desktop')
 await p.close()
 }
 }finally{await b.close()}
})()
