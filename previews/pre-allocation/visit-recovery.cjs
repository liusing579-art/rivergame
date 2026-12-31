const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
;(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  try{
    const p=await browser.newPage({viewport:{width:960,height:540},reducedMotion:'reduce'})
    let fail=true,loads=0
    await p.route('**/Grandma.glb*',route=>{
      if(route.request().resourceType()==='script')return route.continue()
      loads++
      return fail?route.abort():route.continue()
    })
    await p.goto('http://127.0.0.1:5186/?qa')
    await p.waitForFunction(()=>window.qa)
    await p.click('#npcHit')
    assert.equal(await p.textContent('#line'),'调度员，你来啦！你看，今年的稻子长得多好。')
    await p.click('#next')
    assert.equal(await p.textContent('#line'),'趁着还有水，再浇一次，今年就能多收些粮食！')
    await p.click('#next')
    await p.waitForSelector('#retry',{timeout:5000})
    fail=false
    await p.click('#retry')
    await p.waitForFunction(()=>getVisitState().currentScene==='reservoir'&&getVisitState().gameMode==='exploration')
    const previous=loads
    await p.evaluate(()=>enterScene('plain'))
    await p.evaluate(()=>enterScene('reservoir'))
    assert.equal(previous,loads)
    await p.click('#npcHit')
    await p.click('#next')
    assert.equal(await p.textContent('#line'),'我们离水源远，现在多存一点，明年插秧就不用那么着急了。')
    await p.click('#closeTalk')
    await p.waitForFunction(()=>getVisitState().gameMode==='exploration')
    await p.click('#openSettings')
    await p.click('#restart')
    await p.waitForFunction(()=>!getVisitState().reservoirVisited&&getVisitState().gameMode==='exploration')
    assert.deepEqual(await p.evaluate(()=>qa.state().feet),[707,823])
    console.log('Retry, cache, reduced motion and restart OK')
  }finally{await browser.close()}
})()
