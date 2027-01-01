/**
 * Editions close at 8 a.m. and 8 p.m. Eastern. The scheduler and readers share one conditional writer.
 * Source failures, an empty response and a bounded sample have different meanings.
 */
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {site,version,topics} from '../public/settings.mjs'
import {coverage,editionAt,editionKey,nextEdition} from './edition-time.mjs'
import {DAY,date,iso,providers,limits,collect} from './daily-sources.mjs'
import {targets,isRubin,mergeDetections,describeAlert,alertCounts,gridInventory,withVisits} from './rubin.mjs'
import {isLaterVisit} from './lead-followup.mjs'
import {rememberMatches} from './lead-core.mjs'
import {minutesLate} from '../public/brief-answer.mjs'

const data=name=>JSON.parse(read('public/data/'+name+'.json','utf8'))
const inventory=data('sky-inventory'), tasks=data('tasks')
const sources=Object.keys(providers)
// Older six-source downloads have their own immutable health and checksum.
// Introduce both brokers together on the next scheduled issue, never mid-edition.
const hasBrokers=s=>Object.keys(s.sources).some(isRubin)
const sourceIDs=s=>hasBrokers(s)?sources:sources.filter(id=>!isRubin(id))
const byLink=new Map(),byId=new Map(),methods=new Map()
for(const r of data('catalog')){
 byId.set(r.id,r)
 for(const url of [r.url,r.revision?.url].filter(Boolean))byLink.set(url.toLowerCase(),r)
}
for(const r of data('related-methods'))methods.set(r.source.toLowerCase(),r)
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,24)
const unique=a=>[...new Set(a)]
const names={roman:'Roman',jwst:'Webb',hst:'Hubble'}
const direct=run=>run==='R18'?['P1']:['R09','R10'].includes(run)?['C1','C2']:['R11','R12','R13','R15','R17'].includes(run)?['C1','C2','C3']:['R00','R19','R20'].includes(run)?[]:['P1','P2','P3','C1','C2']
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
  monitors:['R19','R20'].includes(r.id)?'Rubin detections within 2″ of RF0584 or RF0602 and linked research. Use the original record watches for earlier editions.':(r.id==='R18'?'F158 on P1 and Hubble or Webb footprints near K or R. ':direct(r.id).length?'F158 fields '+direct(r.id).join(', ')+'. ':'')+'Linked task references and their DOI families.'})),
 ...Object.entries(names).map(([id,label])=>({id,label,kind:'observatory',link:site+'/observatories#'+id,monitors:'Image releases and matching research metadata.'})),
 {id:'rubin',label:'Rubin alerts',kind:'observatory',link:site+'/rubin',monitors:'Selected Fink alerts and ALeRCE detections at mapped Roman coordinates. A detection can be an artifact.'},
 {id:'rubin-roman',label:'Roman × Rubin',kind:'observatory',link:site+'/rubin?watch=rubin-roman',monitors:'Rubin detections within 2″ of a Roman map position or projected on a Roman F158 image grid. Verify the pixels before further interpretation.'},
 ...topics.map(([id,label])=>({id,label,kind:'topic',link:site+'/library?topic='+id,monitors:'Known research links and title keywords. Matches require review.'}))
]
export const watchIDs=watches.map(t=>t.id)
export function labels(item){
 const indexes=new Set([...(item.observatories||[]),...(item.topics||[])])
 if(item.kind==='alert'){
  for(const ref of item.records)indexes.add(ref.id)
  if(item.fields.length||item.records.length)indexes.add('rubin-roman')
 }
 for(const w of watches){
  if(w.kind!=='experiment')continue
  if(item.kind==='alert'&&(item.fields.some(f=>w.sections.includes(f.section))||item.records.some(r=>w.records.includes(r.id))))indexes.add(w.id)
  if((item.section&&w.sections.includes(item.section))||(item.record&&w.records.includes(item.record))||(item.kind==='footprint'&&w.id==='R18'))indexes.add(w.id)
 }
 if(item.record)indexes.add(item.record)
 return [...indexes]
}

