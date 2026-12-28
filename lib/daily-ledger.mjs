/**
 * Editions close at 8 a.m. and 8 p.m. Eastern. A read fills the shared result.
 * Source failures, an empty response and a bounded sample have different meanings.
 */
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {site,version,topics} from '../public/settings.mjs'
import {coverage,editionAt,editionKey,nextEdition} from './edition-time.mjs'
import {DAY,date,iso,providers,limits,collect} from './daily-sources.mjs'
import {minutesLate} from '../public/brief-answer.mjs'

const data=name=>JSON.parse(read('public/data/'+name+'.json','utf8'))
const inventory=data('sky-inventory'), pilot=data('intake-baseline'), tasks=data('tasks')
const sources=Object.keys(providers)
const byLink=new Map(),byId=new Map(),methods=new Map()
for(const r of data('catalog')){
 byId.set(r.id,r)
 for(const url of [r.url,r.revision?.url].filter(Boolean))byLink.set(url.toLowerCase(),r)
}
for(const r of data('related-methods'))methods.set(r.source.toLowerCase(),r)
const initialDOIs=new Map(pilot.entries.filter(v=>v.link==='known-family').map(v=>[v.source.toLowerCase(),v.primary]))
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,24)
const unique=a=>[...new Set(a)]
const names={roman:'Roman',jwst:'Webb',hst:'Hubble'}
const direct=run=>run==='R18'?['P1']:['R09','R10'].includes(run)?['C1','C2']:['R11','R12','R13','R15','R17'].includes(run)?['C1','C2','C3']:run==='R00'?[]:['P1','P2','P3','C1','C2']
const rules={
 'dark-matter':/\blens(?:ed|ing|es)?\b|dark matter|strong lens/i,
 exoplanets:/exoplanet|planeta?ry system|hot jupiter|sub.neptune|transit(ing|s|.like)?\b/i,
 galaxies:/galax(y|ies)|galactic nuclei|galactic evolution|\bagn\b|quasar|reioniz/i,
 stars:/stellar|dwarfs?\b|\bstars?\b|pulsars?|eclipsing|star.form/i,
 transients:/transient|supernova|novae|kilonova|variable|variability|gamma.ray|outburst/i,
 'solar-system':/asteroid|kuiper|solar system|minor planet|comet|trans.nept|satellite|ice giant|dwarf planet/i,
 cosmology:/cosmolog|redshift|hubble constant|dark energy|big bang|large.scale|baryon/i,
 instruments:/pipeline|bias|detector|calibrat|completeness|astrometr|point.spread|image processing|photometr|spectrograph/i
}
const tagged=title=>Object.keys(rules).filter(k=>rules[k].test(title))
const runData=data('runs')
const tasksOf=r=>tasks.filter(t=>r.next.includes(t.id))
export const watches=[
 ...runData.map(r=>({id:r.id,label:r.title,kind:'experiment',link:r.link,next:r.next,
  sections:direct(r.id),observatories:r.observatories,records:unique(tasksOf(r).flatMap(t=>t.records||[])),
  monitors:(r.id==='R18'?'F158 on P1 and Hubble or Webb footprints near K or R. ':direct(r.id).length?'F158 fields '+direct(r.id).join(', ')+'. ':'')+'Linked task references and their DOI families.'})),
 ...Object.entries(names).map(([id,label])=>({id,label,kind:'observatory',link:site+'/observatories#'+id,monitors:'Image releases and matching research metadata.'})),
 ...topics.map(([id,label])=>({id,label,kind:'topic',link:site+'/library?topic='+id,monitors:'Known research links and title keywords. Matches require review.'}))
]
export const watchIDs=watches.map(t=>t.id)
function labels(item){
 const indexes=new Set([...(item.observatories||[]),...(item.topics||[])])
 for(const w of watches){
  if(w.kind!=='experiment')continue
  if((item.section&&w.sections.includes(item.section))||(item.record&&w.records.includes(item.record))||(item.kind==='footprint'&&w.id==='R18'))indexes.add(w.id)
 }
 if(item.record)indexes.add(item.record)
 return [...indexes]
}

