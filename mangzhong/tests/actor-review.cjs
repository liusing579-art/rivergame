// Run from mangzhong with the Vite development server running.
// Only save small contact sheets, keeping the existing full-size QA captures intact.
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const fs=require('node:fs')
const assert=require('node:assert/strict')
;(async()=>{
  const tag=process.argv[2]||Date.now().toString()
  assert(/^[a-z0-9-]+$/i.test(tag))
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage({viewport:{width:1672,height:941}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.goto((process.env.DEMO_URL||'http://127.0.0.1:5186/')+'?qa')
    await page.waitForFunction(()=>window.qa)
    await page.evaluate(()=>qa.pause())
    fs.mkdirSync('../previews',{recursive:true})
    for(const mode of ['actor','walk','turn']){
      const data=await page.evaluate(mode=>{
        const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d')
        const poses=mode==='actor',w=poses?300:189,h=poses?590:290,cols=poses?4:6
        sheet.width=w*cols;sheet.height=h*(poses?1:2)
        ctx.imageSmoothingQuality='high'
        const shot=(i)=>{
          const [x,y]=qa.state().feet
          const scale=(y-282)/541
          const box=[x-304*scale*w/h,y-571*scale,608*scale*w/h,608*scale,
            (i%cols)*w,Math.floor(i/cols)*h,w,h]
          ctx.drawImage(document.querySelector('#plate'),...box)
          ctx.drawImage(qa.renderer.domElement,...box)
        }
        if(poses){
          for(const [i,angle] of [0,-.74,Math.PI/2,Math.PI].entries()){
            qa.place([707,823],angle);qa.run(70);shot(i)
          }
        }else{
          const walking=mode==='walk'
          qa.place(walking?[593,803]:[740,740],walking?Math.PI/2:Math.PI)
          qa.run(60)
          if(walking)qa.run(15,1,0)
          for(let i=0;i<12;i++){
            if(walking)qa.run(i?4:1,1,0)
            else qa.run(4,0,i<9?1:0)
            shot(i)
          }
        }
        return sheet.toDataURL('image/jpeg',.86).split(',')[1]
      },mode)
      const img=Buffer.from(data,'base64')
      assert(img.length<500000)
      const path='../previews/'+mode+'-'+tag+'.jpg'
      fs.writeFileSync(path,img,{flag:'wx'})
      console.log(path,img.length)
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