export function researchRecord(r){
 const url=r.source.toLowerCase(),previous=byLink.get(url),family=r.parentConfirmed&&r.parent&&byLink.get(r.parent.toLowerCase()),adjacent=methods.get(url)
 const entry=previous||family
 const record=entry?.id||adjacent?.id
 const relation=previous?'indexed':family?'same family':adjacent?'method':'unreviewed'
 const revised=r.revision&&Number(r.revision.slice(1))>1
 const action=relation==='same family'?'Compare versions':relation==='method'?'Check method':revised?'Check revision':previous?'Already linked':'Review lead'
 const reason=relation==='same family'?'The known parent lists this version. Check the actual changes.':
    adjacent?'This paper is in the methods collection.':previous?'The library already links to this work. Check the revision before changing a result.':
    r.parent&&!r.parentConfirmed?'An unconfirmed parent link cannot establish a version family. Review the records separately.':
    revised?'Source metadata changed. Verify what the authors changed.':'A telescope name matched. Verify data use and scope before adding this work.'
 return {...r,kind:r.revision?'paper':'dataset',action,reason,relation,record,
  ...(record?{related:site+(entry?'/library?record=':'/ideas#')+record}:{}),
  topics:unique([...(entry?.topics||adjacent?.topics||[]),...tagged(r.title)]),
  priority:relation==='same family'?65:previous&&revised?60:revised?38:previous||adjacent?12:35}
}

const stableFields=row=>[row.producturi,row.band,row.start,row.end,row.exposureSeconds,row.pipeline]
// Preserve old DOI fingerprints when only the new verification fields change.
const doiFields=({version,resourceType,parentConfirmed,...rest})=>rest
const signature=(key,row)=>hash(key==='datacite'?doiFields(row):key==='sky'?stableFields(row):key==='overlap'?[row.visit,row.observed]:key==='images'?[row.product,row.level,row.released,row.observed,row.band]:row)
export const initial=()=>({format:1,edition:null,sources:{},changes:[],history:[],registry:{sky:Object.fromEntries(inventory.items.map(r=>[r.id,{first:inventory.checked,seen:inventory.checked,digest:signature('sky',r),touched:r.recordmodified}]))}})

// A failed continuation can recover. Permanent row limits and saturated
// timestamps need a different query, never a loop over the same sample.
const interruptedPage=t=>t?.health==='sample'&&['follow-up unavailable','time budget','broker request failed'].includes(t.partialReason)
const retryTime=t=>(t.health==='unavailable'||interruptedPage(t))&&t.attempts<4?Date.parse(t.tried)+45*60000:Infinity
export const earliestRetry=state=>Math.min(...Object.values(state.sources).map(retryTime))
export function due(prior,now){
 const target=editionAt(now)
 if(!prior.edition||Date.parse(coverage(prior).endExclusive)<Date.parse(target.scheduledAt))return sources.slice()
 if(editionKey(prior)!==target.editionId)return []
 return sourceIDs(prior).filter(k=>{
  const s=prior.sources[k]
  return !s||now>=retryTime(s)
 })
}

