/** Bounded metadata queries for a single request. All hosts and search scopes are fixed. */
import {setTimeout as delay} from 'node:timers/promises'
import {collectOverlappingImages} from './image-pages.mjs'
import {rubinProviders,rubinLimits,collectAlerce,collectFink,sweepAlerce} from './rubin.mjs'
import {site,version} from '../public/settings.mjs'

export const DAY=86400000
export const iso=time=>new Date(time).toISOString()
export const date=time=>iso(time).slice(0,10)
const mjd=t=>t/DAY+40587
const fromMjd=v=>iso(Math.round((Number(v)-40587)*DAY))
const mast='https://mast.stsci.edu/vo-tap/api/v0.1/caom/sync'
const esa='https://sky.esa.int/esasky-tap/tap/sync'
const query=(base,args)=>base+'?'+new URLSearchParams(args)
const tap=(sql,host=mast)=>query(host,{REQUEST:'doQuery',LANG:'ADQL',FORMAT:'json',QUERY:sql})
const titles={roman:'Roman',hst:'Hubble',jwst:'Webb'}
const names=Object.keys(titles)
const cells={P1:'261p72x35y65',P2:'261p72x41y66',P3:'261p72x39y64',C1:'149p03x27y41',C2:'149p03x28y41',C3:'149p03x29y42'}
const esatables=['esasky_jwst_images','esasky_jwst_images_miri','hst_mmi_observation','hst_mmi_observation_infrared','hst_mmi_observation_uv','hst_mmi_observation_optical']
export const providers={
 census:'MAST release totals',images:'MAST image records',sky:'Roman field inventory',
 arxiv:'arXiv',datacite:'DataCite',overlap:'ESASky footprints',...rubinProviders
}
export const limits={
 ...rubinLimits,
 census:'Archive product rows visible at the last successful archive check, for public calibrated science images. Each row is one CAOM plane, and several rows can describe one exposure. The count is provisional and can grow after that check. The two Roman products checked in review carried their observation date as release date, so a Roman zero may not mean no new Roman data.',
 images:'Up to four overlapping pages of 1,000 image records, including late additions. Counts are separate. Repeated boundary records count toward scans, but only distinct product IDs per collection enter the list. A stalled boundary, a failed continuation or a size limit leaves a sample.',
 sky:'All dates in six F158 sky cells from Roman programs 1049 and 1084. Matching grid labels still require a pixel coverage check.',
 arxiv:'Five-day overlap for submissions and revisions matching telescope names in astro-ph. Sorted by last update, up to 200 entries.',
 datacite:'Records updated under selected telescope terms, up to 600 registrations. Parent pages are skipped. Versions remain readable individually. Confirmed families require a reciprocal parent link.',
 overlap:'Six Hubble and Webb image collections within one arcsecond of either R18 position. A footprint alone cannot verify usable pixels.'
}
export function text(s,len=240){
 return String(s??'').replace(/[\p{Cf}\u{e0000}-\u{e007f}]/gu,'').replace(/<[^>]{1,400}>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'‹').replace(/&gt;/g,'›').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\s]+/g,' ').trim().slice(0,len)
}
const telescope=s=>names.filter((k,i)=>[/\b(Roman|WFIRST)\b/i,/\b(Hubble|HST)\b/i,/\b(JWST|Webb)\b/i][i].test(s))
const stamp=v=>v&&Number.isFinite(Date.parse(v))?iso(Date.parse(v)):null
const doi=s=>typeof s==='string'&&/^10\.\d{4,9}\/[A-Za-z0-9][A-Za-z0-9./_()\-]{0,170}$/.test(s)&&!s.includes('..')?'https://doi.org/'+s:null
const label=r=>titles[r]||'Archive'
function valid(condition){if(!condition)throw Error('Unrecognized metadata response')}
function table(raw,required){
 const r=JSON.parse(raw)
 const head=(r.info||r.metadata||[]).map(c=>c.name.toLowerCase())
 valid(Array.isArray(r.data)&&new Set(head).size===head.length&&required.every(k=>head.includes(k)))
 return r.data.map(row=>{
  valid(Array.isArray(row)&&row.length===head.length)
  return Object.fromEntries(head.map((k,i)=>[k,row[i]]))
 })
}
export function parseArxiv(raw,start,end){
 valid(/<feed\b/.test(raw)&&raw.includes('</feed>')&&!raw.includes('<title>Error</title>'))
 const found=[],entries=[...raw.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)]
 const n=Number(raw.match(/<opensearch:totalResults>(\d+)</)?.[1])
 valid(Number.isFinite(n)&&(!n||entries.length))
 let oldest=Infinity
 for(const [,entry] of entries){
  const value=tag=>entry.match(new RegExp('<'+tag+'[^>]*>([\\s\\S]*?)</'+tag+'>'))?.[1]||''
  const match=value('id').match(/arxiv\.org\/abs\/([a-z-]+\/\d{7}|\d{4}\.\d{4,5})(v\d+)?$/i)
  const title=text(value('title')),created=stamp(value('published')),updated=stamp(value('updated'))
  valid(match&&title&&created&&updated)
  const when=Date.parse(updated)
  oldest=Math.min(oldest,when)
  if(when<start||when>=end)continue
  const observatories=telescope(title+' '+value('summary'))
  if(!observatories.length)continue
  const source='https://arxiv.org/abs/'+match[1]
  found.push({id:'arxiv:'+match[1],source,title,created,updated,observatories,revision:match[2]||'v1'})
 }
 return {rows:found,partial:n>entries.length&&oldest>start,scanned:entries.length}
}
// A deposit cannot grant itself membership in a known project. Require an
// exact HasVersion backlink from the parent record. Lookups use only DataCite.
const doiPrefix='https://doi.org/'
export function backlinks(item){
 const source=doi(item.id)
 if(!source||!Array.isArray(item.attributes?.relatedIdentifiers))return []
 return item.attributes.relatedIdentifiers.filter(t=>t.relationType==='HasVersion').flatMap(t=>{
  const child=doi(t.relatedIdentifier)
  return child?[source.toLowerCase()+'|'+child.toLowerCase()]:[]
 })
}
export async function confirmFamilies(rows,request,known=new Set()){
 if(!request){
  const signal=AbortSignal.timeout(4500)
  request=url=>get(url,signal)
 }
 const pair=r=>r.parent.toLowerCase()+'|'+r.source.toLowerCase()
 const parents=[...new Set(rows.filter(r=>r.parent&&!known.has(pair(r))).map(r=>r.parent.toLowerCase()))]
 // Three batches cover up to 60 distinct parents. Anything unconfirmed remains a lead.
 for(let i=0;i<Math.min(parents.length,60);i+=20){
  const chunk=parents.slice(i,i+20)
  const ids=chunk.map(parent=>JSON.stringify(parent.slice(doiPrefix.length)))
  const url=query('https://api.datacite.org/dois',{query:'doi:('+ids.join(' OR ')+')','fields[dois]':'relatedIdentifiers','page[size]':'20','disable-facets':'true'})
  try{
   const body=JSON.parse(await request(url))
   valid(Array.isArray(body.data))
   for(const item of body.data)for(const key of backlinks(item))known.add(key)
  }catch{break}
 }
 for(const row of rows)if(row.parent)row.parentConfirmed=known.has(pair(row))
}
export function parseDataCite(raw,start,end){
 const body=JSON.parse(raw),found=[]
 valid(Array.isArray(body.data)&&Number.isFinite(body.meta?.total))
 for(const item of body.data){
  const a=item.attributes,source=doi(item.id)
  valid(a&&a.updated)
  const title=text(a.titles?.[0]?.title),created=stamp(a.created),updated=stamp(a.updated)
  const related=a.relatedIdentifiers||[]
  valid(updated&&created&&Array.isArray(related))
  if(!source||!title||Date.parse(updated)<start||Date.parse(updated)>=end||related.some(r=>r.relationType==='HasVersion'))continue
  const parent=doi(related.find(r=>r.relationType==='IsVersionOf')?.relatedIdentifier)
  const observatories=telescope(title)
  // The only description-field clause in this query is the Roman Space Telescope phrase.
  if(!observatories.length)observatories.push('roman')
  const resourceType=text(a.types?.resourceTypeGeneral,60),version=text(a.version,60)
  found.push({id:'doi:'+item.id.toLowerCase(),title,source,observatories,created,updated,...parent?{parent}:{},
    ...resourceType?{resourceType}:{},...version?{version}:{}})
 }
 return {rows:found,total:body.meta.total,scanned:body.data.length,backlinks:body.data.flatMap(backlinks)}
}
async function get(url,signal){
 const response=await fetch(url,{signal,redirect:'error',headers:{'user-agent':'TheNewFrontiersProject/'+version+' (read-only metadata; +'+site+'/about)'}})
 const max=1950000
 if(!response.ok){
  await response.body?.cancel()
  throw Object.assign(Error('Upstream error'),{status:response.status})
 }
 if(Number(response.headers.get('content-length'))>max){
  await response.body?.cancel()
  throw Error('Size limit')
 }
 const parts=[]
 let bytes=0
 for await(const part of response.body){
  bytes+=part.length
  if(bytes>max)throw Error('Size limit')
  parts.push(part)
 }
 return Buffer.concat(parts).toString('utf8')
}
const releaseWhere=(start,end)=>" FROM dbo.CaomPlane AS p JOIN dbo.CaomObservation AS o ON p.observationuuid=o.id WHERE p.collection IN ('ROMAN','HST','JWST') AND p.releasedate>="+mjd(start)+" AND p.releasedate<"+mjd(end)+" AND p.datarights='PUBLIC' AND p.dataproducttype='image' AND p.calibrationlevel>=2 AND o.intent='science'"
export function releaseURL(start,end){
 return tap('SELECT p.collection, FLOOR(p.releasedate*24) AS hournumber, COUNT(*) AS n'+releaseWhere(start,end)+' GROUP BY p.collection,FLOOR(p.releasedate*24)')
}
const imageSQL='SELECT p.collection,p.productid,p.calibrationlevel,p.enrbandpassname,p.timmin,p.releasedate,p.recordmodified,o.observationid,o.prpid,o.trgname,o.insname'
export function imageURL(start,end){
 return tap(imageSQL.replace('SELECT ','SELECT TOP 1001 ')+releaseWhere(start,end)+' ORDER BY p.releasedate DESC,p.productid')
}
function fieldURL(prog){
 const col='collection,productid,enrbandpassname,timmin,timmax,datarights,recordmodified,prvversion,timexposure,calibrationlevel,producturi'
 const match=Object.entries(cells).filter(([k])=>k[0]===(prog===1049?'C':'P')).map(([,v])=>"productid LIKE '%"+v+"_f158-PRODUCT'").join(' OR ')
 return tap("SELECT TOP 1001 "+col+" FROM dbo.CaomPlane WHERE collection='ROMAN' AND datarights='PUBLIC' AND calibrationlevel=3 AND productid LIKE 'r0"+prog+"_p_v%' AND ("+match+")")
}
const targetSQL=[[264.78104307,72.98706113],[264.65211354,72.99064330]].map(([ra,dec])=>"1=INTERSECTS(CIRCLE('ICRS',"+ra+","+dec+",0.00027777777778),fov)").join(' OR ')
function footURL(name){
 return tap('SELECT TOP 51 observation_id,ra_deg,dec_deg,start_time FROM observations.mv_v_v_'+name+'_fdw_fdw WHERE '+targetSQL,esa)
}
function articleURL(){
 return query('https://export.arxiv.org/api/query',{search_query:'(abs:"Roman commissioning" OR abs:"Roman Space Telescope" OR ti:"Roman" OR ti:JWST OR ti:"James Webb" OR ti:HST OR ti:"Hubble Space Telescope") AND cat:astro-ph.*',sortBy:'lastUpdatedDate',sortOrder:'descending',max_results:'200'})
}
function datasetURL(start,end,page){
 const term='(titles.title:"Roman Space Telescope" OR titles.title:"Roman commissioning" OR descriptions.description:"Roman Space Telescope" OR titles.title:"JWST" OR titles.title:"Hubble Space Telescope" OR titles.title:"James Webb")'
 return query('https://api.datacite.org/dois',{query:term+' AND updated:['+iso(start).replace('.000Z','Z')+' TO '+iso(end).replace('.000Z','Z')+']',sort:'-updated','page[size]':'200','page[number]':String(page),'fields[dois]':'titles,created,updated,relatedIdentifiers,types,version','disable-facets':'true'})
}

