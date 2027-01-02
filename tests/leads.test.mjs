import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {makeRefresh} from '../api/refresh.js'
import {makeLeads} from '../lib/leads.mjs'
import {followUp} from '../lib/lead-followup.mjs'
import {exact,footprints,exampleState,identity,listGroups,rememberMatches,seed,sha} from '../lib/lead-core.mjs'
import {limitedRead,inspect,archiveLinks,gaiaCheck,finkCheck} from '../lib/lead-evidence.mjs'
import {makePreparer,readyStudy,packetPath,packetFormat} from '../lib/lead-prep.mjs'
import {makeLeadReader,memoryStore} from '../lib/today.mjs'
import {downloadInfo,describe,initial,watchDefinition} from '../lib/daily-ledger.mjs'
import {editionAt} from '../lib/edition-time.mjs'
import {productUrl} from '../lib/lead-roman.mjs'
import {lookup} from '../lib/library.mjs'
import {pageSelection} from '../public/ui.mjs'

const offline=makeLeads({load:async()=>null,offline:true})
const epoch=Date.parse('2027-01-02T01:00:00Z')
const day=86400000
const date=seed.editionId
const sample=listGroups(exampleState())
const ref=sample[0].item.selected
const studies=JSON.parse(read('public/data/lead-samples.json'))
const params=url=>Object.fromEntries(new URL(url).searchParams)
const store=()=>({...memoryStore(),mode:'durable'})
const original=(overrides={})=>({kind:'alert',title:'Synthetic visit',watches:['R19','R20'],fields:[],records:[{id:'RF0584'}],...ref,...overrides})
const row=(i=0,overrides={})=>original({diaSourceId:String(880000000000000001n+BigInt(i)),objectId:String(880010000000000001n+BigInt(i)),
 observed:new Date(epoch-3600000+i*60000).toISOString(),visit:String(2027010100001+i),...overrides})
function edition(changes,now=epoch,prior=initial()){
 const state={...initial(),...editionAt(now),at:new Date(now).toISOString(),changes,history:[],sources:{}}
 rememberMatches(state,prior)
 return state
}
const issue=state=>({editionId:state.editionId,storage:'durable',readAt:state.at})
const canned=(g,overrides={})=>({...studies[identity(sample[0])],capture:undefined,identity:identity(g),...overrides})

test('a review permalink selects its exact detection while library and work links retain their dialogs',()=>{
 for(const g of sample){
  const params=new URL(g.item.link).searchParams
  assert.deepEqual(pageSelection('leads',params),{kind:'review',record:g.item.id,source:g.item.source})
  assert.deepEqual(pageSelection('library',params),{kind:'record',record:g.item.id})
 }
 assert.deepEqual(pageSelection('leads',new URLSearchParams('record=RF0584')),{kind:'record',record:'RF0584'})
 assert.deepEqual(pageSelection('work',new URLSearchParams('task=W45')),{kind:'task',task:'W45'})
 assert.equal(pageSelection('leads',new URLSearchParams('date=2027-01-01-am&filter=new')),null)
})

test('the first two public Rubin editions produce exactly two new pairs from 52 position detections',async()=>{
 const q=await offline()
 assert.equal(q.storage,'example')
 assert.equal(q.reviewMode,'manual')
 assert.equal(q.download.sha256,'0a4f2d818c67550164a0e8b0430a6cea3d7ce3f39cb5a761640cb04a197c2f6f')
 assert.match(q.notice,/example/)
 assert.deepEqual(q.counts,{all:5,new:2,repeat:3,held:0,baseline:0,unknown:0})
 assert.deepEqual(q.items.slice(0,2).map(g=>g.id),['RF0584','RF0602'])
 assert.equal(q.items.reduce((n,g)=>n+g.detections,0),52)
 assert.equal(q.items.filter(g=>g.availability==='paired-images').length,2)
 assert.equal((await offline({filter:'repeat'})).total,3)
 assert.equal((await offline({filter:'new'})).total,2)
 assert.equal((await offline({filter:'held'})).total,0)
 const first=await offline({limit:1})
 assert.equal(first.nextOffset,1)
 const second=await offline(params(first.next),true)
 assert.equal(second.items[0].id,'RF0602')
 assert.equal(second.pageKey,first.pageKey)
 await assert.rejects(()=>offline({...params(first.next),filter:'repeat'},true),{status:409})
 assert.equal(await offline({source:ref.diaSourceId,record:'RF0584'}).then(x=>x.total),1)
})

