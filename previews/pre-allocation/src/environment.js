import * as T from 'three'

// All outlines are traced on the unmodified plate, in its original pixels.
// Red = water, green = wind. The edges fade before the road or masonry.
const water=[
  [12,774],[55,700],[124,643],[226,597],[263,573],[284,500],
  [450,500],[483,477],[497,480],[485,565],[433,611],[387,640],
  [376,688],[328,720],[294,774],[215,783],[120,812],[65,778]
]
const wind=[
  [[680,359],[951,343],[1240,346],[1493,340],[1508,393],[1389,419],[1170,447],[1047,450],[933,420],[779,405]],
  [[1254,601],[1341,523],[1443,477],[1544,435],[1672,423],[1672,932],[1540,858],[1450,811],[1330,722]],
  [[401,52],[505,6],[825,0],[973,0],[929,49],[764,44],[685,120],[571,108],[529,186],[448,137]]
]
function regionMask(w,h){
  const mask=document.createElement('canvas')
  mask.width=w;mask.height=h
  const ctx=mask.getContext('2d')
  ctx.fillStyle='black'
  ctx.fillRect(0,0,w,h)
  function trace(poly,color){
    ctx.beginPath()
    for(const p of poly)ctx.lineTo(...p)
    ctx.closePath()
    ctx.fillStyle=color
    ctx.fill()
  }
  ctx.filter='blur(6px)'
  trace(water,'red')
  for(const p of wind)trace(p,'lime')
  const texture=new T.CanvasTexture(mask)
  texture.generateMipmaps=false
  texture.minFilter=T.LinearFilter
  return texture
}

function foreground(stage,plate){
  // Place cutouts from the same original above the WebGL layer. The sluice
  // opening remains transparent, so the dispatcher passes behind its spindle.
  const paths=[
    '293 335 414 336 415 425 391 425 391 353 318 353 320 423 295 423',
    '351 333 353 318 350 310 349 300 366 300 365 313 363 320 366 333',
    '354 350 362 350 364 397 369 406 350 406 354 396',
    '318 405 391 407 391 435 318 435',
    '333 296 337 292 351 290 374 291 385 294 386 298 378 302 360 303 342 302 333 299 334 297 340 298 355 300 374 299 382 296 369 293 345 293 336 296',
    '1270 530 1310 492 1318 492 1309 474 1335 493 1354 477 1360 465 1362 478 1387 458 1389 444 1396 467 1423 447 1444 440 1432 415 1453 434 1493 431 1493 612 1270 612'
  ]
  const pieces=paths.map(coords=>{
    const img=plate.cloneNode()
    img.removeAttribute('id')
    const a=coords.split(' ').map(Number),points=[]
    for(let i=0;i<a.length;i+=2)points.push(a[i]*100/1672+'% '+a[i+1]*100/941+'%')
    img.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;clip-path:polygon('+points.join(',')+')'
    stage.insertBefore(img,stage.querySelector('#bounds'))
    return img
  })
  return ([x,y])=>pieces.forEach((p,i)=>{
    p.hidden=i===5?x<1190||y>540:x>530||y>452
  })
}

export function environment(stage,plate,renderer){
  const layer=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const w=plate.naturalWidth,h=plate.naturalHeight
  const paint=new T.Texture(plate)
  paint.minFilter=T.LinearFilter
  paint.generateMipmaps=false
  paint.needsUpdate=true
  const cutouts=foreground(stage,plate)
  const clock={value:0}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,
    uniforms:{art:{value:paint},areas:{value:regionMask(w,h)},clock},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      uniform sampler2D art,areas;
      uniform float clock;
      varying vec2 v;
      void main(){
        vec2 mask=texture2D(areas,v).rg;
        float a=max(mask.r,mask.g);
        if(a<.015)discard;
        vec2 size=vec2(1672.,941.);
        vec2 p=v*size;
        float t=clock;
        float ripple=sin(.26*p.y+.047*p.x-2.5*t+sin(.052*p.x+t));
        float wave=sin(.093*p.y+.023*p.x-1.31*t);
        float sway=sin(.021*p.x-.91*t+sin(.04*p.y))+.5*sin(.032*p.y+1.45*t);
        vec2 drift=mask.r*vec2(ripple*.85+wave*.68,wave*.63+ripple*.48)
                  +mask.g*vec2(sway*.93,sway*.18);
        vec3 col=texture2D(art,v+drift/size).rgb;
        float light=smoothstep(.6,.93,col.r)*max(0.,ripple*wave);
        gl_FragColor=vec4(col+mask.r*light*vec3(.12,.105,.08),a);
      }`
  })
  layer.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  renderer.autoClear=false
  return (time,feet,animate,plain=true)=>{
    cutouts(plain?feet:[800,800])
    renderer.clear()
    if(animate&&plain){
      clock.value=time
      renderer.render(layer,camera)
    }
  }
}
