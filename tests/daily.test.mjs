import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {DAY,collect,date,iso,providers,parseArxiv,parseDataCite} from '../lib/daily-sources.mjs'
import {editionAt} from '../lib/edition-time.mjs'
import {initial,due,windowFor,runQueries,advance,describe,hasWatch,researchRecord,watches,editionFile} from '../lib/daily-ledger.mjs'
import {makeReader,memoryStore,today} from '../lib/today.mjs'

const data=key=>JSON.parse(read('public/data/'+key+'.json'))
const seed=data('daily-seed')
const base=Date.parse(seed.edition)+14*3600000
const keys=Object.keys(providers)
const report=(when,rows,extra={})=>({checked:iso(when),partial:false,scanned:rows.length,rows,from:date(when-DAY),urls:['https://example.org/'],...extra})
const fake=(when,fields={})=>Object.fromEntries(keys.map(k=>[k,Object.hasOwn(fields,k)?fields[k]:report(when,[])]))
const totals=(when,hst)=>({id:editionAt(when).editionId,...editionAt(when).window,hst,roman:1,jwst:0})
const paper=(when,revision='v1')=>({id:'arxiv:9901.99999',source:'https://arxiv.org/abs/9901.99999',title:'Transits of a Webb exoplanet',observatories:['jwst'],revision,created:iso(when-2*DAY),updated:iso(when-3*3600000)})

test('all watches are addressable, paginated, and point to real studies or library topics',()=>{
 assert.equal(watches.length,33)
 assert.equal(new Set(watches.map(w=>w.id)).size,watches.length)
 assert(watches.every(w=>hasWatch(w.id)))
 assert(hasWatch('RF0001'))
 assert(!hasWatch('RF9999'))
 const a=describe(seed,{view:'watch',limit:25})
 const b=describe(seed,{view:'watch',offset:a.nextOffset,limit:25})
 assert.deepEqual([...a.items,...b.items].map(t=>t.id),watches.map(w=>w.id))
 assert.equal(b.nextOffset,null)
 assert.deepEqual(describe(seed,{watch:'R18'}).topWork.slice(0,2).map(t=>t.id),['W40','W42'])
 assert(!describe(seed,{watch:'RF0242',view:'work'}).items.some(t=>t.id==='W39'))
 assert.equal(describe(seed,{view:'history'}).items[0].date,seed.edition)
})

