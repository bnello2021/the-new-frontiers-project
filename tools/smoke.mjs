/** Exercise only anonymous reads against your local preview or deployed project site. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {site,projectName,version,previousSite} from '../public/settings.mjs'
const base=process.argv[2]||'http://127.0.0.1:4173'
const origin=new URL(base).origin
const get=(path,opts={})=>fetch(origin+path,{signal:AbortSignal.timeout(path.startsWith('/api/today')?74000:30000),...opts})
const checks=[]
async function check(path,fn){
 try{await fn();checks.push(path);console.log('OK',path)}
 catch(err){process.exitCode=1;console.error('FAIL',path,String(err.message).slice(0,170))}
}
const json=async(path,status=200,opts={})=>{
 const r=await get(path,opts)
 assert.equal(new URL(r.url).origin,origin)
 assert.equal(r.status,status)
 assert.match(r.headers.get('content-type')||'',/application\/json/)
 return r.json()
}
const hash=b=>createHash('sha256').update(b).digest('hex')
const record='/api/record?id=RF0015'
const req=(method,params={})=>({jsonrpc:'2.0',id:61,method,params})
async function post(message,headers={}){
 return json('/mcp',200,{method:'POST',body:JSON.stringify(message),headers:{accept:'application/json, text/event-stream','content-type':'application/json',...headers}})
}
const pages={'/':'Explore','/today':'Daily research brief','/positions':'A peak or a streak','/review/revisit':'Blind review sheet','/observatories':'Research by telescope','/ideas':'Methods worth borrowing','/library':'Research library','/projects':'Projects in view','/experiments':'Look twice','/work':'Open work','/for-agents':'Start with one request','/review/':'Look for the same curve twice','/updates':'Recent submissions','/about':'What the index counts','/llms.txt':'/mcp','/robots.txt':'Allow: /','/feed.xml':'<feed','/sitemap.xml':'<urlset'}
for(const [path,label]of Object.entries(pages)){
 await check(path,async()=>{
   const r=await get(path)
   assert.equal(r.status,200)
   assert.equal(new URL(r.url).origin,origin)
   const t=await r.text()
   assert(t.includes(label),'Unexpected response for '+path)
 })
}
for(const path of ['/site.mjs','/observatories.mjs','/compare.mjs','/review/panel.mjs','/assist.mjs','/inspector.mjs','/probe.mjs']){
 await check(path,async()=>{
   const r=await get(path)
   assert.equal(r.status,200)
   assert.match(r.headers.get('content-type')||'',/(java|ecma)script/)
   await r.arrayBuffer()
 })
}
await check('Discovery',async()=>{
 const index=await json('/api/index')
 assert.equal(index.records,891)
 assert.equal(index.name,projectName)
 assert.equal(index.version,version)
 assert.equal(index.researchRuns,19)
 const protocol=await json('/openapi.json')
 assert.equal(Object.keys(protocol.paths).length,12)
 const t=await json('/api/topic?topic=exoplanets')
 assert.equal(t.records,60)
 const subset=await get('/topics/exoplanets.ndjson')
 assert.equal(subset.headers.get('access-control-allow-origin'),'*')
 assert.equal(hash(Buffer.from(await subset.arrayBuffer())),t.download.sha256)
})
await check('Observatory directory, multi-telescope research and one cross-archive assignment',async()=>{
 const directory=await json('/data/observatories.json')
 assert.equal(directory.observatories.length,10)
 const p=await json('/api/index?observatory=jwst')
 assert.equal(p.coverage,'catalog')
 assert.equal(p.records,(await json('/api/search?observatory=jwst')).total)
 assert.equal(directory.linkedRecords,(await json('/api/search?observatory=multiple')).total)
 assert.equal((await json('/api/search?q=Hubble%20and%20Webb')).items[0].id,'RF0011')
 const next=(await json('/api/next?observatory=hst&who=agent')).items[0]
 assert.equal(next.id,'W34')
 assert.equal(next.portable.kind,'source notes')
 const result=await json('/api/runs?observatory=jwst')
 assert.deepEqual(p.runs,result.items.map(r=>r.id))
 await json('/api/search?observatory=invalid',400)
})
await check('Search and record headers',async()=>{
 const list=await json('/api/search?source=Papers&ai=ml&limit=2')
 assert.equal(list.total,2)
 const r=await get(record)
 assert.equal(r.headers.get('access-control-allow-origin'),'*')
 const t=r.headers.get('etag')
 assert(t)
 assert.equal((await r.json()).id,'RF0015')
 const fresh=await get(record,{headers:{'if-none-match':t}})
 assert.equal(fresh.status,304)
 const a=await json('/api/ask?q=Who+uses+AI%3F')
 assert.equal(a.id,'ai');assert(a.sources.length>=2)
})
await check('Getting started, research projects and answers with sources',async()=>{
 for(const [q,id]of [['How do I get started?','join'],['Which projects use the data?','projects'],['How can AI help with exoplanets?','planet-ai'],['How much of a faint image survives?','response']]){
   const a=await json('/api/ask?q='+encodeURIComponent(q))
   assert.equal(a.id,id);assert(a.sources.length>0)
 }
})
await check('Validation and read-only behavior',async()=>{
 await json('/api/search?limit=26',400)
 await json('/api/record?id=RF9999',404)
 await json('/api/next?minutes=10&minutes=20',400)
 await json('/api/next',405,{method:'POST'})
 const r=await get('/api/search',{method:'OPTIONS',headers:{Origin:'https://example.org','access-control-request-method':'GET'}})
 assert.equal(r.status,204)
 assert.equal(r.headers.get('access-control-allow-origin'),'*')
})
await check('Work packets',async()=>{
 const q=await json('/api/next?who=agent&minutes=15&mb=1')
 assert.equal(q.items[0].id,'W23')
 const p=await json('/api/task?id=W03')
 assert.deepEqual(p,await json('/packets/W03.json'))
 const t=await get('/packets/W03.md')
 assert((await t.text()).includes('W03'))
 const low=await json('/api/next?who=agent&minutes=15&mb=0.01&detail=1')
 assert.equal(low.items[0].id,'W23')
 assert(low.items[0].inputs[0].bytes<10000)
 assert.equal((await json('/api/runs?id=R13&detail=1')).counts.paired.smallHits,45)
 const r=await json('/api/runs?id=R08&detail=1')
 assert.equal(r.counts.primary.full.hits,234)
})
await check('Bounded all-in-one jobs, previous reports and experiment checks',async()=>{
 const query={who:'agent',stage:'fresh',minutes:12,bundleBytes:10000}
 const url='/api/next?'+new URLSearchParams(query)
 const packet=await json(url)
 assert.deepEqual((await post(req('tools/call',{name:'next_task',arguments:query}))).result.structuredContent,packet)
 const w=packet.items[0]
 assert.equal(w.id,'W28')
 assert.equal(hash(Buffer.from(w.text)),w.portable.sha256)
 assert.equal(w.stage,'fresh')
 assert.equal((await json('/api/next?bundleBytes=10')).items.length,0)
 assert.equal((await json('/api/next?stage=repeat&limit=25')).total,6)
 assert.equal((await json('/api/runs?id=R15&detail=1')).counts.verifiedScores,8910)
 assert.equal((await json('/api/runs?id=R16&detail=1')).counts.atLeastObserved,77)
 const examples=(await json('/data/manifest.json')).examples
 for(const e of examples){
   const buf=Buffer.from(await (await get(new URL(e.result.url).pathname)).arrayBuffer())
   assert.equal(hash(buf),e.result.sha256)
   assert.equal(JSON.parse(buf).task,e.task)
 }
})
await check('Self-contained task and source notes',async()=>{
 const compact=(await json('/api/next?who=agent&minutes=12&mb=0.01')).items[0]
 assert.equal(compact.id,'W23')
 for(const [id,kind] of [['W23','task data'],['W09','source notes']]){
   const {portable}=await json('/packets/'+id+'.json')
   if(id==='W23')assert.deepEqual(compact.portable,portable)
   assert.equal(portable.kind,kind)
   const r=await get(new URL(portable.url).pathname)
   assert.equal(r.status,200)
   assert.equal(r.headers.get('access-control-allow-origin'),'*')
   assert.match(r.headers.get('content-type'),/text\/plain/)
   const bytes=Buffer.from(await r.arrayBuffer())
   assert.equal(bytes.length,portable.bytes)
   assert.equal(hash(bytes),portable.sha256)
   assert(bytes.toString().startsWith('The New Frontiers Project · '+id))
   if(id==='W23')assert(bytes.includes('C3-1124-1380'))
   else assert(bytes.includes('curated record summaries'))
 }
 assert.equal((await get('/packets/W02.txt')).status,404)
})
await check('Pixels and both review sets',async()=>{
 const ref=await json('/api/case?id=COSJ100133%2B022036')
 const original=await get(new URL(ref.pixels).pathname)
 assert.equal(hash(Buffer.from(await original.arrayBuffer())),ref.file.sha256)
 const pair=await json('/api/case?id=P1-3428-1234')
 const f=await get(pair.pixels.path)
 assert.equal(f.headers.get('access-control-allow-origin'),'*')
 const b=Buffer.from(await f.arrayBuffer())
 assert.equal(b.length,pair.pixels.bytes)
 assert.equal(hash(b),pair.pixels.sha256)
 assert.equal((await json('/api/case?id=019')).case,'019')
 assert.equal((await json('/api/case?id=201')).images.length,2)
 const r=await json('/api/case?study=ranking&id=C1-1508-0420')
 assert.equal(r.gain,-1)
 const h=await get(new URL(r.image).pathname,{method:'HEAD'})
 assert.equal(h.status,200)
})
await check('MCP negotiation and calls',async()=>{
 const old=await post(req('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'reader',version:'1'}}))
 assert.equal(old.result.protocolVersion,'2025-11-25')
 const init=await get('/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})})
 assert.equal(init.status,202)
 const call=await post(req('tools/call',{name:'next_task',arguments:{who:'agent',minutes:15,mb:1}}))
 assert.equal(call.result.structuredContent.items[0].id,'W23')
 const version='2026-07-28',key='io.modelcontextprotocol/'
 const _meta={[key+'protocolVersion']:version,[key+'clientInfo']:{name:'test',version:'1'},[key+'clientCapabilities']:{}}
 const hdr={'mcp-protocol-version':version,'mcp-method':'server/discover'}
 assert((await post(req('server/discover',{_meta}),hdr)).result.supportedVersions.includes(version))
 const list=await post(req('tools/list',{_meta}),{...hdr,'mcp-method':'tools/list'})
 assert.equal(list.result.tools.length,12)
 const detail=await post(req('tools/call',{_meta,name:'get_packet',arguments:{id:'W03'}}),{...hdr,'mcp-method':'tools/call','mcp-name':'get_packet'})
 assert.equal(detail.result.structuredContent.id,'W03')
 const getOnly=await get('/mcp')
 assert.equal(getOnly.status,405)
})
await check('MCP telescope profiles, legacy calls and both supported sites',async()=>{
 const show=await post(req('tools/call',{name:'observatory_guide',arguments:{observatory:'jwst'}}),{origin:site})
 assert.equal(show.result.structuredContent.id,'jwst')
 const args={q:'Which telescopes?'}
 const current=await post(req('tools/call',{name:'ask_research',arguments:args}),{origin:site})
 const legacy=await post(req('tools/call',{name:'ask_fieldnotes',arguments:args}),{origin:previousSite})
 assert.equal(current.result.structuredContent.id,'observatories')
 assert.deepEqual(current.result.structuredContent,legacy.result.structuredContent)
 const denied=await get('/mcp',{method:'OPTIONS',headers:{Origin:'https://example.invalid'}})
 assert.equal(denied.status,403)
})
await check('Read evidence and one image through MCP',async()=>{
 const proof=await json('/api/input?id=W23&input=1')
 assert.equal(proof.value.denominator,1200)
 assert.equal(proof.sha256,proof.chunkSha256)
 const item=await post(req('tools/call',{name:'read_input',arguments:{id:'W23',input:1}}))
 assert.deepEqual(item.result.structuredContent,proof)
 const photo=await post(req('tools/call',{name:'inspect_case',arguments:{id:'COSJ100133+022036',preview:true}}))
 assert.equal(photo.result.content[1].mimeType,'image/png')
 const raw=await get(new URL(photo.result.structuredContent.image).pathname)
 assert.equal(hash(Buffer.from(photo.result.content[1].data,'base64')),hash(Buffer.from(await raw.arrayBuffer())))
 const review=await json('/api/input?id=W02&input=3')
 assert.equal(review.format,'utf8')
 const item2=await json('/api/runs?id=R14&detail=true')
 assert.equal(item2.counts.all[0].actualUnseen,30)
})
await check('Signed signal probe, two visits, 12 angles and a verified image',async()=>{
 const v=await json('/api/case?study=response&id=COSJ100133%2B022036')
 assert.equal(v.atZeroDegrees.length,2)
 assert.equal(v.angles.length,12)
 const r=await post(req('tools/call',{name:'inspect_case',arguments:{id:'COSJ100133+022036',study:'response',preview:true}}))
 assert.deepEqual(r.result.structuredContent,v)
 const png=Buffer.from(r.result.content[1].data,'base64')
 assert.equal(hash(png),v.previewFile.sha256)
 assert(png.equals(Buffer.from(await (await get(new URL(v.image).pathname)).arrayBuffer())))
 const summary=(await json('/api/runs?id=R17&detail=true')).counts
 assert.equal(summary.higher,7)
 assert.equal(summary.primary.diff,.030134)
 await json('/api/case?study=response&id=COSJ100134%2B022039',404)
})
await check('Daily brief, watch routing, paginated history and MCP agreement',async()=>{
 const r=await get('/api/today')
 assert.equal(r.status,200)
 assert.equal(r.headers.get('access-control-allow-origin'),'*')
 assert.match(r.headers.get('cache-control')||'',/max-age=0/)
 const t=await r.json()
 assert.equal(t.checks.length,6)
 assert.equal(t.version,version)
 assert.equal(Date.parse(t.window.endExclusive)-Date.parse(t.window.start),86400000)
 console.log('Daily',t.edition,t.storage,t.health,t.counts.matched,t.notice||'')
 if(origin===site)assert.equal(t.storage,'durable')
 const watch=await json('/api/today?view=watch&limit=25')
 assert.equal(watch.total,30)
 assert.equal(watch.nextOffset,25)
 assert(watch.items.some(w=>w.id==='R18'))
 const work=await json('/api/today?view=work&watch=R18')
 assert(work.items.find(t=>t.id==='W37'))
 const q=await post(req('tools/call',{name:'daily_brief',arguments:{view:'work',watch:'R18'}}))
 assert.deepEqual(q.result.structuredContent,work)
 const history=await json('/api/today?view=history')
 assert(history.items.find(i=>i.date===t.edition))
 const archive=await json('/api/today?date='+t.edition+'&view=sources')
 assert.equal(archive.total,6)
 await json('/api/today?view=changes&watch=R99',404)
 await json('/api/today?view=changes&limit=26',400)
 await json('/api/today?date=2026-02-30',400)
 await json('/api/today?watch=R18&watch=roman',400)
 await json('/api/today',405,{method:'POST'})
})
await check('Anonymous W38 inputs, the R18 measurements and two first responses',async()=>{
 const packet=await json('/packets/W38.json')
 assert.equal(packet.inputs.length,2)
 for(const f of packet.inputs){
  const p=new URL(f.url).pathname
  assert(p.startsWith('/review/revisit/'))
  const r=await get(p)
  const bytes=Buffer.from(await r.arrayBuffer())
  assert.equal(bytes.length,f.bytes)
  assert.equal(hash(bytes),f.sha256)
 }
 const r=await json('/data/revisit.json')
 assert.equal(r.records.length,5)
 assert.equal(r.reviews.reviewers.length,2)
 assert.equal(r.reviews.reviewers[0].votes.R[3],'U')
 const run=await json('/api/runs?id=R18&detail=1')
 assert.equal(run.counts.agreed,8)
 assert.deepEqual(run.counts,r.counts)
})
await check('Live question, W37 replay and cross-date work',async()=>{
 for(const [q,id]of [['What about position R?','revisit'],['How do I follow an experiment?','watches'],['What happened with the November streak?','streak'],['What is W38?','blank']]){
  assert.equal((await json('/api/ask?q='+encodeURIComponent(q))).id,id)
 }
 const q='What changed today for R18?'
 const reply=await json('/api/ask?q='+encodeURIComponent(q))
 const brief=await json('/api/today?watch=R18')
 assert.equal(reply.edition,brief.edition)
 assert.equal(reply.watch,'R18')
 assert.equal(reply.sources[1].source,brief.links.changes)
 assert.deepEqual((await post(req('tools/call',{name:'ask_research',arguments:{q}}))).result.structuredContent,reply)
 const packet=await json('/packets/W41.json'),evidence=await get('/data/streak.json')
 const bytes=Buffer.from(await evidence.arrayBuffer())
 assert.equal(hash(bytes),packet.inputs[0].sha256)
 assert.equal(JSON.parse(bytes).accepted,13)
 const done=await json('/api/task?id=W37')
 assert.equal(done.stage,'repeat')
 assert.equal(packet.stage,'fresh')
 assert((await json('/api/today?view=work&watch=R18')).items.some(t=>t.id==='W41'))
})
await check('Daily Atom feed and individual watch',async()=>{
 for(const url of ['/daily.xml','/daily.xml?watch=R18']){
  const response=await get(url)
  assert.equal(response.status,200)
  assert.match(response.headers.get('content-type'),/application\/atom\+xml/)
  assert.equal(response.headers.get('access-control-allow-origin'),'*')
  const contents=await response.text()
  assert(contents.includes('<feed xmlns="http://www.w3.org/2005/Atom">'))
  if(url.includes('R18'))assert(contents.includes('/daily.xml?watch=R18'))
  else assert(contents.includes('<entry>'))
  assert.equal((await get(url,{headers:{'if-none-match':response.headers.get('etag')}})).status,304)
 }
 assert.equal((await get('/daily.xml?watch=R18&watch=roman')).status,400)
 assert.equal((await get('/daily.xml?watch=unknown')).status,400)
})
await check('Unreviewed metadata or labeled fallback',async()=>{
 const feed=await json('/api/latest?limit=20')
 assert(['live','partial','snapshot'].includes(feed.mode))
 assert(feed.items.length)
 console.log('Metadata',feed.mode,feed.unavailable,feed.items.filter(t=>t.relation==='version').length,'linked versions')
})
console.log(checks.length,'passed on',base===site?'production':origin)
