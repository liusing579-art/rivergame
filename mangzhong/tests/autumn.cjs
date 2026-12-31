const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const tag=process.argv[2]||Date.now().toString()
assert(/^[a-z0-9-]+$/i.test(tag))
const dir='../previews/'+tag
fs.mkdirSync(dir)
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const errors=[]
 const page=await browser.newPage({viewport:{width:1366,height:768},offline:!!process.env.OFFLINE})
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>{console.log(e.message.slice(0,200));errors.push(e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150))})
 const wait=n=>page.waitForTimeout(n)
 const click=selector=>page.locator(selector).click()
 const mode=m=>page.waitForFunction(m=>window.getVisitState?.().gameMode===m&&document.querySelector('#loading').hidden,m,{timeout:15000})
 const shot=async name=>{
  const bytes=await page.screenshot({type:'jpeg',quality:73,path:dir+'/'+name+'.jpg'})
  assert(bytes.length<500000)
 }
 const snapshot=()=>page.evaluate(()=>getVisitState())
 const check=async(p,r,left)=>{
   const {autumn:a}=await snapshot()
   assert.deepEqual([a.plainWater,a.reservoirWater,a.remainingWater],[p,r,left])
   assert.equal(new Set(a.drops.map(d=>d.id)).size,5)
   assert.equal(await page.locator('#allocation [data-id]').count(),5)
   assert.equal(await page.isEnabled('#confirmWater'),!left&&p>=2&&r>=2&&!a.confirmed)
 }
 const center=async sel=>{const b=await page.locator(sel).boundingBox();assert(b,sel);return [b.x+b.width/2,b.y+b.height/2]}
 const point=async(x,y)=>{const b=await page.locator('#allocation').boundingBox();return [b.x+x*b.width/800,b.y+y*b.height/450]}
 const drop=id=>'[data-id="'+id+'"]'
 const drag=async(id,to,inspect=false)=>{
   const dest=await point(...to)
   await page.mouse.move(...await center(drop(id)))
   await page.mouse.down()
   await page.mouse.move(...dest,{steps:5})
   if(inspect)await shot('03-drag')
   await page.mouse.up()
   await wait(330)
 }
 const P=[698,241],R=[95,218]
 const undo=async()=>{await click('#undoWater');await wait(340)}
 const menu=async option=>{await click('#autumnMenu');await click(option)}
 await page.goto(process.env.OFFLINE?pathToFileURL(process.env.OFFLINE).href:'http://127.0.0.1:5186/')
 await mode('exploration')
 if(!process.env.OFFLINE){
   for(const id of ['plain','reservoir']){
     await click('#npcHit');await mode('dialogue')
     await page.waitForFunction(()=>document.querySelector('#line').textContent.endsWith('。'))
     await click('#next')
     await page.waitForSelector('#dialogue.final')
     await wait(360)
     if(id==='reservoir')await shot('01-grandma')
     await click('#next')
     if(id==='reservoir'){await wait(510);await shot('01-transition')}
     await mode(id==='plain'?'exploration':'allocation')
   }
 }else{await click('#leave');await mode('allocation')}
 await wait(500)
 await check(0,0,5);await shot('02-initial')
 await click('#codex');assert.equal(await page.textContent('#lawTitle'),'未收录');await click('#bookNext')
 await click('#reservoir .face');assert(await page.isVisible('#demand'));await shot('demand')
 await page.mouse.click(...await point(405,210))
 await page.mouse.click(...await point(60,212));assert((await page.textContent('#demand')).includes('离水源'))
 await drag(1,[400,80]);await check(0,0,5)
 await drag(1,R,true);await wait(680);await check(0,1,4)
 await drag(2,R);await wait(700);await shot('04-lake')
 await drag(3,P);await drag(4,P);await wait(720)
 await check(2,2,1);assert(await page.isVisible('#allocation.last'));await shot('06-last')
 await drag(5,P);await wait(650);await shot('05-fields')
 await check(3,2,0)
 await drag(2,P);await check(4,1,0);await shot('07-warning')
 await drag(5,[390,398]);await check(3,1,1)
 await drag(5,P);await undo();await undo();await undo();await check(3,2,0)
 await menu('#redo');await wait(350)
 for(let i=1;i<=4;i++)await drag(i,R)
 await check(0,4,1);assert(await page.isVisible('#warning'));await drag(5,P)
 await check(1,4,0);await shot('warning-plain')
 await menu('#redo');await wait(350)
 for(let i=1;i<=4;i++)await drag(i,P)
 await check(4,0,1);assert(await page.isVisible('#warning'))
 await drag(5,R);await drag(1,R)
 await check(3,2,0)
 await page.reload();await mode('allocation')
 await check(3,2,0)
 assert((await snapshot()).autumn.repairSlots===0)
 await click('#confirmWater');await wait(460);await shot('08-result-A')
 await page.evaluate(()=>document.querySelector('#confirmWater').click())
 let s=await snapshot()
 assert.deepEqual([s.autumn.repairSlots,s.autumn.storedWater,s.lawBook.unlockedChapters],[2,2,[1]])
 await page.waitForSelector('#bookView.unlock');await wait(1930);await shot('10-codex')
 await click('#bookNext');await page.waitForFunction(()=>getVisitState().currentScene==='autumnSettlement'&&getVisitState().gameMode==='allocation')
 await shot('11-settlement')
 await page.reload();await mode('allocation')
 assert.deepEqual((await snapshot()).autumn,{...s.autumn,phase:'complete'})
 await click('#reviewLaw');await click('#bookNext')
 await click('#again');await mode('allocation');await check(0,0,5)
 for(let i=1;i<=5;i++){
   await click(drop(i));await page.mouse.click(...await point(...(i<3?P:R)));await wait(330)
 }
 await check(2,3,0)
 await click('#confirmWater');await wait(500);await shot('09-result-B')
 await click('#readLaw');await wait(1800);await click('#bookNext');await mode('allocation')
 s=await snapshot()
 assert.deepEqual([s.autumn.repairSlots,s.autumn.storedWater,s.lawBook.unlockedChapters],[1,3,[1]])
 if(!process.env.OFFLINE)assert(s.plainDialogueCompleted&&s.reservoirDialogueCompleted)
 await click('#startOver');await mode('exploration');await click('#leave');await mode('allocation')
 s=await snapshot();assert(!s.plainDialogueCompleted&&!s.reservoirDialogueCompleted&&!s.autumn.confirmed&&!s.lawBook.unlockedChapters.length)
 await check(0,0,5)
 assert.deepEqual(errors,[])
 console.log('A–H passed',tag)
 }finally{await browser.close()}
})()
