/** Trusted scheduled acquisition. No visitor can choose a host, query or byte count. */
import {exact,identity,laterIdentity,laterVisit,round,sha} from './lead-core.mjs'
import {separation,validPoint} from './rubin-geometry.mjs'
import {addRomanPanel,decodeStamp,ensure,planes,plate,stampTriplet} from './lead-stamps.mjs'
import {discoveryRequest,priorProducts,readProducts} from './lead-discovery.mjs'
import {readRoman,productUrl} from './lead-roman.mjs'

const queries=(base,params)=>base+'?'+new URLSearchParams(params)
const trusted=['api-lsst.alerce.online','api.lsst.fink-portal.org','gea.esac.esa.int','mast.stsci.edu']
const info=(url,buf)=>({url,bytes:buf.length,sha256:sha(buf)})
const failure=e=>({status:'unavailable',reason:e?.name==='TimeoutError'||e?.name==='AbortError'?'time limit':
 Number.isInteger(e?.status)?'archive HTTP '+e.status:'response missing or did not pass checks'})
export const maxResearchBytes=16000000

// MAST issues a temporary download address for a public Roman Level 3
// file. Only accept a 307 from our exact product route to the same key.
// The temporary query stays in this worker and never enters provenance.
const romanStorage='https://roman-hlpp-arch-stor-l3-ops.s3.us-east-1.amazonaws.com'
function productDelivery(location,product){
 ensure(location&&location.length<8192)
 const dest=new URL(location)
 ensure(dest.origin===romanStorage&&!dest.username&&!dest.password&&!dest.hash&&
  dest.pathname==='/science_wfi_level_3/'+product)
 const query=dest.searchParams
 ensure(query.get('X-Amz-Algorithm')==='AWS4-HMAC-SHA256'&&query.get('X-Amz-Signature'))
 return {href:dest.href,reusable:query.get('X-Amz-SignedHeaders')==='host'}
}

// Stop before an oversized body or a response that ignored a Range request.
// Account for every byte consumed, including failed validations and retries.
export function limitedRead(signal,fetcher=fetch,cap=maxResearchBytes){
 const delivery=new Map()
 let total=0,reserved=0
 async function read(url,max,start,timeout=9500){
  ensure(Number.isInteger(timeout)&&timeout>0&&timeout<=26000)
  const parsed=new URL(url),slice=start!==undefined
  ensure(parsed.protocol==='https:'&&trusted.includes(parsed.host)&&!parsed.username&&!parsed.password)
  ensure(Number.isSafeInteger(max)&&max>0&&max<=4210780&&total+reserved+max<=cap)
  if(slice)ensure(Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(start+max))
  const headers={'Accept-Encoding':'identity','User-Agent':'New Frontiers Project/1.14 (+https://newfrontiersproject.org/leads)'}
  if(slice)headers.Range='bytes='+start+'-'+(start+max-1)
  let reader,pending=max
  reserved+=max
  try{
   const product=slice&&parsed.origin==='https://mast.stsci.edu'&&parsed.searchParams.get('product_name')
   if(product)ensure(url===productUrl(product))
   const options={headers,signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),redirect:'error'}
   const cached=product?delivery.get(url):null
   let r=await fetcher(cached||url,product&&!cached?{...options,redirect:'manual'}:options)
   if(product&&!cached&&r.status===307){
    await r.body?.cancel()
    const target=productDelivery(r.headers.get('location'),product)
    r=await fetcher(target.href,options)
    if(r.status===206&&target.reusable)delivery.set(url,target.href)
   }
   reader=r.body?.getReader()
   if(r.status!==(slice?206:200))throw Object.assign(Error('Public archive unavailable'),{status:r.status})
   const length=r.headers.get('content-length')
   ensure(reader&&(!length||Number(length)<=max))
   const range=r.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/)
   if(slice)ensure(range&&Number(range[1])===start&&Number(range[2])===start+max-1&&Number(range[3])>=start+max)
   const chunks=[]
   let n=0
   for(;;){
    const part=await reader.read()
    if(part.done)break
    const used=Math.min(pending,part.value.length)
    pending-=used
    reserved-=used
    total+=part.value.length
    n+=part.value.length
    ensure(n<=max&&total<=cap)
    chunks.push(part.value)
   }
   ensure(n>0&&(!slice||n===max))
   return {bytes:Buffer.concat(chunks),size:slice?Number(range[3]):n}
  }finally{reserved-=pending;await reader?.cancel().catch(()=>{})}
 }
 return {read,spent:()=>total}
}

