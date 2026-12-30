import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {makeRefresh} from '../api/refresh.js'
import {makeReader,memoryStore,today,scheduledBudget} from '../lib/today.mjs'
import {editionAt,cacheSeconds} from '../lib/edition-time.mjs'
import {advance,describe,initial,downloadInfo,runQueries,due} from '../lib/daily-ledger.mjs'
import {iso,DAY,providers} from '../lib/daily-sources.mjs'
import {atom} from '../api/digest.js'
import {withBrief} from '../public/brief-answer.mjs'
import {validate} from '../lib/library.mjs'

const start=Date.parse('2026-12-29T13:00:00Z'),minute=60_000
const report=(now,rows=[])=>({rows,checked:iso(now),scanned:rows.length,urls:[]})
const reports=now=>Object.fromEntries(Object.keys(providers).map(id=>[id,report(now,id==='census'?[{
 id:editionAt(now).editionId,...editionAt(now).window,hst:3,jwst:0,roman:1
}]:[])]))
const secret='unit-test-only'
const call=async(handler,auth='Bearer '+secret,method='GET')=>{
 const res={setHeader(k,v){this[k]=v},end(b){this.data=JSON.parse(b)}}
 await handler({method,headers:{authorization:auth}},res)
 assert.match(res['Cache-Control'],/no-store/)
 return res
}
test('production UTC schedule reaches each 8 o’clock Eastern boundary and skips the inactive hour through both clock changes',async()=>{
 const jobs=JSON.parse(read('vercel.json')).crons
 assert.equal(jobs.length,1)
 assert.equal(jobs[0].path,'/api/refresh')
 const [minutes,hours,...calendar]=jobs[0].schedule.split(' ')
 assert.deepEqual(calendar,['*','*','*'])
 assert.deepEqual(minutes.split(',').map(Number),[0,5,47])
 const utcHours=hours.split(',').map(Number)
 for(const scheduled of [start,Date.parse('2027-03-14T12:00:00Z'),Date.parse('2027-11-07T00:00:00Z'),Date.parse('2027-11-08T01:00:00Z')]){
  for(const min of [0,5,47,107,167]){
   const when=new Date(scheduled+min*minute)
   assert.equal(editionAt(+when).scheduledAt,iso(scheduled))
   assert(utcHours.includes(when.getUTCHours()))
   assert(minutes.split(',').map(Number).includes(when.getUTCMinutes()))
  }
 }
 const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',dateStyle:'short',timeStyle:'short'})
 for(let d=0;d<366;d++){
  const matches=[]
  for(const hour of hours.split(',').map(Number)){
   const now=Date.UTC(2027,0,1+d,hour),issue=editionAt(now)
   if(issue.scheduledAt===iso(now))matches.push(eastern.format(now))
  }
  assert.equal(matches.length,2)
  assert(matches.some(t=>t.endsWith('8:00 AM')))
  assert(matches.some(t=>t.endsWith('8:00 PM')))
 }
 let now=start-3600000,attempts=0
 const handler=makeRefresh({secret,clock:()=>now,read:()=>{attempts++}})
 assert.equal((await call(handler)).data.status,'outside Eastern window')
 now=Date.parse('2027-03-14T13:00:00Z')
 assert.equal((await call(handler)).data.status,'outside Eastern window')
 assert.equal(attempts,0)
})
test('only an authenticated GET can invoke the refresh handler and only a durable current save is successful',async()=>{
 let calls=0
 const read=async()=>{calls++;return {storage:'snapshot',editionId:editionAt(start).editionId}}
 const settings={read,clock:()=>start,secret},handler=makeRefresh(settings)
 for(const auth of ['','Bearer','Bearer unit-test-onlY'])assert.equal((await call(handler,auth)).statusCode,401)
 assert.equal((await call(makeRefresh({...settings,secret:''}),'Bearer ')).statusCode,401)
 assert.equal((await call(handler,'','POST')).statusCode,405)
 assert.equal(calls,0)
 assert.equal((await call(handler)).statusCode,503)
 assert.equal((await call(makeRefresh({...settings,read:async()=>{throw Error('omitted')}}))).statusCode,503)
})
test('two unattended cutoffs write exactly once each, preserving the frozen download and detecting later changes',async()=>{
 let now=start,calls=0
 const store=memoryStore()
 store.mode='durable'
 const reader=makeReader({store,clock:()=>now,query:async(_,t)=>{calls++;return reports(t)}})
 const handler=makeRefresh({secret,clock:()=>now,read:()=>reader({},'scheduled')})
 const morning=await call(handler)
 assert.equal(morning.statusCode,200)
 assert.equal(morning.data.firstTrigger,'scheduled')
 for(const delta of [5,47]){
  now=start+delta*minute
  assert.equal((await call(handler)).data.sha256,morning.data.sha256)
 }
 assert.equal(calls,1)
 now=start+12*3600000
 const pm=await call(handler)
 assert.equal(pm.data.editionId,'2026-12-29-pm')
 assert.equal(calls,2)
 const date=morning.data.editionId
 assert.equal((await reader({date})).frozenSha256,morning.data.sha256)
 assert.equal((await reader({view:'history'})).items[1].frozenSha256,morning.data.sha256)
 const frozen=await store.read('frontiers/editions-v1/'+date+'.json.gz')
 frozen.value.changes.push({id:'changed',watches:[]})
 await assert.rejects(reader({date,view:'edition'}),e=>e.status===503)
})
for(const failed of ['census','arxiv']){
 test('a '+failed+' retry keeps the first check and shows the actual time of the archive total',async()=>{
  let now=start
  const reader=makeReader({store:memoryStore(),clock:()=>now,query:async(_,t)=>{
   now+=7500
   return t===start?{...reports(now),[failed]:null}:{[failed]:reports(now)[failed]}
  }})
  const first=await reader({},'scheduled')
  now=start+46*minute
  const second=await reader()
  assert.equal(second.lateMinutes,0)
  assert.equal(second.firstTrigger,'scheduled')
  assert.equal(second.firstAttemptAt,iso(start))
  assert.equal(second.lastSavedAt,iso(now))
  assert.equal(second.readAt,second.lastSavedAt)
  assert.notEqual(second.download.sha256,first.download.sha256)
  const actual=failed==='census'?iso(now):first.archiveCheckedAt
  assert.equal(second.archiveCheckedAt,actual)
  const history=(await reader({view:'history'})).items[0]
  assert.equal(history.lateMinutes,0)
  assert.equal(history.archiveCheckedAt,actual)
  for(const response of [atom(await reader({view:'digest'})),withBrief({},second).answer]){
   for(const word of [iso(start),iso(now),actual])assert(response.includes(word))
   assert(!response.includes('46 min after'))
  }
 })
}
const image=(i,n=40)=>({id:'hst:'+i,observatories:['hst'],target:'field',product:'p'+i,title:'x'.repeat(n),released:iso(start-120000),level:2})
test('pinned pages survive rotation, detect changed results and preserve the selected watch and page size',async()=>{
 const store=memoryStore()
 let now=start
 const reader=makeReader({store,clock:()=>now,query:async(_,t)=>t===start?{
  ...reports(t),arxiv:null,images:report(t,[image(1),image(2),image(3)])
 }:reports(t)})
 const opts={view:'changes',watch:'hst',limit:1}
 const first=await reader(opts)
 const follow=r=>reader(validate('today',Object.fromEntries(new URL(r.next).searchParams),true))
 const second=await follow(first)
 assert.equal(second.editionId,first.editionId)
 assert.equal(second.watch,'hst')
 assert.equal(second.items.length,1)
 assert.notEqual(second.items[0].id,first.items[0].id)
 assert.equal((await follow(second)).next,null)
 now+=46*minute
 await assert.rejects(follow(first),e=>e.status===409)
 const fresh=await reader(opts)
 const history=await reader({view:'history',limit:1})
 now=start+12*3600000
 assert.equal((await follow(fresh)).items[0].id,second.items[0].id)
 assert.equal((await follow(history)).items.length,1)
 await assert.rejects(today({view:'changes',pin:first.pageKey}),e=>e.status===400)
})
test('five days of arXiv overlap survive a weekend and do not change other source windows',async()=>{
 const current=advance(initial(),reports(start),start)
 const windows={}
 const now=start+12*3600000
 await runQueries(current,now,async(key,from)=>{windows[key]=from;return report(now)})
 assert.equal(windows.arxiv,start-5*DAY)
 assert.equal(windows.census,start-3*DAY)
})
test('a very large result stays downloadable and defers excess rows without recording them as seen',()=>{
 const rows=Array.from({length:4000},(_,i)=>image(i,1150))
 const state=advance(initial(),{...reports(start),images:report(start,rows)},start)
 const check=describe(state).checks.find(c=>c.id==='images')
 assert.equal(check.status,'sample')
 assert.equal(check.partialReason,'edition byte limit')
 assert(check.omitted>0)
 assert.equal(state.changes.length+check.omitted,rows.length)
 assert.equal(Object.keys(state.registry.images).length,state.changes.length)
 assert(downloadInfo(state).bytes<4_200_000)
 const later=advance(state,{...reports(start+DAY),images:report(start+DAY,rows)},start+DAY)
 assert.equal(later.changes.length,check.omitted)
 assert(later.changes.every(row=>row.late))
 assert.equal(new Set([...state.changes,...later.changes].map(t=>t.id)).size,rows.length)
})