test('lease admits one concurrent writer across instances and a new instance reuses the committed edition',async()=>{
 const store=memoryStore()
 let count=0
 const options={store,clock:()=>base,sample:seed,query:async()=>{
  count++
  await new Promise(resolve=>setImmediate(resolve))
  return fake(base)
 }}
 const a=makeReader(options),b=makeReader(options)
 const answers=await Promise.all([a(),b(),a(),a({view:'work'})])
 assert.equal(count,1)
 assert(answers.some(r=>r.notice?.includes('refresh')))
 assert.equal(answers[0].readAt,answers[2].readAt)
 const again=await makeReader(options)()
 assert.equal(again.readAt,iso(base))
 assert.equal(again.storage,'memory')
 assert.equal(count,1)
})
test('an evening request freezes the morning edition and leaves the UTC permalink intact',async()=>{
 let now=Date.parse(seed.edition)+DAY+3600000-500
 const store=memoryStore()
 const reader=makeReader({clock:()=>now,store,sample:seed,query:async(_,when)=>fake(when,{census:report(when,[totals(when,4)])})})
 const original=await reader()
 now+=600
 const fresh=await reader()
 assert.equal(fresh.edition,original.edition)
 assert.equal(fresh.editionId,seed.edition+'-pm')
 assert.equal(original.editionId,seed.edition+'-am')
 assert.equal(fresh.counts.matched,0)
 assert.equal(fresh.releases.total,5)
 assert.deepEqual((await reader({view:'history'})).items.map(r=>r.editionId),[fresh.editionId,original.editionId,seed.edition])
 assert.equal((await reader({date:seed.edition})).readAt,seed.at)
 const saved=await reader({date:original.editionId})
 assert.equal(saved.storage,'archive')
 assert.equal(saved.readAt,original.readAt)
 assert.deepEqual(saved.counts,original.counts)
 assert(saved.links.changes.endsWith('&date='+original.editionId))
 await assert.rejects(reader({date:'2000-01-01'}),{status:404})
})
test('an interrupted refresh expires, can be recovered, and does not write the archive twice',async()=>{
 let now=base+DAY
 const store=memoryStore(),key='frontiers/editions-v1/'
 await store.put(key+'current.json.gz',{...seed,busyUntil:now+85000})
 await store.put(key+seed.edition+'.json.gz',{...seed,history:[],registry:{}})
 let runs=0
 const reader=makeReader({store,clock:()=>now,sample:seed,query:async()=>{runs++;return fake(now)}})
 assert.match((await reader()).notice,/progress/)
 assert.equal(runs,0)
 now+=90000
 assert.equal((await reader()).edition,date(now))
 assert.equal(runs,1)
 const archived=await reader({date:seed.edition})
 assert.equal(archived.storage,'archive')
})
test('a failed check keeps its last good date, retries that source after 45 minutes and stops after four attempts',async()=>{
 let now=base+DAY
 let state=advance(seed,fake(now,{census:null}),now)
 let a=describe(state)
 assert.equal(a.health,'partial')
 assert.equal(a.releases,null)
 assert.equal(a.checks.find(c=>c.id==='census').lastGood,seed.sources.census.checked)
 assert.deepEqual(due(state,now+44*60000),[])
 const first=state
 for(let i=2;i<=4;i++){
  now+=45*60000
  assert.deepEqual(due(state,now),['census'])
  state=advance(state,{census:null},now)
 }
 assert.deepEqual(due(state,now+3600000),[])
 assert.deepEqual(due(state,now+DAY),keys)
 const calls=[]
 const reports=await runQueries(first,now,async(k)=>{calls.push(k);return report(now,[totals(now,1)])})
 const recovered=describe(advance(first,reports,now))
 assert.deepEqual(calls,['census'])
 assert.equal(recovered.health,'ok')
 assert.equal(recovered.releases.total,2)
})
test('replay suppresses duplicates, flags revisions, late arrivals and archive backfills, and marks gaps',async()=>{
 const a=advance(initial(),fake(base,{census:report(base,[totals(base,4)]),arxiv:report(base,[paper(base)])}),base)
 assert.equal(a.changes.length,1)
 const next=base+DAY
 const duplicate=advance(a,fake(next,{arxiv:report(next,[paper(base)])}),next)
 assert.equal(duplicate.changes.length,0)
 const changed=advance(a,fake(next,{census:report(next,[totals(next,6),totals(base,5)]),arxiv:report(next,[paper(base,'v2'),paper(base,'v2')])}),next)
 assert.equal(changed.changes.length,2)
 assert.equal(changed.changes[0].kind,'backfill')
 assert.deepEqual(changed.changes[0].watches,['hst'])
 assert.equal(changed.changes[1].late,true)
 assert.equal(changed.changes[1].action,'Compare changes')
 assert.equal(describe(changed,{watch:'exoplanets'}).counts.papers,1)
 assert.equal(describe(changed,{watch:'hst'}).counts.papers,0)
 const far=next+24*DAY
 const gap=windowFor(changed.sources.arxiv,far)
 assert.equal(gap.end-gap.start,14*DAY)
 assert(gap.gap)
 const reports=await runQueries(changed,far,async()=>report(far,[]))
 assert(reports.arxiv.gap&&reports.census.gap)
 assert(!reports.sky.gap&&reports.images.gap)
 assert.equal(reports.images.from,iso(gap.start))
 assert.equal(reports.sky.from,null)
 assert.equal(describe(advance(changed,reports,far)).health,'sample')
})
test('P1 and C3 field changes reach the correct watches and metadata touches stay distinct from processing changes',()=>{
 const rows=data('sky-inventory').items
 const a=rows.find(r=>r.section==='P1'),b=rows.find(r=>r.section==='C3')
 const first=advance(initial(),fake(base,{sky:report(base,[a,b])}),base)
 assert.equal(first.changes.length,0)
 const edited=advance(first,fake(base+DAY,{sky:report(base+DAY,[{...a,recordmodified:iso(base)},{...b,pipeline:'updated'}])}),base+DAY)
 assert.equal(edited.changes.length,2)
 const p1=describe(edited,{view:'changes',watch:'R18'})
 assert.equal(p1.total,1)
 assert.equal(p1.items[0].action,'Metadata touched')
 const c3=describe(edited,{view:'changes',watch:'R17'})
 assert.equal(c3.total,1)
 assert.equal(c3.items[0].action,'Product fields changed')
 const overlap=advance(edited,{overlap:report(base+DAY,[{id:'hst:11',visit:'11',observatories:['hst'],source:'https://example.org'}])},base+DAY)
 assert.equal(describe(overlap,{watch:'R18'}).topWork[0].id,'W40')
})

