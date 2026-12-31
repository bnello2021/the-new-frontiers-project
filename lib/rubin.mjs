/** Two bounded views of public LSST alert detections. Query parameters are built
 * solely from checked-in directions, validated public object IDs and server time.
 * The brokers report overlapping evidence. Keep one row per exact diaSourceId. */
import {createHash} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import {validPoint,crossmatch} from './rubin-geometry.mjs'
import {site} from '../public/settings.mjs'

export const targets=JSON.parse(read('public/data/rubin-targets.json','utf8'))
export const baseline=JSON.parse(read('public/data/rubin-baseline.json','utf8'))
const byID=new Map(targets.positions.map(r=>[r.id,r]))
export const rubinProviders={fink:'Rubin · Fink',alerce:'Rubin · ALeRCE'}
export const rubinLimits={
 fink:'Selected LSST alerts. Up to 25 per Fink filter and 60 per Roman COSMOS search. Cones return representative detections per object. A field overlap requires checking the image pixels.',
 alerce:'ALeRCE checks '+targets.distinctSearches+' distinct visible Roman map positions. Search object centers within 3″, then retain up to 200 recent detections within 2″ of a position. Excludes forced photometry. A match can be a coincidence or an artifact.'
}
export const isRubin=k=>Object.hasOwn(rubinProviders,k)
const unique=a=>[...new Set(a)]
const day=86400000
// IERS Bulletin C 72. UTC = TAI - 37 s since 2017-01-01. Update on a new leap second.
export const taiMinusUTC=37
export const taiMJD=utc=>40587+(utc+1000*taiMinusUTC)/day
export const utcMillis=mjd=>Math.round((mjd-40587)*day)-1000*taiMinusUTC
const iso=t=>new Date(t).toISOString()
const numericID=v=>/^[1-9]\d{0,18}$/.test(v)&&BigInt(v)<=9223372036854775807n
const valid=yes=>{if(!yes)throw Error('Invalid Rubin response')}
const asID=x=>{valid((typeof x==='string'||Number.isSafeInteger(x))&&numericID(x));return String(x)}
// Node 24 supplies the exact numeric lexeme. Never round a Rubin identifier through a JS Number.
const json=raw=>JSON.parse(raw,(_,v,c)=>Number.isInteger(v)&&!Number.isSafeInteger(v)?c.source:v)
const newest=(a,b)=>b.mjdTai-a.mjdTai||b.diaSourceId.localeCompare(a.diaSourceId)
const al='https://api-lsst.alerce.online'
const fi='https://api.lsst.fink-portal.org/api/v1'
const query=(address,params)=>address+'?'+new URLSearchParams(params)
const tap=sql=>query('https://tap.alerce.online/tap/sync',{REQUEST:'doQuery',LANG:'ADQL',FORMAT:'csv',QUERY:sql})
export const finkTags=['in_tns','extragalactic_new_candidate','early_snia_candidate','mdwarf_flare']
const common=['diaSourceId','diaObjectId','ra','dec','midpointMjdTai','band','visit','psfFlux','psfFluxErr','reliability','isNegative','isDipole','pixelFlags_edge','pixelFlags_streakCenter','psfFlux_flag','pixelFlags_injected','pixelFlags_injected_template','timeWithdrawnMjdTai','ssObjectId']
const columns=common.map(x=>'r:'+x).join(',')
const labelKeys={isNegative:'negative flux',isDipole:'dipole',pixelFlags_edge:'edge',pixelFlags_streakCenter:'streak',psfFlux_flag:'PSF fit flag',pixelFlags_injected:'injected',pixelFlags_injected_template:'injected template'}
const knownBands=['','g','r','i','z','y','u']
const sane=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const optional=v=>v==null?null:(valid(Number.isFinite(v)),v)
function detection(raw,broker,tag){
 const {ra,dec,midpointMjdTai:mjdTai,band}=raw
 valid(validPoint(ra,dec)&&sane(mjdTai,60000,90000)&&knownBands.includes(band)&&!!band)
 const diaSourceId=asID(raw.diaSourceId)
 const objectId=raw.diaObjectId==null||String(raw.diaObjectId)==='0'?null:asID(raw.diaObjectId)
 const flags=[]
 for(const [key,label] of Object.entries(labelKeys)){
  valid(raw[key]==null||typeof raw[key]==='boolean'||raw[key]===0||raw[key]===1)
  if(raw[key])flags.push(label)
 }
 valid(raw.psfFluxErr==null||raw.psfFluxErr>=0)
 const reliability=optional(raw.reliability)
 if(reliability!=null&&!sane(reliability,0,1))flags.push('unrated')
 if(raw.psfFlux<0&&!flags.includes('negative flux'))flags.push('negative flux')
 if(raw.ssObjectId&&String(raw.ssObjectId)!=='0')flags.push('moving object')
 if(raw.timeWithdrawnMjdTai!=null){valid(sane(raw.timeWithdrawnMjdTai,60000,90000));flags.push('withdrawn')}
 return {id:'rubin:'+diaSourceId,diaSourceId,objectId,ra,dec,band,mjdTai,observed:iso(utcMillis(mjdTai)),
  visit:raw.visit==null?null:asID(raw.visit),psfFluxNjy:optional(raw.psfFlux),psfFluxErrNjy:optional(raw.psfFluxErr),
  reliability,flags,brokers:[broker],tags:tag?[tag]:[],...crossmatch({ra,dec},targets)}
}
export function parseFink(raw){
 const list=json(raw)
 valid(Array.isArray(list))
 return list.map(record=>{
  valid(record&&typeof record==='object'&&common.every(k=>Object.hasOwn(record,'r:'+k)||['reliability','diaObjectId','pixelFlags_injected_template','pixelFlags_injected','pixelFlags_streakCenter','timeWithdrawnMjdTai','ssObjectId'].includes(k)))
  return detection(Object.fromEntries(common.map(k=>[k,record['r:'+k]])),'fink')
 })
}
function combine(a,b){
 const out={...(b.brokers.includes('alerce')?b:a)}
 out.brokers=unique([...a.brokers,...b.brokers]).sort()
 out.tags=unique([...a.tags,...b.tags]).sort()
 out.flags=unique([...a.flags,...b.flags]).sort()
 if(!out.flags.includes('broker disagreement')&&(a.objectId!==b.objectId||a.band!==b.band||Math.abs(a.mjdTai-b.mjdTai)>1e-7||Math.abs(a.ra-b.ra)>1e-6||Math.abs(a.dec-b.dec)>1e-6))out.flags.push('broker disagreement')
 return out
}
export function mergeDetections(rows){
 const map=new Map()
 for(const row of rows){
  const seen=map.get(row.diaSourceId)
  map.set(row.diaSourceId,seen?combine(seen,row):row)
 }
 return [...map.values()].sort(newest)
}
function inInterval(row,start,end){
 return row.mjdTai>=taiMJD(start)&&row.mjdTai<taiMJD(end)
}
// Keep upstream pressure low. One failed lookup must not masquerade as an empty list.
async function series(items,request,workers=2){
 const output=new Array(items.length)
 let index=0
 async function worker(){
  while(index<items.length){
   const i=index++
   try{output[i]=await request(items[i])}
   catch{output[i]=null}
  }
 }
 await Promise.all(Array.from({length:Math.min(workers,items.length)},worker))
 return output
}
export function finkQueries(start,end){
 const stamp=t=>iso(t).slice(0,19).replace('T',' ')
 const interval={startdate:stamp(start-60000),stopdate:stamp(end),'output-format':'json'}
 return [...finkTags.map(tag=>({tag,limit:25,url:query(fi+'/tags',{tag,n:26,...interval,columns})})),
  ...targets.grids.filter(t=>t.visible).map(grid=>({grid:grid.id,limit:60,
   url:query(fi+'/conesearch',{...grid.center,radius:targets.coneArcsec,n:61,...interval,kind:'across',columns:columns+',f:firstDiaSourceMjdTaiFink'})}))]
}
export async function collectFink(start,end,get){
 const jobs=finkQueries(start,end),urls=jobs.map(x=>x.url)
 const replies=await series(jobs,async q=>parseFink(await get(q.url)))
 if(!replies.some(Boolean))throw Error('Fink unavailable')
 const rows=[],filters=[],limited=[],failed=[]
 let scanned=0
 for(const [i,reply] of replies.entries()){
  const job=jobs[i],key=job.tag||job.grid
  if(!reply){failed.push(key);continue}
  scanned+=reply.length
  const visible=reply.filter(x=>inInterval(x,start,end)).sort(newest)
  const keep=visible.slice(0,job.limit)
  if(reply.length>job.limit)limited.push(key)
  filters.push({id:key,returned:reply.length,retained:keep.filter(x=>job.tag||x.fields.length||x.records.length).length})
  for(const t of keep){
   if(job.tag)t.tags=[job.tag]
   else if(!t.fields.length&&!t.records.length)continue
   rows.push(t)
  }
 }
 const clipped=limited.some(k=>!finkTags.includes(k))
 return {rows:mergeDetections(rows),scanned,urls,partial:!!failed.length||clipped,
  reason:failed.length?'broker request failed':clipped?'field limit':null,
  details:{selection:'Latest matching alerts per tag and recent COSMOS cone results',filters,limited,failed}}
}

