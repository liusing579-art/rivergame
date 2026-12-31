const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const {writeFileSync}=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:1672,height:941}})
 p.on('pageerror',console.error)
 await p.goto((process.env.DEMO_URL||'http://127.0.0.1:5186/')+'?qa')
 await p.waitForFunction(()=>window.qa!==undefined)
 const report=await p.evaluate(()=>{
   qa.pause()
   const v=qa.actor.root.position.clone()
   const pos=name=>qa.actor.rig.getObjectByName(name).getWorldPosition(v).clone()
   const strip=document.createElement('canvas'),ctx=strip.getContext('2d')
   strip.width=1440;strip.height=660
   ctx.fillStyle='#d8d3c5';ctx.fillRect(0,0,1440,660)
   qa.place([600,803],Math.PI/2)
   let maxDrift=0,travel=0,previous=null,frames=0
   const rows=[]
   for(let i=0;i<90;i++){
     qa.run(1,1,0)
     const {feet,phase,weight}=qa.state(),root=qa.actor.root.position
     if(i>=11 && (i-11)%5===0 && i<71){
       const j=(i-11)/5
       const args=[feet[0]-218,feet[1]-573,436,627,j%6*240,Math.floor(j/6)*330,230,330]
       ctx.drawImage(document.getElementById('plate'),...args)
       ctx.drawImage(qa.renderer.domElement,...args)
     }
     const foot=pos('FootR'),hand=pos('HandR'),hip=pos('Hips')
     if(phase>.13 && phase<.38 && weight>.999){
       if(previous){
        frames++;maxDrift=Math.max(maxDrift,foot.distanceTo(previous))
        travel+=foot.distanceTo(previous)
       }
       previous=foot
     }else previous=null
     if(i>=15 && i%3===0 && i<=75)rows.push([i,phase,hip.y,foot.x-root.x,foot.y,hand.x-root.x,hand.y].map(x=>Math.round(x*1000)/1000))
   }
   const saved=strip.toDataURL()
   qa.place([735,698],Math.PI)
   qa.run(30)
   const cam=qa.camera.matrixWorld.toArray()
   let maxTurn=0,last=qa.state().yaw
   for(let i=0;i<50;i++){
     qa.run(1,0,1)
     const curr=qa.state().yaw
     maxTurn=Math.max(maxTurn,Math.abs(curr-last));last=curr
   }
   const finalYaw=qa.state().yaw
   qa.run(75)
   return {saved,rows,frames,travel,maxDrift,maxTurn,finalYaw,after:qa.state(),fixed:cam.every((n,i)=>n===qa.camera.matrixWorld.elements[i])}
 })
 const {saved,rows,...metrics}=report
 console.table(rows)
 console.log(metrics)
 writeFileSync('tests/cycle.png',Buffer.from(saved.split(',')[1],'base64'))
 assert(metrics.frames>=6&&metrics.maxDrift<.002)
 assert(metrics.maxTurn<.155&&Math.cos(metrics.finalYaw)>.9)
 assert(metrics.after.weight===0&&metrics.fixed)
 }finally{await b.close()}
})()