test('unavailable storage, invalid views, impossible dates and unrecognized watches cannot force a fetch',async()=>{
 const saved=await makeReader({store:null,clock:()=>base,query:async()=>assert.fail()})()
 assert.equal(saved.storage,'snapshot')
 assert.match(saved.notice,/Dated/)
 for(const bad of [{view:'publish'},{watch:'https://example.org/'},{date:'2026-02-30'},{watch:'R18',view:'sources'},{offset:0},{limit:1},{view:'changes',limit:26},{date:'yesterday'},{url:'example'}])await assert.rejects(today(bad))
})
test('only a recognized, successful empty archive response can mean zero releases',async()=>{
 const args=[Date.parse(seed.edition)-DAY,Date.parse(seed.edition)]
 const response=cols=>async()=>JSON.stringify({metadata:cols.map(name=>({name})),data:[]})
 const empty=await collect('census',...args,{request:response(['collection','hournumber','n'])})
 assert.deepEqual(empty.rows,[{id:seed.day,start:iso(args[0]),endExclusive:iso(args[1]),roman:0,hst:0,jwst:0}])
 await assert.rejects(collect('census',...args,{request:response(['error'])}))
 await assert.rejects(collect('overlap',...args,{request:response(['message'])}))
 await assert.rejects(collect('images',...args,{request:async()=>'<html>unavailable</html>'}))
 const sample=await collect('images',...args,{request:async()=>JSON.stringify({info:['collection','productid','releasedate','observationid','trgname'].map(name=>({name})),data:Array.from({length:1001},(_,i)=>['HST','p'+i,args[0]/DAY+40587,'visit','a'])})})
 assert.equal(sample.rows.length,1000)
 assert(sample.partial)
})
test('bibliography parsers exclude parent containers, filter dates, keep version evidence, and never use supplied link schemes',()=>{
 const start=Date.parse(seed.edition)-DAY,end=start+DAY
 const row={id:'10.1234/example',attributes:{updated:iso(start),created:iso(start-DAY),titles:[{title:'Webb <script>galaxy</script>'}],relatedIdentifiers:[{relationType:'IsVersionOf',relatedIdentifier:'10.1234/parent'}]}}
 const body={data:[row,{...row,id:'javascript:alert(1)'},{...row,attributes:{...row.attributes,updated:iso(end)}},{...row,attributes:{...row.attributes,relatedIdentifiers:[{relationType:'HasVersion'}]}}],meta:{total:4}}
 const records=parseDataCite(JSON.stringify(body),start,end)
 assert.equal(records.rows.length,1)
 assert.equal(records.rows[0].parent,'https://doi.org/10.1234/parent')
 assert.equal(records.rows[0].title,'Webb galaxy')
 assert(researchRecord(records.rows[0]).topics.includes('galaxies'))
 const feed='<feed><opensearch:totalResults>8</opensearch:totalResults><entry><id>https://arxiv.org/abs/2601.00001v2</id><title>Roman &amp; JWST</title><updated>'+iso(start+2)+'</updated><published>'+iso(start)+'</published></entry></feed>'
 const arxiv=parseArxiv(feed,start,end)
 assert(arxiv.partial)
 assert.deepEqual(arxiv.rows[0].observatories,['roman','jwst'])
 assert.equal(arxiv.rows[0].revision,'v2')
 assert.throws(()=>parseArxiv('<feed><title>Error</title></feed>',start,end))
})