// ALeRCE TAP returns numeric and boolean columns only. Reject extra columns,
// HTML errors, broken rows and foreign surveys rather than guessing the schema.
const objectColumns='oid,sid,meanra,meandec,firstmjd,lastmjd,n_det'
const joins='d.oid,d.measurement_id,d.ra,d.dec,d.mjd,d.band,b.visit,b.psfflux,b.psffluxerr,b.reliability,b.isnegative,b.isdipole,b.pixelflags_edge,b.pixelflags_streakcenter,b.psfflux_flag,b.pixelflags_injected,b.pixelflags_injected_template,b.timewithdrawnmjdtai,b.ssobjectid'
function numericCSV(raw,columns){
 const [line,...body]=raw.trim().split(/\r?\n/)
 const keys=columns.split(',').map(k=>k.split('.').at(-1))
 valid(line.toLowerCase()===keys.join(','))
 return body.map(row=>{
  const vals=row.split(',')
  valid(vals.length===keys.length)
  return Object.fromEntries(keys.map((key,i)=>[key,vals[i]]))
 })
}
function number(v,nullable=false){
 if(nullable&&v==='')return null
 valid(typeof v==='string'&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(+v))
 return +v
}
function flag(v){
 if(!v)return null
 valid(/^(true|false|1|0)$/i.test(v))
 return /^(true|1)$/i.test(v)
}
export function parseObjects(raw){
 return numericCSV(raw,objectColumns).map(x=>{
  valid(x.sid==='1'&&validPoint(number(x.meanra),number(x.meandec))&&sane(number(x.lastmjd),58000,90000))
  const n=number(x.n_det)
  valid(Number.isSafeInteger(n)&&n>=0)
  return {id:asID(x.oid),last:number(x.lastmjd),n}
 })
}
export function parseAlerce(raw,ids){
 return numericCSV(raw,joins).map(x=>{
  valid(ids.includes(x.oid))
  const fields=Object.fromEntries(Object.keys(labelKeys).map(k=>[k,flag(x[k.toLowerCase()])]))
  return detection({diaSourceId:x.measurement_id,diaObjectId:x.oid,ra:number(x.ra),dec:number(x.dec),
   midpointMjdTai:number(x.mjd),band:knownBands[number(x.band)],visit:x.visit,psfFlux:number(x.psfflux,true),
   psfFluxErr:number(x.psffluxerr,true),reliability:number(x.reliability,true),...fields,
   timeWithdrawnMjdTai:number(x.timewithdrawnmjdtai,true),ssObjectId:x.ssobjectid},'alerce')
 })
}
export function objectQueries(){
 const positions=[...new Map(targets.positions.filter(t=>t.visible).map(t=>[t.ra+','+t.dec,t])).values()]
 const cone=t=>"1=CONTAINS(POINT('ICRS',meanra,meandec),CIRCLE('ICRS',"+t.ra+','+t.dec+','+(Math.ceil(targets.objectSearchArcsec/3600*1e14)/1e14)+'))'
 const parts=[]
 for(let i=0;i<positions.length;i+=42){
  const group=positions.slice(i,i+42)
  const sql='SELECT TOP 251 '+objectColumns+' FROM alerce_tap.object WHERE sid=1 AND ('+group.map(cone).join(' OR ')+')'
  parts.push({url:tap(sql),size:group.length})
 }
 return parts
}
export function detectionQuery(ids,start,end){
 valid(ids.length>0&&ids.length<=100)
 return tap('SELECT TOP 201 '+joins+' FROM alerce_tap.detection AS d JOIN alerce_tap.lsst_detection AS b ON d.measurement_id=b.measurement_id AND d.sid=b.sid AND d.oid=b.oid WHERE d.sid=1 AND d.oid IN ('+
  ids.map(asID).join(',')+') AND d.mjd>='+taiMJD(start)+' AND d.mjd<'+taiMJD(end)+' ORDER BY d.mjd DESC,d.measurement_id DESC')
}
const detectionURL=ids=>al+'/lightcurve_api/detections?survey_id=lsst&'+ids.map(id=>'oid='+asID(id)).join('&')
export function parseDirect(raw,ids,start,end){
 const records=json(raw),seen=new Set(),result=[]
 valid(Array.isArray(records))
 for(const row of records){
  const oid=asID(row.oid)
  valid(row.survey_id==='lsst'&&ids.includes(oid)&&sane(row.mjd,60000,90000))
  seen.add(oid)
  if(row.mjd<taiMJD(start)||row.mjd>=taiMJD(end))continue
  const band=row.band_map?.[row.band]||knownBands[row.band]
  valid(!row.diaObjectId||asID(row.diaObjectId)===oid)
  result.push(detection({...row,band,diaSourceId:row.measurement_id,diaObjectId:oid,midpointMjdTai:row.mjd},'alerce'))
 }
 // The API can silently omit absent IDs in multi-object responses.
 valid(ids.every(id=>seen.has(id)))
 return result
}
const classifyURL=ids=>al+'/object_api/list_objects?survey_id=lsst&page_size=200&page=1&'+ids.map(id=>'oid='+asID(id)).join('&')
export function parseClasses(raw,ids){
 const {items,has_next}=json(raw)
 valid(Array.isArray(items)&&!has_next)
 const labels=new Map(),activity=new Map()
 for(const t of items){
  const oid=asID(t.oid)
  valid(t.sid===1&&ids.includes(oid))
  if(sane(t.lastmjd,58000,90000)&&Number.isSafeInteger(t.n_det)&&t.n_det>0)activity.set(oid,{id:oid,last:t.lastmjd,n:t.n_det})
  if(t.ranking!==1||!t.class_name||!t.classifier_name)continue
  const safe=s=>typeof s==='string'&&/^[A-Za-z0-9_. +:-]{1,80}$/.test(s)
  if(!safe(t.class_name)||!safe(t.classifier_name))continue
  const r={label:t.class_name,name:t.classifier_name}
  if(sane(t.probability,0,1))r.score=t.probability
  if(safe(String(t.classifier_version??'')))r.version=String(t.classifier_version)
  const a=labels.get(oid)||[]
  a.push(r)
  labels.set(oid,a)
 }
 for(const a of labels.values())a.sort((x,y)=>x.name.localeCompare(y.name)||x.label.localeCompare(y.label))
 return {labels,activity}
}
export async function collectAlerce(start,end,get,saved,progress={}){
 const urls=[],failed=[],limited=[]
 let ids=[],searched=0
 const activity=new Map()
 // Live reads reuse only the object IDs from the most recent complete sweep.
 // The two daily editions perform a new search regardless of site traffic.
 if(saved){
  valid(Array.isArray(saved.objectIds)&&saved.objectIds.length<=100)
  ids=saved.objectIds.map(asID)
 }else{
  const jobs=objectQueries()
  urls.push(...jobs.map(j=>j.url))
  // The five twice-daily direction searches run in two waves. Other reads
  // (including the live endpoint) keep the smaller two-request cap.
  const replies=await series(jobs,async job=>{
   const id=createHash('sha256').update(job.url).digest('hex')
   const prior=progress.saved?.find(g=>g.id===id)
   const rows=prior?.rows||parseObjects(await get(job.url))
   if(rows.length<=250)progress.record?.(job.url,{id,rows,checked:prior?.checked||iso(Date.now())},!!prior)
   return rows
  },3)
  if(!replies.some(Boolean))throw Error('ALeRCE target search failed')
  for(const [i,list] of replies.entries()){
   if(!list){failed.push('target group '+(i+1));continue}
   if(list.length>250)limited.push('target group '+(i+1))
   searched+=jobs[i].size
   for(const obj of list){ids.push(obj.id);activity.set(obj.id,obj)}
  }
 }
 ids=unique(ids).sort()
 if(ids.length>100){limited.push('object limit');ids=ids.slice(0,100)}
 let rows=[],scanned=0,unlabeled=0
 if(ids.length){
  const classURL=classifyURL(ids)
  urls.push(classURL)
  const classes=await get(classURL).then(t=>parseClasses(t,ids)).catch(()=>null)
  for(const [id,v] of classes?.activity||[])if(!activity.has(id)||v.last>activity.get(id).last)activity.set(id,v)
  const recent=ids.filter(id=>!activity.has(id)||utcMillis(activity.get(id).last)>=start)
  // Use the small detections-only API when the complete series fits. Long or
  // unknown histories use a time-filtered TAP join without fetching images.
  const detections=[]
  const groups=[],long=[]
  for(const id of recent){
   const n=activity.get(id)?.n
   if(!n||n>540){long.push(id);continue}
   if(!groups.length||groups.at(-1).n+n>540)groups.push({n:0,ids:[]})
   groups.at(-1).ids.push(id);groups.at(-1).n+=n
  }
  for(const g of groups.splice(2))long.push(...g.ids)
  const results=await series(groups,async group=>{
   const url=detectionURL(group.ids)
   urls.push(url)
   return parseDirect(await get(url),group.ids,start,end)
  })
  for(const [i,part] of results.entries()){
   if(part)detections.push(...part)
   else long.push(...groups[i].ids)
  }
  if(long.length){
   const url=detectionQuery(long,start,end)
   urls.push(url)
   try{detections.push(...parseAlerce(await get(url),long))}
   catch{
    if(!detections.length)throw Error('ALeRCE data unavailable')
    failed.push('detection history')
   }
  }
  detections.sort(newest)
  scanned=detections.length
  if(scanned>200)limited.push('detection limit')
  if(!classes)failed.push('classifications')
  for(const row of detections.slice(0,200)){
   if(!inInterval(row,start,end)||!row.records.length)continue
   const models=classes?.labels.get(row.objectId)||[]
   if(!models.length){unlabeled++;row.flags.push('classification unavailable')}
   if(models.some(m=>/^bogus$/i.test(m.label)))row.flags.push('possible artifact')
   if(models.some(m=>/^asteroid$/i.test(m.label)))row.flags.push('possible moving object')
   rows.push({...row,models})
  }
 }
 const details={selection:saved?'Saved object list with fresh detections':'New catalog search with fresh detections',
  searched,objectIds:ids,unlabeled,failed,limited,...saved?{targetListAt:saved.checked,targetSource:saved.source}:{}}
 return {rows:mergeDetections(rows),scanned,urls,partial:!!(failed.length||limited.length),
  reason:failed.length?'broker request failed':limited.length?'target sample limit':null,details}
}

