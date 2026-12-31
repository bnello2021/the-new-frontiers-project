import {renderItems,pretty,metrics,health,workItems,localHref} from './brief-ui.mjs'
import {lateness,delayOf} from './brief-answer.mjs'
import {recordKey,watchKey as storageKey} from './collection.mjs'
import {esc,icon} from './ui.mjs'

const byId=id=>document.getElementById(id)
const getStored=key=>{
 try{
  const items=JSON.parse(localStorage.getItem(key)||'[]')
  return Array.isArray(items)?items.filter(s=>typeof s==='string'&&/^[A-Za-z0-9-]{2,38}$/.test(s)):[]
 }catch{return []}
}
const saved=new Set(getStored(storageKey))
let records=new Set(getStored(recordKey))
export const follows=row=>row.watches.some(id=>saved.has(id)||records.has(id))
export const savedRecord=id=>records.has(id)
export const anyFollowed=()=>!!(saved.size||records.size)
function includeAlerts(rows,tail){
 if(!tail?.length)return rows
 const known=new Set(rows.filter(t=>t.kind==='alert').map(t=>t.id))
 return rows.concat(tail.filter(t=>!known.has(t.id)))
}
let persistent=true
function updateButtons(){
 for(const btn of document.querySelectorAll('[data-follow]')){
  const active=saved.has(btn.dataset.follow)
  btn.setAttribute('aria-pressed',String(active))
  btn.querySelector('span').textContent=active?'Watching':'Watch'
 }
 for(const b of document.querySelectorAll('[data-subscribe]'))b.checked=saved.has(b.dataset.subscribe)
}
function change(id,active){
 if(active)saved.add(id)
 else saved.delete(id)
 try{localStorage.setItem(storageKey,JSON.stringify([...saved]))}catch{persistent=false}
 updateButtons()
}
const endpoint=args=>'/api/today?'+new URLSearchParams(Object.entries(args).filter(([,v])=>v!=null&&v!==''))
async function fetchJson(args){
 const response=await fetch(endpoint(args),{signal:AbortSignal.timeout(65000)})
 if(!response.ok)throw Error('Unavailable')
 return response.json()
}
const labelFor=m=>m.slot==='pm'?'closed 8 PM ET':m.slot==='am'?'closed 8 AM ET':'UTC'
const editionId=m=>m.editionId||m.edition||m.date
const stamp=(s,minutes=false)=>new Date(s).toLocaleString('en-US',{
 timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',...(minutes?{minute:'2-digit'}:{})
}).replaceAll('\u202f',' ')