test('R18 has a genuinely separate blind packet, byte-verified images, chronological votes and explicit coverage exclusions',()=>{
 const r=data('revisit'),packet=JSON.parse(read('public/packets/W38.json'))
 assert.equal(r.records.length,5)
 assert.equal(packet.inputs.length,2)
 assert(!/Claude|Gemini|P1-|votes|2026-10-|2026-11-/.test(JSON.stringify(packet)))
 for(const f of [...r.blindInputs,...r.records.flatMap(p=>p.inputs)]){
  const bytes=read('public'+f.path)
  assert.equal(bytes.length,f.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256)
 }
 assert.deepEqual(packet.inputs.map(f=>f.sha256).sort(),r.blindInputs.map(f=>f.sha256).sort())
 assert.equal(r.reviews.sha256,r.blindInputs.find(f=>f.path.endsWith('.png')).sha256)
 assert.equal(r.reviews.promptSha256,r.blindInputs.find(f=>f.path.endsWith('.txt')).sha256)
 assert.deepEqual(r.reviews.reviewers.map(v=>v.name),['Claude','Gemini'])
 for(const reviewer of r.reviews.reviewers){
  for(const label of ['K','R']){
   const row=reviewer.response.split('\n').find(t=>t.trim().startsWith(label+' |'))
   const ratings=Array.from(row.matchAll(/([1-4]):([YUN])/g),m=>m[2]).slice(0,4)
   assert.equal(ratings.length,4)
   assert.deepEqual(r.dates.map(d=>ratings[r.viewOrder.indexOf(d)]),reviewer.votes[label])
  }
 }
 const [a,b]=r.reviews.reviewers
 assert.deepEqual(a.votes,b.votes)
 assert.equal(Object.values(a.votes).flat().filter(x=>x==='Y').length,5)
 for(const position of r.records){
  assert.deepEqual(position.epochs.map(e=>e.date),r.dates)
  for(const e of position.epochs){
   assert.equal(e.date,r.viewOrder[e.view-1])
   assert.equal(e.peakMatch,e.distance!==null&&e.distance<=3)
   if(position.role==='comparison')assert(e.peakMatch)
  }
 }
 const t=r.records.find(p=>p.label==='R')
 assert.deepEqual(t.epochs.map(e=>e.peakMatch),[true,false,false,true])
 assert(t.epochs[2].maxResponse>3.25&&t.epochs[2].distance>5)
 assert.deepEqual(data('revisit-trials').visits.slice(0,2).map(v=>[v.windows.length,v.windows.filter(t=>t.status==='scored').length]),[[43,0],[43,34]])
})

test('the watch feed retains earlier matches, escapes archive text and omits quiet editions',async()=>{
 const {atom}=await import('../api/digest.js')
 const item={...paper(base),title:'Webb transits & <telescope> "title"'}
 const first=advance(initial(),fake(base,{arxiv:report(base,[item])}),base)
 const second=advance(first,fake(base+DAY),base+DAY)
 const data=describe(second,{view:'digest'})
 const result=atom(data,watches.find(w=>w.id==='jwst'))
 assert.equal((result.match(/<entry>/g)||[]).length,1)
 assert.match(result,/&amp; &lt;telescope&gt; &quot;title&quot;/)
 assert.match(result,/&amp;watch=jwst/)
 assert(!result.includes('<telescope>'))
 assert(!atom(data,watches.find(w=>w.id==='hst')).includes('<entry>'))
 assert.equal((atom(data).match(/<entry>/g)||[]).length,2)
 const again=describe(second,{view:'history'})
 assert(!again.items.some(r=>r.digest))
 await assert.rejects(today({view:'digest'}))
 let latest=second
 for(let i=2;i<36;i++)latest=advance(latest,fake(base+i*DAY),base+i*DAY)
 assert.equal(describe(latest,{view:'digest'}).days.length,31)
 assert(!latest.history[30].digest)
 assert.equal(latest.history.length,35)
})

