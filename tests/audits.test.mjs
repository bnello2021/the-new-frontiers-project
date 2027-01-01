import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {distribution,exact} from '../tools/exact.mjs'
import {lookup} from '../lib/library.mjs'
import {rpc} from '../lib/mcp.mjs'
import {checkResult} from '../public/agents/packet.mjs'

const get=name=>JSON.parse(readFileSync('public/data/'+name+'.json'))
const bytes=s=>Buffer.byteLength(s)
const hash=b=>createHash('sha256').update(b).digest('hex')
test('a fresh task comes with all its evidence under one byte cap via JSON or MCP',async()=>{
 const query={who:'agent',stage:'fresh',minutes:12,bundleBytes:10000}
 const q=lookup('next',query)
 assert.equal(q.total,1)
 const [w]=q.items
 assert.equal(w.id,'W28')
 assert(!w.example)
 assert.equal(w.portable.bytes,bytes(w.text))
 assert.equal(w.portable.sha256,hash(w.text))
 assert.deepEqual(JSON.parse(w.text.trimEnd().split('\n\n').at(-1)),get('reviewer-overlap'))
 assert.deepEqual(lookup('next',{...query,bundleBytes:w.portable.bytes}),q)
 assert.equal(lookup('next',{...query,bundleBytes:w.portable.bytes-1}).total,0)
 assert.equal(lookup('next',{...query,exclude:w.id}).total,0)
 for(const bad of [{bundleBytes:0},{bundleBytes:90001},{limit:2},{detail:true},{delivery:'notes'}]){
   assert.throws(()=>lookup('next',{...query,...bad}))
 }
 assert.deepEqual((await rpc({id:1,jsonrpc:'2.0',method:'tools/call',params:{name:'next_task',arguments:query}})).body.result.structuredContent,q)
})
test('only records with worked reports are marked repeat',()=>{
 const examples=get('manifest').examples
 const jobs=lookup('next',{stage:'repeat',limit:25}).items
 assert.deepEqual(jobs.map(j=>j.id).sort(),['W03','W17','W23','W25','W27','W37','W41','W44'])
 for(const job of jobs){
   const file=examples.find(r=>r.task===job.id).result
   assert.equal(job.example,file.url)
   const buf=readFileSync('public'+new URL(job.example).pathname)
   assert.equal(hash(buf),file.sha256)
   const report=JSON.parse(buf)
   assert.deepEqual(checkResult(report,{ids:[job.id],release:get('index').release,schema:get('submission.schema')}),[])
   assert(report.limits.length>40)
 }
 for(const t of lookup('next',{delivery:'verified',limit:25}).items){
   assert(lookup('task',{id:t.id}).inputs.every(f=>f.bytes>0&&f.sha256))
 }
 assert.equal(lookup('next',{delivery:'notes'}).total,10)
 assert.deepEqual(lookup('next',{delivery:'inline',stage:'fresh',limit:25}).items.map(w=>w.id),['W28','W30','W31','W39','W43','W45'])
 assert.equal(lookup('next',{delivery:'notes',stage:'repeat'}).total,0)
})
test('spacing audit checks 891 geometries and agrees with the original raw and fitted counts',()=>{
 const a=lookup('runs',{id:'R15',detail:true}).counts
 const b=lookup('runs',{id:'R13',detail:true}).counts
 assert.equal(a.verifiedScores,2*5*9*99)
 assert.equal(a.levels.length,9)
 for(const t of a.levels){
   assert.equal(t.impossible,0)
   assert.equal(t.partial+t.unrestricted,99)
   assert(t.validPairs<=t.totalPairs)
   assert(t.minimumFraction>0)
   assert.equal(t.fraction,+(t.validPairs/t.totalPairs).toFixed(6))
   for(const cond of ['both','no_light'])for(const method of ['raw','all']){
     assert.equal(t[cond][method],b.levels[t.scale][cond][method].strict)
   }
 }
 const p=a.levels[4]
 assert.deepEqual([p.both.raw,p.both.all,p.no_light.raw,p.no_light.all],[0,0,58,11])
})
test('whole responses stay together in a shuffle, including joint misses',()=>{
 const two=[{truth:{A:1,B:2},claude:{hits:[]},gemini:{hits:[]}},{truth:{A:1,B:2},claude:{hits:['A','B']},gemini:{hits:['B','A']}}]
 assert.deepEqual(distribution(two),[1n,0n,1n,0n,0n])
 const e=exact(get('reviews'))
 assert.deepEqual(e,get('conditional-exact'))
 const r=lookup('runs',{id:'R16',detail:true}).counts
 assert.equal(r.atLeastObserved,77)
 assert.equal(r.totals.actualUnseen,e.observed)
 assert.equal(r.analyticMean,e.mean)
 assert.deepEqual(r.interval,[22,29])
 assert.deepEqual(r.interval,e.interval)
 assert.equal(r.permutations,Object.values(r.histogram).reduce((s,x)=>s+x,0))
 assert(Math.abs(r.mean-e.mean)<0.05)
 assert(Math.abs(r.atLeastObserved/r.permutations-e.upperFraction)<.001)
})
test('repeat and negative controls keep missing positions separate from moved marks',()=>{
 const t=get('repeats')
 for(const k of ['claude','gemini']){
   const rows=t[k].rows
   assert.equal(rows.length,8)
   for(const flag of ['cellSetChanges','hitFlips','reasonChanges','movedWithin'])assert.equal(t[k][flag],rows.filter(r=>r[flag]).length)
   assert(rows.every(r=>!(r.hitFlips&&r.movedWithin)))
 }
 const s=get('stability')
 assert.equal(s.rows.length,10)
 assert.equal(new Set(s.rows.map(x=>x.id)).size,9)
 assert.equal(s.rows.filter(r=>r.missing).length,5)
 assert.equal(s.rows.filter(r=>r.reused).length,2)
 assert.deepEqual([0,1,2].map(n=>s.rows.filter(t=>t.stable===n).length),[7,3,0])
 for(const r of s.rows){
   assert.equal(r.stable,r.distances.filter(x=>x!=null&&x<=4).length)
   assert.equal(r.missing,r.distances.filter(x=>x==null).length)
 }
})