// Revalidate only a visible, live page. A reader can keep a dated issue on
// screen indefinitely. Returning to a sleeping tab also checks its expiry.
function liveView(refresh){
 let expiry=Infinity,timer,retries=0
 function check(){
  clearTimeout(timer)
  if(document.hidden||!Number.isFinite(expiry))return
  const delay=expiry-Date.now()
  if(delay>0){timer=setTimeout(check,Math.min(delay,86400000));return}
  expiry=Infinity
  refresh()
 }
 window.addEventListener('pageshow',check)
 window.addEventListener('focus',check)
 document.addEventListener('visibilitychange',check)
 return data=>{
  expiry=Infinity
  const until=Date.parse(data?.checkAgainAt||data?.retryAt||data?.nextUpdateAt)
  if(Number.isFinite(until)&&until>Date.now()){
   retries=0
   expiry=until+500
  }else if(data!==null&&retries<3){
   retries++
   expiry=Date.now()+30000
  }
  check()
 }
}
const nextHome=byId('nf-home-text')?liveView(home):null
async function home(){
 const holder=byId('nf-home-text')
 try{
  const m=await fetchJson({})
  const leads=m.counts.papers+m.counts.datasets
  nextHome(m)
  const parts=[pretty(m.edition),labelFor(m),'Saved '+stamp(m.readAt,true)+' ET']
  if(m.notice)parts.push(m.notice)
  else{
   const ok=id=>m.checks.find(c=>c.id===id)?.status==='ok'
   if(m.releases&&ok('census'))parts.push(m.releases.total+' archive product rows at last check (provisional)')
   if(ok('arxiv')&&ok('datacite'))parts.push(leads+(leads===1?' research lead':' research leads'))
   if(m.counts.alerts)parts.push(m.counts.alerts+' Rubin detections')
   if(m.health!=='ok')parts.push('Partial coverage')
  }
  holder.textContent=parts.join(' · ')
 }catch{nextHome();holder.textContent='Check the most recent available edition'}
}
const observe = new Set(['image','field','footprint','backfill'])
async function start(){
 let m,rows=[],historyRows=[],index=0,mode='all',revision=0,loading=false
 const params=new URLSearchParams(location.search),edition=byId('edition'),filter=byId('nf-watch-filter')
 const status=byId('freshness'),dayRows=byId('day-rows'),pager=byId('nf-pager')
 const next=liveView(()=>refresh(''))
 let pinned=''
 const size=6
 filter.disabled=true
 function nav(){
  const q=new URLSearchParams()
  if(edition.value)q.set('date',edition.value)
  if(filter.value)q.set('watch',filter.value)
  if(mode!=='all')q.set('show',mode)
  window.history.replaceState({},'',location.pathname+(q.size?'?'+q:'')+location.hash)
 }
 function recordOptions(){
  const requested=new URLSearchParams(location.search).get('watch')
  const active=new Map((m.matchedRecords||[]).map(t=>[t.id,t]))
  const allowed=new Set(byId('nf-backup').dataset.records.split(' '))
  for(const id of [...records,requested])if(allowed.has(id)&&!active.has(id)){
   active.set(id,{id,kind:'record',label:id,hits:0,link:'/library?record='+id,monitors:'Matches to this library record, including Rubin detections for mapped positions.'})
  }
  return [...active.values()]
 }
 function following(){
  const ids=[...saved].filter(id=>m.watches.some(x=>x.id===id))
  const hits=includeAlerts(m.items,m.alertTail).filter(follows).length
  const savedMatches=recordOptions().filter(t=>records.has(t.id)&&t.hits)
  byId('nf-mine').textContent=anyFollowed()?ids.length+' watches · '+records.size+' saved records · '+(m.truncated?'At least ':'')+hits+' updates in this edition. '+(persistent?'Saved on this device.':'Only saved until you reload.'):'Follow a study, topic or observatory. Choices stay on this device.'
  byId('nf-pins').innerHTML=[...ids.map(id=>m.watches.find(x=>x.id===id)),...savedMatches].map(w=>{
   const id=w.id
   return `<button data-filter="${esc(id)}" title="${esc(w.label)}" aria-label="Filter by ${esc(w.label)}">${w.kind==='experiment'||w.kind==='record'?w.id:esc(w.label)} · ${w.hits}</button>`
  }).join('')
  updateButtons()
 }
 function controls(){
  const grouped=[['experiment','Experiments'],['topic','Topics'],['observatory','Observatories']]
  const title=w=>(w.kind==='experiment'?w.id+' · ':'')+w.label
  filter.innerHTML='<option value="">All watches</option>'+grouped.map(([k,l])=>`<optgroup label="${l}">${m.watches.filter(w=>w.kind===k).map(w=>`<option value="${w.id}">${esc(title(w))} (${w.hits})</option>`).join('')}</optgroup>`).join('')
  const opt=recordOptions()
  if(opt.length)filter.insertAdjacentHTML('beforeend','<optgroup label="Library records">'+opt.map(w=>`<option value="${esc(w.id)}">${esc(w.id)} (${w.hits})</option>`).join('')+'</optgroup>')
  byId('nf-choices').innerHTML=grouped.map(([k,l])=>`<fieldset><legend>${l}</legend>${m.watches.filter(w=>w.kind===k).map(w=>`<label><input type="checkbox" data-subscribe="${w.id}"><span>${esc(title(w))}</span></label>`).join('')}</fieldset>`).join('')
  following()
 }
 function render(){
  if(!m)return
  const watch=filter.value
  for(const b of document.querySelectorAll('[data-show]'))b.setAttribute('aria-pressed',String(b.dataset.show===mode))
  const keep=t=>(!watch||t.watches.includes(watch))&&(mode==='all'||(mode==='saved'?follows(t):mode==='alerts'?t.kind==='alert':t.kind!=='alert'&&observe.has(t.kind)===(mode==='images')))
  const alertView=mode==='alerts'||['rubin','rubin-roman'].includes(watch)
  const filtered=(alertView||watch||mode==='saved'?includeAlerts(rows,m.alertTail):rows).filter(keep)
  if(index>=filtered.length)index=0
  const show=filtered.slice(index,index+size)
  const selected=m.watches.find(w=>w.id===watch)||recordOptions().find(w=>w.id===watch)
  const limited=!alertView&&rows.length<m.counts.matched&&(!selected||selected.hits>includeAlerts(rows,m.alertTail).filter(t=>t.watches.includes(watch)).length)
  const feed=byId('nf-atom')
  feed.href='/daily.xml'+(watch?'?watch='+encodeURIComponent(watch):'')
  feed.textContent=(selected?(selected.kind==='experiment'?selected.id:selected.label):'Daily')+' Atom feed ↗'
  byId('nf-atom-msg').textContent=selected?'Use this feed in a reader. Only editions with matches for this filter appear.':'Select a filter for its feed. Use the link in your feed reader.'
  const prompt=alertView&&m.counts.alerts==null?'This edition predates the Rubin alert feed.':mode==='saved'&&!anyFollowed()?'Your watchlist is empty. Choose Manage to follow your first result.':
    limited?'No matches in the loaded records. Load the remaining records to check the rest.':
    m.health==='ok'?'No matching changes in this edition.':'No matching changes in the available checks. Some checks are incomplete.'
  dayRows.innerHTML=(selected?`<div class="nf-monitor"><a class="link" href="${esc(localHref(selected.link))}">${esc(selected.label)}</a><p>${esc(selected.monitors)}</p>${selected.kind==='record'?`<a class="nf-control" href="/library?record=${esc(selected.id)}">Open in library</a>`:`<button class="nf-follow" data-follow="${esc(selected.id)}"><span>Watch</span></button>`}</div>`:'')+
   (show.length?renderItems(show):`<div class="nf-empty">${prompt} <button id="nf-reset">Show everything</button></div>`)+
   (limited?`<button class="nf-control nf-extend" id="nf-more-items" ${loading?'disabled':''}>${loading?'Loading…':'Load more records'}</button>`:'')
  byId('nf-total').textContent=limited?filtered.length+' loaded matches':filtered.length+' '+(filtered.length===1?'match':'matches')
  pager.hidden=filtered.length<=size
  byId('nf-page-counter').textContent=`${index+1}–${index+show.length} of ${filtered.length}`
  byId('nf-back').disabled=index===0
  byId('nf-next').disabled=index+size>=filtered.length
  for(const [id,view] of [['json-button','summary'],['feed-json','changes'],['source-json','sources'],['work-json','work']]){
   byId(id).href=endpoint({view,watch:view==='sources'?null:watch,date:edition.value})
  }
  updateButtons()
 }
 function choose(id='',next='all'){
  filter.value=id
  mode=next
  index=0
  render()
  nav()
  const rev=++revision
  if(!filter.value){byId('nf-work').innerHTML=workItems(m.work);return}
  byId('nf-work').textContent='Checking linked tasks…'
  fetchJson({view:'work',watch:filter.value,date:editionId(m),limit:3}).then(x=>{
   if(rev===revision)byId('nf-work').innerHTML=workItems(x.items)
  }).catch(()=>{if(rev===revision)byId('nf-work').textContent='Task list temporarily unavailable.'})
 }

 async function refresh(day){
  next(null)
  edition.disabled=true
  let value
  try{
   if(day&&!m){
    const dates=await fetchJson({view:'history',limit:25})
    historyRows=dates.items
   }
   value=await fetchJson({view:'brief',date:day})
  }catch{
   if(day&&!m){
    const clean=new URLSearchParams(location.search)
    clean.delete('date')
    window.history.replaceState({},'',location.pathname+(clean.size?'?'+clean:''))
    await refresh('')
    status.insertAdjacentText('afterbegin','Requested edition unavailable. ')
    return
   }
   edition.disabled=false
   if(m)edition.value=pinned
   if(!pinned)next()
   status.textContent='Refresh unavailable. Showing the '+(m?pretty(m.edition,true):'dated release')+' copy. Try again later.'
   status.className='nf-status nf-warn'
   return
  }
  m=value
  if(!day)historyRows=m.history
  if(day&&!historyRows.some(t=>editionId(t)===editionId(m)))historyRows.push({date:m.edition,editionId:editionId(m),slot:m.slot,scheduledAt:m.scheduledAt,checkedAt:m.readAt,firstAttemptAt:m.firstAttemptAt||null,lateMinutes:delayOf(m)})
  pinned=day?editionId(m):''
  const current=historyRows[0]
  const latest=`<option value="">Latest · ${labelFor(current)}</option>`
  edition.innerHTML=latest+historyRows.map(h=>`<option value="${esc(editionId(h))}">${pretty(h.date,true)} · ${labelFor(h)} · ${esc(lateness(h))}</option>`).join('')
  edition.value=pinned
  if(!pinned)next(m)
  edition.disabled=false
  rows=m.items.slice()
  const late=m.counts.late?' · '+m.counts.late+' earlier updates':''
  const cutoff=!pinned&&m.nextUpdateAt&&Date.parse(m.nextUpdateAt)>Date.now()?' · Next cutoff '+stamp(m.nextUpdateAt)+' ET':''
  const range=stamp(m.window.start)+' – '+stamp(m.window.endExclusive)+' ET'
  byId('nf-window').textContent=m.slot==='utc'?'Release window · '+pretty(m.window.start,true)+' UTC':'Release window · '+range
  const bad=m.checks.filter(t=>t.status!=='ok'||t.gap).length
  status.className='nf-status'+(bad||m.notice||m.storage==='snapshot'?' nf-warn':'')
  const started=m.firstAttemptAt?'First check '+stamp(m.firstAttemptAt,true)+' ET ('+(m.firstTrigger==='scheduled'?'scheduled':'reader')+') · ':''
  status.innerHTML=`<span>${m.notice?esc(m.notice)+' ':''}${m.storage==='memory'?'Local preview · ':''}${started}Last saved ${stamp(m.readAt,true)} ET${delayOf(m)===null?'':' · '+lateness(m)}${cutoff}${late}</span> <a href="#checks">${bad?bad+(bad===1?' check':' checks')+' limited or unavailable':m.checks.length+' checks complete'} ${icon('down',14)}</a>`
  byId('nf-numbers').innerHTML=metrics(m)
  const rubric=byId('nf-alert-count')
  const brokers=m.checks.filter(c=>['alerce','fink'].includes(c.id))
  if(rubric)rubric.textContent=m.counts.alerts==null?'Live feed · This edition predates Rubin checks':
   brokers.every(c=>c.status==='unavailable')?'Both alert checks unavailable':m.counts.alerts+' detections · '+m.counts.alertObjects+' object IDs · '+m.counts.romanRubin+' Roman matches'+(brokers.some(c=>c.status!=='ok')?' · Incomplete':'')
  byId('nf-health').innerHTML=health(m)
  byId('nf-export-day').hidden=!m.download
  if(m.download){
   const link=byId('nf-day-file')
   link.href=localHref(m.download.url)
   link.download='frontiers-'+editionId(m)+'.json'
   byId('nf-file-info').textContent=pretty(m.edition,true)+' · '+labelFor(m)+' · '+m.download.bytes.toLocaleString('en-US')+' bytes · All logged changes and checks, regardless of your filter.'
   byId('nf-day-sha').textContent=m.download.sha256
  }
  const requested=new URLSearchParams(location.search),id=requested.get('watch')
  controls()
  filter.disabled=false
  const tab=requested.get('show')
  choose([...filter.options].some(w=>w.value===id)?id:'',['all','research','images','alerts','saved'].includes(tab)?tab:'all')
 }
 async function extend(){
  if(loading)return
  const model=m
  loading=true
  render()
  try{
   const reply=await fetchJson({view:'changes',date:editionId(m),limit:25,offset:rows.length})
   if(m!==model)return
   if(reply.readAt!==m.readAt){await refresh(edition.value);return}
   rows.push(...reply.items)
   m.items=rows
   m.truncated=rows.length<reply.total
   following()
  }catch{status.textContent='Could not load more results. Please retry.'}
  finally{loading=false;render()}
 }
 function focusList(){byId('nf-watch-filter').focus({preventScroll:true});document.querySelector('.nf-feed').scrollIntoView({block:'start'})}
 byId('nf-copy-feed').onclick=async()=>{
  const link=byId('nf-atom').href
  try{
   await navigator.clipboard.writeText(link)
   byId('nf-atom-msg').textContent='Link copied. Add it to your feed reader.'
  }catch{byId('nf-atom-msg').textContent=link}
 }
 byId('nf-edit').onclick=e=>{
  const box=byId('nf-manager')
  box.hidden=!box.hidden
  e.currentTarget.setAttribute('aria-expanded',String(!box.hidden))
  e.currentTarget.textContent=box.hidden?'Manage':'Done'
 }
 filter.onchange=()=>choose(filter.value)
 edition.onchange=()=>refresh(edition.value)
 byId('nf-choices').onchange=e=>{
  if(!e.target.dataset.subscribe)return
  change(e.target.dataset.subscribe,e.target.checked)
  following()
  render()
 }
 document.addEventListener('watchchange',()=>{if(m){following();render()}})
 document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!m||!b)return
  if(b.dataset.show)choose(b.dataset.show==='saved'?'':filter.value,b.dataset.show)
  if(b.dataset.filter){choose(b.dataset.filter);focusList()}
  if(b.id==='nf-reset')choose()
  if(b.id==='nf-more-items')extend()
  if(['nf-next','nf-back'].includes(b.id)){index+=b.id==='nf-next'?size:-size;render();focusList()}
 })
 await refresh(params.get('date')||'')
}

