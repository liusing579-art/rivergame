const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const url=process.env.DEMO_URL||'http://127.0.0.1:5186/'
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 const errors=[]
 try{
 for(const mobile of [false,true]){
 const p=await b.newPage({viewport:mobile?{width:844,height:390}:{width:1600,height:900},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 p.on('request',r=>{if(/^http/.test(r.url()))assert(r.url().startsWith(url),r.url())})
 async function load(){
   await p.goto(url+'?qa')
   await p.waitForFunction(()=>window.qa!==undefined,null,{timeout:20000})
 }
 const shot=name=>p.screenshot({path:'screenshots/'+name+'.png'})
 await load()
 const state=()=>p.evaluate(()=>qa.state())
 const matrix=()=>p.evaluate(()=>[...qa.camera.matrixWorld.elements,...qa.camera.projectionMatrix.elements])
 const before=await matrix()
 assert.deepEqual((await state()).feet,[707,823])
 assert.equal(await p.locator('#stick').isVisible(),mobile)
 await p.waitForTimeout(1300)
 console.log(mobile?'Touch':'Desktop',await p.evaluate(()=>{
  const gl=qa.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
  return [qa.state().fps,ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),qa.renderer.domElement.width,qa.renderer.domElement.height]
 }))
 if(mobile){
   await shot('mobile')
   const c=await p.context().newCDPSession(p)
   const box=await p.locator('#stick').boundingBox()
   const x=box.x+box.width/2,y=box.y+box.height/2
   const finger=(type,points)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:points})
   await finger('touchStart',[{x,y}])
   await finger('touchMove',[{x,y:y-55}])
   await p.waitForTimeout(750)
   const moved=await state()
   await finger('touchMove',[{x:x+64,y}])
   await p.waitForTimeout(450)
   await finger('touchEnd',[])
   await p.waitForTimeout(1050)
   const end=await state()
   console.log('touch',moved.feet,end.feet,end.weight)
   assert(moved.feet[1]<815 && end.feet[0]>720 && end.weight<.03)
   assert.deepEqual(await matrix(),before)
   await p.close()
   continue
 }
 const click=async(x,y)=>{const r=await p.locator('#stage').boundingBox();await p.mouse.click(r.x+x*r.width/1672,r.y+y*r.height/941)}
 await click(710,610)
 await p.waitForTimeout(650)
 assert((await state()).feet[1]<815)
 await p.evaluate(()=>qa.pause())
 for(const point of [[200,403],[1380,453],[707,823]]){
   await click(...point)
   assert(await p.locator('#destination').isVisible())
   const result=await p.evaluate(()=>{
     for(let i=0;i<180&&qa.state().remaining;i++)qa.run(15)
     qa.run(90)
     return qa.state()
   })
   console.log('click',point,result.feet,result.weight)
   assert(Math.hypot(result.feet[0]-point[0],result.feet[1]-point[1])<2)
   assert(!result.remaining&&!result.weight)
 }
 await click(95,250)
 assert(!(await state()).remaining)
 await click(700,560)
 await p.keyboard.press('Escape')
 assert(!(await state()).remaining)
 assert.deepEqual(await matrix(),before)
 const data=await p.evaluate(()=>{
  const rig=qa.actor.rig
  const list=[]
  rig.traverse(m=>{if(m.isSkinnedMesh)list.push([m.name,m.skeleton.bones.length,m.material.map?.image?.width])})
  qa.place(qa.field.spawn)
  qa.run(70)
  const start=qa.state().cycles
  const heights=[]
  for(const pt of [[707,823],[758,639],[471,423],[1299,474]]){
    qa.place(pt);qa.run()
    const head=rig.getObjectByName('Head')
    const v=qa.actor.root.position.clone()
    head.getWorldPosition(v)
    v.y+=.21
    heights.push(pt[1]-qa.map.pixel(v)[1])
  }
  qa.place(qa.field.spawn)
  let maxError=0, maxGap=0
  for(let j=0;j<56;j++){
    qa.run(4,0,-1)
    const min=qa.actor.boots.map(boot=>{
      let y=Infinity
      const v=boot.position.clone()
      for(let i=0;i<boot.geometry.attributes.position.count;i++)y=Math.min(y,boot.getVertexPosition(i,v).applyMatrix4(boot.matrixWorld).y)
      return y
    })
    maxError=Math.max(maxError,Math.abs(Math.min(...min)))
    maxGap=Math.max(maxGap,...min)
  }
  return {list,heights,maxError,maxGap,cycles:qa.state().cycles-start}
 })
 console.log('Rig',data)
 assert(data.list.length===12&&data.list.every(([,bones,width])=>bones===15&&width===1536))
 assert(data.maxError<.0001&&data.maxGap>.035&&data.cycles>3)
 assert(data.heights[0]>data.heights[1]&&data.heights[1]>data.heights[3]&&data.heights[3]>data.heights[2])
 await p.evaluate(()=>{qa.place(qa.field.spawn);qa.run(90)})
 await shot('near')
 await p.evaluate(()=>{qa.run(126,.32,-.9474)})
 console.log('fork',await state())
 await shot('fork')
 const travel=async route=>p.evaluate(route=>{
   const checkpoints=[]
   for(const [tx,ty] of route){
     let i=0
     for(;i<500;i++){
       const [x,y]=qa.state().feet
       const dx=tx-x,dy=ty-y,n=Math.hypot(dx,dy)
       if(n<6)break
       qa.run(4,dx/n,dy/n)
     }
     if(i===500)throw Error('Blocked '+qa.state().feet+' -> '+[tx,ty])
     checkpoints.push(qa.state().feet)
   }
   return checkpoints
 },route)
 console.log('bridge',await travel([[711,538],[670,500],[582,443],[490,424],[446,421]]))
 await shot('bridge')
 console.log('gate',await travel([[353,414]]))
 await p.screenshot({path:'tests/gate.png',clip:{x:220,y:220,width:280,height:250}})
 await p.evaluate(()=>{qa.place(qa.field.spawn);qa.run(80)})
 console.log('right',await travel([[816,698],[934,602],[1037,548],[1162,510],[1270,481]]))
 await shot('right')
 assert.deepEqual(await matrix(),before)
 await p.keyboard.press('F2')
 assert(await p.locator('aside').isVisible())
 await p.locator('#param-speed').fill('1.6')
 await p.locator('#param-bounds').check()
 await p.evaluate(()=>qa.run(35))
 await shot('debug')
 await p.locator('#save').click()
 await load()
 assert.equal(await p.evaluate(()=>qa.cfg.speed),1.6)
 assert(await p.locator('#bounds').isVisible())
 await p.keyboard.press('F2')
 await p.locator('#reset').click()
 await p.keyboard.press('F2')
 assert(!await p.locator('#bounds').isVisible())
 await p.setViewportSize({width:1244,height:690})
 await p.waitForTimeout(350)
 const sizes=await p.evaluate(()=>['plate','world'].map(id=>document.getElementById(id).getBoundingClientRect().toJSON()))
 assert.deepEqual(sizes[0],sizes[1])
 await p.close()
 }
 assert.deepEqual(errors,[])
 console.log('Browser checks passed')
 }finally{console.log(errors);await b.close()}
})()
