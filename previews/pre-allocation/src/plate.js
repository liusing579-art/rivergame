import paper from '../assets/bronze.png?url'
class WaterPlate extends HTMLElement{
 static observedAttributes=['label','state']
 connectedCallback(){
 if(this.shadowRoot)return
 this.attachShadow({mode:'open'}).innerHTML=`<style>
 :host{display:inline-grid;vertical-align:middle;--ink:#202a24}
 button{all:unset;min-width:0;cursor:pointer;display:grid;place-items:center;min-height:var(--hit,52px);min-width:var(--hit,52px);touch-action:manipulation;-webkit-tap-highlight-color:transparent}
 button:focus-visible{outline:2px solid #dfab50;outline-offset:2px}
 div{position:relative;display:grid;place-items:center;box-sizing:border-box;min-width:var(--width,0px);height:max(var(--height,35px),calc(var(--size,18px) + 9px));padding:0 calc(var(--pad,22px) - var(--trim,0px));filter:drop-shadow(0px 1.5px 1.6px rgb(14 34 26 / var(--shade,.38)));transition:transform .16s,filter .18s}
 div>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;opacity:var(--alpha,1)}
 span{position:relative;white-space:pre;font:var(--weight,400) var(--size,18px)/1 var(--face,Kai);letter-spacing:var(--space,.6px);display:flex;align-items:center;color:var(--ink);-webkit-text-stroke:var(--bold,.65px);transform:translate(calc(var(--space,.6px) / -2),0px)}
 .rim{stroke-opacity:.87;stroke:var(--edge,#504731);stroke-width:var(--line,1px)}
 .light{opacity:var(--shine,.43)}
 button:enabled:hover div,:host([state=hover]) div{transform:translateY(-2px);--edge:#966627;--shine:1}
 button:enabled:active div,:host([state=pressed]) div{transform:translateY(1px) scale(.98);filter:brightness(.92)}
 :host([state=quest]) .rim{stroke-opacity:.87;stroke:#a77527}
 :host([state=quest]) div>svg{animation:pulse 3.6s ease-in-out infinite;filter:drop-shadow(0 0 2px #ffce68)}
 @keyframes pulse{50%{filter:drop-shadow(0 0 5px #ffd876)}}
 :host([state=done]) div{--edge:#385c46;--ink:#234b39}
 :host([state=done]) div:after{content:'';position:absolute;right:8px;width:7px;height:4px;border:solid #477359;border-width:0 0 2px 2px;transform:rotate(-45deg)}
 button:disabled{cursor:default;filter:grayscale(.85);opacity:.68}
 @media(prefers-reduced-motion:reduce){:host([state=quest]) div>svg{animation:none}div{transition:none}}
 </style><button type="button" part="button"><div><svg aria-hidden="true"><defs>
 <linearGradient id="wash" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".26"/><stop offset=".47" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#766d49" stop-opacity=".09"/></linearGradient>
 <linearGradient id="metal" x2=".15" y2="1"><stop stop-color="#ad9969"/><stop offset=".21" stop-color="#756341"/><stop offset=".64" stop-color="#626447"/><stop offset="1" stop-color="#534933"/></linearGradient><filter id="grain"><feTurbulence baseFrequency=".56" numOctaves="3" stitchTiles="stitch"/><feComposite in2="SourceGraphic" operator="in"/></filter>
 </defs><path fill="#30382c" transform="translate(0 1)" opacity=".48"/><path class="rim" fill="var(--paper,#f0e8d4)"/><path fill="url(#wash)"/><clipPath id="cut"><path/></clipPath><g clip-path="url(#cut)"><svg width="100%" height="100%" viewBox="120 179 1920 365" preserveAspectRatio="none" opacity=".54"><image href="${paper}" width="2172" height="724"/></svg></g><path fill="none" stroke="url(#metal)" stroke-width="1.25"/><path filter="url(#grain)" opacity=".075"/><path class="light" fill="none" stroke="#ffedb7" stroke-width=".7"/><path fill="none" stroke="#877049" stroke-width=".6"/></svg><span><slot></slot><b style="font:inherit"></b></span></div></button>`
 this.observer=new ResizeObserver(()=>this.draw())
 this.observer.observe(this.shadowRoot.querySelector('div'))
 this.attributeChangedCallback()
 }
 attributeChangedCallback(){
 if(!this.shadowRoot)return
 this.shadowRoot.querySelector('span b').textContent=this.getAttribute('label')||this.textContent.trim()
 let n=this.shadowRoot.querySelector('span b').textContent.length
 this.style.setProperty('--trim',(n===2?5:n===3?3:0)+'px')
 this.shadowRoot.querySelector('button').disabled=this.getAttribute('state')==='locked'
 }
 draw(){
 let box=this.shadowRoot.querySelector('div'),w=box.offsetWidth,h=box.offsetHeight
 // Four shallow shoulders with slightly concave transitions
 function outline(i){
 let a=i+9-i*.38,b=i+8-i*.38,r=w-i,y=h-i
 return `M${a} ${i} H${w-a} Q${r-6.8} ${b-1} ${r} ${b} V${h-b} Q${r-6.8} ${h-b+1} ${w-a} ${y} H${a} Q${i+6.8} ${h-b+1} ${i} ${h-b} V${b} Q${i+6.8} ${b-1} ${a} ${i}Z`
 }
 box.querySelectorAll('path').forEach((p,j)=>p.setAttribute('d',outline([1,1,1.6,2,1.65,2,2.28,3.75][j])))
 }
}
customElements.define('water-plate',WaterPlate)







