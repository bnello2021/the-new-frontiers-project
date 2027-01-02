/** Optional enrichment within the existing authenticated edition check.
 * The canonical brief is committed first. A separate conditional write
 * protects review material from concurrent refreshes or interrupted calls.
 */
import {readFileSync} from 'node:fs'
import {identity,laterIdentity,laterVisit,listGroups,seed,sha} from './lead-core.mjs'
import {inspect,missingTriplet,pendingRoman} from './lead-evidence.mjs'
import {editionKey} from './edition-time.mjs'

const samples=JSON.parse(readFileSync('public/data/lead-samples.json','utf8'))
export const packetRoot='frontiers/lead-packets-v1/'
export const packetFormat='newfrontiers.prepared/1'
export const packetPath=id=>{
 if(!/^\d{4}-\d{2}-\d{2}-(am|pm)$/.test(id))throw Error('Unknown edition')
 return packetRoot+id+'.json.gz'
}
export const reviewField=data=>data?.field||data?.later?.field||null
export function readyStudy(group,stored,stamp){
 if(group.item.category!=='new')return null
 const key=identity(group)
 const data=stored?.entries?.[key]||(stamp===seed.editionId?samples[key]:null)
 if(!data||data.identity!==key||!data.roman?.status||!data.fink?.status||!data.gaia?.status)return null
 const later=data.later
 if(later){
  const t=laterVisit(group)
  if(!t||later.identity!==laterIdentity(group,t)||later.source!==t.diaSourceId||later.visit!==t.visit||
    data.field||!missingTriplet(data.stamps)||!['same-detection','not-returned'].includes(data.fink.status))return null
  if(later.field&&(later.fink?.status!=='same-detection'||!later.photometry||
    !Array.isArray(later.field.panels)||later.field.panels.join('|')!=='Science|Template|Difference'))return null
 }
 const image=reviewField(data)
 if(image){
  if(typeof image.base64!=='string'||image.base64.length>320000||!Array.isArray(image.panels))return null
  const field=Buffer.from(image.base64,'base64')
  if(field.length>240000||field.length!==image.bytes||sha(field)!==image.sha256)return null
 }
 return data
}

export function makePreparer({store,readEdition,acquire=inspect,clock=Date.now}){
 return async function prepare({editionId,readAt},until){
  if(!store||store.mode!=='durable'||until-clock()<20000)return {status:'deferred'}
  const {state}=await readEdition()
  if(editionKey(state)!==editionId||state.at!==readAt||state.busyUntil>clock())return {status:'changed'}
  const groups=listGroups(state).filter(g=>g.item.category==='new')
  const total=groups.length
  if(!total)return {status:'no-new-matches',total}
  const key=packetPath(editionId)
  const prior=await store.read(key)
  const existing=prior?.value
  if(existing?.busyUntil>clock())return {status:'in-progress',total}
  const entries={}
  for(const g of groups){
   const saved=readyStudy(g,existing,editionId)
   if(saved)entries[identity(g)]=saved
  }
  const fresh=groups.filter(g=>!entries[identity(g)])
  // Give unseen pairs and absent Rubin images priority. A remaining slot
  // can complete one earlier Roman footprint search without re-fetching Rubin.
  const retries=[],roman=[]
  for(const g of groups){
   const data=entries[identity(g)]
   if(!data||data.capture||data.attempts!==1||data.fink.status==='mismatch')continue
   if(!reviewField(data))retries.push(g)
   else if(pendingRoman(data))roman.push(g)
  }
  const candidates=[...fresh,...retries,...roman]
  const summary=()=>{
   const values=Object.values(entries)
   const images=values.filter(reviewField).length
   const pending=total-values.length
   return {status:pending?'pending':images===total?'ready':'partial',total,images,pending}
  }
  if(!candidates.length)return summary()
  if(until-clock()<16500)return {status:'deferred',total}
  const base={format:packetFormat,edition:editionId,entries,readAt}
  let tag
  try{tag=await store.put(key,{...base,busyUntil:clock()+85000},prior?.tag)}
  catch{return {status:'lease-unavailable',total}}
  const time=Math.min(35000,until-clock()-7400)
  if(time<800){await store.put(key,base,tag);return {status:'deferred',total}}
  const signal=AbortSignal.timeout(time)
  // No model services, general web searches or unbounded archive reads.
  const batch=candidates.slice(0,2)
  const results=await Promise.allSettled(batch.map(g=>acquire(g,{signal,clock,previous:entries[identity(g)]})))
  for(let i=0;i<batch.length;i++){
   const k=identity(batch[i]),old=entries[k],p=results[i]
   if(p.status!=='fulfilled'||p.value?.identity!==k)continue
   const next={...p.value,attempts:(old?.attempts||0)+1}
   if(old){
    next.previous={checkedAt:old.checkedAt,bytes:old.bytes,stamps:old.stamps,
     romanStatus:old.roman.status,finkStatus:old.fink.status,gaiaStatus:old.gaia.status,
     ...old.field?{imageSha256:old.field.sha256,romanTries:old.roman.tries}:{},
     ...old.later?{later:old.later}:{}}
   }
   if(Buffer.byteLength(JSON.stringify(next))<=260000)entries[k]=next
  }
  await store.put(key,{...base,entries,checkedAt:new Date(clock()).toISOString()},tag)
  return summary()
 }
}
