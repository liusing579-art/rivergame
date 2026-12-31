const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const tag=process.argv[2]||Date.now().toString()
assert(/^[a-z0-9-]+$/i.test(tag))
const dest='../previews/'+tag
fs.mkdirSync(dest)
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390}})
 const c=await p.context().newCDPSession(p)
 const errors=[]
 p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 await p.goto('http://127.0.0.1:5186/')
 const tap=s=>p.locator(s).tap({timeout:5000})
 const wait=n=>p.waitForTimeout(n)
 const state=()=>p.evaluate(()=>getVisitState().autumn)
 const shot=async name=>{
   const bytes=await p.screenshot({type:'jpeg',quality:60,path:dest+'/'+name+'.jpg'})
   assert(bytes.length<500000)
 }
 await p.waitForSelector('#loading',{state:'hidden'})
 await tap('#leave')
 await p.waitForFunction(()=>getVisitState().gameMode==='allocation')
 const touch=(type,...touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
 async function start(i,u,v){
   const a=await p.locator('[data-id="'+i+'"]').boundingBox(),r=await p.locator('#allocation').boundingBox()
   assert(a.y+a.height<=r.y+r.height+1)
   await touch('touchStart',{x:a.x+a.width/2,y:a.y+a.height/2})
   await touch('touchMove',{x:r.x+r.width*u,y:r.y+r.height*v})
 }
 async function drop(i,u,v){
   await start(i,u,v)
   await touch('touchEnd');await wait(370)
 }
 await start(1,.22,.47);await touch('touchCancel')
 assert.equal((await state()).remainingWater,5)
 await start(1,.21,.45);await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await touch('touchEnd')
 assert.equal((await state()).remainingWater,5)
 await start(1,.74,.46)
 await p.setViewportSize({width:667,height:375});await wait(200);await touch('touchEnd')
 assert.equal((await state()).remainingWater,5)
 for(const [width,height] of [[667,375],[844,390],[1024,768],[1280,720],[1366,768],[1920,1080]]){
   await p.setViewportSize({width,height})
   await wait(420)
   await shot(width+'-start')
   await drop(1,.235,.46)
   await drop(2,.765,.46)
   await drop(3,.13,.47)
   await drop(4,.85,.51)
   const a=await state()
   console.log(width,height,a.plainWater,a.reservoirWater,a.remainingWater)
   assert.deepEqual([a.plainWater,a.reservoirWater,a.remainingWater],[2,2,1])
   await wait(680);await shot(width+'-last')
   await drop(5,.85,.51)
   assert((await state()).canConfirm)
   assert(await p.evaluate(()=>scrollX===0&&scrollY===0))
   if(width===667||width===844){
     await drop(1,.84,.51);await shot(width+'-warning')
     await tap('#undoWater');await wait(350)
     assert((await state()).canConfirm)
     await tap('#confirmWater');await wait(460);await shot(width+'-result')
     await tap('#readLaw');await wait(1800);await shot(width+'-book')
     await tap('#bookNext')
     await p.waitForFunction(()=>getVisitState().currentScene==='autumnSettlement'&&getVisitState().gameMode==='allocation')
     await tap('#again');await p.waitForFunction(()=>getVisitState().gameMode==='allocation')
   }else{await tap('#autumnMenu');await tap('#redo')}
 }
 assert.deepEqual(errors,[])
 console.log('I passed')
 }finally{await b.close()}
})()