export function researchRecord(r){
 const url=r.source.toLowerCase(),previous=byLink.get(url),family=r.parent&&byLink.get(r.parent.toLowerCase()),adjacent=methods.get(url)
 const entry=previous||family||byId.get(initialDOIs.get(url))
 const record=entry?.id||adjacent?.id
 const relation=previous?'indexed':family||initialDOIs.has(url)?'same family':adjacent?'method':'unreviewed'
 const revised=r.revision?Number(r.revision.slice(1))>1:r.created.slice(0,10)<r.updated.slice(0,10)
 const action=relation==='same family'?'Compare versions':relation==='method'?'Check method':revised?'Check revision':previous?'Already linked':'Review lead'
 const reason=relation==='same family'?'A registered version links to a known parent. Check the actual changes.':
    adjacent?'This paper is in the methods collection.':previous?'The library already links to this work. Check the revision before changing a result.':
    revised?'Source metadata changed. Verify what the authors changed.':'A telescope name matched. Verify data use and scope before adding this work.'
 return {...r,kind:r.revision?'paper':'dataset',action,reason,relation,record,
  ...(record?{related:site+(entry?'/library?record=':'/ideas#')+record}:{}),
  topics:unique([...(entry?.topics||adjacent?.topics||[]),...tagged(r.title)]),
  priority:relation==='same family'?65:previous&&revised?60:revised?38:previous||adjacent?12:35}
}

const stableFields=row=>[row.producturi,row.band,row.start,row.end,row.exposureSeconds,row.pipeline]
const signature=(key,row)=>hash(key==='sky'?stableFields(row):key==='overlap'?[row.visit,row.observed]:key==='images'?[row.product,row.level,row.released,row.observed,row.band]:row)
export const initial=()=>({format:1,edition:null,sources:{},changes:[],history:[],registry:{sky:Object.fromEntries(inventory.items.map(r=>[r.id,{first:inventory.checked,seen:inventory.checked,digest:signature('sky',r),touched:r.recordmodified}]))}})

const retryTime=t=>t.health==='unavailable'&&t.attempts<4?Date.parse(t.tried)+45*60000:Infinity
export const earliestRetry=state=>Math.min(...Object.values(state.sources).map(retryTime))
export function due(prior,now){
 const target=editionAt(now)
 if(!prior.edition||Date.parse(coverage(prior).endExclusive)<Date.parse(target.scheduledAt))return sources.slice()
 if(editionKey(prior)!==target.editionId)return []
 return sources.filter(k=>{
  const s=prior.sources[k]
  return !s||now>=retryTime(s)
 })
}

