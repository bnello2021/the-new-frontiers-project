import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {makeRefresh} from '../api/refresh.js'
import {makeReader,memoryStore,today} from '../lib/today.mjs'
import {editionAt} from '../lib/edition-time.mjs'
import {advance,describe,initial,downloadInfo,runQueries} from '../lib/daily-ledger.mjs'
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
