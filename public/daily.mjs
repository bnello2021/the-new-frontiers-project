import {renderItems,pretty,metrics,health,workItems,localHref} from './brief-ui.mjs'
import {watchKey as storageKey} from './collection.mjs'
import {esc,icon} from './ui.mjs'

const byId=id=>document.getElementById(id)
const getStored=key=>{
 try{
  const items=JSON.parse(localStorage.getItem(key)||'[]')
  return Array.isArray(items)?items.filter(s=>typeof s==='string'&&/^[A-Za-z0-9-]{2,38}$/.test(s)):[]
 }catch{return []}
}
const saved=new Set(getStored(storageKey))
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
async function home(){
 const holder=byId('nf-home-text')
 try{
  const m=await fetchJson({})
  const leads=m.counts.papers+m.counts.datasets
  holder.textContent=pretty(m.edition)+' UTC · '+(m.notice?'Saved edition':m.health!=='ok'?'Partial coverage':m.releases.total+' image releases · '+leads+' research leads')
 }catch{holder.textContent='Check the most recent available edition'}
}
const observe = new Set(['image','field','footprint','backfill'])
async function start(){
 let m,rows=[],historyRows=[],index=0,mode='all',revision=0,loading=false
 const params=new URLSearchParams(location.search),edition=byId('edition'),filter=byId('nf-watch-filter')
 const status=byId('freshness'),dayRows=byId('day-rows'),pager=byId('nf-pager')
 const size=6
 filter.disabled=true
 function nav(){
  const q=new URLSearchParams()
  if(edition.value)q.set('date',edition.value)
  if(filter.value)q.set('watch',filter.value)
  if(mode!=='all')q.set('show',mode)
  window.history.replaceState({},'',location.pathname+(q.size?'?'+q:'')+location.hash)
 }
 function following(){
  const ids=[...saved].filter(id=>m.watches.some(x=>x.id===id))
  const hits=m.items.filter(e=>e.watches.some(w=>ids.includes(w))).length
  byId('nf-mine').textContent=ids.length?ids.length+' followed · '+(m.truncated?'At least ':'')+hits+' updates in this edition. '+(persistent?'Saved on this device.':'Only saved until you reload.'):'Follow a study, topic or observatory. Choices stay on this device.'
  byId('nf-pins').innerHTML=ids.map(id=>{
   const w=m.watches.find(x=>x.id===id)
   return `<button data-filter="${esc(id)}" title="${esc(w.label)}" aria-label="Filter by ${esc(w.label)}">${w.kind==='experiment'?w.id:esc(w.label)} · ${w.hits}</button>`
  }).join('')
  updateButtons()
 }
 function controls(){
  const grouped=[['experiment','Experiments'],['topic','Topics'],['observatory','Observatories']]
  const title=w=>(w.kind==='experiment'?w.id+' · ':'')+w.label
  filter.innerHTML='<option value="">All watches</option>'+grouped.map(([k,l])=>`<optgroup label="${l}">${m.watches.filter(w=>w.kind===k).map(w=>`<option value="${w.id}">${esc(title(w))} (${w.hits})</option>`).join('')}</optgroup>`).join('')
  byId('nf-choices').innerHTML=grouped.map(([k,l])=>`<fieldset><legend>${l}</legend>${m.watches.filter(w=>w.kind===k).map(w=>`<label><input type="checkbox" data-subscribe="${w.id}"><span>${esc(title(w))}</span></label>`).join('')}</fieldset>`).join('')
  following()
 }
 function render(){
  if(!m)return
  const watch=filter.value
  for(const b of document.querySelectorAll('[data-show]'))b.setAttribute('aria-pressed',String(b.dataset.show===mode))
  const keep=t=>(!watch||t.watches.includes(watch))&&(mode==='all'||(mode==='saved'?t.watches.some(w=>saved.has(w)):observe.has(t.kind)===(mode==='images')))
  const filtered=rows.filter(keep)
  if(index>=filtered.length)index=0
  const show=filtered.slice(index,index+size)
  const limited=rows.length<m.counts.matched
  const selected=m.watches.find(w=>w.id===watch)
  const feed=byId('nf-atom')
  feed.href='/daily.xml'+(watch?'?watch='+encodeURIComponent(watch):'')
  feed.textContent=(selected?(selected.kind==='experiment'?selected.id:selected.label):'Daily')+' Atom feed ↗'
  byId('nf-atom-msg').textContent=selected?'Use this feed in a reader. Only editions with matches for this filter appear.':'Select a filter for its feed. Use the link in your feed reader.'
  const prompt=mode==='saved'&&!saved.size?'Your watchlist is empty. Choose Manage to follow your first result.':
    limited?'No matches in the loaded records. Load the remaining records to check the rest.':
    m.health==='ok'?'No matching changes in this edition.':'No matching changes in the available checks. Some checks are incomplete.'
  dayRows.innerHTML=(selected?`<div class="nf-monitor"><a class="link" href="${esc(localHref(selected.link))}">${esc(selected.label)}</a><p>${esc(selected.monitors)}</p><button class="nf-follow" data-follow="${selected.id}"><span>Watch</span></button></div>`:'')+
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
  fetchJson({view:'work',watch:filter.value,date:edition.value,limit:3}).then(x=>{
   if(rev===revision)byId('nf-work').innerHTML=workItems(x.items)
  }).catch(()=>{if(rev===revision)byId('nf-work').textContent='Task list temporarily unavailable.'})
 }

 async function refresh(day){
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
   if(m)edition.value=m.storage==='archive'?m.edition:''
   status.textContent='Refresh unavailable. Showing the '+(m?pretty(m.edition,true):'dated release')+' copy. Try again later.'
   status.className='nf-status nf-warn'
   return
  }
  m=value
  if(!day)historyRows=m.history
  if(day&&!historyRows.some(t=>t.date===m.edition))historyRows.push({date:m.edition})
  edition.innerHTML=historyRows.map((h,i)=>`<option value="${i?h.date:''}">${pretty(h.date,true)}${i?'':' · Latest'}</option>`).join('')
  edition.value=day===historyRows[0]?.date?'':day
  edition.disabled=false
  rows=m.items.slice()
  const late=m.counts.late?' · '+m.counts.late+' earlier updates':''
  const bad=m.checks.filter(t=>t.status!=='ok'||t.gap).length
  status.className='nf-status'+(bad||m.notice||m.storage==='snapshot'?' nf-warn':'')
  status.innerHTML=`<span>${m.notice?esc(m.notice)+' ':''}${m.storage==='memory'?'Local preview · ':''}Checked ${pretty(m.readAt,true)} at ${m.readAt.slice(11,16)} UTC · Covers ${pretty(m.window.start,true)}${late}</span> <a href="#checks">${bad?bad+' checks limited or unavailable':m.checks.length+' checks complete'} ${icon('down',14)}</a>`
  byId('nf-numbers').innerHTML=metrics(m)
  byId('nf-health').innerHTML=health(m)
  byId('nf-export-day').hidden=!m.download
  if(m.download){
   const link=byId('nf-day-file')
   link.href=localHref(m.download.url)
   link.download='frontiers-'+m.edition+'.json'
   byId('nf-file-info').textContent=m.edition+' UTC · '+m.download.bytes.toLocaleString('en-US')+' bytes · All logged changes and checks, regardless of your filter.'
   byId('nf-day-sha').textContent=m.download.sha256
  }
  const requested=new URLSearchParams(location.search),id=requested.get('watch')
  controls()
  filter.disabled=false
  const tab=requested.get('show')
  choose(m.watches.some(w=>w.id===id)?id:'',['all','research','images','saved'].includes(tab)?tab:'all')
 }
 async function extend(){
  if(loading)return
  const model=m
  loading=true
  render()
  try{
   const reply=await fetchJson({view:'changes',date:m.edition,limit:25,offset:rows.length})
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
 saved.clear()
 for(const id of ids)saved.add(id)
 persistent=true
 updateButtons()
 document.dispatchEvent(new Event('watchchange'))
}
document.addEventListener('collectionchange',reloadWatches)
window.addEventListener('storage',event=>{if(!event.key||event.key===storageKey)reloadWatches()})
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