test('anonymous first pass, independent audit and coordinator evidence are three distinct products',async()=>{
 for(const group of sample){
  const g=group.item
  const p=await offline(params(g.packet))
  const evidence=await offline(params(g.evidence))
  const audit=await offline(params(evidence.item.audit))
  assert.equal(p.filename,'field.txt')
  assert.equal(audit.filename,'audit.txt')
  for(const [d,key] of [[p,'blind'],[audit,'audit']]){
   assert.equal(d.stage,key)
   assert.equal(sha(d.text),d.sha256)
   assert.equal(Buffer.byteLength(d.text),d.bytes)
   assert.equal(evidence.item.review[key+'Sha256'],d.sha256)
   assert.equal(d.mode,'manual')
   assert.doesNotMatch(d.text,/https?:|[0-9]{7}|RF0|W4[45]|R19|R20|Claude|Gemini|@|2027-|skydex/i)
   assert(!('item' in d||'review' in d||'record' in d||'source' in d||'prior' in d))
  }
  assert(!audit.image)
  assert.equal(evidence.item.detectionsInEdition.length,g.detections)
  assert.equal(evidence.item.source,g.source)
  if(g.category==='new'){
   const bytes=Buffer.from(p.image.base64,'base64')
   assert.equal(sha(bytes),p.image.sha256)
   assert.equal(bytes.length,p.image.bytes)
   assert.equal(bytes.readUInt32BE(16),562)
   assert.equal(bytes.readUInt32BE(20),136)
   assert.equal(evidence.item.plate.sha256,p.image.sha256)
   assert(!JSON.stringify(evidence).includes('base64'))
   let idx=8,chunks=[]
   while(idx<bytes.length){
    chunks.push(bytes.toString('ascii',idx+4,idx+8))
    idx+=bytes.readUInt32BE(idx)+12
   }
   assert.equal(idx,bytes.length)
   assert.deepEqual(chunks,['IHDR','IDAT','IEND'])
   const t=evidence.item.checks
   assert.equal(t.fink.status,'same-detection')
   assert.equal(t.roman.status,'pixels')
   assert(t.roman.centralCoverage>=20)
   assert(t.bytes<=16000000)
   assert(t.photometry.Difference.errorNjy>0)
   assert.match(audit.text,/signed aperture/)
   assert.equal(t.identity,identity(group))
   assert.deepEqual(g.studies,['R19','R20'])
  }else{
   assert(!p.image)
   assert.match(p.text,/Metadata only/)
   assert.equal(evidence.item.checks,null)
  }
 }
})

test('first logged pairs survive retries, empty closes, initial imports and newly named objects',()=>{
 const first=edition([row()])
 const before=downloadInfo(first)
 const same=edition([row(),row()],epoch+5000,first)
 const empty=edition([],epoch+day/2,same)
 const later=edition([row(3,{objectId:row().objectId}),row(4)],epoch+day,empty)
 assert.equal(listGroups(same).length,1)
 assert.equal(listGroups(same)[0].item.category,'new')
 assert.equal(listGroups(empty).length,0)
 assert.equal(listGroups(later).find(g=>g.item.objectId===row().objectId).item.first,first.editionId)
 assert.deepEqual(listGroups(later).map(g=>g.item.category),['new','repeat'])
 assert.deepEqual(later.leadHistory,[later.editionId,first.editionId])
 assert.deepEqual(downloadInfo(first),before)
 const without={...first,registry:{}}
 delete without.leadOrigins;delete without.leadHistory
 assert.deepEqual(downloadInfo(without),before)
 assert.equal(listGroups(without)[0].item.category,'unknown')
 const baseline=edition([row(6,{initialImport:true})])
 assert.equal(listGroups(baseline)[0].item.category,'baseline')
 assert.deepEqual(baseline.leadHistory,[])
 assert.equal(listGroups(edition([row(6)],epoch+day,baseline))[0].item.category,'repeat')
 assert.equal(listGroups(edition([row(1,{objectId:ref.objectId})]))[0].item.category,'repeat')
})

