import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {checkResult} from '../public/agents/packet.mjs'
import {lookup,actions,tools} from '../lib/library.mjs'
import {version,release,site} from '../public/settings.mjs'

const load=f=>JSON.parse(read('public/'+f+'.json','utf8'))
const hash=value=>createHash('sha256').update(value).digest('hex')
test('W38 separates history and a first response across both packet formats and guides',()=>{
 const t=load('packets/W38')
 assert.deepEqual(t.inputs.map(t=>t.url.slice(site.length)),['/review/revisit/instructions.txt','/review/revisit/field.png'])
 assert.deepEqual([t.previous,t.records],[[],[]])
 assert(!t.example&&!t.portable)
 for(const line of [JSON.stringify(t),read('public/packets/W38.md','utf8')]){
  assert.match(line,/Coordinator checks issue history and verifies the two input hashes/)
  assert.match(line,/only the original prompt and PNG/)
  assert.match(line,/saves the first complete response/)
  assert.match(line,/priorExposure/)
  assert(!/Check current GitHub issues first|star-check|revisit\.json|Gaia|Oct(?:ober)? \d|Nov(?:ember)? \d|band anchored|brightening/.test(line))
 }
 for(const path of ['public/llms.txt','public/agents/guide.md']){
  const guide=read(path,'utf8')
  assert.match(guide,/W38 coordinator packet/)
  assert.match(guide,/fresh reviewer only/)
  assert(!/Gaia DR3|brightening|anchored on|reproduces most|view [24] at R/i.test(guide))
 }
 const form=read('public/review/revisit/index.html','utf8')
 assert.match(form,/name="priorExposure"[^>]*required/)
 for(const f of t.inputs){
  assert(form.includes(f.sha256))
  assert.equal(hash(read('public'+new URL(f.url).pathname)),f.sha256)
 }
})
test('W38 result formats require exposure and both original hashes',()=>{
 const p=load('packets/W38'),schema=load('data/submission.schema')
 const obj={task:p.id,release:p.release,method:'One pass, fresh reviewer.',evidence:p.inputs.map(t=>t.sha256),
  status:'inconclusive',result:'Saved original response.',limits:'Uncalibrated.',next:'Check exposures.'}
 const test=data=>checkResult(data,{ids:[p.id],schema,release:p.release})
 assert(test(obj).length)
 assert(test({...obj,priorExposure:'unknown'}).length)
 assert(test({...obj,priorExposure:'none',evidence:obj.evidence.slice(1)}).length)
 for(const value of ['none','exposed','unsure'])assert.deepEqual(test({...obj,priorExposure:value}),[])
 assert.deepEqual(schema.allOf[0].then.properties.evidence.allOf.map(t=>t.contains.const),obj.evidence)
 const altered={...schema,allOf:[]}
 assert.match(checkResult({...obj,priorExposure:'none'},{schema:altered,ids:[p.id],release:p.release}).join(' '),/original W38 submission schema/)
})
test('search across published outcomes preserves the default experiment view and traceable evidence',()=>{
 const old=lookup('runs')
 const records=lookup('runs',{kind:'all',detail:true})
 assert.equal(old.items.length,21)
 assert.equal(records.total,29)
 assert.equal(records.version,version)
 assert.equal(records.release,release)
 assert.equal(lookup('runs',{kind:'report'}).total,8)
 assert.equal(lookup('runs',{id:'W25'}).outcome,'negative')
 assert(lookup('runs',{outcome:'negative'}).items.some(x=>x.id==='R02'))
 assert(lookup('runs',{q:'band R18'}).items.some(x=>x.id==='R18'))
 assert.equal(lookup('runs',{kind:'report',q:'W41'}).items[0].id,'W41')
 assert(lookup('runs',{kind:'all',observatory:'jwst'}).items.every(q=>q.observatories.includes('jwst')))
 assert(!records.items.some(r=>r.id==='W38'))
 const html=read('public/results/index.html','utf8')
 for(const row of records.items){
  const url=new URL(row.evidence.url)
  const path=url.origin===site?'public'+url.pathname:url.pathname.split('/v'+version+'/')[1]
  const bytes=read(path)
  assert.equal(bytes.length,row.evidence.bytes)
  assert.equal(hash(bytes),row.evidence.sha256)
  assert(html.includes('id="'+row.id+'"')&&html.includes(row.evidence.sha256))
  assert(row.limits&&row.summary&&row.next.length)
 }
})
test('the bounded queue explains empty filters and its defaults match both contracts',()=>{
 const q={who:'agent',stage:'fresh',minutes:12,bundleBytes:10000}
 const [t]=lookup('next',q).items
 assert.equal(t.id,'W28')
 assert.equal(hash(Buffer.from(t.text)),t.portable.sha256)
 const missing=lookup('next',{...q,exclude:'W28'})
 assert.equal(missing.total,0)
 assert.match(missing.reason,/filters|byte limit/)
 assert(missing.suggestion&&missing.results.endsWith('/results'))
 assert.equal(lookup('next').items.length,1)
 const counts=load('data/tasks').reduce((c,r)=>{if(r.portable)c[r.portable.kind]++;return c},{'source notes':0,'task data':0})
 assert.deepEqual(counts,{'source notes':10,'task data':10})
 for(const [action,n] of [['today',10],['next',1],['latest',10],['search',5]]){
  const desc=actions[action].inputSchema.properties.limit.description
  assert(desc.includes('Default '+n+','))
  assert.equal(load('openapi').paths['/api/'+action].get.parameters.find(p=>p.name==='limit').description,desc)
 }
 for(const t of tools)assert.equal(t.annotations.openWorldHint,['daily_brief','ask_research','latest_leads','rubin_alerts','review_leads'].includes(t.name))
})
test('Cycle 1 separates planned methods from previous sample selection',()=>{
 const audit=load('data/cycle1-ai')
 assert.equal(audit.items.length,118)
 const ids=audit.items.filter(r=>r.plannedML).map(r=>r.id)
 assert.equal(ids.length,19)
 const planned=lookup('search',{source:'Cycle 1',ai:'planned',limit:25})
 assert.deepEqual(planned.items.map(r=>r.id).sort(),ids.sort())
 assert(ids.includes('RF0073')&&ids.includes('RF0109')&&!ids.includes('RF0074'))
 const [ground]=lookup('search',{ai:'prior'}).items
 assert.equal(ground.id,'RF0074')
 assert.equal(lookup('ask',{q:'Which Roman Cycle 1 programs use machine learning?'}).id,'cycle-ai')
})

