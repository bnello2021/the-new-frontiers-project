import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {lookup} from '../lib/library.mjs'
import {rpc} from '../lib/mcp.mjs'
import {readFeed} from '../lib/latest.mjs'
const hash=body=>createHash('sha256').update(body).digest('hex')
const read=name=>readFileSync('public/data/'+name)
const call=async(name,args)=>(await rpc({jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:args}})).body.result

test('small evidence can be read directly over MCP and verified from the raw file',async()=>{
 const q=(await call('read_input',{id:'W23',input:1})).structuredContent
 assert.equal(q.format,'json')
 assert.equal(q.sha256,hash(read('control-cases.json')))
 assert.equal(q.sha256,q.chunkSha256)
 assert.equal(q.nextOffset,null)
 assert.equal(q.value.denominator,1200)
 assert.equal(q.value.flagged.length,9)
 assert.equal((await call('read_input',{id:'W02',input:2})).structuredContent.format,'reference')
 assert((await call('read_input',{id:'W03',input:3})).isError)
 assert((await call('read_input',{id:'W23',input:1,url:'ignored'})).isError)
})
test('input pages reassemble byte-for-byte even at UTF-8 boundaries',()=>{
 let offset=0,text='',i=0
 do{
   const q=lookup('input',{id:'W15',input:2,bytes:8191,offset})
   assert(q.chunkBytes<=8191)
   assert(!q.text.includes('\ufffd'))
   assert.equal(hash(q.text),q.chunkSha256)
   text+=q.text
   offset=q.nextOffset
   assert(++i<100)
 }while(offset!=null)
 assert.equal(hash(text),hash(read('records.ndjson')))
 assert.throws(()=>lookup('input',{id:'W23',input:1,offset:99999}))
 assert.throws(()=>lookup('input',{id:'W23',input:0}))
 assert.throws(()=>lookup('input',{id:'W23',input:1,bytes:50000}))
 assert.equal(lookup('input',{id:'W08',input:1}).format,'reference')
})
test('preview is opt-in and only returns the corresponding public PNG',async()=>{
 const id='COSJ100133+022036'
 assert.equal((await call('inspect_case',{id})).content.length,1)
 const q=await call('inspect_case',{id,preview:true})
 assert.equal(q.content[1].mimeType,'image/png')
 assert.deepEqual(Buffer.from(q.content[1].data,'base64'),readFileSync('public/examples/'+id+'-views.png'))
 assert((await call('inspect_case',{id,preview:'yes'})).isError)
 assert.equal((await call('inspect_case',{id:'019',preview:true})).content.length,1)
})
test('reviewer overlap uses planted hits only and a known denominator',()=>{
 const [models,cd,gd]=lookup('runs',{id:'R14',detail:true}).counts.all
 assert.deepEqual([models.seen,models.shared,models.impliedUnseen,models.actualUnseen],[90,26,4.7692,30])
 assert.deepEqual([cd.shared,gd.shared,cd.actualUnseen,gd.actualUnseen],[64,20,14,30])
 assert.equal(lookup('ask',{q:'How much did both models miss?'}).id,'overlap')
})
test('adjacent research is accessible separately from the commissioning count',()=>{
 const q=readFeed('arxiv','<feed><entry><id>https://arxiv.org/abs/2612.35838</id><title>Roman galaxies</title><published>2026-12-21</published></entry></feed>')[0]
 assert.equal(q.context.basis,'Simulated galaxies')
 assert(!q.indexed)
 const ideas=JSON.parse(read('related-methods.json'))
 assert.equal(ideas.length,10)
 assert.equal(ideas.find(t=>t.id==='M09').task,'W28')
 for(const t of ideas){
   assert(lookup('task',{id:t.task}))
   for(const topic of t.topics)assert(lookup('topic',{topic}).ideas.some(u=>u.id===t.id))
 }
})