test('W45 finds later r-band visits in returning pairs once across brokers without using flux',async()=>{
 const a=row(1,{objectId:ref.objectId,psfFluxNjy:0.01})
 const b=row(2,{visit:a.visit,objectId:ref.objectId,psfFluxNjy:999,flags:['possible artifact']})
 const s=edition([b,a,{...a,brokers:['fink']},row(3,{band:'g'}),row(4,{visit:ref.visit}),row(5,{flags:['withdrawn']}),original()])
 const gs=listGroups(s),screen=followUp(gs),f=screen.fields[0]
 assert.equal(screen.fields.length,2)
 assert.equal(screen.task,'W45')
 assert.equal(f.id,'RF0584')
 assert.equal(f.distinctLaterVisits,1)
 assert.equal(f.first.source,a.diaSourceId)
 assert.equal(f.first.templateOverlap,'unknown')
 assert.equal(f.first.sameObject,true)
 assert.deepEqual(f.first.brokers,['alerce','fink'])
 assert.deepEqual(f.fixedPeakDeg,[ref.ra,ref.dec])
 assert.equal(f.first.predictionDeg.length,2)
 assert(f.first.predictionDeg[0]<f.originalPredictionDeg[0])
 assert(f.first.predictionDeg[1]<f.originalPredictionDeg[1])
 assert.equal(screen.fields[1].fixedPeakDeg,null)
 assert.equal(screen.fields[1].first,null)
 assert(gs.some(g=>g.item.category==='repeat'&&g.item.followUpVisits===1))
 assert.equal(followUp(sample).fields.every(t=>t.first===null),true)
 const g=listGroups(edition([b,a]))[0]
 assert.equal(g.item.source,a.diaSourceId)
 assert.equal(g.item.visits,1)
 assert.equal(lookup('runs',{id:'R20',detail:true}).counts.skyChoices,3)
 assert.deepEqual(watchDefinition('R20').records,['RF0584','RF0602'])
 assert.deepEqual(watchDefinition('R20').sections,[])
 assert(describe(s,{view:'work',watch:'R20'}).items.some(t=>t.id==='W45'))
})

test('reject unverified IDs, grid crossings and out-of-radius rows, hold withdrawals and injections',async()=>{
 assert(exact('9223372036854775807'))
 for(const v of [123,'123.0','020','0',null,Number(ref.diaSourceId),'9223372036854775808'])assert(!exact(v))
 for(const k of [{diaSourceId:12},{records:[]},{records:[{id:'RF9999'}]},{ra:ref.ra+0.01},{observed:'none'},{kind:'paper'},{band:'j'}]){
  assert.equal(listGroups(edition([row(6,k)])).length,0)
 }
 for(const k of [{objectId:null},{visit:null},...['injected','injected template','withdrawn','broker disagreement'].map(t=>({flags:[t]}))]){
  const state=edition([row(0,k)])
  const reader=makeLeads({load:async()=>({storage:'durable',state})})
  const q=await reader()
  assert.equal(q.counts.held,1)
  assert(!q.items[0].packet&&!q.items[0].audit)
  const input=params(q.items[0].evidence)
  assert.equal((await reader(input)).item.queries,null)
  await assert.rejects(()=>reader({...input,view:'packet'}),{status:409})
 }
 const blocked=edition([row(),{...row(),flags:['withdrawn']}])
 assert.equal(listGroups(blocked)[0].item.category,'held')
 const good=edition([row(2,{objectId:row().objectId})],epoch+day,blocked)
 assert.equal(listGroups(good)[0].item.category,'new')
})

test('a local in-memory edition keeps the dated example accessible without hiding archive failures',async()=>{
 const s=store(),load=makeLeadReader(s)
 const current=edition([],epoch+day)
 await s.put('frontiers/editions-v1/current.json.gz',current)
 const local=makeLeads({load,offline:true})
 const example=await local({date,filter:'new'})
 assert.equal(example.storage,'example')
 assert.equal(example.total,2)
 assert.equal((await local(params(example.items[0].packet))).mode,'manual')
 await assert.rejects(()=>local({date:'2026-12-30-am'}),{status:404})
 await assert.rejects(()=>makeLeads({load})({date}),{status:404})
 current.history.push({editionId:date,frozenSha256:'0'.repeat(64)})
 await assert.rejects(()=>local({date}),{status:503})
})