export function windowFor(source,now,target=editionAt(now)){
 const end=Date.parse(target.scheduledAt),startOfIssue=Date.parse(target.window.start)
 const last=source?.through?Date.parse(source.through):startOfIssue
 const desired=Math.min(last,startOfIssue)-3*DAY
 const start=Math.max(end-14*DAY,desired)
 return {start,end,gap:!!target.gap||last<start}
}
// Only revisit comparable intervals, including the complete UTC days recorded by v1.
function periodsFor(prior,target,from){
 const chosen=new Map()
 function remember(id,start,endExclusive){
  if(Date.parse(start)>=from&&Date.parse(endExclusive)<=Date.parse(target.window.start)){
   chosen.set(id,{id,start,endExclusive})
  }
 }
 for(const row of prior.sources.census?.counts||[]){
  if(row.start)remember(row.id,row.start,row.endExclusive)
  else remember(row.id,iso(Date.parse(row.id)),iso(Date.parse(row.id)+DAY))
 }
 if(prior.edition)remember(prior.editionId||prior.day,coverage(prior).start,coverage(prior).endExclusive)
 for(const row of prior.history.slice(0,30))if(row.window)remember(row.slot==='utc'?row.windowDay:editionKey(row),row.window.start,row.window.endExclusive)
 return [...chosen.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)).concat({id:target.editionId,...target.window})
}
export async function runQueries(prior,now,collectOne=collect){
 const target=nextEdition(prior,now)
 const items=await Promise.all(due(prior,now).map(async key=>{
  const previous=prior.sources[key]
  const {start,end,gap}=windowFor(previous,now,target)
  const rolling=['census','images','arxiv','datacite'].includes(key)
  // Never call pre-tracking products late arrivals. Once tracking has started,
  // search overlapping windows for delayed releases and suppress known products.
  const from=key==='images'?Math.max(start,Math.min(Date.parse(target.window.start),Date.parse(previous?.from||target.window.start))):start
  try{
   const options=key==='census'?{periods:periodsFor(prior,target,from)}:{}
   const report=await collectOne(key,from,end,options)
   return [key,{...report,checked:iso(Math.max(Date.now(),now)),gap:rolling&&gap,from:rolling?iso(from):null}]
  }catch{return [key,null]}
 }))
 return Object.fromEntries(items)
}
function observation(key,row,previous,edited){
 if(key==='images')return {...row,kind:'image',priority:25,action:'Image released',reason:'Archive release date. Multiple products can share an observation.'}
 if(key==='overlap')return {...row,kind:'footprint',action:edited?'Recheck footprint':'Test coverage',priority:100,reason:'A Hubble or Webb footprint is within one arcsecond of at least one R18 position. Inspect masks and pixel coverage first.'}
 if(key==='sky'){
  const product=row.producturi.split('/').at(-1)
  return {id:row.id,observatories:['roman'],section:row.section,observed:row.start,band:row.band,product,version:row.pipeline,metadataTime:row.recordmodified,
   source:rowSource(row),title:'Roman '+row.section+' · '+row.band+' · '+row.start.slice(0,10),kind:'field',
   action:edited?'Product fields changed':previous?'Metadata touched':'Check new field match',
   reason:edited?'The processing version, exposure, time or URI changed. Compare files before inferring a change.':
    previous?'Only the archive modification time changed. No pixel change has been demonstrated.':'New to this inventory. A coadd on this grid may lack pixels at the target.',
   priority:edited?98:previous?10:row.section==='P1'?97:87}
 }
 return researchRecord(row)
}
function rowSource(row){
 const id=row.id.replaceAll("'","''")
 return 'https://mast.stsci.edu/vo-tap/api/v0.1/caom/sync?'+new URLSearchParams({REQUEST:'doQuery',LANG:'ADQL',FORMAT:'json',QUERY:"SELECT TOP 1 productid,producturi,prvversion,recordmodified,timmin,timmax FROM dbo.CaomPlane WHERE collection='ROMAN' AND productid='"+id+"'"})
}

