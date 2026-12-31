import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cacheSeconds,editionAt,editionKey,nextEdition} from '../lib/edition-time.mjs'
import {DAY,iso,collect,providers} from '../lib/daily-sources.mjs'
import {advance,describe,due,editionFile,runQueries} from '../lib/daily-ledger.mjs'
import {makeReader,memoryStore,today} from '../lib/today.mjs'
import {atom} from '../api/digest.js'
import {withBrief} from '../public/brief-answer.mjs'

const seed=JSON.parse(readFileSync('public/data/daily-seed.json','utf8'))
const am=Date.parse('2026-12-28T13:00:00Z'),pm=Date.parse('2026-12-29T01:00:00Z')
const keys=Object.keys(providers)
const HOUR=3600000
const clean=(time,rows=[])=>({checked:iso(time),partial:false,scanned:rows.length,rows,from:iso(time-12*HOUR),urls:[]})
const empty=time=>Object.fromEntries(keys.map(k=>[k,clean(time)]))
const toBytes=file=>Buffer.from(JSON.stringify(file)+'\n')
const sha=file=>createHash('sha256').update(toBytes(file)).digest('hex')

test('8 AM and 8 PM are Eastern in winter and summer, including both clock changes',()=>{
 for(const [time,key,duration] of [
  ['2026-12-28T13:00Z','2026-12-28-am',12],
  ['2026-12-29T01:00Z','2026-12-28-pm',12],
  ['2027-03-14T12:00Z','2027-03-14-am',11],
  ['2027-03-15T00:00Z','2027-03-14-pm',12],
  ['2027-07-05T00:00Z','2027-07-04-pm',12],
  ['2027-11-07T13:00Z','2027-11-07-am',13],
  ['2028-01-01T01:00Z','2027-12-31-pm',12],
  ['2028-02-29T13:00Z','2028-02-29-am',12]
 ]){
  const at=Date.parse(time),before=editionAt(at-1),issue=editionAt(at)
  assert.equal(issue.editionId,key)
  assert.equal(issue.timeZone,'America/New_York')
  assert.equal(issue.scheduledAt,iso(at))
  assert.equal(issue.window.start,iso(at-duration*HOUR))
  assert.equal(issue.window.endExclusive,iso(at))
  assert.equal(before.nextUpdateAt,iso(at))
  assert.notEqual(issue.editionId,before.editionId)
  assert.equal(editionAt(Date.parse(issue.nextUpdateAt)-1).editionId,key)
 }
})
test('a UTC date change before 8 PM ET cannot issue an early brief or extend a stale response',()=>{
 const state=advance(seed,empty(am),am)
 const midnight=Date.parse('2026-12-29T00:00:00Z')
 assert.deepEqual(due(state,midnight),[])
 assert.deepEqual(due(state,pm-1),[])
 assert.deepEqual(due(state,pm),keys)
 assert.equal(cacheSeconds(state,midnight),600)
 assert.equal(cacheSeconds(state,pm-500),0)
 assert.equal(cacheSeconds(state,pm+1),0)
 assert.equal(cacheSeconds({...state,notice:'in progress'},am),15)
 assert.equal(cacheSeconds({...state,health:'partial'},am),120)
 assert(cacheSeconds(state,pm-60000)<60)
})
test('a reader keeps both issues, legacy bytes, filters and distinct Atom identities over two cutoffs',async()=>{
 let time=am,reads=0
 const store=memoryStore(),key='frontiers/editions-v1/current.json.gz'
 await store.put(key,structuredClone(seed))
 const reader=makeReader({store,clock:()=>time,query:async(_,when)=>{reads++;return empty(when)}})
 const morning=await reader()
 assert.equal(morning.window.start,iso(Date.parse(seed.edition)))
 assert.equal(morning.window.endExclusive,iso(am))
 assert.equal(morning.nextUpdateAt,iso(pm))
 assert.equal(morning.readAt,iso(am))
 const pinned=await reader({date:morning.editionId})
 assert(pinned.links.today.endsWith('?date='+morning.editionId))
 assert(pinned.links.watches.endsWith('&date='+morning.editionId))
 assert(morning.download.url.endsWith('='+morning.editionId))
 time=pm-1
 assert.equal((await reader()).readAt,morning.readAt)
 assert.equal(reads,1)
 time=pm
 const evening=await reader()
 assert.equal(evening.editionId,'2026-12-28-pm')
 assert.equal(evening.window.start,morning.window.endExclusive)
 assert.equal(evening.window.endExclusive,iso(pm))
 assert.notEqual(evening.download.url,morning.download.url)
 assert.notEqual(evening.download.sha256,morning.download.sha256)
 assert.equal((await reader({date:seed.edition})).readAt,seed.at)
 assert.deepEqual(await reader({date:seed.edition,view:'edition'}),editionFile(seed))
 assert.equal((await reader({date:morning.editionId})).storage,'archive')
 const saved=await reader({date:morning.editionId,watch:'R18'})
 assert(saved.links.changes.endsWith('&watch=R18&date='+morning.editionId))
 assert.equal(saved.download.sha256,morning.download.sha256)
 const file=await reader({date:morning.editionId,view:'edition'})
 assert.equal(file.format,'newfrontiers.edition/2')
 assert.equal(sha(file),morning.download.sha256)
 assert.equal(toBytes(file).length,morning.download.bytes)
 assert.deepEqual(file.window,morning.window)
 assert.equal(file.slot,'am')
 assert(!('history' in file||'registry' in file))
 const feed=atom(await reader({view:'digest'}))
 const ids=[...feed.matchAll(/<entry><id>([^<]+)<\/id>/g)].map(r=>r[1])
 assert.equal(new Set(ids).size,3)
 assert(ids.some(id=>id.endsWith(morning.editionId)))
 assert(ids.some(id=>id.endsWith(evening.editionId)))
 const answer=withBrief({},evening)
 assert.equal(answer.editionId,evening.editionId)
 assert.match(answer.answer,/8 p\.m\. ET/)
 time=am+DAY
 const later=await reader()
 assert.equal(later.editionId,'2026-12-29-am')
 assert.equal(later.window.start,evening.window.endExclusive)
 assert.equal((await reader({date:later.edition})).editionId,later.editionId)
 time=pm+DAY
 const after=await reader()
 assert.equal((await reader({date:later.edition})).editionId,after.editionId)
 assert.equal((await reader({date:later.editionId})).readAt,later.readAt)
 assert.deepEqual((await reader({view:'history'})).items.map(editionKey),[after.editionId,later.editionId,evening.editionId,morning.editionId,seed.edition])
 assert.equal(reads,4)
})
test('a missed session is included in the next real check and retries keep the same window',()=>{
 const first=advance(seed,empty(am),am)
 const late=am+DAY
 const later=advance(first,{...empty(late),arxiv:null},late)
 assert.equal(later.history.length,first.history.length+1)
 assert.equal(later.window.start,iso(am))
 assert.equal(later.window.endExclusive,iso(late))
 assert(!later.history.some(row=>row.editionId==='2026-12-28-pm'))
 const retry=late+45*60000
 assert.deepEqual(due(later,retry),['arxiv'])
 assert.equal(describe(later).retryAt,iso(retry))
 assert.equal(cacheSeconds(describe(later),retry-1000),0)
 const final=advance(later,{arxiv:clean(retry)},retry)
 assert.deepEqual(final.window,later.window)
 assert.equal(describe(final).retryAt,null)
 assert.equal(final.history.length,later.history.length)
 const big=nextEdition(final,late+30*DAY)
 assert.equal(big.gap,true)
 assert.equal(Date.parse(big.window.endExclusive)-Date.parse(big.window.start),14*DAY)
})
test('hourly MAST totals use separate, precise intervals across midnight and reject bad bins',async()=>{
 const hour=t=>40587*24+t/HOUR
 const results=rows=>async url=>{
  const sql=new URL(url).searchParams.get('QUERY')
  assert(sql.includes('p.releasedate>='+(am/DAY+40587)+' AND p.releasedate<'+((am+DAY)/DAY+40587)))
  return JSON.stringify({metadata:['collection','hournumber','n'].map(name=>({name})),data:rows})
 }
 const periods=[pm,am+DAY].map(t=>({id:editionAt(t).editionId,...editionAt(t).window}))
 const checked=await collect('census',am,am+DAY,{periods,request:results([
  ['HST',hour(am),3],['HST',hour(pm-HOUR),4],['JWST',hour(pm),8],['ROMAN',hour(am+DAY-HOUR),7]
 ])})
 assert.deepEqual(checked.rows,[{...periods[0],roman:0,hst:7,jwst:0},{...periods[1],roman:7,hst:0,jwst:8}])
 const row=['HST',hour(am),1]
 for(const bad of [[['HST',hour(am+DAY),1]], [row,row], [['HST',hour(am),-1]]]){
  await assert.rejects(collect('census',am,am+DAY,{periods,request:results(bad)}))
 }
})
test('queries overlap released metadata, include midday items, and compare the same intervals only once',async()=>{
 const note=when=>({id:'arxiv:9000.12345',created:iso(when),updated:iso(when),revision:'v1',source:'https://arxiv.org/abs/9000.12345',title:'Webb galaxy',observatories:['jwst']})
 const table=(url,values)=>({urls:[url],rows:values,scanned:values.length,partial:false})
 const runs=[]
 const stub=async(k,start,end,options)=>{
  runs.push([k,start,end])
  if(k==='census'){
   const seen=new Set()
   const rows=options.periods.map(p=>{
    assert(!seen.has(Date.parse(p.start)),'duplicate census start')
    seen.add(Date.parse(p.start))
    const prior=seed.sources.census.counts.find(r=>r.id===p.id)
    return {...p,roman:prior?.roman||0,hst:prior?.hst??(end===pm?2:1),jwst:prior?.jwst||0}
   })
   return table('https://example.org',rows)
  }
  return table('https://example.org',k==='arxiv'&&end>=pm?[note(am+HOUR)]:[])
 }
 const earlier=advance(seed,await runQueries(seed,am,stub),am)
 assert.equal(earlier.changes.length,0)
 assert.equal(describe(earlier).releases.total,1)
 const current=advance(earlier,await runQueries(earlier,pm,stub),pm)
 assert.equal(current.changes.length,2)
 assert.equal(current.changes.find(r=>r.kind==='paper').late,false)
 assert.equal(current.changes.find(r=>r.kind==='backfill').id,'backfill:'+earlier.editionId)
 assert.equal(describe(current).releases.total,2)
 assert.equal(runs.length,2*keys.length)
 assert.equal(runs.find(r=>r[0]==='images')[1],Date.parse(seed.sources.images.from))
 assert.deepEqual(runs.filter(r=>r[2]===pm).map(r=>r[0]).sort(),[...keys].sort())
 const after=advance(current,await runQueries(current,am+DAY,stub),am+DAY)
 assert.equal(after.changes.filter(r=>r.kind==='paper').length,0)
})
test('only real dates with a supported suffix can select an edition',async()=>{
 for(const date of ['2026-02-30-am','2026-12-28-morning','2026-12-28-AM','2026-12-28-08','2026-12-28-pm/extra','../previous']){
  await assert.rejects(today({date}),{status:400})
 }
})