test('packet and exact-check commands refuse older Node versions even with a backported main flag',()=>{
 for(const file of ['tools/exact.mjs','public/agents/packet.mjs']){
  for(const [v,flag] of [['22.18.0','true'],['24.1.0','undefined']]){
   const s=read(file,'utf8').replaceAll('process.versions.node.split',JSON.stringify(v)+'.split').replaceAll('import.meta.main',flag)
   const run=spawnSync(process.execPath,['--input-type=module'],{input:s,encoding:'utf8'})
   assert.equal(run.status,1)
   assert.match(run.stderr,/Use Node 24\.2 or later/)
  }
 }
})

test('optional result pages preserve every unpaged match, including in the MCP schema',()=>{
 const schema=actions.runs.inputSchema.properties
 assert.equal(schema.limit.maximum,25)
 assert.equal(schema.offset.minimum,0)
 for(const filter of [{},{kind:'all'},{q:'background'},{kind:'report',detail:true},{outcome:'negative'}]){
  const all=lookup('runs',filter).items
  const collected=[]
  let offset=0
  do{
   const result=lookup('runs',{...filter,offset,limit:2})
   assert.equal(result.total,all.length)
   assert.equal(result.offset,offset)
   assert(result.items.length<=2)
   collected.push(...result.items)
   assert(result.nextOffset===null||result.nextOffset===offset+2)
   offset=result.nextOffset
  }while(offset!==null)
  assert.deepEqual(collected,all)
 }
 assert.equal(lookup('runs',{offset:1}).items.length,5)
 assert.throws(()=>lookup('runs',{id:'W25',limit:2}),/without id/)
 assert.throws(()=>lookup('runs',{kind:'all',limit:26}))
})