/** Only the entries actually observed enter this edition. Do not infer deletion from absence. */
export function advance(prior,reports,now){
 const target=nextEdition(prior,now),same=editionKey(prior)===target.editionId
 const start=Date.parse(target.window.start)
 const state={format:1,...target,day:date(start),at:iso(now),history:prior.history.slice(),registry:{...prior.registry},
  sources:{...prior.sources},changes:same?prior.changes.slice():[]}
 if(!same&&prior.edition){
  state.history=[summaryRow(prior),...state.history].slice(0,7300)
  // Keep 31 small feed summaries. The dated files retain the underlying evidence.
  if(state.history[30]?.digest){
   const {digest,...summary}=state.history[30]
   state.history[30]=summary
  }
 }
 for(const key of sources){
  if(!Object.hasOwn(reports,key))continue
  const s=prior.sources[key],report=reports[key],attempts=same?(s?.attempts||0)+1:1
  if(!report){
   state.sources[key]={...s,health:'unavailable',tried:iso(now),attempts}
   continue
  }
  const {rows,checked,partial,scanned,urls,from,gap}=report
  const through=target.scheduledAt,health=partial?'sample':'ok'
  state.sources[key]={health,tried:iso(now),checked,attempts,from,through,scanned,urls,count:rows.length,gap:!!gap}
  if(key==='census'){
   state.sources[key].counts=rows
   for(const r of rows){
    const last=s?.counts?.find(t=>t.id===r.id)
    if(last&&r.id!==target.editionId){
     const changed=Object.keys(names).filter(k=>r[k]!==last[k])
     if(!changed.length)continue
     state.changes.push({id:'backfill:'+r.id,title:'Archive counts revised for '+r.id,kind:'backfill',action:'Check release totals',observatories:changed,
      source:urls[0],provider:key,priority:88,firstSeen:checked,reason:changed.map(k=>names[k]+' '+last[k]+' → '+r[k]).join(', ')+'. Metadata can arrive late.',watches:changed})
    }
   }
   continue
  }
  const seen={...prior.registry[key]}
  if(key!=='sky'&&key!=='overlap'){
   for(const [id,item] of Object.entries(seen))if(Date.parse(item.seen)<now-21*DAY)delete seen[id]
  }
  for(const row of rows){
   const old=seen[row.id],digest=signature(key,row),edited=!!old&&old.digest!==digest
   const touched=key==='sky'&&!!old&&row.recordmodified!==old.touched
   seen[row.id]={first:old?.first||checked,seen:checked,digest,...key==='sky'?{touched:row.recordmodified}:{}}
   if(old&&!edited&&!touched)continue
   const time=row.released||row.updated
   if(time&&Date.parse(time)<start&&!old&&!s?.checked)continue
   const event=observation(key,row,old,edited)
   const earlier=time&&Date.parse(time)<start
   const base={...event,firstSeen:seen[row.id].first,provider:key,watches:labels(event),priorVersion:!!old,late:!!earlier}
   if(edited&&['datacite','arxiv'].includes(key)){
    base.action='Compare changes'
    base.reason='The title, revision or metadata changed since this work was last seen. Verify the differences at the source.'
    base.priority=75
   }
   state.changes.push(base)
  }
  state.registry[key]=seen
 }
 state.changes=[...new Map(state.changes.map(t=>[t.provider+'|'+t.id,t])).values()].sort((a,b)=>b.priority-a.priority||
   (b.updated||b.released||b.firstSeen).localeCompare(a.updated||a.released||a.firstSeen)||a.id.localeCompare(b.id))
 return state
}
const sourceState=s=>sources.some(k=>!s.sources[k]||s.sources[k].health==='unavailable')?'partial':sources.some(k=>s.sources[k].health==='sample'||s.sources[k].gap)?'sample':'ok'
function releaseCounts(state){
 const total=state.sources.census?.counts?.find(t=>t.id===(state.editionId||state.day))
 return total?{roman:total.roman,hst:total.hst,jwst:total.jwst,total:total.roman+total.hst+total.jwst}:null
}
function timing(state){
 const {slot,timeZone,scheduledAt,nextUpdateAt,gap}=state
 return {editionId:editionKey(state),slot:slot||'utc',timeZone:timeZone||'UTC',
  scheduledAt:scheduledAt||coverage(state).endExclusive,nextUpdateAt:nextUpdateAt||null,window:coverage(state),gap:!!gap}
}
// lateMinutes is whole minutes from the cutoff to the collection of an edition. It is derived on each
// read and never stored or added to the edition file. A retry moves the collection time later.
// A legacy UTC row saved without a cutoff closed at 00:00 UTC on its edition date.
const cutoffOf=row=>row.scheduledAt||((row.slot||'utc')==='utc'&&/^\d{4}-\d\d-\d\d$/.test(row.date||'')?row.date+'T00:00:00Z':null)
const withDelay=row=>({...row,lateMinutes:minutesLate(cutoffOf(row),row.checkedAt)})
export function summaryRow(state){
 const digest={}
 for(const item of state.changes){
  for(const id of ['all',...item.watches]){
   if(id!=='all'&&!watchIDs.includes(id))continue
   digest[id]??={count:0,first:(item.title||item.id).slice(0,150)}
   digest[id].count++
  }
 }
 return {date:state.edition,...timing(state),windowDay:state.day,checkedAt:state.at,released:releaseCounts(state)?.total??null,items:state.changes.length,health:sourceState(state),url:site+'/api/today?date='+editionKey(state),digest}
}
function workQueue(items,watch){
 const matchedTasks=new Map()
 const offer=(id,why,priority,evidence)=>{
  if(!matchedTasks.has(id)||matchedTasks.get(id).priority<priority)matchedTasks.set(id,{id,priority,why,evidence})
 }
 for(const t of items){
  if(t.kind==='footprint')offer('W40','A public image may cover the two positions. Check the saturation, mask and pointing before fitting.',100,t.source)
  if(t.kind==='field'&&t.priority>=80)offer('W40','Check available pixels and the processing version for '+t.section+' first.',95,t.source)
  if(t.kind==='dataset'&&t.relation==='same family'&&tasks.find(w=>w.id==='W39').records.includes(t.record))offer('W39','A DOI points to a familiar family. Compare the exact version before counting a new discovery.',78,t.source)
  if(t.kind==='dataset'||t.kind==='paper'){
   for(const task of tasks)if(t.record&&task.records.includes(t.record)&&!['W02','W38'].includes(task.id))offer(task.id,'This item links to '+t.record+' in the task references.',74,t.source)
   offer('W15','Triage the current metadata sample. Check links and version histories.',49,t.source)
  }
 }
 if(watch){
  const active=watches.find(w=>w.id===watch)
  for(const id of active?.next||[])offer(id,'Follow up on '+watch+' with the existing evidence.',34,active.link)
  for(const t of tasks.filter(v=>v.topic===watch||v.records.includes(watch)||v.observatories.includes(watch)))offer(t.id,'Open work linked to this watch.',12,t.packet)
 }
 if(!watch||['R18','roman','instruments','stars'].includes(watch)){
  offer('W42','Add a stripe to a copy of November 6. Can it change an estimate for an untouched October image?',82,site+'/data/transfer.json')
  offer('W41','Check why two models that predicted the light on both sides gave different central estimates.',50,site+'/examples/W41/result.json')
  offer('W37','Replicate the two-sided streak test. Check which of the 20 fits pass and how the aperture sum changes.',46,site+'/examples/W37/result.json')
  offer('W38','Review the unlabeled image sheet before opening the results. The results are public, so record any earlier exposure.',42,site+'/review/revisit/instructions.txt')
 }
 if(!watch){
  offer('W39','Seven pilot deposits share parent DOIs with known records. Determine what changed.',40,site+'/data/intake-baseline.json')
  offer('W40','The newest grid match had no usable pixels at our positions. Test the coverage rule.',39,site+'/data/revisit-trials.json')
 }
 return [...matchedTasks.values()].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id)).map(p=>{
  const t=tasks.find(v=>v.id===p.id)
  return {...p,title:t.title,stage:t.stage,...t.example?{example:t.example}:{},minutes:t.minutes,mb:t.mb,stop:t.stop,packet:t.packet,open:site+'/work?task='+t.id}
 })
}

