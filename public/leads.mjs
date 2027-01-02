import {esc,icon,pageSelection} from './ui.mjs'
import {download,verifyPacket,replies} from './lead-replies.mjs'

const $=name=>document.getElementById('ld-'+name)
const pane=$('selected')
const labels={all:'All',new:'New',repeat:'Returning',held:'On hold',baseline:'Initial import',unknown:'Uncertain history'}
const availability={'paired-images':'Roman + Rubin','rubin-images':'Rubin only',metadata:'Metadata only',held:'Check data quality',conflict:'Broker conflict'}
const here=new URL(location.href)
const datePattern=/^\d{4}-\d{2}-\d{2}-(am|pm)$/
const selectedDate=here.searchParams.get('date')||''
const fromLink=pageSelection('leads',here.searchParams)
let target=fromLink?.kind==='review'?fromLink:null
let queue,request=0,active=0,selected=-1,mode='blind'
let filter=here.searchParams.get('filter')||'all'
const count=(n,what)=>n+' '+what+(n===1?'':'s')
const label=g=>g.status==='held'?'held':g.category
const shortDate=id=>id.slice(0,10)+' · '+(id.endsWith('am')?'8 AM':'8 PM')+' ET'
const local=raw=>{
 const url=new URL(raw,location.origin)
 if(!['/api/leads','/leads'].includes(url.pathname))throw Error('Invalid queue link')
 return url.pathname+url.search
}
async function json(url){
 const response=await fetch(url,{cache:'no-store'})
 if(!response.ok)throw Error(response.status===409?'The queue changed. Reload to see the newest data.':'Could not open the saved evidence.')
 return response.json()
}
function updateLocation(item){
 const u=new URL('/leads',location.origin)
 if(item||$('date').value)u.searchParams.set('date',queue.editionId)
 if(item){
  u.searchParams.set('record',item.id)
  u.searchParams.set('source',item.source)
 }
 if(filter!=='all')u.searchParams.set('filter',filter)
 history.replaceState(null,'',u.pathname+u.search+location.hash)
}
function message(html){
 pane.innerHTML=html
 pane.setAttribute('aria-busy','false')
}
function notice(s){
 $('notice').textContent=s
 $('notice').hidden=!s
}
function list(){
 const scroll=$('list').scrollLeft
 $('list').innerHTML=queue.items.map((g,i)=>`<button type="button" class="ld-row" data-match="${i}" aria-pressed="${i===selected}">
  <span class="ld-line"><b>${esc(g.id)}</b><span class="ld-tag ${label(g)==='new'?'ld-new':''}">${labels[label(g)]}</span></span>
  <span>${g.reviewVisit?'First match · ':''}${esc(g.selected.band)} band · ${g.selected.separation.toFixed(2)}″ · ${count(g.visits,'visit')}</span>
  <span class="ld-small">${g.reviewVisit?'Review · '+esc(g.reviewVisit.band)+' band · '+g.reviewVisit.separation.toFixed(2)+'″':esc(availability[g.availability])} · …${esc((g.reviewVisit?.diaSourceId||g.source).slice(-6))}</span></button>`).join('')||'<p class="ld-sub">No matches in this view.</p>'
 $('list').scrollLeft=scroll
 for(const b of $('list').querySelectorAll('button'))b.onclick=()=>choose(Number(b.dataset.match),true)
 document.querySelector('.ld-pager').hidden=queue.offset===0&&queue.nextOffset==null
 $('prev').disabled=!queue.offset
 $('next').disabled=queue.nextOffset==null
}
function evidence(g){
 return `<details class="ld-details"><summary>Source, caveats and prior work</summary>
  <p>${esc(g.title)} · <a href="/library?record=${g.id}">${esc(g.id)}</a></p>
  ${g.followUpVisits?'<p><a href="#follow-up">Check '+count(g.followUpVisits,'later r-band visit')+' for W45</a></p>':''}
  <p>First Rubin detection ${esc(g.source)} · ${esc(g.selected.observed)}<br>${count(g.detections,'detection')} in this edition · ${g.excluded} excluded · ${g.first?'First logged '+esc(shortDate(g.first)):'Earlier records unavailable'}</p>
  ${g.reviewVisit?`<p>Later Rubin detection ${esc(g.reviewVisit.diaSourceId)} · ${esc(g.reviewVisit.observed)}<br>Visit ${esc(g.reviewVisit.visit)} · ${g.reviewVisit.separation.toFixed(2)}″ from pin. The image and screening measurements use only this visit.</p>`:''}
  <p>${g.selected.caution||g.reviewVisit?.caution?'Inspect the alert flags before drawing conclusions. ':''}${g.footprints?count(g.footprints,'Roman footprint')+' in the release index.':'No footprint in the release index.'}</p>
  ${g.romanSearch?`<p>MAST check at the original position · ${esc(g.romanSearch.status)}. ${g.romanSearch.matched!=null?count(g.romanSearch.matched,'matching footprint')+'. ':''}${g.romanSearch.selectedFrom?'Image selected from the '+esc(g.romanSearch.selectedFrom)+'.':'No verified Roman cutout.'}</p>`:''}
  <p>Check the masks and dates. For commissioning images, check the <a href="https://roman-docs.stsci.edu/roman-news-hub/roman-commissioning-datasets">recommended visits and limitations</a>.</p>
  <p><a href="${esc(local(g.evidence))}">All measurements and archive links · JSON</a> · <a href="${esc(local(g.link))}">Permanent selection</a></p>
  ${g.studies.length?' <p>Separate completed studies used these data. Read them after your reviews. <a href="/motion#'+g.id+'">R19 · Motion</a> · <a href="/background#'+g.id+'">R20 · Background</a></p>':''}
 </details>`
}
function header(g){
 const cautions=[...new Set([g.selected,g.reviewVisit].filter(t=>t?.caution)
  .flatMap(t=>t.flags?.length?t.flags:['check for motion']))]
 return `<div class="ld-line"><span class="nf-label">${esc(labels[label(g)])} · ${esc(availability[g.availability])}</span>
 <span class="ld-small">${count(g.visits,'visit')} · ${esc((g.reviewVisit||g.selected).band)} band</span></div>
 <div class="ld-line ld-id"><h2>${esc(g.id)}</h2><span>${(g.reviewVisit||g.selected).separation.toFixed(2)}″ from pin</span></div>
 ${cautions.length?`<p class="ld-note ld-warning"><strong>Check before interpreting</strong> · ${esc(cautions.join(', '))}. Inspect the source flags and image quality.</p>`:''}
 ${g.reviewVisit?`<p class="ld-note ld-later"><strong>Later visit</strong> · Cutouts were missing for the first ${esc(g.selected.band)}-band match. This packet uses the next eligible visit in ${esc(g.reviewVisit.band)} band. Keep the two visits separate.</p>`:''}`
}
function showFollowUp(screen){
 const el=document.getElementById('follow-up')
 el.hidden=false
 el.innerHTML=`<div class="ld-line"><h2>Any later r-band visits?</h2>
  <a class="ld-more" href="/work?task=W45">W45 · Follow-up plan ${icon('arrow',16)}</a></div>
 <p class="ld-sub">We also check returning pairs against the original visits. This screen covers one saved edition. A different visit may share template data. Alerts alone cannot rule out other observations.</p>
 <div class="ld-follow">${screen.fields.map(c=>`<article><div class="ld-line"><strong>${esc(c.id)}</strong><span>${c.distinctLaterVisits?count(c.distinctLaterVisits,'later visit'):'None logged here'}</span></div>
 <p>Original visit ${esc(c.visit)}</p>${c.first?`<p>Check visit ${esc(c.first.visit)}. ${c.first.sameObject?'The object ID agrees.':'The object ID differs.'} Template overlap is unknown.</p>
 <a class="ld-more" href="${esc(local(c.first.evidence))}">First candidate · Evidence JSON</a>`:`<a class="ld-more" href="/background#${c.id}">See the original test</a>`}</article>`).join('')}</div>`
 if(location.hash==='#follow-up')requestAnimationFrame(()=>el.scrollIntoView())
}
function empty(){
 const recent=queue.recent.find(id=>id!==queue.editionId)
 message(`<div class="ld-empty"><span class="nf-label">Saved edition</span><h2>${filter==='new'?'No new pairs in this view':'No matches in this view'}</h2>
  <p>${queue.counts.all?'Choose All to see the other matches.':'Only logged alerts within 2″ of a catalog pin enter this queue. An empty edition cannot rule out changes in the sky.'}</p>
  <div class="ld-actions">${queue.counts.all?'<button class="nf-control" id="ld-all" type="button">See all</button>':''}
  <a class="nf-control" href="/leads?date=${esc(recent||'2027-01-01-am')}">${recent?'Previous matches':'January 1 example'} ${icon('arrow',16)}</a>
  <a class="nf-control" href="/rubin">Rubin feed</a></div></div>`)
 if($('all'))$('all').onclick=()=>{filter='all';load(queue.editionId)}
}
async function show(g){
 const ticket=++active
 pane.setAttribute('aria-busy','true')
 if(!g.packet){
  message(header(g)+'<p class="ld-note">This match needs a source check. Review files are withheld until the conflict or data quality issue is resolved.</p>'+evidence(g))
  return
 }
 pane.innerHTML=header(g)+'<p class="ld-sub" role="status">Checking the file hashes…</p>'
 const audit=mode==='audit'
 try{
  const packet=await json(local(audit?g.audit:g.packet))
  if(packet.stage!==mode||packet.mode!=='manual')throw Error('Incorrect packet')
  if(!!g.reviewVisit!==(packet.epoch==='later-visit')||packet.sha256!==g.reviewHashes?.[mode]||
    !audit&&(packet.image?.sha256||null)!==g.reviewHashes?.png)throw Error('Visit changed')
  const png=await verifyPacket(packet)
  if(!audit&&!!png!==(g.availability!=='metadata'))throw Error('Inconsistent image')
  const bitmap=png?await createImageBitmap(new Blob([png],{type:'image/png'})):null
  if(ticket!==active){bitmap?.close();return}
  const panels=g.availability==='paired-images'?['Roman F158','Science','Template','Difference']:['Science','Template','Difference']
  message(header(g)+`<div class="ld-options" role="group" aria-label="Review stage">
  <button type="button" data-stage="blind" aria-pressed="${!audit}">1 · First look</button><button type="button" data-stage="audit" aria-pressed="${audit}">2 · Number check</button></div>
  ${png?`<figure class="ld-strip"><div class="ld-labels">${panels.map(t=>'<span>'+t+'</span>').join('')}</div>
  <canvas id="ld-field" role="img" aria-label="Same field in ${panels.join(', ')}. The signed difference uses orange for positive and blue for negative."></canvas>
  <figcaption>4.4″ per panel · North up, east left. Difference marks positive flux in <b>orange</b> and negative in <i>blue</i>. Gray-purple pixels are masked or missing.</figcaption></figure>`:
  `<p class="ld-note">${audit?'Use a fresh session for each numerical check. Send only this text, without the first replies or image.':'This packet has no verified images. It can help identify missing checks. It cannot be used for a visual classification.'}</p>`}
  <p class="ld-sub">${audit?'Review the assumptions behind the reported measurements.':'Give each reviewer the same '+(png?'PNG and prompt':'prompt')+' in separate fresh sessions. Keep the field name, site link and earlier work out of both chats.'}</p>
  <div class="ld-actions">${png?'<button type="button" id="ld-png" class="nf-control">'+icon('save',15)+' Field PNG</button>':''}
   <button type="button" id="ld-copy" class="nf-control">${icon('copy',15)} Copy prompt</button>
   <button type="button" id="ld-txt" class="nf-control">${icon('save',15)} Prompt TXT</button></div>
  <div class="ld-checked" role="status" id="ld-checked">SHA-256 verified · ${png?'2 files':'1 file'} · Manual review only</div>
  <details class="ld-details" ${!png?'open':''}><summary>Read prompt and verify files</summary><pre>${esc(packet.text)}</pre>
   <p class="ld-sub">Use the TXT download to reproduce the file hash. A clipboard can change line endings.</p>
   <p class="ld-hash">Text · ${packet.sha256}${png?'<br>PNG · '+packet.image.sha256:''}</p></details>
  <details class="ld-details"><summary>Record Claude and Gemini replies</summary><div id="ld-replies"></div></details>${evidence(g)}`)
  if(bitmap){
   const canvas=$('field')
   canvas.width=bitmap.width
   canvas.height=bitmap.height
   canvas.getContext('2d').drawImage(bitmap,0,0)
   bitmap.close()
   $('png').onclick=()=>download('field.png',png,'image/png')
  }
  $('txt').onclick=()=>download(packet.filename,packet.text,'text/plain;charset=utf-8')
  $('copy').onclick=async()=>{
   const target=$('checked')
   try{await navigator.clipboard.writeText(packet.text);target.textContent='Prompt copied. Paste into a new session.'}
   catch{target.textContent='Clipboard unavailable. Download the TXT or select the text below.'}
  }
  for(const b of pane.querySelectorAll('[data-stage]'))b.onclick=async()=>{
   if(mode===b.dataset.stage)return
   mode=b.dataset.stage
   await show(g)
   pane.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})
  }
  replies($('replies'),packet,queue.editionId+'-'+g.id+'-'+g.source,g.evidence,g.reviewVisit)
 }catch{
  if(ticket!==active)return
  message(header(g)+'<p class="ld-note" role="alert">This packet could not be verified. Reload the queue before sharing it.</p><a class="ld-more" href="/leads">Latest saved edition</a>'+evidence(g))
 }
}
function choose(index,manual=false){
 selected=index
 mode='blind'
 const g=queue.items[index]
 list()
 const linked=!!target
 if(manual||linked||pageSelection('leads',new URLSearchParams(location.search))?.kind==='review')updateLocation(g)
 target=null
 if(!g){empty();return}
 show(g)
 if(manual)pane.focus()
 if(linked&&!location.hash&&matchMedia('(max-width:900px)').matches){
  requestAnimationFrame(()=>pane.scrollIntoView({block:'start'}))
 }
}
async function load(date,offset=0,pin){
 const ticket=++request
 ++active
 const params=new URLSearchParams({limit:8,filter,offset})
 if(date)params.set('date',date)
 if(pin)params.set('pin',pin)
 const url='/api/leads?'+params
 $('list').replaceChildren()
 $('date').disabled=$('filter').disabled=true
 document.querySelector('.ld-pager').hidden=true
 pane.setAttribute('aria-busy','true')
 pane.innerHTML='<h2>Reading saved positions…</h2>'
 try{
  const first=await json(url)
  if(ticket!==request)return
  queue=first
  const saved=queue.editionId
  const dates=[...new Set([saved,...queue.recent,'2027-01-01-am'])].filter(id=>datePattern.test(id))
  $('stamp').textContent=(queue.storage==='example'?'Example':'Saved')+' · '+shortDate(saved)
  $('live').textContent=count(queue.counts.all,'pair')+' · '+queue.counts.new+' new · '+queue.counts.repeat+' returning · '+queue.counts.held+' on hold'
  $('date').innerHTML='<option value="">Latest saved</option>'+dates.map(id=>`<option value="${id}">${shortDate(id)}</option>`).join('')
  $('date').value=date?saved:''
  $('filter').innerHTML=Object.entries(labels).filter(([k])=>k==='all'||k==='new'||queue.counts[k]||k===filter)
   .map(([k,v])=>`<option value="${k}">${v} (${queue.counts[k]})</option>`).join('')
  $('filter').value=filter
  $('filter').disabled=$('date').disabled=false
  $('api').href=url
  const issues=(queue.brokers||[]).filter(b=>b.status!=='ok'||b.partial)
  const notes=[queue.notice,issues.length?'Broker limits apply. '+issues.map(b=>b.id+' · '+b.status+(b.partial?' (partial)':'')).join(' · ')+'. See Today for source details.':'']
  const i=queue.items.findIndex(t=>target&&t.id===target.record&&t.source===target.source)
  if(target&&i===-1){
   const {record,source}=target
   const exact=await json('/api/leads?'+new URLSearchParams({date:saved,record,source}))
   if(ticket!==request)return
   if(!exact.items.length)throw Error('Missing position')
   queue.items.unshift(exact.items[0])
   notes.push('The linked match is shown above this page of results.')
  }
  showFollowUp(queue.followUp)
  notice(notes.filter(Boolean).join(' '))
  choose(Math.max(0,i))
 }catch{
  if(ticket!==request)return
  document.getElementById('follow-up').hidden=true
  $('stamp').textContent='Selection unavailable'
  $('live').textContent='The link or edition could not be loaded.'
  notice('')
  message('<h2>Review queue unavailable</h2><p>Try the latest saved edition or restart from the first page.</p><a class="ld-more" href="/leads">Open latest matches →</a>')
 }
}
$('date').onchange=()=>{filter='all';target=null;history.replaceState(null,'',$('date').value?'/leads?date='+$('date').value:'/leads');load($('date').value)}
$('filter').onchange=()=>{filter=$('filter').value;updateLocation();load(queue.editionId)}
$('next').onclick=()=>load(queue.editionId,queue.nextOffset,queue.pageKey)
$('prev').onclick=()=>load(queue.editionId,Math.max(0,queue.offset-queue.limit),queue.pageKey)
load(selectedDate)