// Start fresh measurements for the last complete object list while TAP searches
// for new objects. Reuse identical requests within this edition. This keeps known
// targets covered when a search group misses the deadline, without a second poll.
export async function sweepAlerce(start,end,get,previous=baseline,saved=[]){
 // A checkpoint belongs to one cutoff and one exact query. A later issue
 // always starts again with all directions. Never carry cached measurements.
 const jobs=objectQueries()
 const completed=new Map()
 const progress={saved:saved.filter(c=>c.end===end),record(url,data,reused){
  completed.set(url,{data:{...data,end},reused})
 }}
 const cache=new Map(),urls=[]
 const request=url=>{
  if(!cache.has(url)){
   urls.push(url)
   const fresh=Promise.resolve().then(()=>get(url))
   cache.set(url,fresh)
  }
  return cache.get(url)
 }
 const [survey,known]=await Promise.all([
  collectAlerce(start,end,request,null,progress).catch(()=>null),
  previous?.objectIds?.length?collectAlerce(start,end,request,previous).catch(()=>null):null
 ])
 const checks=jobs.map((job,i)=>{
  const part=completed.get(job.url)
  return {group:i+1,directions:job.size,checked:part?.data.checked||null,reused:!!part?.reused}
 })
 const completedGroups=jobs.map(j=>completed.get(j.url)?.data).filter(Boolean)
 const finish=r=>({...r,urls:unique([...jobs.map(j=>j.url),...urls]),
  details:{...r.details,groups:checks},
  ...r.reason==='broker request failed'?{completedGroups}:{}})
 if(survey&&(!survey.details.failed.length||!known))return finish(survey)
 if(!known&&!completedGroups.length)throw Error('ALeRCE target and measurement checks unavailable')
 const merged=mergeDetections([...(survey?.rows||[]),...(known?.rows||[])])
 const recoveredIDs=unique(completedGroups.flatMap(g=>g.rows.map(t=>t.id))).sort()
 const incomplete=checks.filter(c=>!c.checked).map(c=>'target group '+c.group)
 const problems=completedGroups.length?[...incomplete,'measurements']:['target search']
 const failed=unique([...(survey?.details.failed||problems),...known?.details.failed||[]])
 const limited=unique([...(survey?.details.limited||[]),...(known?.details.limited||[]),
  ...recoveredIDs.length>100?['object limit']:[],...merged.length>200?['detection limit']:[]])
 return finish({rows:merged.slice(0,200),scanned:Math.max(merged.length,survey?.scanned||0,known?.scanned||0),
  partial:true,reason:'broker request failed',details:{
   selection:known?'Incomplete broker check supplemented by fresh measurements on the prior object list':'Incomplete broker measurement check',
   searched:survey?.details.searched??checks.reduce((n,g)=>n+(g.checked?g.directions:0),0),
   objectIds:survey?.details.objectIds||recoveredIDs.slice(0,100),failed,limited,
   ...known?{targetListAt:previous.checked,targetSource:previous.source,priorObjectIds:previous.objectIds,
    priorRows:known.rows.length,priorScanned:known.scanned}:{},surveyScanned:survey?.scanned??null,
   unlabeled:merged.slice(0,200).filter(t=>!t.models?.length).length}})
}

