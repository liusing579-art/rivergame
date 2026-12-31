const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:1672,height:941}})
 p.on('pageerror',console.error);p.on('console',m=>console.log(m.text()))
 await p.goto((process.env.DEMO_URL||'http://127.0.0.1:5186/')+'?qa')
 await p.waitForFunction(()=>window.qa!==undefined,null,{timeout:16000})
 console.log(await p.evaluate(()=>{qa.pause();qa.run(40);return [qa.state(),qa.renderer.info.render,qa.rig?.name]}))
 await p.screenshot({path:'tests/spawn.png'})
 for(const [name,yaw,x,y] of [['side',Math.PI/2,1,0],['front',0,0,1],['back',Math.PI,0,-1]]){
 console.log(await p.evaluate(([yaw,x,y])=>{qa.place([705,785],yaw);qa.run(17,x,y);return qa.state()},[yaw,x,y]))
 await p.screenshot({path:'tests/'+name+'.png',clip:{x:470,y:170,width:530,height:760}})
 }
 }finally{await b.close()}
})()