const columns='diaSourceId diaObjectId ra dec midpointMjdTai band visit detector psfFlux psfFluxErr templateMjdMin templateMjdMean templateMjdMax'.split(' ').map(k=>'r:'+k).join(',')
export function archiveLinks(row,pin){
 ensure(exact(row.objectId)&&exact(row.diaSourceId)&&validPoint(pin.ra,pin.dec))
 const stamp=kind=>queries('https://api-lsst.alerce.online/stamps_api/stamp',
  {oid:row.objectId,measurement_id:row.diaSourceId,stamp_type:'cutout'+kind,file_format:'fits',survey_id:'lsst',is_compressed:'false'})
 const fink=queries('https://api.lsst.fink-portal.org/api/v1/sources',{diaObjectId:row.objectId,'output-format':'json',columns})
 const gaia=queries('https://gea.esac.esa.int/tap-server/tap/sync',{REQUEST:'doQuery',LANG:'ADQL',FORMAT:'csv',
  QUERY:`SELECT TOP 100 source_id,ra,dec,pmra,pmdec,phot_g_mean_mag,ruwe,parallax FROM gaiadr3.gaia_source WHERE 1=CONTAINS(POINT('ICRS',ra,dec),CIRCLE('ICRS',${pin.ra},${pin.dec},0.004166666666666667))`})
 return {fink,gaia,stamps:Object.fromEntries(planes.map(p=>[p,stamp(p)]))}
}
export function finkCheck(raw,row){
 // Node 24 exposes the original decimal token even when Number cannot hold it.
 const data=JSON.parse(raw,(_,v,c)=>Number.isInteger(v)&&!Number.isSafeInteger(v)?c.source:v)
 ensure(Array.isArray(data)&&data.length<=5000)
 const a=data.find(t=>String(t['r:diaSourceId'])===row.diaSourceId)
 if(!a)return {status:'not-returned'}
 const point={ra:a['r:ra'],dec:a['r:dec']}
 const observed=Date.parse(row.observed)
 const tai=a['r:midpointMjdTai']
 const same=String(a['r:diaObjectId'])===row.objectId&&String(a['r:visit'])===row.visit&&a['r:band']===row.band&&
  validPoint(point.ra,point.dec)&&separation(point,row)<=0.01&&Number.isFinite(tai)&&
  Math.abs((tai-40587)*86400000-37000-observed)<50&&
  ['psfFlux','psfFluxErr'].every(k=>Number.isFinite(row[k+'Njy'])&&Number.isFinite(a['r:'+k])&&
    Math.abs(row[k+'Njy']-a['r:'+k])<=Math.max(0.001,Math.abs(row[k+'Njy'])*0.0001))
 if(!same)return {status:'mismatch'}
 const dates=['Min','Mean','Max'].map(k=>a['r:templateMjd'+k])
 const valid=dates.every(v=>Number.isFinite(v)&&v>=58000&&v<=tai)&&dates[0]<=dates[1]&&dates[1]<=dates[2]
 return {status:'same-detection',detector:Number.isInteger(a['r:detector'])?a['r:detector']:null,
  templateMjdTai:valid?{min:dates[0],mean:dates[1],max:dates[2]}:null}
}
export function gaiaCheck(csv,pin,row){
 const [header,...lines]=csv.trim().split(/\r?\n/)
 ensure(header==='source_id,ra,dec,pmra,pmdec,phot_g_mean_mag,ruwe,parallax'&&lines.length<=100)
 const delta=(Date.parse(row.observed)-Date.UTC(2016,0,1))/(365.25*86400000)
 const list=lines.map(line=>{
  const [id,a,d,x,y]=line.split(',')
  const pos={ra:Number(a),dec:Number(d)}
  ensure(exact(id)&&a&&d&&validPoint(pos.ra,pos.dec)&&separation(pin,pos)<=15.01)
  const pm=x&&y&&Number.isFinite(Number(x))&&Number.isFinite(Number(y))&&Math.abs(pos.dec)<89
  const moved=pm?{ra:(pos.ra+Number(x)*delta/(3600000*Math.cos(pos.dec*Math.PI/180))+360)%360,
   dec:pos.dec+Number(y)*delta/3600000}:null
  return {id,fromPinArcsec:round(separation(pin,pos)),
   linearFromAlertArcsec:moved&&validPoint(moved.ra,moved.dec)?round(separation(row,moved)):null}
 })
 return {status:lines.length===100?'truncated':'sample',within15:list.length,
  within2AtCatalogEpoch:list.filter(v=>v.fromPinArcsec<=2).length,
  nearest:list.sort((a,b)=>a.fromPinArcsec-b.fromPinArcsec).slice(0,5),
  nearestPropagated:list.filter(t=>t.linearFromAlertArcsec!=null).sort((a,b)=>a.linearFromAlertArcsec-b.linearFromAlertArcsec)[0]||null}
}

async function romanCheck(g,read){
 const row=g.item.selected
 const request=discoveryRequest(g)
 const search={kind:request.kind,url:request.url}
 let found=[]
 try{
  const {bytes}=await read(request.url,165000,undefined,request.kind==='position'?25500:7000)
  const {rows,rejected,returned,limited}=readProducts(bytes.toString('utf8'),request,g.pin)
  found=rows
  Object.assign(search,info(request.url,bytes),{status:limited||rejected?'partial':'ok',
   returned,rejected,limited,matched:rows.length})
 }catch(error){Object.assign(search,failure(error))}
 const options=priorProducts(found,g.candidates,row.observed)
 const current=new Set(found.map(t=>t.product))
 search.options=options.map(t=>({...t,origin:current.has(t.product)?'current query':'release index'}))
 return readCandidates(search,row,read)
}