export async function collect(name,start,end,{request=get,timeout=38000,periods,objectList,previousTargets,completedGroups}={}){
 const urls=[],signal=AbortSignal.timeout(timeout)
 const retrieve=url=>{urls.push(url);return request(url,signal)}
 if(name==='fink'||name==='alerce'){
  // One retry for a dropped connection or a transient gateway failure.
  // Preserve the shared deadline, and never retry rate limits or bad data.
  const broker=async url=>{
   signal.throwIfAborted()
   try{return await request(url,signal)}
   catch(error){
    if(signal.aborted||(!(error instanceof TypeError)&&![408,502,503,504].includes(error?.status)))throw error
    await delay(450,undefined,{signal})
    return request(url,signal)
   }
  }
  if(name==='fink')return collectFink(start,end,broker)
  return objectList?collectAlerce(start,end,broker,objectList):sweepAlerce(start,end,broker,previousTargets,completedGroups)
 }
 const columns={census:['collection','hournumber','n'],images:['collection','productid','releasedate','observationid','trgname'],
  sky:['productid','enrbandpassname','producturi','timmin','timmax','recordmodified','timexposure','prvversion'],
  overlap:['observation_id','ra_deg','dec_deg','start_time']}
 const tab=async url=>table(await retrieve(url),columns[name])
 const seen=new Map()
 let partial=false,scanned=0
 function see(row){if(!seen.has(row.id))seen.set(row.id,row)}
 if(name==='census'){
  const res=await tab(releaseURL(start,end))
  // UTC hours can be combined across midnight and across both clock changes.
  // Include successful empty intervals, but never turn a malformed row into zero.
  const bins=(periods||[{id:date(start),start:iso(start),endExclusive:iso(end)}]).map(p=>{
   const lo=Date.parse(p.start),hi=Date.parse(p.endExclusive)
   valid(lo>=start&&hi<=end&&hi>lo&&lo%3600000===0&&hi%3600000===0)
   return {lo,hi,values:{...p,roman:0,hst:0,jwst:0}}
  })
  const keys=new Set()
  for(const obj of res){
   const obs=obj.collection.toLowerCase(),hour=obj.hournumber,key=obs+':'+hour
   const when=(hour-40587*24)*3600000
   valid(Number.isSafeInteger(hour)&&when>=start&&when<end&&!keys.has(key))
   valid(names.includes(obs)&&Number.isSafeInteger(obj.n)&&obj.n>=0)
   keys.add(key)
   for(const bin of bins)if(when>=bin.lo&&when<bin.hi)bin.values[obs]+=obj.n
  }
  for(const bin of bins)see(bin.values)
  scanned=res.length
 }else if(name==='images'){
  const result=await collectOverlappingImages(start,end,async(lo,hi)=>{
   const url=imageURL(lo,hi)
   const res=await tab(url)
   valid(res.length<=1001)
   const rows=res.slice(0,1000).map(o=>{
    const key=o.collection.toLowerCase(),product=text(o.productid,170),target=text(o.trgname,70)||'Unnamed target'
    valid(names.includes(key)&&product&&Number.isFinite(o.releasedate)&&o.releasedate>=mjd(lo)&&o.releasedate<mjd(hi))
    const visit=text(o.observationid,140),band=text(o.enrbandpassname,60)
    return {id:key+':'+product,observatories:[key],title:label(key)+' · '+target,product,target,visit,band,program:text(o.prpid,40),instrument:text(o.insname,60),
     observed:Number.isFinite(o.timmin)?fromMjd(o.timmin):null,released:fromMjd(o.releasedate),level:o.calibrationlevel,
     source:tap("SELECT productid,collection,releasedate,recordmodified FROM dbo.CaomPlane WHERE productid='"+product.replaceAll("'","''")+"' AND collection='"+key.toUpperCase()+"'")}
   })
   return {rows,scanned:res.length,partial:res.length>1000,urls:[url]}
  },{stopAfter:timeout})
  // Include failed continuation URLs so an agent can repeat the exact query.
  return {...result,urls}
 }else if(name==='sky'){
  for(const prog of [1049,1084]){
   const url=fieldURL(prog),arr=await tab(url)
   valid(arr.length>=6)
   scanned+=arr.length
   partial ||= arr.length>1000
   for(const t of arr.slice(0,1000)){
    const id=text(t.productid,110),section=Object.keys(cells).find(k=>id.endsWith('_'+cells[k]+'_f158-PRODUCT'))
    valid(section&&t.enrbandpassname==='F158'&&t.datarights==='PUBLIC'&&typeof t.producturi==='string'&&t.producturi.startsWith('mast:ROMAN/product/')&&Number.isFinite(t.timmin)&&Number.isFinite(t.timmax)&&t.timmax>=t.timmin&&t.recordmodified)
    see({id,section,producturi:text(t.producturi,180),start:fromMjd(t.timmin),end:fromMjd(t.timmax),band:'F158',
     exposureSeconds:t.timexposure,recordmodified:text(t.recordmodified,45),pipeline:text(t.prvversion,25)})
   }
  }
 }else if(name==='overlap'){
  for(let i=0;i<esatables.length;i+=2){
   const items=await Promise.all(esatables.slice(i,i+2).map(async name=>{
    const url=footURL(name),obs=name.includes('jwst')?'jwst':'hst'
    return {url,obs,rows:await tab(url)}
   }))
   for(const {url,obs,rows} of items){
    scanned+=rows.length
    partial ||= rows.length>50
    for(const item of rows.slice(0,50)){
     const visit=text(item.observation_id,150)
     valid(visit)
     see({id:obs+':'+visit,title:label(obs)+' footprint near K or R',observatories:[obs],visit,observed:stamp(item.start_time),source:url})
    }
   }
  }
 }else if(name==='arxiv'){
  const result=parseArxiv(await retrieve(articleURL()),start,end)
  partial=result.partial
  scanned=result.scanned
  result.rows.forEach(see)
 }else if(name==='datacite'){
  const links=new Set()
  for(let i=1;i<=3;i++){
   const part=parseDataCite(await retrieve(datasetURL(start,end,i)),start,end)
   scanned+=part.scanned
   part.rows.forEach(see)
   part.backlinks.forEach(pair=>links.add(pair))
   if(scanned>=part.total)break
   if(!part.scanned||i===3){partial=true;break}
  }
  await confirmFamilies([...seen.values()],retrieve,links)
 }else throw Error('Unknown source')
 return {urls,rows:[...seen.values()],scanned,partial}
}