test('plain questions route to the right experiment and a scoped daily answer never invents an empty result',async()=>{
 const {lookup}=await import('../lib/library.mjs')
 const {withBrief}=await import('../public/brief-answer.mjs')
 const ask=q=>lookup('ask',{q})
 for(const [q,id] of [['What about position R?','revisit'],['What did Gemini and Claude agree on?','revisit'],['Did Claude and Gemini disagree on the simulated arcs?','models'],['How do I follow an experiment?','watches'],['What about W38?','blank'],['What happened with the November streak?','streak']])assert.equal(ask(q).id,id,q)
 for(const [q,watch] of [['What changed today?',null],['What changed today for Webb?','jwst'],['Hubble today?','hst'],['Any R18 updates today?','R18'],['Any news today about dark matter?','dark-matter']]){
  const v=ask(q)
  assert.equal(v.id,'daily',q)
  assert.equal(v.watch,watch)
  const result=withBrief(v,describe(seed,{watch}))
  assert.equal(result.edition,seed.edition)
  assert.equal(result.watch,watch)
  assert(result.sources.every(t=>t.source.startsWith('https://')))
 }
 const down=advance(seed,fake(base+DAY,{census:null,datacite:null}),base+DAY)
 const reply=withBrief(ask('What changed today?'),describe(down))
 assert.match(reply.answer,/Coverage may be incomplete/)
 assert(!reply.answer.includes('0 image products'))
 assert(!reply.answer.includes('0 archive product rows'))
 assert(!reply.answer.includes('0 DataCite records'))
})

