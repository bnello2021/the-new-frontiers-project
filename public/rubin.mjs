import {fluxFigure} from './rubin-curve.mjs'
import {esc,icon} from './ui.mjs'
import {follows,anyFollowed,savedRecord} from './daily.mjs'
const el=id=>document.getElementById('rb-'+id)
const params=new URLSearchParams(location.search)
const pick=params.get('watch')||''
const initial=['all','near','fields','matches','watching'].includes(params.get('filter'))?params.get('filter'):'all'
let mode=pick==='rubin-roman'?'matches':initial
let watch=/^(RF\d{4}|R\d{2}|[a-z-]{2,28})$/.test(pick)&&!['rubin','rubin-roman'].includes(pick)?pick:''
let grid=/^C[123]$/.test(params.get('section'))?params.get('section'):''
if(grid)mode='fields'
let data,offset=0,requesting=false,timer,due=0,error=false
const size=7
const key=t=>t.objectId||'detection-'+t.diaSourceId
const unique=a=>[...new Set(a)]
const points=t=>t.records.length>0
const fields=t=>t.fields.length>0
const pretty=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
const units=(n,k)=>n+' '+k+(n===1?'':'s')
const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hourCycle:'h23',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC'
const broker={alerce:'ALeRCE',fink:'Fink'}
const tags={in_tns:'Listed in TNS',extragalactic_new_candidate:'Extragalactic candidate',early_snia_candidate:'Early Ia candidate',mdwarf_flare:'M dwarf flare candidate'}
const sourceName=t=>t.brokers.map(b=>broker[b]).join(' + ')
const flux=t=>t.psfFluxNjy==null?'Unavailable':(t.psfFluxNjy>0?'+':'')+pretty(t.psfFluxNjy)+(t.psfFluxErrNjy==null?'':' ± '+pretty(t.psfFluxErrNjy))+' nJy'
const external=(url,label)=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(label)} ${icon('diagonal',13)}</a>`
function jsonQuery(){
 const params=new URLSearchParams()
 if(watch||mode==='matches')params.set('watch',watch||'rubin-roman')
 if(mode==='near')params.set('match','position')
 if(mode==='fields')params.set('match','grid')
 if(grid)params.set('section',grid)
 return params.size?'?'+params:''
}
const byMode=(t,k)=>k==='matches'?points(t)||fields(t):k==='near'?points(t):k==='fields'?fields(t):k==='watching'?follows(t):true

function drawMap(rows){
 // These three skycells share the same tangent point, orientation and scale.
 const frame=JSON.parse(el('map').dataset.frame)
 const left=Math.min(...frame.map(f=>f.x)),top=Math.max(...frame.map(f=>f.y))+5000
 const s=300/(Math.max(...frame.map(f=>f.x))-left+5000)
 const w=s*5000
 const xy=(g,x=0,y=5000)=>[16+(g.x+x-left)*s,16+(top-g.y-y)*s]
 const boxes=frame.map(g=>{
  const [x,y]=xy(g)
  return `<g class="${g.id===grid?'rb-chosen':''}"><rect x="${x}" y="${y}" width="${w}" height="${w}"/><text x="${x+7}" y="${y+18}">${g.id}</text></g>`
 }).join('')
 const dots=rows.filter(fields).map(t=>{
  const a=t.fields[0],f=frame.find(g=>g.id===a.section)
  if(!f)return ''
  const [x,y]=xy(f,a.x,a.y)
  return `<circle cx="${x}" cy="${y}" r="3.8" class="${t.flags.length?'rb-flagged':''}"><title>${esc(a.section+' · '+t.diaSourceId+' · '+flux(t))}</title></circle>`
 }).join('')
 el('map').innerHTML=`<svg viewBox="0 0 332 234" role="img" aria-label="${rows.filter(fields).length} Rubin detections on three Roman image grids. North up, east left.">
  <defs><pattern id="mesh" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#223343" fill="none"/></pattern></defs>
  <rect width="332" height="234" fill="url(#mesh)"/>${boxes}${dots}
  <path d="M49 42V70H23M45 47L49 42L53 47M28 66L23 70L28 74" fill="none" stroke="#9eafbd"/>
  <text x="44" y="36">N</text><text x="10" y="75">E</text>
 </svg><div class="rb-legend"><span>Detection</span><span>Flagged or negative</span></div>`
 for(const f of frame)el(f.id).textContent=String(rows.filter(t=>t.fields.some(g=>g.section===f.id)).length)
}
function nearTable(rows){
 const groups=new Map()
 for(const t of rows)for(const ref of t.records){
  const v=groups.get(ref.id)||{id:ref.id,count:0,sep:Infinity}
  v.count++
  v.sep=Math.min(v.sep,ref.arcsec)
  groups.set(ref.id,v)
 }
 const record=[...groups.values()].sort((a,b)=>a.sep-b.sep)
 el('near').innerHTML=record.length?'<p class="rb-fine">Closest separation · detections</p>'+record.map(v=>`<button type="button" data-ref="${v.id}" aria-pressed="${watch===v.id}"><strong>${v.id}</strong><span>${v.sep.toFixed(3)}″ · ${v.count}</span></button>`).join(''):'<p class="rb-fine">'+(data.mode==='live'?'No detections near a catalog position in this sample.':'Position checks may be incomplete.')+'</p>'
}
function recordLinks(list){
 const refs=new Map(),grids=new Map(),cuts=new Set(),catalog=new Set()
 for(const t of list){
  for(const m of t.records)if(!refs.has(m.id)||refs.get(m.id)>m.arcsec)refs.set(m.id,m.arcsec)
  for(const f of t.fields){
   if(!grids.has(f.section))grids.set(f.section,f)
   if(f.cutout)cuts.add(f.cutout)
   if(f.catalogCutout)catalog.add(f.catalogCutout)
  }
 }
 const links=[...[...refs].map(([id,arc])=>`<a href="/library?record=${id}">${id} · ${arc.toFixed(3)}″ ${icon('arrow',13)}</a><button type="button" data-save="${id}" aria-label="${savedRecord(id)?'Unsave':'Save'} ${id}" aria-pressed="${savedRecord(id)}">${icon('mark',13)} ${savedRecord(id)?'Saved':'Save position'}</button>`),
  ...[...grids.values()].map(f=>`<button data-grid="${f.section}" title="Filter this grid">Roman ${f.section} · (${Math.round(f.x)}, ${Math.round(f.y)})</button>`),
  ...[...catalog].map(id=>`<a href="/experiments?target=${encodeURIComponent(id)}#catalog-test">COWLS ${esc(id)}</a>`),
  ...[...cuts].map(id=>`<a href="/experiments?sky=${id}#sky">Cutout ${id}</a>`)]
 const timing=[...grids.values()].filter(f=>f.nearest).map(({section,nearest:n})=>{
  const d=n.daysAfterRoman
  const note=Math.abs(d)<.01?'within 15 minutes of':pretty(Math.abs(d))+' days '+(d>0?'after':'before')
  return `<p class="rb-timing">Rubin ${note} the nearest known ${section} visit · <time>${n.start.slice(0,10)}</time>${n.partial?' (partial inventory)':''}</p>`
 }).join('')
 return links.length?`<div class="rb-records">${links.join('')}</div>${timing}`:''
}
function rowCard(list){
 const t=list[0],id=t.objectId||t.diaSourceId
 const names=unique(list.flatMap(t=>t.tags.map(k=>tags[k]).filter(Boolean)))
 const flags=unique(list.flatMap(x=>x.flags))
 const models=unique(list.flatMap(x=>(x.models||[]).map(m=>m.label)))
 const object=!!t.objectId
 const near=list.find(points),field=list.find(fields)
 const label=near?'Near '+near.records[0].id:field?'Roman '+field.fields.map(f=>f.section).join(' / ')+' grid':names[0]||'Rubin detection'
 const notes=[...names.filter(x=>x!==label),...models.map(k=>'Preliminary label · '+k)].join(' · ')
 const visitsInGrid=unique(list.flatMap(r=>r.fields.map(f=>f.nearest).filter(Boolean).map(n=>
  n.id+' · '+stamp(n.start)+' · inventory checked '+stamp(n.inventoryChecked))))
 const visits=unique(list.map(t=>t.visit).filter(Boolean))
 const doc=list.map(x=>`<tr><td data-col="Source ID">${external(x.measurements||x.source,x.diaSourceId)}<br>${esc(sourceName(x))}</td><td data-col="Observed UTC">${esc(x.observed.slice(0,19).replace('T',' '))}</td><td data-col="Band">${x.band}</td><td data-col="Difference">${flux(x)}</td><td data-col="Flags">${esc(x.flags.join(', ')||'—')}</td></tr>`).join('')
 return `<article class="rb-row" data-oid="${id}">
 <div class="nf-between"><div class="nf-context"><span>${esc(unique(list.flatMap(x=>x.brokers)).map(k=>broker[k]).join(' + '))}</span><b>${unique(list.map(x=>x.band)).join(' · ')} band</b></div><time datetime="${t.observed}">${stamp(t.observed)}</time></div>
 <h3>${esc(label)}<span>${units(list.length,'detection')}</span></h3>
 <div class="rb-id">${object?'Object':'Source'} ${external(t.source,id)}</div>
 ${recordLinks(list)}
 <div class="rb-values"><span><small>Latest flux difference</small>${flux(t)}</span><span><small>RA / Dec · degrees</small>${t.ra.toFixed(5)} / ${t.dec.toFixed(5)}</span></div>
 ${notes?`<p class="rb-fine">${esc(notes)}</p>`:''}
 ${flags.length?`<p class="rb-caution">${esc(flags.join(' · '))}</p>`:''}
 ${fluxFigure(list)}
 <details><summary>Detection evidence${visits.length?' · '+units(visits.length,'visit'):''}</summary>
 <div class="rb-scroll" tabindex="0" role="region" aria-label="Detection data for ${id}"><table><thead><tr><th>Source ID</th><th>Observed UTC</th><th>Band</th><th>Difference ± error</th><th>Flags</th></tr></thead><tbody>${doc}</tbody></table></div>
 ${t.finkPortal?external(t.finkPortal,'Open Fink record'):''}
 ${(t.models||[]).map(m=>`<p>${esc(m.name)} · ${esc(m.label)}${m.score==null?'':' · model score '+m.score.toFixed(3)}. This is a preliminary classification.</p>`).join('')}
 ${visitsInGrid.map(v=>`<p>${esc(v)}</p>`).join('')}
 <p>${esc((near||field||t).reason)} Multiple alerts from the same object can share an artifact.</p></details></article>`
}

function render(){
 if(!data)return
 const q=el('query').value.trim().toLowerCase()
 const group=el('group').checked
 const rows=data.items.filter(t=>byMode(t,mode)&&(!watch||t.watches.includes(watch))&&(!grid||t.fields.some(f=>f.section===grid))&&
  (!q||(/^[ugrizy]$/.test(q)?q===t.band:[t.diaSourceId,t.objectId,...t.watches,...t.tags,...t.tags.map(k=>tags[k]),...t.flags,...t.brokers,t.band+' band',...t.fields.map(f=>f.section),...(t.models||[]).map(m=>m.label)].some(v=>v&&String(v).toLowerCase().includes(q)))))
 const groups=new Map()
 for(const t of rows){
  const id=group?key(t):t.diaSourceId
  if(!groups.has(id))groups.set(id,[])
  groups.get(id).push(t)
 }
 const items=[...groups.values()]
 if(offset>=items.length)offset=0
 const unavailable=data.mode==='unavailable'
 el('rows').innerHTML=items.slice(offset,offset+size).map(rowCard).join('')||
  `<div class="rb-empty">${watch==='R18'?'K and R stay below Rubin’s horizon. See the Hubble and Webb checks in the saved editions.':unavailable?'The live brokers did not respond. Try the saved editions.':mode==='watching'&&!anyFollowed()?'Follow a watch or save a library record to see matches here.':data.mode==='partial'?'No matches in the available checks. Some queries are incomplete.':'No detections matched this selection in the current sample.'} <button data-mode="all">Reset filters</button></div>`
 el('pager').hidden=items.length<=size
 el('page').textContent=items.length?`${offset+1}–${Math.min(offset+size,items.length)} of ${items.length}`:''
 el('back').disabled=!offset
 el('more').disabled=offset+size>=items.length
 el('result').innerHTML=`${unavailable?'Coverage unavailable':units(rows.length,'detection')+' · '+units(unique(rows.map(r=>r.objectId).filter(Boolean)).length,'object ID')}${grid||watch||['near','fields'].includes(mode)?`<button data-mode="all">${esc(grid||watch||(mode==='near'?'Near a position':'On Roman grids'))} ×</button>`:''}`
 for(const b of document.querySelectorAll('[data-pick]')){
  const active=mode==='all'&&group?'objects':mode
  b.setAttribute('aria-pressed',String(b.dataset.pick===active&&!watch))
 }
 for(const b of document.querySelectorAll('[data-mode]'))if(b.closest('.nf-tabs'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode&&!watch))
 for(const b of document.querySelectorAll('.rb-grid-row [data-grid]'))b.setAttribute('aria-pressed',String(grid===b.dataset.grid))
 drawMap(data.items)
 nearTable(data.items)
 el('json').href='/api/rubin'+jsonQuery()
 el('json').title='Public selection only. Search text and device watchlists stay in this browser.'
 el('saved-link').href='/today?watch='+(watch||(['matches','fields','near'].includes(mode)?'rubin-roman':'rubin'))
}
function choose(next,ref='',section=''){
 mode=next
 watch=ref
 grid=section
 el('query').value=''
 offset=0
 const u=new URLSearchParams()
 if(watch)u.set('watch',watch)
 else if(mode==='matches')u.set('watch','rubin-roman')
 else if(mode!=='all')u.set('filter',mode)
 if(grid)u.set('section',grid)
 history.replaceState({},'',location.pathname+(u.size?'?'+u:''))
 render()
}
function focusResults(){
 const title=document.getElementById('stream')
 title.focus({preventScroll:true})
 title.scrollIntoView({block:'start'})
}
document.querySelector('.rb-page').addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b)return
 if(b.dataset.mode)choose(b.dataset.mode)
 if(b.dataset.grid){choose('fields','',grid===b.dataset.grid?'':b.dataset.grid);focusResults()}
 if(b.dataset.ref){choose('all',watch===b.dataset.ref?'':b.dataset.ref);focusResults()}
 if(b.dataset.pick){
  const k=b.dataset.pick
  if(['all','objects'].includes(k))el('group').checked=k==='objects'
  choose(k==='objects'?'all':k)
 }
 if(['rb-more','rb-back'].includes(b.id)){
  offset=Math.max(0,offset+(b.id==='rb-more'?size:-size))
  render();focusResults()
 }
})
for(const id of ['group','query'])el(id).addEventListener('input',()=>{offset=0;render()})
document.addEventListener('watchchange',()=>{
 const focused=document.activeElement
 const pin=focused?.dataset?.save,oid=focused?.closest('.rb-row')?.dataset.oid
 render()
 if(pin&&oid){
  const btn=document.querySelector('.rb-row[data-oid="'+oid+'"] [data-save="'+pin+'"]')
  if(btn)btn.focus({preventScroll:true})
  else el('query').focus({preventScroll:true})
 }
})
function showStatus(){
 const status=el('status')
 const limited=data?.mode!=='live'||error
 status.classList.toggle('nf-warn',limited)
 const reports=data?.checks.map(t=>broker[t.id]+(t.status==='ok'?' checked':t.status==='unavailable'?' unavailable':' limited')).join(' · ')
 const lead=error?'Could not refresh. '+(data?'Showing the previous sample.':'Open the saved edition.'):
  data.mode==='unavailable'?'Live alerts unavailable.':data.mode==='partial'?'Partial sample.':'Selected alerts'
 const when=data?' · Checked '+stamp(data.checkedAt)+' · '+reports:''
 status.querySelector('span').textContent=lead+when+(data?.notice?' '+data.notice:'')
 status.querySelector('a').href=limited?'/api/rubin?view=sources':'#scope'
 status.querySelector('a').textContent=limited?'Source checks ↗':'What’s included? ↓'
 for(const [id,k] of [['all','alerts'],['objects','alertObjects'],['near','nearRecords'],['fields','inRomanFields']]){
  el('count-'+id).textContent=!data||data.mode==='unavailable'?'—':String(data.counts[k])
 }
}
async function refresh(){
 clearTimeout(timer)
 if(document.hidden||requesting)return
 if(due>Date.now()){timer=setTimeout(refresh,Math.min(due-Date.now(),300000));return}
 requesting=true
 try{
  const response=await fetch('/api/rubin?view=brief',{signal:AbortSignal.timeout(32000)})
  if(!response.ok)throw Error('No feed')
  const next=await response.json()
  if(!Array.isArray(next.items)||!Array.isArray(next.checks)||!next.counts)throw Error('Missing data')
  error=!!data&&data.mode!=='unavailable'&&next.mode==='unavailable'
  if(!error)data=next
  due=Math.max(Date.now()+30000,Math.min(Date.now()+300000,Date.parse(next.nextCheckAt)+1200))
  if(!Number.isFinite(due))due=Date.now()+300000
  render()
 }catch{
  error=true;due=Date.now()+60000
  if(!data){
   el('rows').innerHTML='<p class="rb-empty">The live feed is unavailable. <a href="/today?watch=rubin">Read the last saved edition</a>.</p>'
   el('near').textContent='Position checks unavailable.'
  }
 }finally{
  el('rows').setAttribute('aria-busy','false')
  showStatus()
  requesting=false
  timer=setTimeout(refresh,Math.max(5000,due-Date.now()))
 }
}
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',refresh)
refresh()