// Keep only the timing and product IDs needed for the next live read.
// A grid match does not imply unmasked or contemporaneous pixels.
export function gridInventory(rows,checked,partial=false){
 const products=rows.filter(r=>r.band==='F158'&&/^C[123]$/.test(r.section)&&
  r.id.endsWith('_'+targets.grids.find(g=>g.id===r.section).cell+'_f158-PRODUCT')&&
  Date.parse(r.end)>=Date.parse(r.start)).map(({section,id,start,end})=>({section,id,start,end}))
 return {checked,partial:!!partial,products}
}
export function withVisits(row,visits=baseline.gridVisits){
 if(!row.fields.length)return row
 const mid=v=>(Date.parse(v.start)+Date.parse(v.end))/2
 const when=Date.parse(row.observed)
 return {...row,fields:row.fields.map(f=>{
  const {nearest:prior,...position}=f
  const ordered=visits.products.filter(p=>p.section===f.section).sort((a,b)=>
   Math.abs(when-mid(a))-Math.abs(when-mid(b))||a.id.localeCompare(b.id))
  if(!ordered.length)return position
  const {id,start,end}=ordered[0]
  return {...position,nearest:{id,start,end,daysAfterRoman:Number(((when-mid(ordered[0]))/day).toFixed(5)),
   inventoryChecked:visits.checked,partial:visits.partial}}
 })}
}