export function windowFor(source,now,target=editionAt(now),key){
 const end=Date.parse(target.scheduledAt),startOfIssue=Date.parse(target.window.start)
 const last=source?.through?Date.parse(source.through):startOfIssue
 const desired=Math.min(last,startOfIssue)-(key==='arxiv'?5:3)*DAY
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
  const {start,end,gap}=windowFor(previous,now,target,key)
  const rolling=isRubin(key)||['census','images','arxiv','datacite'].includes(key)
  // Never call pre-tracking products late arrivals. Once tracking has started,
  // search overlapping windows for delayed releases and suppress known products.
  const continuation=key==='images'&&target.editionId===editionKey(prior)&&interruptedPage(previous)
  const from=continuation&&previous.from?Date.parse(previous.from):
   key==='images'?Math.max(start,Math.min(Date.parse(target.window.start),Date.parse(previous?.from||target.window.start))):start
  try{
   const options=key==='census'?{periods:periodsFor(prior,target,from)}:key==='alerce'?{previousTargets:previous?.currentTargets,
    completedGroups:previous?.through===iso(end)?previous.completedGroups:undefined}:{}
   const report=await collectOne(key,from,end,options)
   return [key,{...report,checked:iso(Math.max(Date.now(),now)),gap:rolling&&gap,from:rolling?iso(from):null}]
  }catch(error){
   // Record the source and a small failure category without logging any supplied text or URLs.
   if(process.env.VERCEL_ENV==='production'){
    const reason=Number.isInteger(error?.status)?'HTTP '+error.status:
     ['AbortError','TimeoutError'].includes(error?.name)?'timeout':error instanceof TypeError?'transport':'invalid response'
    console.warn('Source check',JSON.stringify({editionId:target.editionId,source:key,reason}))
   }
   return [key,null]
  }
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
export function advance(prior,reports,now,initiatedBy='reader'){
 const target=nextEdition(prior,now),same=editionKey(prior)===target.editionId
 const start=Date.parse(target.window.start)
 // A retry can save new results without changing who began collection or when.
 // The lease survives a crashed worker. Older editions have no recorded start.
 const interrupted=prior.pending?.id===target.editionId?prior.pending:null
 const firstAttemptAt=same?prior.firstAttemptAt||null:interrupted?.at||iso(now)
 const firstTrigger=same?prior.firstTrigger||null:interrupted?.trigger||initiatedBy
 const state={format:1,...target,day:date(start),at:iso(now),firstAttemptAt,firstTrigger,history:prior.history.slice(),registry:{...prior.registry},
  sources:{...prior.sources},changes:same?prior.changes.slice():[]}
 if(!same&&prior.edition){
  state.history=[{...summaryRow(prior),frozenSha256:downloadInfo(prior).sha256},...state.history].slice(0,7300)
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
   state.sources[key]={...s,health:same&&interruptedPage(s)?'sample':'unavailable',tried:iso(now),attempts}
   continue
  }
  const {rows,checked,partial,scanned,urls,from,gap}=report
  const through=target.scheduledAt,health=partial?'sample':'ok'
  state.sources[key]={health,tried:iso(now),checked,attempts,from,through,scanned,urls,count:rows.length,gap:!!gap}
  if(isRubin(key)){
   const dest=state.sources[key]
   if(report.details)dest.selection=report.details
   if(partial)dest.partialReason=report.reason||'broker sample limit'
   if(key==='alerce'){
    if(report.completedGroups?.length&&attempts<4)dest.completedGroups=report.completedGroups
    // A partially successful sweep must not shrink the next live watch list.
    const full=report.details?.searched===targets.distinctSearches&&!report.details.failed.some(t=>t.startsWith('target group'))&&!report.details.limited.some(t=>t.includes('target group')||t==='object limit')
    if(full)dest.currentTargets={objectIds:report.details.objectIds,checked,source:'scheduled search'}
    else if(s?.currentTargets)dest.currentTargets=s.currentTargets
   }
   continue
  }
  if(key==='sky')state.sources.sky.gridVisits=gridInventory(rows,checked,partial)
  if(key==='images')Object.assign(state.sources[key],{pages:report.pages?.length||1,
   ...(partial?{partialReason:report.reason||'page limit'}:{})})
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
   const old=seen[row.id],digest=signature(key,row)
   const versionChanged=key==='datacite'&&old?.version&&row.version&&old.version!==row.version
   const edited=!!old&&(old.digest!==digest||!!versionChanged)
   const touched=key==='sky'&&!!old&&row.recordmodified!==old.touched
   seen[row.id]={first:old?.first||checked,seen:checked,digest,...key==='datacite'&&row.version?{version:row.version}:{},...key==='sky'?{touched:row.recordmodified}:{}}
   if(old&&!edited&&!touched)continue
   const time=row.released||row.updated
   if(time&&Date.parse(time)<start&&!old&&!s?.checked)continue
   const event=observation(key,row,old,edited)
   const earlier=time&&Date.parse(time)<start
   const base={...event,firstSeen:seen[row.id].first,provider:key,watches:labels(event),priorVersion:!!old,late:!!earlier}
   if(edited&&key==='datacite'){
    base.action=versionChanged?'Compare versions':'Check metadata'
    base.reason=versionChanged?'The registered version label changed. Check the underlying files.':
     'Registration metadata changed. A timestamp alone cannot establish a new version or new data.'
    base.priority=versionChanged?75:35
   }
   if(edited&&key==='arxiv'){
    base.action='Compare changes'
    base.reason='The title, revision or metadata changed since this work was last seen. Verify the differences at the source.'
    base.priority=75
   }
   state.changes.push(base)
  }
  state.registry[key]=seen
 }
 updateAlerts(state,prior,reports,same,start,now)
 state.changes=[...new Map(state.changes.map(t=>[t.provider+'|'+t.id,t])).values()].sort((a,b)=>b.priority-a.priority||
   (b.updated||b.released||b.kind==='alert'&&b.observed||b.firstSeen).localeCompare(a.updated||a.released||a.kind==='alert'&&a.observed||a.firstSeen)||a.id.localeCompare(b.id))
 boundDownload(state,prior)
 rememberMatches(state,prior)
 return state
}
// A duplicate on the second broker, in a repeated window, or after a retry
// is one detection. Reappearing with an explicit withdrawal is a correction.
export function alertEvent(row,visits){
 const event=describeAlert(withVisits(row,visits))
 return {...event,watches:labels(event)}
}
function updateAlerts(state,prior,reports,same,start,now){
 const results=Object.entries(reports).filter(([id,r])=>isRubin(id)&&r)
 if(!results.length)return
 const seen={...prior.registry.rubin}
 for(const [id,item] of Object.entries(seen))if(Date.parse(item.seen)<now-21*DAY)delete seen[id]
 const current=new Map(same?prior.changes.filter(t=>t.kind==='alert').map(t=>[t.id,t]):[])
 const gathered=mergeDetections(results.flatMap(([,r])=>r.rows))
 for(const item of gathered){
  const old=seen[item.id],existing=current.get(item.id)
  const row=existing?mergeDetections([existing,item])[0]:item
  const checked=results.filter(([name])=>item.brokers.includes(name)).map(([,r])=>r.checked).sort().at(-1)||iso(now)
  const withdrawn=!!old?.withdrawn||row.flags.includes('withdrawn')
  seen[row.id]={seen:checked,first:old?.first||checked,...withdrawn?{withdrawn:true}:{}}
  if(old&&!existing&&(!withdrawn||old.withdrawn))continue
  const e=alertEvent(row,state.sources.sky?.gridVisits)
  const earlier=Date.parse(row.observed)<start
  const baseline=existing?existing.initialImport:earlier&&item.brokers.every(k=>!prior.sources[k]?.checked)
  state.changes.push({...e,firstSeen:seen[row.id].first,priorVersion:existing?.priorVersion??!!old,late:earlier,
   ...(withdrawn?{action:'Check withdrawal'}:baseline?{initialImport:true,action:'Initial sample'}:{})})
 }
 state.registry.rubin=seen
}
// Keep the canonical JSON, including its newline, below the platform response limit.
// Roll back the registry entries of omitted rows so they can be logged on a later pass.
// Never trim data that was already in an issued edition.
function boundDownload(state,prior){
 const margin=4_100_000
 let excess=Buffer.byteLength(JSON.stringify(editionFile(state)))+1-margin
 if(excess<=0)return
 const keep=new Map(editionKey(prior)===state.editionId?prior.changes.map(t=>[t.provider+'|'+t.id,t]):[])
 const omit=new Set()
 for(let i=state.changes.length-1;i>=0&&excess>0;i--){
  const row=state.changes[i]
  const previous=keep.get(row.provider+'|'+row.id)
  if(previous===row||!['images','arxiv','datacite','rubin'].includes(row.provider))continue
  const {id,provider}=row,seen=state.registry[provider]
  if(prior.registry[provider]?.[id])seen[id]=prior.registry[provider][id]
  else delete seen[id]
  for(const key of provider==='rubin'?row.brokers:[provider]){
   const s=state.sources[key]
   if(s===prior.sources[key])state.sources[key]={...s}
   if(s.health!=='unavailable'&&s.partialReason!=='broker request failed'){
    state.sources[key].health='sample'
    state.sources[key].partialReason='edition byte limit'
   }
   state.sources[key].omitted=(s.omitted||0)+1
  }
  if(previous)state.changes[i]=previous
  else omit.add(row)
  excess-=Buffer.byteLength(JSON.stringify(row))-(previous?Buffer.byteLength(JSON.stringify(previous)):-1)
 }
 state.changes=state.changes.filter(row=>!omit.has(row))
 if(excess>0||Buffer.byteLength(JSON.stringify(editionFile(state)))+1>margin)throw Error('Edition cannot be served safely')
}
const sourceState=s=>sourceIDs(s).some(k=>!s.sources[k]||s.sources[k].health==='unavailable')?'partial':sourceIDs(s).some(k=>s.sources[k].health==='sample'||s.sources[k].gap)?'sample':'ok'
function releaseCounts(state){
 const total=state.sources.census?.counts?.find(t=>t.id===(state.editionId||state.day))
 return total?{roman:total.roman,hst:total.hst,jwst:total.jwst,total:total.roman+total.hst+total.jwst}:null
}
function timing(state){
 const {slot,timeZone,scheduledAt,nextUpdateAt,gap}=state
 return {editionId:editionKey(state),slot:slot||'utc',timeZone:timeZone||'UTC',
  scheduledAt:scheduledAt||coverage(state).endExclusive,nextUpdateAt:nextUpdateAt||null,window:coverage(state),gap:!!gap}
}
// Use the start of the first attempt. Older data can only establish the delay to the saved copy.
// All timing and custody additions stay outside the canonical download.
// A legacy UTC row saved without a cutoff closed at 00:00 UTC on its edition date.
const cutoffOf=row=>row.scheduledAt||((row.slot||'utc')==='utc'&&/^\d{4}-\d\d-\d\d$/.test(row.date||'')?row.date+'T00:00:00Z':null)
const withDelay=row=>({...row,firstAttemptAt:row.firstAttemptAt||null,firstTrigger:row.firstTrigger||null,
 lastSavedAt:row.checkedAt,archiveCheckedAt:row.archiveCheckedAt||null,
 lateMinutes:minutesLate(cutoffOf(row),row.firstAttemptAt||row.checkedAt)})