updateButtons()
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-follow]')
 if(!b)return
 const id=b.dataset.follow
 change(id,!saved.has(id))
 document.dispatchEvent(new Event('watchchange'))
 const signal=byId('nf-saved-state')
 if(signal)signal.textContent=(saved.has(id)?'Added to':'Removed from')+' your watchlist.'+(persistent?'':' Browser storage is unavailable.')
})
if(byId('nf-home-text'))home()
function reloadWatches(){
 const ids=getStored(storageKey)
 records=new Set(getStored(recordKey))
 saved.clear()
 for(const id of ids)saved.add(id)
 persistent=true
 updateButtons()
 document.dispatchEvent(new Event('watchchange'))
}
document.addEventListener('collectionchange',reloadWatches)
document.addEventListener('recordchange',ev=>{
 records=new Set(ev.detail)
 document.dispatchEvent(new Event('watchchange'))
})
window.addEventListener('storage',event=>{if(!event.key||event.key===storageKey||event.key===recordKey)reloadWatches()})
window.addEventListener('pageshow',event=>{if(event.persisted)reloadWatches()})
if(byId('day-top')){
 start()
 import('./move.mjs').then(({setupTransfer})=>setupTransfer()).catch(()=>{
  byId('nf-transfer-state').textContent='Could not load list tools. Reload to try again.'
 })
}

for(const b of document.querySelectorAll('[data-smooth]'))b.onclick=()=>{
 document.querySelector('.nf-study').classList.toggle('nf-soft',b.dataset.smooth==='1')
 for(const t of document.querySelectorAll('[data-smooth]'))t.setAttribute('aria-pressed',String(b===t))
}
for(const b of document.querySelectorAll('[data-coverage]'))b.onclick=()=>{
 const dec=b.dataset.coverage==='dec'
 document.querySelector('.nf-cover').classList.toggle('nf-dec',dec)
 byId('nf-coverage-note').textContent=dec?'0 complete · All 43 windows lacked usable data.':'34 complete · 9 incomplete · Orange marks K and R.'
 for(const t of document.querySelectorAll('[data-coverage]'))t.setAttribute('aria-pressed',String(b===t))
}
