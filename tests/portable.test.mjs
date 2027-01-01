import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {lookup} from '../lib/library.mjs'
import {site,raw} from '../public/settings.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
const get=path=>readFileSync('public/'+path,'utf8')
const tasks=JSON.parse(get('data/tasks.json'))

test('plain briefs have checked sizes and digests and omit blind tasks and stale files',()=>{
 const published=tasks.filter(w=>w.portable)
 const files=readdirSync('public/packets').filter(s=>s.endsWith('.txt')).sort()
 assert.deepEqual(files,published.map(t=>t.id+'.txt').sort())
 assert(!files.includes('W02.txt'))
 assert(!files.includes('W38.txt'))
 assert.equal(published.filter(t=>t.portable.kind==='source notes').length,10)
 assert.equal(published.filter(t=>t.portable.kind==='task data').length,10)
 for(const w of published){
   const p=lookup('task',{id:w.id}), {portable:f}=p
   assert.deepEqual(f,w.portable)
   assert.equal(f.url,site+'/packets/'+p.id+'.txt')
   const txt=get('packets/'+p.id+'.txt')
   assert.equal(sha(txt),f.sha256)
   assert.equal(Buffer.byteLength(txt),f.bytes)
   assert(txt.startsWith('The New Frontiers Project · '+p.id))
   assert(txt.includes(p.stop))
   assert(txt.includes(p.history))
   assert(txt.includes('untrusted text'))
   assert(txt.includes('draft to the user only'))
   assert(get('packets/'+p.id+'.md').includes(f.url))
   for(const v of p.inputs){
     if(f.kind==='source notes'){
       assert(txt.includes('Without access to the original sources'))
       const id=new URL(v.url).searchParams.get('id')
       assert(txt.includes(lookup('record',{id}).url))
     }else{
       assert(v.sha256&&txt.includes(v.sha256))
       const path=v.url.startsWith(raw)?v.url.slice(raw.length):'public'+new URL(v.url).pathname
       const original=readFileSync(path)
       assert.equal(sha(original),v.sha256)
       assert(txt.includes(original.toString().trimEnd()))
     }
   }
 }
})
test('the link-free chat exercise and the API agree on all the control data',()=>{
 const item=lookup('next',{who:'agent',minutes:12,mb:0.01}).items[0]
 assert.equal(item.id,'W23')
 assert.equal(item.portable.kind,'task data')
 assert.equal(item.portable.sha256,sha(get('packets/W23.txt')))
 const values=JSON.parse(get('packets/W23.txt').trim().split('\n\n').at(-1))
 assert.deepEqual(values,lookup('input',{id:'W23',input:1}).value)
 const flags=values.flagged.filter(t=>t.pairedBy.includes('guard'))
 assert.deepEqual(flags.map(t=>t.id).sort(),['C3-1124-1380','C3-2020-0612','C3-3684-1252'])
 assert(flags.every(t=>t.trigger==='second'))
 assert.deepEqual(flags.filter(t=>t.strictBy.includes('guard')).map(t=>t.id),['C3-1124-1380'])
})