test('a real visitor just before the scheduler sees the prior edition without acquiring a lease',async()=>{
 const before=start-12*60*minute
 let now=before,queries=0
 const store=memoryStore()
 store.mode='durable'
 const reader=makeReader({store,clock:()=>now,scheduleFirst:true,query:async(_,t)=>{queries++;return reports(t)}})
 const first=await reader({},'scheduled')
 assert.equal(first.firstTrigger,'scheduled')
 now=start+19_881
 const waiting=await reader()
 assert.equal(waiting.editionId,first.editionId)
 assert.equal(waiting.refreshState,'waiting')
 assert.equal(waiting.pendingEditionId,editionAt(now).editionId)
 assert.equal(waiting.checkAgainAt,iso(now+15000))
 assert(cacheSeconds(waiting,now)<=15)
 assert.equal(withBrief({},waiting).checkAgainAt,waiting.checkAgainAt)
 await assert.rejects(reader({date:waiting.pendingEditionId}),e=>e.status===503)
 assert.equal(queries,1)
 assert.equal((await store.read('frontiers/editions-v1/current.json.gz')).value.busyUntil,undefined)
 now=start+20_000
 const saved=await call(makeRefresh({secret,clock:()=>now,read:()=>reader({},'scheduled')}))
 assert.equal(saved.statusCode,200)
 assert.equal(saved.data.firstTrigger,'scheduled')
 assert.equal(saved.data.firstAttemptAt,iso(now))
 assert.equal(queries,2)
 const current=await reader()
 assert.equal(current.editionId,waiting.pendingEditionId)
 assert.equal(current.refreshState,undefined)
 assert.equal(current.notice,undefined)
 assert.equal((await reader({date:first.editionId})).frozenSha256,first.download.sha256)
})
test('a tab and scheduled check in the same process do not share a stale waiting response',async()=>{
 let now=start,calls=0,unblock
 const store=memoryStore()
 const original=store.read
 const block=new Promise(resolve=>{unblock=resolve})
 store.read=async key=>{await block;return original(key)}
 const reader=makeReader({store,clock:()=>now,scheduleFirst:true,query:async(_,t)=>{calls++;return reports(t)}})
 const early=reader()
 const cron=reader({},'scheduled')
 unblock()
 assert.equal((await early).refreshState,'waiting')
 assert.equal((await cron).firstTrigger,'scheduled')
 assert.equal(calls,1)
})
test('if the scheduler misses a cutoff, a reader can recover at exactly two minutes',async()=>{
 let now=start+119_000,calls=0
 const store=memoryStore()
 const reader=makeReader({store,clock:()=>now,scheduleFirst:true,query:async(_,t)=>{calls++;return reports(t)}})
 assert.equal((await reader()).checkAgainAt,iso(start+120_000))
 assert.equal(calls,0)
 now+=1000
 const recovered=await reader()
 assert.equal(recovered.firstTrigger,'reader')
 assert.equal(recovered.firstAttemptAt,iso(now))
 assert.equal(recovered.lateMinutes,2)
 assert.equal(calls,1)
 assert.equal((await reader({},'scheduled')).download.sha256,recovered.download.sha256)
 assert.equal(calls,1)
})
test('the second worker acknowledges an active writer without claiming the new issue is saved',async()=>{
 let now=start,started,finish,calls=0
 const store=memoryStore()
 store.mode='durable'
 const active=new Promise(resolve=>{started=resolve})
 const writing=new Promise(resolve=>{finish=resolve})
 const settings={store,scheduleFirst:true,clock:()=>now,query:async(_,t)=>{calls++;started();await writing;return reports(t)}}
 const first=makeReader(settings),second=makeReader(settings)
 const pending=first({},'scheduled')
 await active
 const response=await call(makeRefresh({secret,clock:()=>now,read:()=>second({},'scheduled')}))
 assert.equal(response.statusCode,202)
 assert.equal(response.data.status,'collecting')
 assert.equal(response.data.pendingEditionId,editionAt(start).editionId)
 assert.notEqual(response.data.editionId,response.data.pendingEditionId)
 finish()
 const complete=await pending
 assert.equal((await second({},'scheduled')).download.sha256,complete.download.sha256)
 assert.equal(calls,1)
})
test('all three scheduled recovery windows retry only failed sources and preserve the original start',async()=>{
 const store=memoryStore()
 store.mode='durable'
 let now=start+20_000
 const attempts=[]
 const reader=makeReader({store,scheduleFirst:true,clock:()=>now,query:async(s,t)=>{
  const keys=due(s,t)
  attempts.push(keys)
  return Object.fromEntries(keys.map(key=>[key,key==='arxiv'&&attempts.length<4?null:reports(t)[key]]))
 }})
 const handler=makeRefresh({secret,clock:()=>now,read:()=>reader({},'scheduled')})
 for(const mins of [0,5,47,60,65,107,120,125,167,180,185,227]){
  now=start+mins*minute+20_000
  const r=await call(handler)
  if(![0,5,47,107,167].includes(mins)){
   assert.equal(r.data.status,'outside Eastern window')
   continue
  }
  assert.equal(r.data.firstAttemptAt,iso(start+20_000))
  assert.equal(r.data.health,mins===167?'ok':'partial')
  assert.equal(r.statusCode,200)
 }
 assert.deepEqual(attempts,[Object.keys(providers),['arxiv'],['arxiv'],['arxiv']])
 const current=await reader()
 assert.equal(current.firstTrigger,'scheduled')
 assert.equal(current.lateMinutes,0)
 assert.equal(current.lastSavedAt,iso(start+167*minute+20_000))
 assert.equal(current.archiveCheckedAt,iso(start+20_000))
 assert.equal(current.retryAt,null)
 assert.match(atom(await reader({view:'digest'})),/even without a visit/)
})
test('transient image continuation failures keep the first page, retry the original interval and deduplicate',async()=>{
 const first={...report(start,[image(1)]),partial:true,reason:'follow-up unavailable',from:iso(start-7*DAY),pages:[{}]}
 const prior=advance(initial(),{...reports(start),images:first},start,'scheduled')
 const retry=start+47*minute
 assert.deepEqual(due(prior,retry),['images'])
 assert.equal(describe(prior).retryAt,iso(start+45*minute))
 const failed=advance(prior,{images:null},retry,'scheduled')
 assert.equal(failed.sources.images.health,'sample')
 assert.equal(failed.sources.images.checked,iso(start))
 assert.equal(failed.changes.length,1)
 const recovered=await runQueries(failed,retry+60*minute,async(key,startAt,endAt)=>{
  assert.equal(key,'images')
  assert.equal(startAt,Date.parse(first.from))
  assert.equal(endAt,start)
  return report(retry+60*minute,[image(1),image(2)])
 })
 const done=advance(failed,recovered,retry+60*minute,'scheduled')
 assert.equal(done.sources.images.health,'ok')
 assert.deepEqual(done.changes.map(row=>row.id).sort(),['hst:1','hst:2'])
 assert.equal(describe(done).retryAt,null)
 for(const reason of ['saturated boundary','page limit','edition byte limit']){
  const limited=advance(initial(),{...reports(start),images:{...first,reason}},start,'scheduled')
  assert.equal(describe(limited).retryAt,null)
 }
})
test('scheduled requests reserve time for a final save after slow startup',()=>{
 assert.equal(scheduledBudget(start,start),54000)
 assert.equal(scheduledBudget(start,start+18000),42000)
 assert.equal(scheduledBudget(start,start+60000),1000)
})