test('only known archived paths are readable and a failed seal cannot reach a reviewer',async()=>{
 const s=store(),read=makeLeadReader(s)
 const state=edition([row()])
 const current=edition([],epoch+day,state)
 current.history.push({editionId:state.editionId,frozenSha256:downloadInfo(state).sha256})
 await s.put('frontiers/editions-v1/current.json.gz',current)
 await s.put('frontiers/editions-v1/'+state.editionId+'.json.gz',state)
 assert.equal((await read()).storage,'durable')
 assert.equal((await read(state.editionId)).storage,'archive')
 await assert.rejects(()=>read('../missing'),{status:404})
 state.changes[0].ra=8
 await assert.rejects(()=>read(state.editionId),{status:503})
 assert.throws(()=>packetPath('../../'))
 let n=0
 const reader=makeLeads({load:async()=>{n++;throw Error('internal address')}})
 for(const arg of [{date:'today'},{date:'2027-02-29-am'},{view:'packet'},{url:'https://example.com'},{view:'evidence',date,record:'RF0584',source:ref.diaSourceId,limit:1},{limit:26},{record:'RF9999'},{source:'9223372036854775808'},{pin:'0'.repeat(24)}]){
  await assert.rejects(()=>reader(arg))
 }
 assert.equal(n,0)
 assert.equal((await reader()).storage,'example')
 await assert.rejects(()=>reader({date:'2027-01-04-am'}),{status:503})
})

test('one durable writer wins a race and later authenticated passes prepare the remaining two at a time',async()=>{
 const state=edition([row(1),row(2),row(3)])
 const s=store(),clock=()=>epoch
 const before=downloadInfo(state)
 let n=0
 const prepare=makePreparer({store:s,clock,readEdition:async()=>({state}),acquire:async g=>{n++;return canned(g)}})
 const call=()=>prepare(issue(state),epoch+60000)
 assert.equal((await prepare(issue(state),epoch+8000)).status,'deferred')
 assert.equal((await prepare({...issue(state),readAt:'old'},epoch+60000)).status,'changed')
 const pair=await Promise.all([call(),call()])
 assert(pair.some(x=>x.status==='lease-unavailable'||x.status==='in-progress'))
 assert(pair.some(x=>x.status==='pending'&&x.pending===1))
 assert.equal(n,2)
 assert.equal((await call()).status,'ready')
 assert.equal((await call()).images,3)
 assert.equal(n,3)
 const key=packetPath(state.editionId)
 const raw=(await s.read(key)).value
 const copy=JSON.parse(gunzipSync(gzipSync(JSON.stringify(raw))))
 assert.equal(copy.format,packetFormat)
 assert.equal(Object.keys(copy.entries).length,3)
 const groups=listGroups(state)
 const changed=structuredClone(groups[0])
 changed.item.selected.ra+=0.00001
 assert.equal(readyStudy(changed,copy,state.editionId),null)
 copy.entries[identity(groups[0])].field.base64='truncated'
 assert.equal(readyStudy(groups[0],copy,state.editionId),null)
 assert.deepEqual(downloadInfo(state),before)
 const publicRead=makeLeads({load:async()=>({state,storage:'durable'}),prepared:async()=>raw,clock})
 const q=await publicRead()
 assert(q.items.every(t=>t.availability==='paired-images'&&t.status==='awaiting-review'))
 assert.equal(n,3)
 const cached=raw.entries[identity(groups[0])]
 cached.fink={status:'mismatch'}
 const held=await publicRead()
 assert.equal(held.counts.held,1)
 assert.equal(held.items[0].availability,'conflict')
 await assert.rejects(()=>publicRead(params(q.items[0].packet)),{status:409})
})

test('failed images retry only once, retain the first attempt and leave the daily update available',async()=>{
 const state=edition([row(1)])
 const s=store()
 let n=0
 const prepare=makePreparer({store:s,clock:()=>epoch,readEdition:async()=>({state}),
   acquire:async g=>{n++;return canned(g,{field:null,photometry:null})}})
 for(let i=0;i<3;i++)assert.equal((await prepare(issue(state),epoch+60000)).status,'partial')
 assert.equal(n,2)
 const result=(await s.read(packetPath(state.editionId))).value
 const item=Object.values(result.entries)[0]
 assert.equal(item.attempts,2)
 assert.equal(item.previous.checkedAt,item.checkedAt)
 const reader=makeLeads({load:async()=>({storage:'durable',state}),prepared:async()=>{throw Error('private')}})
 const q=await reader()
 assert.match(q.notice,/temporarily unavailable/)
 assert.equal(q.items[0].availability,'metadata')
 assert(!JSON.stringify(q).includes('private'))
 const empty=edition([])
 assert.equal((await makePreparer({store:s,clock:()=>epoch,readEdition:async()=>({state:empty})})(issue(empty),epoch+60000)).status,'no-new-matches')
})

