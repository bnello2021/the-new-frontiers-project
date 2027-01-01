/** Private metadata cache. A public read can select an edition, never a storage path or feed URL. */
import {makePreparer,packetRoot,packetFormat,packetPath} from './lead-prep.mjs'
import {withBrief,withRubin} from '../public/brief-answer.mjs'
import {readFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {coverage,editionAt,editionKey} from './edition-time.mjs'
import {collect,date,iso} from './daily-sources.mjs'
import {advance,describe,due,earliestRetry,hasWatch,runQueries,downloadInfo} from './daily-ledger.mjs'
import {RequestError,validate} from './library.mjs'

const seed=JSON.parse(readFileSync('public/data/daily-seed.json','utf8'))
const root='frontiers/editions-v1/'
const head=root+'current.json.gz'
const storedPath=edition=>root+edition+'.json.gz'

export function memoryStore(){
 const cache=new Map()
 let id=0
 return {
  mode:'memory',
  async read(key){return cache.get(key)||null},
  async put(key,value,ifMatch){
   const old=cache.get(key)
   if(old?.tag!==ifMatch)throw Error('Outdated write')
   const tag=String(++id)
   cache.set(key,{tag,value})
   return tag
  }
 }
}
function remoteStore(){
 return {
  mode:'durable',
  async read(key){
   const {get}=await import('@vercel/blob')
   const response=await get(key,{access:'private',useCache:false,abortSignal:AbortSignal.timeout(5000)})
   if(!response)return null
   if(response.statusCode!==200||response.blob.size>6000000)throw Error('Unexpected stored metadata')
   const bin=await new Response(response.stream).arrayBuffer()
   const value=JSON.parse(gunzipSync(Buffer.from(bin),{maxOutputLength:24000000}).toString('utf8'))
   if(key.startsWith(packetRoot)){
    if(value.format!==packetFormat||packetPath(value.edition)!==key||!value.entries||typeof value.entries!=='object')throw Error('Invalid stored review')
   }else if(value.format!==1||!value.edition||!Array.isArray(value.changes))throw Error('Invalid stored edition')
   return {value,tag:response.blob.etag}
  },
  async put(key,value,ifMatch){
   const {put}=await import('@vercel/blob')
   const bytes=gzipSync(JSON.stringify(value))
   if(bytes.length>6000000)throw Error('Oversize edition')
   const sent=await put(key,bytes,{access:'private',contentType:'application/gzip',addRandomSuffix:false,
    ...(ifMatch?{ifMatch,allowOverwrite:true}:{allowOverwrite:false}),abortSignal:AbortSignal.timeout(6500)})
   if(!sent.etag)throw Error('Missing ETag')
   return sent.etag
  }
 }
}

// Keep logs useful without publishing request URLs, credentials or upstream messages.
const diagnostic=(stage,error)=>console.warn('Daily history',stage,error?.constructor?.name||'Failure')
const fallback=(state,reason)=>({state,storage:'snapshot',notice:reason})
const grace=120_000
// Give slow archives more time on the server while reserving at least 15 seconds
// of the 75-second function budget for encoding, the conditional write and response.
export const scheduledBudget=(start,now)=>Math.max(1000,Math.min(54000,start+60000-now))
function collectEdition(prior,start,trigger){
 const timeout=trigger==='scheduled'?scheduledBudget(start,Date.now()):38000
 return runQueries(prior,start,(name,from,to,options)=>collect(name,from,to,{...options,timeout}))
}
export function makeReader({store,clock=Date.now,sample=seed,query=collectEdition,scheduleFirst=false}){
 let waiting=null,last=null,expires=0
 const serve=(state,notice)=>({state,storage:store.mode,...notice?{notice}:{}})
 async function load(now,trigger){
  if(!store)return fallback(sample,'Dated release copy. Persistent history is unavailable here.')
  let cached
  try{cached=await store.read(head)}catch(error){diagnostic('read',error);return fallback(last?.state||sample,'Could not read the shared history. Showing the last accessible edition.')}
  const old=cached?.value||sample,target=editionAt(now),same=editionKey(old)===target.editionId
  // A newly opened tab must not race the scheduler. Clients receive the last
  // real edition and a short recheck time until the writer commits.
  const pending=(state,refreshState,notice,until)=>({
   ...serve(state,notice),refreshState,pendingEditionId:target.editionId,
   checkAgainAt:iso(Math.min(until,now+15000))
  })
  const busy=state=>pending(state,'collecting','A refresh is in progress. Showing the last saved edition.',state.busyUntil)
  if(old.busyUntil>now)return busy(old)
  if(Date.parse(coverage(old).endExclusive)>Date.parse(target.scheduledAt))return serve(old)
  if(cached&&!old.busyUntil&&!due(old,now).length)return serve(old)
  const fallbackAt=Date.parse(target.scheduledAt)+grace
  if(scheduleFirst&&trigger!=='scheduled'&&!same&&now<fallbackAt){
   return pending(old,'waiting','The next edition is due. Waiting for the scheduled check. Showing the last saved edition.',fallbackAt)
  }
  // One conditional writer for all page, API and MCP requests. A failed request releases its lease by expiry.
  let lease
  try{
   const pending=old.pending?.id===target.editionId?old.pending:{id:target.editionId,at:iso(now),trigger}
   lease=await store.put(head,{...old,pending,busyUntil:now+85000},cached?.tag)
  }catch(error){
   try{
    const winner=await store.read(head)
    if(winner?.value.busyUntil>now)return busy(winner.value)
    if(winner?.value&&winner.value.at!==old.at)return serve(winner.value)
   }catch{}
   diagnostic('lease',error)
   return fallback(old,'History is temporarily read-only. Showing the last saved edition.')
  }
  try{
   // Archive the previous edition before rotating. A retry after a crash must find an identical archive.
   if(!same){
    const path=storedPath(editionKey(old))
    const frozen={...old,frozenSha256:downloadInfo(old).sha256,registry:{},history:[]}
    delete frozen.pending
    delete frozen.busyUntil
    try{await store.put(path,frozen)}catch{
     const saved=await store.read(path)
     if(saved?.value.at!==frozen.at||downloadInfo(saved.value).sha256!==frozen.frozenSha256)
      throw Error('Archive conflict')
    }
   }
   // On first deployment recheck the dated seed from the server without announcing its records twice.
   const prior=(!cached||old.busyUntil&&!old.firstAttemptAt)&&same?{...old,sources:Object.fromEntries(Object.entries(old.sources).map(([k,v])=>[k,{...v,health:'unavailable',attempts:0,tried:'2000-01-01T00:00:00.000Z'}]))}:old
   const reports=await query(prior,now,trigger)
   const fresh=advance(prior,reports,now,trigger)
   fresh.at=iso(clock())
   await store.put(head,fresh,lease)
   return serve(fresh)
  }catch(error){
   diagnostic('commit',error)
   return fallback(old,'Refresh could not be committed. The saved edition is still available.')
  }
 }
 return async function edition(params={},trigger='reader'){
  const now=clock()
  // If a tab is already reading the old copy, await it, then let a scheduled
  // request bypass the waiting response, including in a shared function process.
  if(trigger==='scheduled'&&waiting)await waiting
  if(!last||expires<=now||(trigger==='scheduled'&&last.notice)){
   waiting??=load(now,trigger).then(result=>{
    last=result
    const retry=earliestRetry(result.state)
    expires=Math.min(Date.parse(editionAt(now).nextUpdateAt),now+(result.notice?15000:300000),retry>now?retry:Infinity,Date.parse(result.checkAgainAt)||Infinity)
    return last
   }).finally(()=>{waiting=null})
   await waiting
  }
  let {state,storage,notice}=last
  // A legacy UTC permalink always wins. On later days a plain date is a
  // convenience alias for the newest available issue on that Eastern date.
  const current=editionKey(state)
  let requested=params.date
  if(requested?.length===10&&requested!==current&&!state.history.some(row=>editionKey(row)===requested)){
   requested=requested===state.edition?current:editionKey(state.history.find(row=>row.date===requested)||{})||requested
  }
  if(requested&&requested!==current){
   if(requested===last.pendingEditionId)throw new RequestError('Edition in progress. Try the current brief again shortly.',503)
   if(!store||!state.history.some(row=>editionKey(row)===requested))throw new RequestError('No saved edition for this ID. See view=history.',404)
   const record=await store.read(storedPath(requested)).catch(error=>{diagnostic('archive',error);return null})
   if(!record||editionKey(record.value)!==requested)throw new RequestError('Edition temporarily unavailable.',503)
   const index=state.history.findIndex(row=>editionKey(row)===requested)
   const expected=state.history[index].frozenSha256||record.value.frozenSha256
   if(expected&&(record.value.frozenSha256&&expected!==record.value.frozenSha256||downloadInfo(record.value).sha256!==expected))
    throw new RequestError('Stored edition failed its freeze check.',503)
   state={...record.value,...expected?{frozenSha256:expected}:{},
    ...params.view==='history'?{history:state.history.slice(index+1)}:{}}
   storage='archive'
   notice='Historical edition. Check the current edition for newer observations.'
  }
  if(params.view==='edition'){
   if(storage==='snapshot')throw new RequestError('Only a fallback snapshot is available. Try the dated download later.',503)
   return describe(state,params,storage)
  }
  const output=describe(state,params,storage)
  if(params.pin&&params.pin!==output.pageKey)throw new RequestError('Edition or list changed. Restart pagination at offset zero without a pin.',409)
  if(last.refreshState&&!requested){
   const {refreshState,pendingEditionId,checkAgainAt}=last
   return {...output,notice,refreshState,pendingEditionId,checkAgainAt}
  }
  return notice?{...output,notice}:output
 }
}
function backend(){
 if(process.env.VERCEL_ENV==='production')return process.env.BLOB_READ_WRITE_TOKEN||process.env.BLOB_STORE_ID?remoteStore():null
 return process.env.FRONTIERS_OFFLINE==='1'?null:memoryStore()
}
const repository=backend()
// Review clients only read previously committed bytes. There is no call to
// the recovery writer, archives, model providers or public brokers here.
export function makeLeadReader(store){
 return async function readEdition(id){
  if(!store)return null
  const current=await store.read(head)
  if(!current)return null
  const state=current.value
  if(!id||id===editionKey(state))return {state,storage:store.mode}
  const entry=state.history.find(h=>editionKey(h)===id)
  if(!entry)throw new RequestError('No saved edition with this ID.',404)
  const copy=await store.read(storedPath(id))
  if(!copy||editionKey(copy.value)!==id)throw new RequestError('Historical edition unavailable.',503)
  const seal=entry.frozenSha256||copy.value.frozenSha256
  if(seal&&downloadInfo(copy.value).sha256!==seal)throw new RequestError('Historical checksum mismatch.',503)
  return {state:copy.value,storage:'archive'}
 }
}
export const readLeadEdition=makeLeadReader(repository)
export const prepareLeads=makePreparer({store:repository,readEdition:readLeadEdition})
export async function readPrepared(id){
 if(!repository||repository.mode!=='durable')return null
 return (await repository.read(packetPath(id)))?.value||null
}
// Read only the most recent complete target sweep. Polling /rubin must never
// become an extra scheduler, writer or an arbitrary lookup against the brokers.
export async function rubinObjectList(){
 if(!repository)return null
 const entry=await repository.read(head)
 const s=entry?.value?.sources
 const targets=s?.alerce?.currentTargets
 return targets?{...targets,gridVisits:s.sky?.gridVisits}:null
}
const resolveToday=makeReader({store:repository,scheduleFirst:process.env.VERCEL_ENV==='production'&&!!process.env.CRON_SECRET})
// Internal feed renderer. The public JSON interface has a separate, validated list of views.
export const scheduledRead=()=>resolveToday({},'scheduled')
export const digestSource=()=>resolveToday({view:'digest'})
export async function answerWithEdition(result){
 if(result.id==='rubin-live'){
  const {rubinAlerts}=await import('./live-rubin.mjs')
  if(result.watch&&!hasWatch(result.watch))return {...result,answer:'That watch is unavailable. '+result.answer}
  return withRubin(result,await rubinAlerts({limit:1,...result.watch?{watch:result.watch}:{}}))
 }
 if(result.id!=='daily')return result
 try{return withBrief(result,await today(result.watch?{watch:result.watch}:{}))}
 catch{return {...result,health:'unavailable',answer:'Daily check unavailable. '+result.answer}}
}
export async function today(input,asText=false){
 const params=validate('today',input,asText)
 if(params.pin&&(!params.date||!['changes','work','sources','watch','history'].includes(params.view)))throw new RequestError('Use pin with a date and a list view.')
 if(params.watch&&!hasWatch(params.watch))throw new RequestError('Unknown watch. See view=watch or use an RF record ID.',404)
 const day=params.date?.slice(0,10)
 if(day&&(!Number.isFinite(Date.parse(day))||date(Date.parse(day))!==day))throw new RequestError('Use a real edition date.')
 if(params.view==='edition'&&!params.date)throw new RequestError('Use a specific editionId from view=history for a full edition.')
 if((params.limit||params.offset!==undefined)&&(!params.view||['summary','brief','edition'].includes(params.view)))throw new RequestError('Choose a list view to paginate.')
 if(params.watch&&['sources','watch','history','edition'].includes(params.view))throw new RequestError('Use watch with summary, brief, changes or work.')
 return resolveToday(params)
}
