// Record the real WebGL animation over the fixed plate. The route stays on
// the near road, away from foreground silhouettes. No camera transforms.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const fs=require('node:fs')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:810}})
 await page.goto((process.env.DEMO_URL||'http://127.0.0.1:5186/')+'?qa')
 await page.waitForFunction(()=>window.qa!==undefined)
 await page.evaluate(()=>{qa.pause();document.getElementById('world').style.visibility='hidden'})
 const base=await page.screenshot()
 const result=await page.evaluate(async b64=>{
   const layer=new Image()
   layer.src='data:image/png;base64,'+b64
   await layer.decode()
   const canvas=document.createElement('canvas')
   canvas.width=1440;canvas.height=810
   const c=canvas.getContext('2d',{alpha:false})
   const stream=canvas.captureStream(30)
   const mimeType=MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.4d002a')?'video/mp4;codecs=avc1.4d002a':'video/webm;codecs=vp9'
   const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:10000000})
   const pieces=[]
   recorder.ondataavailable=e=>pieces.push(e.data)
   const done=new Promise(resolve=>{recorder.onstop=resolve})
   const route=[[32,0,0],[65,1,0],[18,0,0],[76,0,-1],[37,-1,0],[32,0,0],[100,0,1],[59,0,0],[93,0,-1],[44,0,0]]
   const input=route.flatMap(([frames,x,y])=>Array.from({length:frames},()=>[x,y]))
   const world=qa.renderer.domElement
   world.style.visibility='visible'
   const render=()=>{c.drawImage(layer,0,0);c.drawImage(world,0,0)}
   qa.run(60);render()
   recorder.start()
   let i=0,start=performance.now()
   while(i<input.length){
     await new Promise(requestAnimationFrame)
     const end=Math.min(input.length,Math.floor((performance.now()-start)*.06))
     if(i>=end)continue
     while(i<end)qa.run(1,...input[i++])
     render()
   }
   recorder.stop()
   await done
   stream.getTracks().forEach(t=>t.stop())
   const file=new Blob(pieces,{type:mimeType})
   const video=document.createElement('video')
   video.src=URL.createObjectURL(file)
   video.muted=true
   await video.play()
   await new Promise(resolve=>video.requestVideoFrameCallback(resolve))
   video.pause()
   const data=await new Promise(resolve=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.readAsDataURL(file)
   })
   return {data:data.split(',')[1],type:mimeType,width:video.videoWidth,height:video.videoHeight}
 },base.toString('base64'))
 const dest='screenshots/walk.'+(result.type.includes('mp4')?'mp4':'webm')
 fs.writeFileSync(dest,Buffer.from(result.data,'base64'))
 console.log(dest,result.width,result.height,fs.statSync(dest).size)
 }finally{await browser.close()}
})()
