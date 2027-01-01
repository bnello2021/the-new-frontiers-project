/** Optional enrichment within the existing authenticated edition check.
 * The canonical brief is committed first. A separate conditional write
 * protects review material from concurrent refreshes or interrupted calls.
 */
import {readFileSync} from 'node:fs'
import {identity,listGroups,seed,sha} from './lead-core.mjs'
import {inspect} from './lead-evidence.mjs'
import {editionKey} from './edition-time.mjs'

const samples=JSON.parse(readFileSync('public/data/lead-samples.json','utf8'))
export const packetRoot='frontiers/lead-packets-v1/'
export const packetFormat='newfrontiers.prepared/1'
export const packetPath=id=>{
 if(!/^\d{4}-\d{2}-\d{2}-(am|pm)$/.test(id))throw Error('Unknown edition')
 return packetRoot+id+'.json.gz'
}
export function readyStudy(group,stored,stamp){
 if(group.item.category!=='new')return null
 const key=identity(group)
 const data=stored?.entries?.[key]||(stamp===seed.editionId?samples[key]:null)
 if(!data||data.identity!==key||!data.roman?.status||!data.fink?.status||!data.gaia?.status)return null
 if(data.field){
  if(typeof data.field.base64!=='string'||data.field.base64.length>320000||!Array.isArray(data.field.panels))return null
  const field=Buffer.from(data.field.base64,'base64')
  if(field.length>240000||field.length!==data.field.bytes||sha(field)!==data.field.sha256)return null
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
  // Only interrupted/no-image attempts are candidates for a second pass.
  const retries=groups.filter(g=>{
   const data=entries[identity(g)]
   return data&&!data.capture&&!data.field&&data.attempts===1&&data.fink.status!=='mismatch'
  })
  const candidates=[...fresh,...retries]
  const summary=()=>{
   const values=Object.values(entries)
   const images=values.filter(t=>t.field).length
   const pending=total-values.length
   return {status:pending?'pending':images===total?'ready':'partial',total,images,pending}
  }
  if(!candidates.length)return summary()
  if(until-clock()<16500)return {status:'deferred',total}
  const base={format:packetFormat,edition:editionId,entries,readAt}
  let tag
  try{tag=await store.put(key,{...base,busyUntil:clock()+85000},prior?.tag)}
  catch{return {status:'lease-unavailable',total}}
  const time=Math.min(30000,until-clock()-7400)
  if(time<800){await store.put(key,base,tag);return {status:'deferred',total}}
  const signal=AbortSignal.timeout(time)
  // No model services, general web searches or unbounded archive reads.
  const batch=candidates.slice(0,2)
  const results=await Promise.allSettled(batch.map(g=>acquire(g,{signal,clock})))
  for(let i=0;i<batch.length;i++){
   const k=identity(batch[i]),old=entries[k],p=results[i]
   if(p.status!=='fulfilled'||p.value?.identity!==k)continue
   const next={...p.value,attempts:(old?.attempts||0)+1}
   if(old){
    next.previous={checkedAt:old.checkedAt,bytes:old.bytes,stamps:old.stamps,
     romanStatus:old.roman.status,finkStatus:old.fink.status,gaiaStatus:old.gaia.status}
   }
   if(Buffer.byteLength(JSON.stringify(next))<=260000)entries[k]=next
  }
  await store.put(key,{...base,entries,checkedAt:new Date(clock()).toISOString()},tag)
  return summary()
 }
}
