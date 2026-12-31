const {chromium}=require(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
;(async()=>{
const browser=await chromium.launch({channel:'chrome'})
try{
for(const [width,height] of [[1366,850],[740,360]]){
const p=await browser.newPage({viewport:{width,height},hasTouch:width<800})
p.on('pageerror',console.log);p.on('console',m=>console.log(m.text()))
await p.goto(require('url').pathToFileURL(process.cwd()+'/index.html').href)
await p.evaluate(()=>document.fonts.ready)
await p.waitForTimeout(400)
await p.screenshot({path:width>800?'desktop.png':'mobile.png',fullPage:width>800})
if(width>800)await p.screenshot({path:'compare.png',fullPage:true,clip:{x:110,y:600,width:1140,height:325}})
await p.locator('#map button').nth(1).tap({timeout:1500}).catch(()=>p.locator('#map button').nth(1).click())
console.log(await p.locator('#status').innerText(),await p.locator('#measure').innerText())
if(width>800){
 await p.evaluate(()=>{
 const strip=document.createElement('aside')
 strip.style.cssText='display:flex;gap:26px;padding:20px;width:max-content;text-align:center;font:18px Kai'
 for(const [name,url,pos] of [['参考原图','sample.png','0 0'],['旧版 · 22 px','previous.png','-602px -61px'],['宣纸青铜 · 18 px','compare.png','-602px -61px']]){
 let col=document.createElement('div')
 col.innerHTML='<div style="width:202px;height:74px;margin-bottom:12px;background:url('+url+') '+pos+'"></div>'+name
 strip.append(col)
 }
 document.body.prepend(strip)
 })
 await p.locator('aside').screenshot({path:'revision.png'})
}
await p.locator('#size').fill('28');await p.locator('#reset').click()
console.log(await p.locator('#size').inputValue())
}
}finally{await browser.close()}
})()