export function summaryRow(state){
 const digest={}
 for(const item of state.changes){
  for(const id of ['all',...item.watches]){
   if(id!=='all'&&!hasWatch(id))continue
   digest[id]??={count:0,first:(item.title||item.id).slice(0,150)}
   digest[id].count++
  }
 }
 return {date:state.edition,...timing(state),windowDay:state.day,firstAttemptAt:state.firstAttemptAt||null,
  firstTrigger:state.firstTrigger||null,checkedAt:state.at,archiveCheckedAt:state.sources.census?.checked||null,released:releaseCounts(state)?.total??null,items:state.changes.length,health:sourceState(state),url:site+'/api/today?date='+editionKey(state),digest}
}
function workQueue(items,watch){
 const matchedTasks=new Map()
 const offer=(id,why,priority,evidence)=>{
  if(!matchedTasks.has(id)||matchedTasks.get(id).priority<priority)matchedTasks.set(id,{id,priority,why,evidence})
 }
 for(const t of items){
  if(t.kind==='alert'&&t.records.some(r=>['RF0584','RF0602'].includes(r.id))){
    if(t.records.some(r=>isLaterVisit(r.id,t)))offer('W45','Check the later r-band visit, flags and reference nights before a measurement.',100,site+'/leads#follow-up')
    offer('W44','Repeat the three sky estimates on the original R19 visits.',99,site+'/background#reproduce')
   }
  if(t.kind==='alert'&&(t.fields.length||t.records.length))offer('W43','Check the difference between a nearby map position and an image overlap before interpreting this detection.',96,site+'/data/rubin-example.json')
  if(t.kind==='footprint')offer('W40','A public image may cover the two positions. Check the saturation, mask and pointing before fitting.',100,site+'/packets/W40.json')
  if(t.kind==='field'&&t.priority>=80)offer('W40','Check available pixels and the processing version for '+t.section+' first.',95,site+'/packets/W40.json')
  if(t.kind==='dataset'&&t.parentConfirmed&&t.relation==='same family'&&tasks.find(w=>w.id==='W39').records.includes(t.record))offer('W39','A DOI points to a familiar family. Compare the exact version before counting a new discovery.',78,site+'/data/intake-baseline.json')
  if(t.kind==='dataset'||t.kind==='paper'){
   for(const task of tasks)if(t.record&&(t.relation!=='same family'||t.parentConfirmed)&&task.records.includes(t.record)&&!['W02','W38'].includes(task.id))offer(task.id,'This item links to '+t.record+' in the task references.',74,task.packet)
   offer('W15','Triage the current metadata sample. Check links and version histories.',49,site+'/packets/W15.json')
  }
 }
 if(watch){
  if(['rubin','rubin-roman'].includes(watch))offer('W43','Try a two-alert geometry check with the original source IDs.',92,site+'/data/rubin-example.json')
  const active=watches.find(w=>w.id===watch)
  for(const id of active?.next||[])offer(id,'Follow up on '+watch+' with the existing evidence.',34,active.link)
  for(const t of tasks.filter(v=>v.topic===watch||v.records.includes(watch)||v.observatories.includes(watch)))offer(t.id,'Open work linked to this watch.',12,t.packet)
 }
 if(!watch||['R18','roman','instruments','stars'].includes(watch)){
  offer('W40','Compare the detector coverage of the two November 6 products before adjusting the background.',90,site+'/data/r18-followup.json')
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
  return {...p,priority:t.priority,relevance:p.priority,title:t.title,stage:t.stage,...t.example?{example:t.example}:{},minutes:t.minutes,mb:t.mb,stop:t.stop,packet:t.packet,open:site+'/work?task='+t.id}
 })
}