test('a reader can start an overdue edition and states its delay, while the edition file keeps its bytes',async()=>{
 const {atom}=await import('../api/digest.js')
 const {withBrief,lateness,delayOf,minutesLate}=await import('../public/brief-answer.mjs')
 const cutoff=Date.parse(editionAt(base).scheduledAt)
 let now=cutoff+242*60000+35000
 const store=memoryStore()
 const reader=makeReader({clock:()=>now,store,sample:seed,query:async(_,when)=>fake(when,{census:report(when,[totals(when,34)])})})
 const first=await reader()
 assert.equal(first.slot,'am')
 assert.equal(first.scheduledAt,iso(cutoff))
 assert.equal(first.lateMinutes,242)
 assert.equal(lateness(first),'first checked 4 hours after the cutoff')
 const history=await reader({view:'history'})
 assert.deepEqual(history.items.map(r=>r.lateMinutes),[242,minutesLate(seed.edition+'T00:00:00Z',seed.at)])
 assert.equal(history.items[1].lateMinutes,51)
 assert.equal((await reader({view:'brief'})).history[0].lateMinutes,242)
 // The download and its digest come from stored state alone. A derived field must never reach them.
 const file=await reader({view:'edition',date:first.editionId})
 assert(!JSON.stringify(file).includes('lateMinutes'))
 assert.equal(createHash('sha256').update(JSON.stringify(file)+'\n').digest('hex'),first.download.sha256)
 assert.equal(createHash('sha256').update(JSON.stringify(editionFile(seed))+'\n').digest('hex'),'b0219449825d7996c7eee4caf9c3cc66304c293d3ccb39721771259380ed33ff')
 assert(!JSON.stringify(await store.read('frontiers/editions-v1/current.json.gz')).includes('lateMinutes'))
 const feed=atom(await reader({view:'digest'}))
 assert.match(feed,/<title>2026-12-28 · closed 8 a\.m\. ET · /)
 assert.match(feed,/First checked 4 hours after the cutoff\./)
 assert.match(feed,/35 archive product rows at the last successful archive check on [\dT:.\-Z]+ \(provisional\)\. A Roman zero may not mean no new Roman data\./)
 assert(!/not measured by release date|unrecorded/.test(feed+withBrief({},first).answer))
 assert(!/public image releases|· 8 [ap]\.m\. ET/.test(feed))
 const reply=withBrief({},first)
 assert.match(reply.answer,/edition closed at 8 a\.m\. ET and was first checked 4 hours after the cutoff\./)
 assert.match(reply.answer,/35 archive product rows at the last successful archive check on [\dT:.\-Z]+, provisional \(Roman 1, Webb 0, Hubble 34\)/)
 assert.deepEqual(first.releases,{roman:1,hst:34,jwst:0,total:35})
 // A retry moves only the last save. An unknown or impossible time gives null, never zero.
 assert.equal(minutesLate(iso(cutoff),iso(cutoff+59999)),0)
 assert.equal(lateness({lateMinutes:0}),'collected within a minute of the cutoff')
 for(const bad of [[undefined,iso(now)],[iso(cutoff),undefined],[iso(cutoff),iso(cutoff-1)],['never',iso(now)]])assert.equal(minutesLate(...bad),null)
 assert.equal(describe({...seed,at:undefined}).lateMinutes,null)
 // A legacy UTC row saved without a cutoff closed at 00:00 UTC on its edition date.
 const old={date:'2026-12-20',checkedAt:'2026-12-20T03:10:59.000Z',released:2,items:0,health:'ok'}
 const legacy=describe({...seed,history:[old,{...old,date:'2026-12-19',checkedAt:undefined}]},{view:'history'}).items
 assert.deepEqual(legacy.map(r=>[r.editionId,r.slot,r.lateMinutes]),[[seed.edition,'utc',51],['2026-12-20','utc',190],['2026-12-19','utc',null]])
 const legacyFeed=atom(describe({...seed,history:[old,{...old,date:'2026-12-19',checkedAt:undefined}]},{view:'digest'}))
 assert.match(legacyFeed,/Saved 3\.1 hours after the cutoff\./)
 assert.equal((legacyFeed.match(/Collected at an unrecorded time\./g)||[]).length,1)
 // Words follow what is known: the delay, else the collection time, and unrecorded only with neither.
 // A response cached from an earlier version has the two times but no lateMinutes.
 const cached={scheduledAt:iso(cutoff),readAt:iso(now)}
 assert.equal(delayOf(cached),242)
 assert.equal(lateness(cached),'collected 4 hours after the cutoff')
 // Only the words change unit: minutes under two hours, hours under two days, then days. The field stays whole minutes.
 for(const [minutes,words] of [[0,'collected within a minute of the cutoff'],[1,'collected 1 min after the cutoff'],[119,'collected 119 min after the cutoff'],[120,'collected 2 hours after the cutoff'],[242,'collected 4 hours after the cutoff'],[2879,'collected 47.9 hours after the cutoff'],[2880,'collected 2 days after the cutoff'],[20160,'collected 14 days after the cutoff']]){
  assert.equal(lateness({lateMinutes:minutes}),words)
  assert.equal(delayOf({lateMinutes:minutes}),minutes)
 }
 const catchUp=describe({...seed,at:iso(Date.parse(seed.edition)+20160*60000+30000)})
 assert.equal(catchUp.lateMinutes,20160)
 assert.equal(lateness(catchUp),'saved 14 days after the cutoff')
 assert.equal(lateness({checkedAt:iso(now)}),'collected 2026-12-28 17:02 UTC')
 assert.equal(lateness({lateMinutes:null,scheduledAt:'never',readAt:iso(now)}),'collected 2026-12-28 17:02 UTC')
 for(const none of [{},undefined,null,{lateMinutes:null},{scheduledAt:iso(cutoff)},{readAt:'never'}])assert.equal(lateness(none),'collected at an unrecorded time')
 for(const row of [...history.items,...legacy.slice(0,2),first,cached,{checkedAt:iso(now)}])assert(!lateness(row).includes('unrecorded'))
})