export function describeAlert(row){
 const {records,fields,brokers,objectId,flags}=row
 const hits=records.map(m=>m.id)
 const near=records.length>0,grid=fields.length>0
 const paired=near||grid
 const sections=fields.map(f=>f.section)
 const caution=flags.includes('possible artifact')?'ALeRCE flagged a possible artifact. ':flags.includes('withdrawn')?'A withdrawn detection needs review. ':''
 const where=near?records[0].id+' · '+records[0].arcsec.toFixed(3)+'″ away':grid?'Roman '+sections.join(' / ')+' grid':'Rubin LSST'
 const reason=near?'Angular proximity alone cannot identify the source. Check nearby objects and image subtraction.':
  grid?'Inside the F158 grid. Check the image date, pixel mask and exposure coverage first.':
  'A change in a difference image can come from motion, noise or an artifact. Check the light curve and both images.'
 const moving=records.some(m=>m.moving)||flags.some(t=>t.includes('moving'))
 const direct=brokers.includes('alerce')&&objectId
 const portal=objectId?'https://lsst.fink-portal.org/'+objectId:site+'/rubin'
 const source=direct?classifyURL([objectId]):portal
 const measurements=direct?detectionURL([objectId]):portal
 return {...row,kind:'alert',provider:'rubin',title:where+' · '+row.band+' band · '+row.observed.slice(0,16).replace('T',' ')+' UTC',
  source,measurements,...direct&&brokers.includes('fink')?{finkPortal:portal}:{},action:near?'Check position':grid?'Check Roman pixels':'Inspect detection',
  reason:caution+(moving?'A moving object needs an ephemeris. ':'')+reason,
  topics:unique(['transients',...hits.flatMap(id=>byID.get(id)?.topics||[]),...(row.tags.includes('mdwarf_flare')?['stars']:[])]),
  observatories:paired?['rubin','roman']:['rubin'],priority:near?94:grid?86:22}
}

export function alertCounts(rows){
 const alerts=rows.filter(r=>r.kind==='alert')
 return {alerts:alerts.length,alertObjects:new Set(alerts.map(t=>t.objectId).filter(Boolean)).size,
  romanRubin:alerts.filter(t=>t.fields.length||t.records.length).length,
  nearRecords:alerts.filter(t=>t.records.length).length,inRomanFields:alerts.filter(t=>t.fields.length).length}
}