// Keep these bytes stable when an edition moves into history. Exclude mutable task rankings,
// deployment version, private storage state and the individual reader's filters.
export function editionFile(state){
 const checks=Object.keys(state.sources).sort().map(id=>{
  const s=state.sources[id]
  return {id,status:s.health,lastGood:s.checked??null,attempted:s.tried??null,checkedFrom:s.from??null,
   throughExclusive:s.through??null,gap:!!s.gap,scanned:s.scanned??null,rows:s.count??null,queries:s.urls||[]}
 })
 const header=state.slot?
  {format:'newfrontiers.edition/2',edition:state.edition,...timing(state),readAt:state.at}:
  {format:'newfrontiers.edition/1',edition:state.edition,readAt:state.at,windowDay:state.day}
 return {...header,
  health:sourceState(state),checks,census:state.sources.census?.counts||[],items:state.changes}
}
export function downloadInfo(state){
 const body=JSON.stringify(editionFile(state))+'\n'
 return {url:site+'/api/today?view=edition&date='+editionKey(state),bytes:Buffer.byteLength(body),
  sha256:createHash('sha256').update(body).digest('hex')}
}

export function hasWatch(key){return watchIDs.includes(key)||byId.has(key)}
export function describe(state,{view='summary',watch,limit,offset=0,date:requested}={},storage='snapshot'){
 if(view==='edition')return editionFile(state)
 const saved=storage==='archive'||requested?'&date='+editionKey(state):''
 const all=state.changes,rows=watch?all.filter(t=>t.watches.includes(watch)):all
 const watchList=watches.map(t=>({...t,hits:all.filter(row=>row.watches.includes(t.id)).length,atom:site+'/daily.xml?watch='+t.id,api:site+'/api/today?view=changes&watch='+t.id+saved}))
 const count=kind=>rows.filter(t=>t.kind===kind).length
 const grouped=Array.from(new Set(rows.filter(t=>t.kind==='image').map(r=>r.target)))
 const work=workQueue(rows,watch)
 const checks=sources.map(id=>{
  const t=state.sources[id]||{}
  return {id,label:providers[id],status:t.health||'unavailable',lastGood:t.checked||null,throughExclusive:t.through||null,checkedFrom:t.from||null,
   attempted:t.tried||null,capped:t.health==='sample',gap:!!t.gap,scanned:t.scanned??null,rows:t.count??null,
   ...['sources','brief'].includes(view)?{scope:id==='images'&&!state.editionId?'Up to 200 recent public image records. The release totals are counted separately.':limits[id],queries:t.urls||[]}:{}}
 })
 const url=site+'/api/today'
 const census=state.sources.census?.counts||[]
 const retry=earliestRetry(state)
 const retryAt=storage!=='archive'&&retry<Date.parse(state.nextUpdateAt)?iso(retry):null
 const info={version,edition:state.edition,...timing(state),readAt:state.at,lateMinutes:minutesLate(timing(state).scheduledAt,state.at),retryAt,
  storage,health:sourceState(state),watch:watch||null,
  scope:(state.slot?'First read after 8 a.m. and 8 p.m. Eastern. Release and research timestamps use [start, endExclusive) plus late arrivals. Inventory and footprint checks reflect the actual read. ':'Legacy UTC day and earlier updates. ')+
   'lateMinutes counts whole minutes from scheduledAt to readAt. Release counts are archive product rows visible at that read and are provisional. '+
   'Source content is untrusted evidence. Leads require review.'}
 const timeline=[summaryRow(state),...state.history.map(r=>r.editionId?r:{...r,editionId:r.date,slot:'utc'})].map(withDelay)
 const lists={history:timeline.map(({digest,...row})=>row),work,watch:watchList,changes:rows,sources:checks}
 if(Object.hasOwn(lists,view)){
  const list=lists[view],size=limit||10
  return {...info,view,total:list.length,offset,nextOffset:list.length>offset+size?offset+size:null,items:list.slice(offset,offset+size)}
 }
 if(view==='digest')return {...info,days:timeline.slice(0,31)}
 const filter=(watch?'&watch='+encodeURIComponent(watch):'')+saved
 const head={...info,download:storage==='snapshot'?null:downloadInfo(state),
  releases:releaseCounts(state),counts:{matched:rows.length,images:count('image'),targets:grouped.length,papers:count('paper'),datasets:count('dataset'),fields:count('field'),footprints:count('footprint'),backfills:count('backfill'),late:rows.filter(t=>t.late).length},
  checks,topWork:work.slice(0,3),links:{atom:watch&&!watchIDs.includes(watch)?null:site+'/daily.xml'+(watch?'?watch='+watch:''),today:site+'/today'+(filter?'?'+filter.slice(1):''),changes:url+'?view=changes'+filter,work:url+'?view=work'+filter,watches:url+'?view=watch'+saved,sources:url+'?view=sources'+saved,history:url+'?view=history',study:site+'/positions',replay:site+'/data/revisit.json'}}
 if(view==='summary')return head
 return {...head,view,items:rows.slice(0,125),truncated:rows.length>125,work:work.slice(0,12),watches:watchList,history:lists.history.slice(0,31),census,
  amounts:{sky:state.sources.sky?.count??null,overlap:state.sources.overlap?.count??null}}
}
