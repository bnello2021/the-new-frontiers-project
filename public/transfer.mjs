import {readPatch,median} from './streak-math.mjs'
import {otherShape,replayTransfer,verifyTransfer} from './transfer-math.mjs'
import {pair} from './pairs.mjs'
import {site} from './settings.mjs'
import {pretty} from './brief-ui.mjs'

const el=key=>document.getElementById('xt-'+key)
const first=JSON.parse(document.getElementById('st-index').textContent)
const trials=JSON.parse(el('rows').textContent)
const buttons=[...document.querySelectorAll('[data-xdate]')]
const canvas=el('image')
const ctx=canvas.getContext('2d')
const set=(id,text)=>el(id).textContent=text
const query=new URLSearchParams(location.search)
const picked=first.dates.indexOf(query.get('visit'))
if(query.get('position')==='C3')el('pos').value='C3'
let dateIndex=picked<0?3:picked,request=0,loaded=false

function display(image,one,three,region){
 const size=canvas.width/29,center=canvas.width/2
 const sorted=image.slice().sort((a,b)=>a-b)
 const mid=median(sorted),mad=Math.max(1e-9,1.4826*median(image.map(x=>Math.abs(x-mid))))
 const low=Math.asinh(-1.75),high=Math.asinh(Math.max((sorted.at(-2)-mid)/mad,5))
 for(const [i,x] of image.entries()){
  const brightness=Math.round(Math.max(0,Math.min(1,(Math.asinh((x-mid)/mad)-low)/(high-low)))*232)
  const u=i%29*size,v=Math.floor(i/29)*size
  ctx.fillStyle='rgb('+(6+brightness)+','+(11+brightness)+','+(18+brightness)+')'
  ctx.fillRect(u,v,size,size)
  if(el('mark').checked&&region[i].check){
   ctx.fillStyle=region[i].side==='a'?'rgba(170,147,255,.73)':'rgba(92,166,255,.74)'
   ctx.fillRect(u,v,size,size)
  }
 }
 ctx.save()
 ctx.translate(center,center)
 function axis(shape,color,pattern){
  ctx.save()
  ctx.rotate(shape.angle*Math.PI/180)
  ctx.translate(0,shape.offset*size)
  ctx.setLineDash(pattern)
  ctx.beginPath()
  ctx.moveTo(-canvas.width,0)
  ctx.lineTo(canvas.width,0)
  ctx.lineWidth=7
  ctx.strokeStyle='rgba(0,0,0,.7)'
  ctx.stroke()
  ctx.strokeStyle=color
  ctx.lineWidth=3.5
  ctx.stroke()
  ctx.restore()
 }
 axis(one,'#ffab7d',[])
 axis(three,'#51f8de',[14,10])
 ctx.beginPath()
 ctx.arc(0,0,size*5,0,Math.PI*2)
 ctx.lineWidth=5
 ctx.strokeStyle='#0008'
 ctx.stroke()
 ctx.lineWidth=2.5
 ctx.strokeStyle='#fafbff'
 ctx.stroke()
 ctx.restore()
}
async function draw(){
 loaded=true
 const drawID=++request,k=dateIndex,position=el('pos').value
 const p=first.positions.find(t=>t.label===position)
 const all=first.rows.filter(r=>r.label===position)
 const row=trials.find(t=>t.label===position&&t.date===first.dates[k])
 const other=otherShape(all.filter((_,i)=>i!==k).map(t=>t.line))
 const one=all[k].line
 const title=position+' · '+pretty(row.date,true)
 const describe=s=>s.angle+'°, '+Math.abs(s.offset)+' px from center'
 set('title',title)
 el('copy').dataset.copy=site+'/positions?position='+position+'&visit='+row.date+'#compare'
 set('explain','Solid line from this date ('+describe(one)+'). Broken line from the other three dates ('+describe(other)+'). The white circle marks the hidden center.')
 canvas.setAttribute('aria-label',title+'. '+el('explain').textContent)
 for(const key of ['original','sameDate','transferred']){
  const error=row.losses[key==='original'?'constant':key]
  set('err-'+key,error?error.mean.toFixed(5):'No fit')
  set('sum-'+key,row.sums[key].toFixed(3))
 }
 const used=row.training.map(t=>pretty(t))
 set('gate',row.passed?'The shape from '+used[0]+', '+used[1]+' and '+used[2]+' improved the prediction on both sides.':
  'One side had a negative height. We rejected the stripe and kept the original sum.')
 for(const b of buttons)b.setAttribute('aria-pressed',String(+b.dataset.xdate===k))
 set('state','Checking the image and both models…')
 canvas.style.visibility='hidden'
 try{
  const buf=await pair(p.inputs[Math.floor(k/2)])
  if(drawID!==request)return
  const image=readPatch(buf,p,k%2)
  const actual=replayTransfer(image,all,k)
  verifyTransfer(actual,row)
  display(image,one,other,actual.fixed.pixels)
  canvas.style.visibility='visible'
  set('state','Verified the pixels, errors and sums for '+title+'.')
 }catch{
  if(drawID!==request)return
  set('state','Could not verify this image. See the published measurements and code below.')
 }
}
el('pos').addEventListener('change',draw)
el('mark').addEventListener('change',draw)
for(const button of buttons)button.onclick=()=>{dateIndex=+button.dataset.xdate;draw()}
if('IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting)){observer.disconnect();if(!loaded)draw()}
 },{rootMargin:'300px'})
 observer.observe(canvas)
}else draw()