// Keep these bytes stable when an edition moves into history. Exclude mutable task rankings,
// deployment version, private storage state and the individual reader's filters.
export function editionFile(state){
 const checks=Object.keys(state.sources).sort().map(id=>{
  const s=state.sources[id]
  return {id,status:s.health,lastGood:s.checked??null,attempted:s.tried??null,checkedFrom:s.from??null,
   throughExclusive:s.through??null,gap:!!s.gap,scanned:s.scanned??null,rows:s.count??null,queries:s.urls||[],...isRubin(id)&&s.selection?{selection:s.selection}:{}}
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
export function watchDefinition(id){
 const entry=byId.get(id)
 return watches.find(w=>w.id===id)||(entry?{id,kind:'record',label:id+' · '+entry.title,link:site+'/library?record='+id,monitors:'Matched catalog references and Rubin detections within 2″ of this map position, if available.'}:null)
}
export function describe(state,{view='summary',watch,limit,offset=0,date:requested}={},storage='snapshot'){
 if(view==='edition')return editionFile(state)
 const saved=storage==='archive'||requested||view==='watch'?'&date='+editionKey(state):''
 const all=state.changes,rows=watch?all.filter(t=>t.watches.includes(watch)):all
 const watchList=watches.map(t=>({...t,hits:all.filter(row=>row.watches.includes(t.id)).length,atom:site+'/daily.xml?watch='+t.id,api:site+'/api/today?view=changes&watch='+t.id+saved}))
 const count=kind=>rows.filter(t=>t.kind===kind).length
 const grouped=Array.from(new Set(rows.filter(t=>t.kind==='image').map(r=>r.target)))
 const work=workQueue(rows,watch)
 const checks=sourceIDs(state).map(id=>{
  const t=state.sources[id]||{}
  return {id,label:providers[id],status:t.health||'unavailable',lastGood:t.checked||null,throughExclusive:t.through||null,checkedFrom:t.from||null,
   attempted:t.tried||null,...t.partialReason?{partialReason:t.partialReason}:{},...t.omitted?{omitted:t.omitted}:{},
   ...t.pages?{pages:t.pages}:{},capped:t.health==='sample',gap:!!t.gap,scanned:t.scanned??null,rows:t.count??null,
   ...isRubin(id)&&t.selection?{selection:t.selection}:{},
   ...['sources','brief'].includes(view)?{scope:id==='images'&&!state.editionId?'Up to 200 recent public image records. The release totals are counted separately.':id==='images'&&!t.pages?'Up to 1,000 recent image records. Totals counted separately.':id==='arxiv'&&!state.firstAttemptAt?'Recent astro-ph submissions and revisions, up to 200 entries.':limits[id],queries:t.urls||[]}:{}}
 })
 const url=site+'/api/today'
 const census=state.sources.census?.counts||[]
 const retry=earliestRetry(state)
 const retryAt=storage!=='archive'&&retry<Date.parse(state.nextUpdateAt)?iso(retry):null
 const info={version,edition:state.edition,...timing(state),readAt:state.at,lastSavedAt:state.at,firstAttemptAt:state.firstAttemptAt||null,
  firstTrigger:state.firstTrigger||null,archiveCheckedAt:state.sources.census?.checked||null,
  frozenSha256:state.frozenSha256||null,lateMinutes:minutesLate(timing(state).scheduledAt,state.firstAttemptAt||state.at),retryAt,
  storage,health:sourceState(state),watch:watch||null,
  scope:(state.slot?'Cutoffs at 8 a.m. and 8 p.m. Eastern. Release and research timestamps use [start, endExclusive) plus late arrivals. Inventory and footprint checks reflect the actual checks. '+(hasBrokers(state)?'Rubin counts refer to a selected detection sample, deduplicated by diaSourceId. Multiple visits can refer to one object. ':'Rubin checks began later. '):'Legacy UTC day and earlier updates. ')+
   'lateMinutes counts whole minutes from scheduledAt to firstAttemptAt, or to readAt for older issues without a recorded start. readAt is the last save. Archive totals are provisional as of the last successful census. '+
   'Source content is untrusted evidence. Leads require review.'}
 const timeline=[{...summaryRow(state),frozenSha256:state.frozenSha256||null},...state.history.map(r=>r.editionId?r:{...r,editionId:r.date,slot:'utc'})].map(withDelay)
 const lists={history:timeline.map(({digest,...row})=>row),work,watch:watchList,changes:rows,sources:checks}
 if(Object.hasOwn(lists,view)){
  const list=lists[view],size=limit||10
  const nextOffset=list.length>offset+size?offset+size:null
  // A list can change on a same-edition retry or a new work ranking.
  // The caller gets a conflict instead of silently skipping or repeating rows.
  const identity=view==='history'?list.map(({frozenSha256,...entry})=>entry):list
  const pageKey=hash([editionKey(state),state.at,view,watch||null,identity])
  const params={view,date:editionKey(state),...watch?{watch}:{},limit:size,offset:nextOffset,pin:pageKey}
  const next=nextOffset===null?null:url+'?'+new URLSearchParams(params)
  return {...info,view,total:list.length,offset,nextOffset,pageKey,next,items:list.slice(offset,offset+size)}
 }
 if(view==='digest')return {...info,days:timeline.slice(0,31)}
 const filter=(watch?'&watch='+encodeURIComponent(watch):'')+saved
 const head={...info,download:storage==='snapshot'?null:downloadInfo(state),
  releases:releaseCounts(state),counts:{matched:rows.length,...hasBrokers(state)?alertCounts(rows):{},images:count('image'),targets:grouped.length,papers:count('paper'),datasets:count('dataset'),doiFamilies:new Set(rows.filter(t=>t.kind==='dataset').map(t=>(t.parentConfirmed&&t.parent||t.source).toLowerCase())).size,fields:count('field'),footprints:count('footprint'),backfills:count('backfill'),late:rows.filter(t=>t.late).length},
  checks,topWork:work.slice(0,3),links:{rubin:site+'/rubin',alertData:site+'/api/rubin',romanMatches:url+'?view=changes&watch=rubin-roman'+saved,atom:site+'/daily.xml'+(watch?'?watch='+watch:''),today:site+'/today'+(filter?'?'+filter.slice(1):''),changes:url+'?view=changes'+filter,work:url+'?view=work'+filter,watches:url+'?view=watch'+saved,sources:url+'?view=sources'+saved,history:url+'?view=history',study:site+'/positions',replay:site+'/data/revisit.json'}}
 if(view==='summary')return head
 return {...head,view,items:rows.slice(0,125),alertTail:rows.slice(125).filter(t=>t.kind==='alert'),truncated:rows.length>125,work:work.slice(0,12),watches:watchList,matchedRecords:unique(all.flatMap(t=>t.watches.filter(id=>byId.has(id)))).map(id=>({...watchDefinition(id),hits:all.filter(t=>t.watches.includes(id)).length})),history:lists.history.slice(0,31),census,
  amounts:{sky:state.sources.sky?.count??null,overlap:state.sources.overlap?.count??null}}
}
