import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lookup,actions} from '../lib/library.mjs'
import {rpc} from '../lib/mcp.mjs'
import {extend} from '../tools/additions.mjs'
import {observatories,validObservatories} from '../public/observatories.mjs'
import {site,repo,projectName,slug,version,projectSite} from '../public/settings.mjs'
import {makeIndex} from '../public/engine.mjs'
const read=p=>readFileSync('public/'+p,'utf8')
const rows=JSON.parse(read('data/catalog.json'))
const info=JSON.parse(read('data/observatories.json'))
const tasks=JSON.parse(read('data/tasks.json'))
const runs=JSON.parse(read('data/runs.json'))
const rpcCall=async (method,params={})=>(await rpc({jsonrpc:'2.0',id:1,method,params})).body.result
const call=async (name,args)=>(await rpcCall('tools/call',{name,arguments:args})).structuredContent

test('the website, downloads, feed, agent config and MCP share one project identity',async()=>{
 const directory=lookup('index')
 assert.equal(directory.name,projectName)
 assert.equal(directory.version,version)
 assert.equal(directory.repo,repo)
 assert.equal(site,'https://newfrontiersproject.org')
 assert.equal(new URL(projectSite).hostname,slug+'.vercel.app')
 assert.equal(JSON.parse(read('openapi.json')).info.title,projectName)
 assert.equal(JSON.parse(read('agents/mcp.json')).mcpServers[slug].url,site+'/mcp')
 assert(read('llms.txt').startsWith('# '+projectName))
 assert(read('feed.xml').includes('<title>'+projectName+'</title>'))
 const init=await rpcCall('initialize',{protocolVersion:'2025-11-25'})
 assert.equal(init.serverInfo.name,slug)
 assert.equal(init.serverInfo.title,projectName)
 assert.equal(init.serverInfo.websiteUrl,site)
 for(const p of ['','library','experiments','work','ideas','projects','observatories','for-agents','updates','about','review']){
   const html=read((p?p+'/':'')+'index.html')
   assert(html.match(/<title>(.*?)<\/title>/)[1].includes(projectName),p)
   assert(!html.includes('roman-fieldnotes.vercel.app'),p)
 }
})
test('each registered telescope has an example, an archive and matching counts across interfaces',()=>{
 const ids=observatories.map(o=>o.id)
 assert.equal(new Set(ids).size,ids.length)
 assert(!ids.includes('multiple'))
 assert.deepEqual(ids,lookup('index').observatories.map(o=>o.id))
 assert.deepEqual(ids,actions.index.inputSchema.properties.observatory.enum)
 for(const r of [...rows,...tasks,...runs])assert(validObservatories(r.observatories),r.id)
 for(const o of info.observatories){
   const p={observatory:o.id}, matched=rows.filter(r=>r.observatories.includes(o.id))
   assert.equal(lookup('index',p).id,o.id)
   assert.equal(lookup('index',p).archive,o.archive)
   assert.equal(new URL(o.archive).protocol,'https:')
   assert.equal(o.records,matched.length)
   assert.equal(lookup('search',p).total,o.records)
   assert(matched.some(r=>r.id===o.example.id&&r.url===o.example.source))
   assert.equal(lookup('next',p).total,o.openTasks)
   assert.deepEqual(lookup('runs',p).items.map(r=>r.id),o.runs)
   for(const q of o.aliases)assert.equal(lookup('search',{q}).total,o.records,q)
 }
 assert.equal(info.linkedRecords,rows.filter(r=>r.observatories.length>1).length)
 assert.equal(lookup('search',{observatory:'multiple'}).total,info.linkedRecords)
 assert.equal(lookup('next',{observatory:'multiple'}).total,tasks.filter(t=>t.observatories.length>1).length)
 assert.equal(lookup('runs',{observatory:'multiple'}).items.length,runs.filter(r=>r.observatories.length>1).length)
})
test('a future telescope can contribute its own record without inheriting Roman',()=>{
 const row={...rows[0],id:'RF0002',url:'https://example.org/hubble',observatories:['hst'],title:'A single telescope',note:'Catalog example.'}
 const updated=extend([rows[0]],{records:[row],revisions:[]})
 const db=makeIndex(updated)
 assert.deepEqual(db.search({observatory:'hst'}).map(r=>r.id),[row.id])
 assert.deepEqual(db.search({q:'Roman'}).map(r=>r.id),[rows[0].id])
 for(const bad of [undefined,[],['hst','hst'],['missing'],['constructor'],['multiple'],'roman']){
    assert.throws(()=>extend([rows[0]],{records:[{...row,observatories:bad}],revisions:[]}))
 }
})
test('questions about a named archive and multiple telescopes preserve the intended scope',()=>{
 for(const q of ['Webb','JWST images','Where can I get Webb data?','How can I access the James Webb Space Telescope archive?']){
  const matches=lookup('search',{q})
  assert.equal(matches.total,lookup('index',{observatory:'jwst'}).records,q)
  assert(matches.items.every(r=>r.observatories.includes('jwst')))
  const answer=lookup('ask',{q})
  assert.equal(answer.id,'observatory-jwst',q)
  assert(answer.sources.some(s=>s.source===lookup('index',{observatory:'jwst'}).archive))
 }
 assert.equal(lookup('ask',{q:'What happened at the JWST catalog position?'}).id,'external')
 assert.equal(lookup('ask',{q:'Which telescopes?'}).id,'observatories')
 assert.equal(lookup('search',{q:'Hubble + Webb'}).items[0].id,'RF0011')
 assert.equal(lookup('search',{q:'TESS exoplanets'}).items[0].id,'RF0257')
 assert.equal(lookup('search',{observatory:'jwst',topic:'stars',source:'Papers'}).items[0].id,'RF0011')
 assert.equal(lookup('search',{observatory:'hst',q:'RF0015'}).total,0)
 assert(!lookup('record',{id:'RF0002'}).observatories.includes('euclid'),'a field name alone is insufficient')
 for(const op of ['next','search','runs','index'])assert.throws(()=>lookup(op,{observatory:'unknown'}))
 assert.throws(()=>lookup('runs',{id:'R00',observatory:'hst'}))
})
test('an agent can follow a profile into a task and read its evidence, including through older clients',async()=>{
 const profile=await call('observatory_guide',{observatory:'hst'})
 assert.equal(profile.id,'hst')
 const job=(await call('next_task',{observatory:'hst',who:'agent'})).items[0]
 const packet=await call('get_packet',{id:job.id})
 assert(job.observatories.includes('hst'))
 assert(packet.observatories.includes('jwst'))
 assert.equal(packet.records[0].id,'RF0011')
 const a=await call('ask_research',{q:'Which telescopes?'})
 assert.deepEqual(a,await call('ask_fieldnotes',{q:'Which telescopes?'}))
 assert.equal(a.id,'observatories')
})

test('the Roman metadata feed retries one timeout but honors a rate limit',async t=>{
 let arxiv=0,datacite=0
 t.mock.method(globalThis,'fetch',async url=>{
   if(new URL(url).hostname==='export.arxiv.org'){
     if(++arxiv===1)throw new DOMException('Timeout','TimeoutError')
     return new Response('<feed><entry><id>https://arxiv.org/abs/2612.29317</id><title>Roman study</title><published>2026-12-17T00:00:00Z</published></entry></feed>')
   }
   datacite++
   return new Response('Rate limited',{status:429})
 })
 const {latest}=await import('../lib/latest.mjs?timeout-check')
 const result=await latest()
 assert.equal(arxiv,2)
 assert.equal(datacite,1)
 assert.equal(result.observatory,'roman')
 assert.equal(result.mode,'partial')
 assert.deepEqual(result.unavailable,['datacite'])
 assert.equal(result.items[0].record,'RF0015')
})
