import {$,$$,json,query,toast,failure,copy} from './site.mjs'
import {esc,icon,arrow,date} from './ui.mjs'
import {locationOf,matches} from './review/score.mjs'
import {compare} from './compare.mjs'
import {foreground} from './foreground.mjs'
import {initProbe} from './probe.mjs'
const image=async path=>{const im=new Image();im.src=path;await im.decode();return im}
const urlFor=(key,value,anchor)=>{
 const u=new URL(location.href);u.searchParams.set(key,value);u.hash=anchor;return u
}
function frame(c,x,y,r,color,n=''){
 c.strokeStyle='#000b';c.lineWidth=5
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.stroke()
 c.strokeStyle=color;c.lineWidth=2.5;c.stroke()
 if(n){c.fillStyle=color;c.font='bold 16px monospace';c.lineWidth=4;c.strokeStyle='#10141e';c.strokeText(n,x+r+3,y-3);c.fillText(n,x+r+3,y-3)}
}
function viewSky(flags,sections){
 const pick=$('#sky-select'),limit=$('#only-two'),canvas=$('#sky-canvas')
 const left=$('[data-step="-1"]'),right=$('[data-step="1"]')
 const g=canvas.getContext('2d'),message=$('#sky-read')
 let generation=0,images=null,shown=flags
 function updateChoices(id){
   shown=limit.checked?flags.filter(f=>f.proposals.filter(p=>p.repeat).length===2):flags
   pick.replaceChildren(...shown.map((f,i)=>new Option((i+1)+' / '+shown.length+'  ·  '+f.id,f.id)))
   pick.value=shown.some(w=>w.id===id)?id:shown[0].id
 }
 function paint(){
   if(!images)return
   const {f,im,mask}=images
   g.imageSmoothingEnabled=false;g.drawImage(im,0,0,1024,512)
   if($('#mask').checked){
     const aux=document.createElement('canvas')
     aux.width=aux.height=128
     const a=aux.getContext('2d');a.drawImage(mask,0,0)
     const field=a.getImageData(0,0,128,128)
     for(let j=0;j<field.data.length;j+=4){
       field.data[j+3]=field.data[j]?137:0
       field.data[j]=252;field.data[j+1]=115;field.data[j+2]=63
     }
     a.putImageData(field,0,0)
     g.drawImage(aux,0,0,512,512)
   }
   if($('#points').checked)f.proposals.forEach((p,i)=>{
     for(const dx of [0,512])frame(g,dx+4*(p.x+.5),4*(p.y+.5),22,p.repeat?'#5ffadd':'#ffc394',String(i+1))
   })
 }
 async function draw(rewrite=true){
   const f=shown.find(t=>t.id===pick.value)||shown[0]
   if(rewrite)history.replaceState(null,'',urlFor('sky',f.id,'sky'))
   const ticket=++generation,src='/cutouts/'+f.id
   const times=sections[f.section]
   images=null;message.textContent='Loading '+f.id
   const [im,mask]=await Promise.all([image(src+'.png'),image(src+'-mask.png')])
   if(ticket!==generation)return
   images={f,im,mask}
   paint()
   $('#dates').innerHTML=[times.first,times.second].map((s,i)=>`<span>${i+1} · ${date(s.time.slice(0,10))}</span>`).join('')
   const z=f.proposals.filter(q=>q.repeat).length
   message.innerHTML=`<p><strong>${f.id} · ${f.section[0]==='P'?'Focus field':'COSMOS'} · F158</strong><br>${z} of ${f.proposals.length} checked positions recur. ${f.maskedPixels.toLocaleString('en-US')} first-visit pixels masked.</p>
   ${f.proposals.map((p,i)=>`<p><strong class="${p.repeat?'confirmed':'accent'}">${i+1} · ${p.repeat?'Repeats':'No nearby repeat'}</strong> &nbsp; RA ${p.ra.toFixed(6)}° &nbsp; Dec ${p.dec.toFixed(6)}°</p>`).join('')}
   <div class="underlinks">${arrow(src+'.npy','Native pair · 131 KB')}${arrow(src+'.png','Display PNG')}${arrow('/api/case?id='+f.id,'Pair as JSON')}<button class="smallcopy" data-copy="${esc(urlFor('sky',f.id,'sky').href)}">${icon('copy',14)}Copy pair link</button></div>`
 }
 const move=d=>{pick.selectedIndex=(pick.selectedIndex+d+shown.length)%shown.length;draw().catch(failure)}
 left.onclick=()=>move(-1);right.onclick=()=>move(1);pick.onchange=()=>move(0)
 limit.onchange=()=>{updateChoices(pick.value);move(0)}
 $('#mask').onchange=paint;$('#points').onchange=paint
 const requested=query().get('sky')||'P1-3428-1234'
 updateChoices(requested)
 draw(false).catch(failure)
}
function mainComparison(stats){
 const form=$('#subset'),out=$('#armtable')
 const methods={baseline:'Baseline',separate:'Wider search',local:'Local mask',combined:'Combined',random:'Rotated cue',discard:'Discard flagged',borrow:'Borrow pixels¹',random_far:'Random far cue¹'}
 form.onchange=()=>{
   const q=stats[form.value]
   out.innerHTML=`<div class="scrolltable"><table><thead><tr><th scope="col">Method</th><th scope="col">Located</th><th scope="col">Unmatched</th><th scope="col">Fainter B</th></tr></thead><tbody>${Object.entries(methods).map(([k,label])=>`<tr class="${k==='combined'?'emphasis':''}"><th scope="row">${label}</th><td>${q[k].hits} / ${q.added}</td><td>${q[k].unmatched}</td><td>${q[k].B} / ${q.faint}</td></tr>`).join('')}</tbody></table></div>`
   $('#arm-note').textContent=q.n+' pairs. Compared with the baseline, combining both ideas recovered more in '+q.combined.more+' pairs and fewer in '+q.combined.less+'. ¹ Exploratory comparison added after the first section.'
 }
 form.onchange()
}
async function answerViewer(){
 const cases=await json('reviews')
 const body=$('#case-body')
 const button=$('#show-case')
 body.hidden=false;button.hidden=true
 body.innerHTML=`<div class="options"><label>Set<select id="case-mode"><option value="all">All 180</option><option value="gemini">Only Gemini hit</option><option value="claude">Only Claude hit</option><option value="joint">Both missed</option><option value="triple">All three missed</option><option value="sky">Unmodified pairs</option><option value="mark">Sky with marks</option></select></label>
 <div class="stepper"><button class="btn-icon" id="back-case" aria-label="Previous case">${icon('left')}</button><select id="pick-case" aria-label="Review case"></select><button class="btn-icon" id="forward-case" aria-label="Next case">${icon('arrow')}</button></div></div>
 <canvas id="review-canvas" width="1008" height="568" role="img" aria-label="Selected review pair with optional rings at target midpoints"></canvas>
 <div class="options"><label><input id="truth" type="checkbox" checked> Planted locations</label><label><input id="claude" type="checkbox"> Claude marks</label><label><input id="gemini" type="checkbox"> Gemini marks</label></div>
 <div id="case-text" class="sky-read" aria-live="polite"></div>
 <div class="sensitivity"><h3>How much does the cutoff matter?</h3><label for="tol">Match radius <output id="rad"></output></label><input id="tol" type="range" min="3" max="16" step="1" value="8">
 <p id="s-counts" aria-live="polite"></p><p class="small">This changes the two reviewers’ totals across the benchmark only. The case filters, underlying results and original eight-pixel comparison stay fixed. Marks are assigned one-to-one.</p></div>`
 const pick=$('#pick-case'),mode=$('#case-mode'),context=$('#review-canvas').getContext('2d')
 let list=cases,latest=0,current=null
 function refreshChoices(id){
  list=cases.filter(t=>{
    if(mode.value==='all')return true
    if(mode.value==='sky')return t.group==='unmodified'
    if(mode.value==='mark')return t.group==='unmodified'&&(t.gemini.cells.length||t.claude.cells.length)
    return Object.keys(t.truth).some(l=>{
     const a=t.claude.hits.includes(l),b=t.gemini.hits.includes(l)
     return {claude:a&&!b,gemini:b&&!a,joint:!a&&!b,triple:!a&&!b&&!t.detector.includes(l)}[mode.value]
    })
  })
  pick.replaceChildren(...list.map(t=>new Option('Case '+t.case,t.case)))
  pick.value=list.some(q=>q.case===id)?id:list[0].case
 }
 function paint(){
   if(!current)return
   const {t,img}=current,n=Number(t.case)-1
   context.drawImage(img,(n%3)*504,Math.floor((n%12)/3)*284,504,284,0,0,1008,568)
   function show([x,y],size,color,name){
    for(const dx of [0,494])frame(context,dx+50+(x+.5)*440/128,100+(y+.5)*440/128,size,color,name)
   }
   if($('#truth').checked)for(const [name,at] of Object.entries(t.truth))show(at,30,'#50efcc',name)
   for(const [id,col]of [['claude','#ff9d69'],['gemini','#bfafff']])if($('#'+id).checked)t[id].cells.forEach(c=>show(locationOf(c),id==='claude'?19:12,col,id==='claude'?'C':'G'))
 }
 async function display(rewrite=true){
   const t=list.find(x=>x.case===pick.value)
   if(!t)return
   const ticket=++latest
   if(rewrite)history.replaceState(null,'',urlFor('case',t.case,'models'))
   const img=await image('/review/'+t.sheet)
   if(latest!==ticket)return
   current={t,img};paint()
   const text=$('#case-text'),natural=t.group==='unmodified'
   const describe=(title,x)=>`<tr><th>${title}</th><td>${x.cells.join(', ')||'None'}</td><td>${x.track}</td><td>${natural?'—':(x.hits.join(', ')||'None')}</td><td>${x.reason}</td></tr>`
   text.innerHTML=`<p><strong>Case ${t.case} · ${t.id}</strong> &nbsp; ${natural?'Unmodified Roman pair. Unknown sky truth.':t.kind+' planted arc'+(t.kind===1?'':'s')+' · '+(t.track?'Added streak':'No added streak')}</p>
   <div class="scrolltable"><table><thead><tr><th>Reviewer</th><th>Grid</th><th>Track?</th><th>Hits</th><th>Alternative</th></tr></thead><tbody>${describe('Claude',t.claude)}${describe('Gemini',t.gemini)}</tbody></table></div>
   ${natural?'':`<p>Detector hits at eight pixels · ${t.detector.join(', ')||'None'}. ${t.kind?'Target centers in pixels · '+Object.entries(t.truth).map(([n,[x,y]])=>n+' ('+x.toFixed(1)+', '+y.toFixed(1)+')').join(', '):'There are no added targets to hit.'}</p>`}
   <div class="underlinks">${arrow('/review/'+t.sheet,'Full sheet')}${arrow('/api/case?id='+t.case,'Case JSON')}<button class="smallcopy" data-copy="${esc(urlFor('case',t.case,'models').href)}">${icon('copy',14)}Copy case link</button></div>`
 }
 const move=d=>{pick.selectedIndex=(pick.selectedIndex+d+list.length)%list.length;display().catch(failure)}
 $('#back-case').onclick=()=>move(-1);$('#forward-case').onclick=()=>move(1);pick.onchange=()=>move(0)
 mode.onchange=()=>{refreshChoices(pick.value);move(0)}
 for(const id of ['truth','claude','gemini'])$('#'+id).onchange=paint
 const tol=$('#tol')
 tol.oninput=()=>{
   $('#rad').textContent=tol.value+' pixels'
   const totals=['claude','gemini'].map(k=>cases.reduce((s,t)=>s+matches(t[k].cells,Object.values(t.truth),Number(tol.value)),0))
   $('#s-counts').textContent='Claude located '+totals[0]+' of 120. Gemini located '+totals[1]+' of 120.'
 }
 tol.oninput()
 refreshChoices(query().get('case')||'019')
 await display(false)
}
export async function setup(){
 const [flags,sections,results]=await Promise.all(['flags','sections','results'].map(json))
 viewSky(flags,sections)
 mainComparison(results.primary)
 const nav=$$('.labnav a')
 const chapters=nav[0].parentElement
 const edges=()=>{chapters.toggleAttribute('data-left',chapters.scrollLeft>1);chapters.toggleAttribute('data-right',chapters.scrollWidth>chapters.scrollLeft+chapters.clientWidth+1)}
 chapters.onscroll=edges;new ResizeObserver(edges).observe(chapters);edges()
 const highlight=()=>{
  const h=nav.filter(a=>$(a.hash).getBoundingClientRect().top<135).at(-1)||nav[0]
  if(!h.hasAttribute('aria-current')){
   const p=h.parentElement
   if(p.scrollWidth>p.clientWidth)p.scrollLeft+=h.getBoundingClientRect().left-p.getBoundingClientRect().left-(p.clientWidth-h.offsetWidth)/2
  }
  for(const a of nav)if(a===h)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')
 }
 highlight();window.addEventListener('scroll',highlight,{passive:true})
 $('#show-case').onclick=()=>answerViewer().catch(failure)
 await Promise.all([compare({image,frame,json,failure}),foreground(json),json('response-images').then(initProbe)])
 if(query().get('case'))await answerViewer()
 if(location.hash==='#models'&&query().has('case'))$('#answers').scrollIntoView({block:'start'})
 else if(location.hash==='#sky'&&query().has('sky'))$('#sky-inspector').scrollIntoView({block:'start'})
 else if(location.hash==='#companion'&&query().has('pair'))$('#paired-inspector').scrollIntoView({block:'start'})
 else if(location.hash==='#ranking'&&query().has('ranking'))$('#rank-inspector').scrollIntoView({block:'start'})
 else if(location.hash==='#catalog-test'&&query().has('target'))$('#target-check').scrollIntoView({block:'start'})
 else if(location.hash==='#response'&&query().has('probe'))$('#probe-view').scrollIntoView({block:'start'})
 else if(nav.some(a=>a.hash===location.hash))$(location.hash).scrollIntoView({block:'start'})
}
