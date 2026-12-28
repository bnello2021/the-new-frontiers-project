import {readPatch,reconstruct,metrics,median} from './streak-math.mjs'
import {pretty} from './brief-ui.mjs'

const panel=document.getElementById('streak')
const byId=id=>document.getElementById('st-'+id)
const data=JSON.parse(byId('index').textContent)
const memo=new Map()
const saved=document.getElementById('st-mask')
const canvases=['before','model','after']
let active=3,generation=0,loaded=false

async function pair(input){
 if(memo.has(input.path))return memo.get(input.path)
 const res=await fetch(input.path)
 if(!res.ok)throw Error('Missing data')
 const body=await res.arrayBuffer()
 if(body.byteLength!==input.bytes)throw Error('Length mismatch')
 const bytes=await crypto.subtle.digest('SHA-256',body)
 const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
 if(hash!==input.sha256)throw Error('Digest mismatch')
 memo.set(input.path,body)
 return body
}

function plot(pixels,key,row){
 const canvas=byId(key),ctx=canvas.getContext('2d')
 const sorted=pixels.map(p=>p.before).sort((a,b)=>a-b)
 const zero=median(sorted),noise=Math.max(1e-9,1.4826*median(sorted.map(v=>Math.abs(v-zero))))
 const high=Math.max(5*noise,sorted[sorted.length-2])
 const floor=Math.asinh(-1.75)
 const span=Math.asinh(high/noise)-floor
 const size=canvas.width/29
 ctx.clearRect(0,0,canvas.width,canvas.height)
 const overlay={H:'rgba(253,157,106,.56)',a:'rgba(55,220,198,.57)',b:'rgba(55,220,198,.57)',A:'rgba(157,157,255,.59)',B:'rgba(157,157,255,.59)'}
 for(const [i,p] of pixels.entries()){
  const gray=Math.max(0,Math.min(1,(Math.asinh(p[key]/noise)-floor)/span))
  const u=i%29*size,v=Math.floor(i/29)*size
  const scale=Math.round(235*gray)
  ctx.fillStyle='rgb('+(7+scale)+','+(11+scale)+','+(18+scale)+')'
  ctx.fillRect(u,v,size,size)
  if(saved.checked&&key==='model'){
   const color=overlay[row.line.mask[Math.floor(i/29)]?.[i%29]]
   if(color){ctx.fillStyle=color;ctx.fillRect(u,v,size,size)}
  }
 }
 if(key!=='model'){
  ctx.beginPath()
  ctx.arc(canvas.width/2,canvas.height/2,size*3,0,Math.PI*2)
  ctx.strokeStyle='#5af2d4'
  ctx.lineWidth=2.4
  ctx.stroke()
 }
}
function values(row){
 const show=(id,value)=>byId(id).textContent=value
 const fmt=n=>n==null?'Unavailable':n.toFixed(3)
 for(const key of ['original','corrected']){
  const d=row[key]
  for(const metric of ['aperture','coefficient','residualRMS'])show(key+'-'+metric,fmt(d[metric]))
  show(key+'-centroid',d.centroid?.map(v=>v.toFixed(2)).join(', ')||'Undefined')
  show(key+'-scatter',fmt(d.apertureGrid.scatter))
 }
 const l=row.line
 show('model-caption',l.accepted?'Predicted stripe':'Rejected stripe')
 show('after-caption',l.accepted?'After subtraction':'Left unchanged')
 show('verdict',l.accepted?'Both sides passed':'Fit rejected')
 byId('verdict').classList.toggle('st-rejected',!l.accepted)
 show('explain',l.accepted?'The light centroid moved '+fmt(row.shift)+' pixels.':'The '+l.reason.toLowerCase()+'. We kept the original estimate.')
 const tests=l.errors?.map((e,i)=>(i?'B':'A')+' '+e.constant.toFixed(4)+' → '+e.line.toFixed(4)).join(' · ')
 show('evidence',l.angle+'° from horizontal · width σ '+l.width+' px'+(l.width===3?' (upper limit)':'')+' · offset '+l.offset+' px')
 show('errors',tests?'Median absolute error on the two held-out sides, before → fitted. '+tests:'Insufficient support for a two-sided prediction.')
 show('grid',row.grid.accepted+' of '+row.grid.usable+' nearby windows also passed the test.')
 for(const el of panel.querySelectorAll('[data-st-date]'))el.setAttribute('aria-pressed',String(+el.dataset.stDate===active))
}

async function draw(){
 loaded=true
 const current=++generation
 const p=data.positions.find(x=>x.label===byId('position').value)
 const idx=active
 const row=data.rows.find(q=>q.label===p.label&&q.date===data.dates[idx])
 const label=p.label+' · '+pretty(row.date,true)
 const input=p.inputs[Math.floor(idx/2)]
 values(row)
 byId('pair').href=input.path
 byId('image-status').textContent='Checking the source pixels…'
 byId('figures').classList.add('st-wait')
 try{
  const bytes=await pair(input)
  if(current!==generation)return
  const pixels=reconstruct(readPatch(bytes,p,idx%2),row)
  for(const k of ['before','after']){
   const check=metrics(pixels,k)
   if(Math.abs(check.aperture-row[k==='before'?'original':'corrected'].aperture)>1e-5)throw Error('Aperture mismatch')
  }
  for(const k of canvases)plot(pixels,k,row)
  byId('image-status').textContent=label+' · Verified pixels and aperture sums'
  byId('figures').classList.remove('st-wait')
 }catch{
  if(current!==generation)return
  byId('image-status').textContent='Image verification failed. The published values and raw data are available below.'
 }
}
byId('position').addEventListener('change',draw)
saved.addEventListener('change',draw)
for(const b of panel.querySelectorAll('[data-st-date]'))b.onclick=()=>{active=+b.dataset.stDate;draw()}
if('IntersectionObserver' in window){
 const view=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting)){view.disconnect();if(!loaded)draw()}
 },{rootMargin:'350px'})
 view.observe(panel)
}else draw()