test('only the existing protected ET schedule can attempt collection after the daily commit',async()=>{
 let reads=0,attempts=0,now=epoch
 const secret='test-only'
 const handler=makeRefresh({clock:()=>now,secret,read:async()=>{reads++;return issue(edition([],now))},
  prepare:async (result,until)=>{
   attempts++
   assert.equal(result.editionId,editionAt(now).editionId)
   assert.equal(until-now,67500)
   assert.equal(reads,attempts)
   if(attempts===1)throw Error('private')
   return {status:'no-new-matches',total:0}
  }})
 async function invoke(auth='Bearer '+secret){
  const res={setHeader(){},end(body){this.data=JSON.parse(body)}}
  await handler({method:'GET',headers:{authorization:auth}},res)
  return res
 }
 assert.equal((await invoke('none')).statusCode,401)
 assert.equal(reads,0)
 assert.equal((await invoke()).data.leads.status,'deferred')
 for(const t of ['2027-01-02T13:00:00Z','2027-07-02T00:00:00Z','2027-07-02T12:00:00Z']){
  now=Date.parse(t)
  const r=await invoke()
  assert.equal(r.data.status,'saved')
  assert.equal(r.data.leads.status,'no-new-matches')
 }
 now=Date.parse('2027-07-02T13:00:00Z')
 assert.equal((await invoke()).data.status,'outside Eastern window')
 assert.equal(attempts,4)
})

test('a selective, concurrent archive read respects its budget and accepts only a proven byte range',async()=>{
 const signal=AbortSignal.timeout(5000),url=archiveLinks(ref,sample[0].pin).gaia
 let calls=0
 const io=limitedRead(signal,async (_,o)=>{
  calls++
  assert.equal(o.redirect,'error')
  assert.equal(o.headers.Range,'bytes=3-7')
  return new Response('12345',{status:206,headers:{'Content-Range':'bytes 3-7/10'}})
 },8)
 const batch=await Promise.allSettled([io.read(url,5,3),io.read(url,5,3)])
 assert.equal(batch.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(calls,1)
 assert.equal(io.spent(),5)
 for(const k of ['https://example.org/','http://mast.stsci.edu/','https://example.com@mast.stsci.edu/'])await assert.rejects(()=>io.read(k,1))
 for(const r of [new Response('abc'),new Response('abc',{status:206,headers:{'Content-Range':'bytes 2-4/10'}})]){
  await assert.rejects(()=>limitedRead(signal,async()=>r).read(url,3,0))
 }
 const group=listGroups(edition([row()]))[0]
 let count=0
 const missing=await inspect(group,{io:{read:async()=>{count++;throw Error('private')},spent:()=>0}})
 assert(count>=5)
 assert.equal(missing.field,null)
 assert.equal(missing.gaia.status,'unavailable')
 assert(!JSON.stringify(missing).includes('private'))
})

test('all visible Roman product links are constrained to MAST, and source identifiers retain all digits',()=>{
 assert.equal(footprints.matched,171)
 let total=0
 for(const row of Object.values(footprints.positions)){
  assert(row.candidates.length<=4)
  for(const c of row.candidates){
   assert.equal(new URL(productUrl(c.product)).hostname,'mast.stsci.edu')
   total++
  }
 }
 assert(total>171)
 assert.throws(()=>productUrl('../other.fits'))
 const raw={diaSourceId:ref.diaSourceId,diaObjectId:ref.objectId,visit:ref.visit,ra:ref.ra,dec:ref.dec,band:ref.band,
   midpointMjdTai:(Date.parse(ref.observed)+37000)/86400000+40587,psfFlux:ref.psfFluxNjy,psfFluxErr:ref.psfFluxErrNjy}
 const body=JSON.stringify([Object.fromEntries(Object.entries(raw).map(([k,v])=>['r:'+k,v]))]).replaceAll('"'+ref.diaSourceId+'"',ref.diaSourceId)
 assert.equal(finkCheck(body,ref).status,'same-detection')
 assert.equal(finkCheck(body,{...ref,visit:'2'}).status,'mismatch')
 assert.equal(finkCheck('[]',ref).status,'not-returned')
 const header='source_id,ra,dec,pmra,pmdec,phot_g_mean_mag,ruwe,parallax\n'
 const point=[ref.diaSourceId,ref.ra,ref.dec,1,2,16,1.0,0.1]
 const result=gaiaCheck(header+point.join(','),sample[0].pin,ref)
 assert.equal(result.within2AtCatalogEpoch,1)
 assert.equal(result.nearestPropagated.id,ref.diaSourceId)
 assert.throws(()=>gaiaCheck(header+'321,0,0,0,0,0,0,0',sample[0].pin,ref))
})