async function readCandidates(search,row,read){
 const tries=[],options=search.options
 ensure(Array.isArray(options)&&options.length<=2)
 for(const entry of options){
  try{
   ensure(Number.isFinite(entry.end)&&entry.end<Date.parse(row.observed)/86400000+40587)
   const frame=await readRoman(entry,row,(url,from,n)=>read(url,n,from))
   return {sample:frame.sample,result:{status:'pixels',...frame.info,search,tries}}
  }catch(error){tries.push({product:entry.product,...failure(error)})}
 }
 const status=options.length?'footprint-only':search.status==='ok'?'no-earlier-footprint':'coverage-unverified'
 return {result:{status,search,tries}}
}
export const productLinks=g=>g.candidates.map(c=>({...c,url:productUrl(c.product)}))
// Require a specific not-found response for every original panel. A timeout,
// rejected FITS or a partially available set is not grounds to change visits.
export function missingTriplet(stamps){
 return planes.every(p=>stamps?.[p]?.status==='unavailable'&&stamps[p].reason==='archive HTTP 404')
}
async function stampsFor(urls,row,io){
 const frames=await Promise.all(planes.map(async p=>{
  const url=urls.stamps[p]
  try{
   const {bytes}=await io.read(url,262144)
   const image=decodeStamp(bytes,row)
   return {file:{...info(url,bytes),status:'ok'},image}
  }catch(error){return {file:{url,...failure(error)}}}
 }))
 const stamps=Object.fromEntries(frames.map(({file},i)=>[planes[i],file]))
 return {stamps,images:frames.map(t=>t.image)}
}

function renderVisit(images,roman){
 if(images.every(Boolean)){
  try{
   const photometry=stampTriplet(images)
   return {photometry,field:plate(images,roman?.sample?roman:null)}
  }catch{}
 }
 return {photometry:null,field:null}
}

export function pendingRoman(study){
 return !!(study?.field&&!study.later&&study.roman?.status==='footprint-only'&&
  study.roman.search?.options?.length&&study.roman.tries?.length&&study.field.panels?.length===3)
}

async function resumeRoman(g,study,io,clock){
 ensure(pendingRoman(study)&&study.identity===identity(g)&&study.attempts===1&&
  !study.capture&&study.fink.status!=='mismatch')
 // Keep the choice of products fixed. The catalog and Rubin evidence are
 // already verified and belong to the very same detection and coordinates.
 const result=await readCandidates(study.roman.search,g.item.selected,io.read)
 let field=study.field,roman=result.result
 if(result.sample){
  try{field=addRomanPanel(field,result)}
  catch{
   roman={status:'footprint-only',search:study.roman.search,tries:result.result.tries,
    reason:'Could not combine verified images. Retained the Rubin panels.'}
  }
 }
 return {...study,rubinCheckedAt:study.checkedAt,checkedAt:new Date(clock()).toISOString(),
  bytes:io.spent(),field,roman}
}
export async function inspect(g,{signal=AbortSignal.timeout(35000),io=limitedRead(signal),clock=Date.now,previous}={}){
 const row=g.item.selected
 ensure(!row.blocked&&g.item.category==='new')
 if(previous?.field)return resumeRoman(g,previous,io,clock)
 const urls=archiveLinks(row,g.pin)
 const textSource=async(url,fn,cap)=>{
  try{
   const {bytes}=await io.read(url,cap)
   return {...info(url,bytes),...fn(bytes.toString('utf8'))}
  }catch(error){return {url,...failure(error)}}
 }
 // Check the two detections against one object response. Use the same
 // byte and time budgets even if an older alert lacks archive stamps.
 async function rubin(){
  let raw
  const [fink,original]=await Promise.all([
   textSource(urls.fink,t=>{raw=t;return finkCheck(t,row)},700000),
   stampsFor(urls,row,io)
  ])
  const result={fink,original}
  if(!missingTriplet(original.stamps)||!['not-returned','same-detection'].includes(fink.status))return result
  const t=laterVisit(g)
  if(!t)return result
  let check
  try{check=finkCheck(raw,t)}catch(error){check=failure(error)}
  const later={identity:laterIdentity(g,t),source:t.diaSourceId,visit:t.visit,fink:check}
  if(check.status==='same-detection'){
   const extra=await stampsFor(archiveLinks(t,g.pin),t,io)
   // No Roman panel or aperture from the first position travels to the later epoch.
   Object.assign(later,{stamps:extra.stamps},renderVisit(extra.images))
  }
  return {...result,later}
 }
 const [{fink,original,later},gaia,roman]=await Promise.all([
  rubin(),textSource(urls.gaia,t=>gaiaCheck(t,g.pin,row),64000),romanCheck(g,io.read)
 ])
 return {identity:identity(g),checkedAt:new Date(clock()).toISOString(),bytes:io.spent(),
  fink,gaia,roman:roman.result,stamps:original.stamps,...renderVisit(original.images,roman),...later?{later}:{}}
}
