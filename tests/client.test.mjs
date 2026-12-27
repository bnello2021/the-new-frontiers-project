import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read,writeFileSync as write,mkdtempSync,rmSync,copyFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {checkResult} from '../public/agents/packet.mjs'
const json=p=>JSON.parse(read(p,'utf8'))
const sample=json('public/examples/W03/result.json')
const refs={ids:['W03'],release:sample.release,schema:json('public/data/submission.schema.json')}
test('format checker accepts completed reports and rejects incomplete drafts, wrong IDs and unsafe URLs',()=>{
 assert.deepEqual(checkResult(sample,refs),[])
 for(const invalid of [null,[],{},...[
  {next:'  '},{status:'verified'},{task:'W02'},{release:'2000-01-01'},
  {extra:1},{evidence:[]},{evidence:['']},{sources:['http://invalid']},
  {sources:['https://user@example.org']},{sources:['https://example.org/?access_token=placeholder']}
 ].map(change=>({...sample,...change}))]){
  assert(checkResult(invalid,refs).length>0)
 }
})
test('offline check validates named inputs and detects a changed file',()=>{
 const temp=mkdtempSync(join(tmpdir(),'fieldnotes-check-'))
 const inspect=()=>spawnSync(process.execPath,['public/agents/packet.mjs','check',temp],{encoding:'utf8'})
 try{
   for(const [from,to] of [['examples/W03/result.json','result.json'],['packets/W03.json','packet.json'],
        ['data/submission.schema.json','submission.schema.json'],['data/reviews.json','input-01'],['data/results.json','input-02']]){
      copyFileSync('public/'+from,join(temp,to))
   }
   const r=inspect()
   assert.equal(r.status,0,r.stderr)
   assert.equal(JSON.parse(r.stdout).submitted,false)
   write(join(temp,'result.json'),'{}')
   assert.match(inspect().stderr,/Missing task/)
   write(join(temp,'result.json'),JSON.stringify(sample))
   write(join(temp,'input-02'),'[]')
   assert.match(inspect().stderr,/Size or hash changed/)
 }finally{rmSync(temp,{recursive:true})}
})
