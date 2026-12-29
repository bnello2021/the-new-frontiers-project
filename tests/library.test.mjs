import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lookup,RequestError,actions} from '../lib/library.mjs'
import {readFeed} from '../lib/latest.mjs'
import {ready,contextFor,draft} from '../public/assist.mjs'
import {esc} from '../public/ui.mjs'
const data=n=>JSON.parse(readFileSync('public/data/'+n+'.json'))
test('snapshot, unique source URLs and plans are different counts',()=>{
 const i=lookup('index')
 assert.deepEqual([i.records,i.distinctSourceLinks,i.groups.Projects,i.groups['Cycle 1']],[891,883,13,118])
 const api=JSON.parse(readFileSync('public/openapi.json'))
 assert.deepEqual(Object.keys(api.paths).sort(),Object.keys(actions).map(k=>'/api/'+k).sort())
})
test('search all pages without duplicated record IDs',()=>{
 const seen=new Set()
 let offset=0
 do{
   const r=lookup('search',{limit:25,offset})
   for(const item of r.items){assert(!seen.has(item.id));seen.add(item.id)}
   offset=r.nextOffset
 }while(offset!==null)
 assert.equal(seen.size,891)
})
test('exact references, topic filters, source types and AI roles',()=>{
 for(const q of ['2612.29317','RF0015','rf0015','https://arxiv.org/abs/2612.29317']){
    assert.equal(lookup('search',{q}).items[0].id,'RF0015')
 }
 assert.equal(lookup('search',{topic:'exoplanets'}).total,60)
 assert.equal(lookup('topic',{topic:'dark-matter'}).records,98)
 assert.equal(lookup('search',{source:'Papers',ai:'ml'}).total,2)
 assert.equal(lookup('search',{source:'Papers',ai:'assisted'}).total,17)
 assert.equal(lookup('search',{until:'2000-01-01'}).total,0)
 assert(lookup('record',{id:'RF0348'}).revision.url.endsWith('25694611'))
})
test('cited notes and unsupported questions',()=>{
 const notes=data('briefs')
 for(const r of notes){
   const a=lookup('ask',{q:r.question})
   assert.equal(a.id,r.id,r.question)
   assert(a.sources.length)
   assert(a.sources.every(s=>new URL(s.source).protocol==='https:'))
 }
 assert.equal(lookup('ask',{q:'price of rice in China?'}).kind,'unknown')
 assert.equal(lookup('ask',{q:'Who uses AI on real Roman images?'}).id,'ai')
 assert.equal(lookup('ask',{q:'Where can I find the raw pixels?'}).id,'pixels')
})
test('budget, stop rule, exclusions, history and attachments',()=>{
 const filter={minutes:15,mb:1,who:'agent'}
 assert.equal(lookup('next',filter).items[0].id,'W23')
 assert.equal(lookup('next',{...filter,exclude:'W03,W15,W23'}).items[0].id,'W17')
 assert.equal(lookup('next',{minutes:0,mb:0}).items.length,0)
 assert.equal(lookup('next',{...filter,detail:true}).items[0].stop,lookup('task',{id:'W23'}).stop)
 const blind=lookup('task',{id:'W02'})
 assert.equal(blind.previous.length,0)
 assert(!blind.inputs.some(f=>/key\.json|reviews\.json/.test(f.url)))
})
test('invalid parameters are explicit and never treated as file paths',()=>{
 for(const [op,args] of [['record',{id:'../unknown'}],['record',{}],['search',{limit:26}],['search',{offset:-1}],
  ['next',{who:'stranger'}],['search',{since:'2026-02-30'}],['search',{topic:'constructor'}],
  ['search',{until:'2026-12-13',since:'2026-12-14'}],['record',{id:'constructor'}],
  ['topic',{topic:'../'}],['task',{id:'bad'}],['runs',{id:'R90'}],['search',{q:' '}],['search',{q:'x'.repeat(261)}],
  ['next',{minutes:NaN}],['case',{id:'019',study:'ranking'}],['search',{detail:'true'}],['index',{foo:''}]]){
   assert.throws(()=>lookup(op,args),RequestError,op+' '+JSON.stringify(args))
 }
 assert.equal(lookup('search',{detail:'1',limit:'2'},true).items.length,2)
 assert.doesNotThrow(()=>lookup('search',{q:'__proto__ constructor'}))
 assert(!esc('<img src=x onerror="alert()">').includes('<'))
})
test('feeds filter unrelated records, distinguish parents and sanitize titles',()=>{
 const feed='<feed><entry><id>https://arxiv.org/abs/2612.29317v2</id><published>2026-12-10T12:00Z</published><title>Roman &amp; &lt;other&gt;</title></entry></feed>'
 const [a]=readFeed('arxiv',feed)
 assert.equal(a.record,'RF0015');assert.equal(a.relation,'exact');assert(!a.title.includes('<'))
 assert.equal(readFeed('arxiv',feed.replace('Roman ','Other ')).length,0)
 const c={id:'10.5281/zenodo.25672820',attributes:{created:'2026-12-27T01:02:03Z',titles:[{title:'Roman'}],relatedIdentifiers:[{relationType:'IsVersionOf',relatedIdentifier:'10.5281/zenodo.25672819'}]}}
 const [r]=readFeed('datacite',JSON.stringify({data:[c,{...c,id:'not a DOI'}]}))
 assert.equal(r.relation,'unchecked');assert.equal(r.record,null);assert(!r.indexed)
 const parent={id:'10.5281/zenodo.25672819',attributes:{relatedIdentifiers:[{relationType:'HasVersion',relatedIdentifier:c.id}]}}
 const [confirmed]=readFeed('datacite',JSON.stringify({data:[c,parent]}))
 assert.equal(confirmed.relation,'version');assert.equal(confirmed.record,'RF0243');assert(!confirmed.indexed)
})
test('local text drafting is opt-in and rejects unknown citations',async()=>{
 const evidence=contextFor('Who uses AI?',lookup('ask',{q:'Who uses AI?'}),{})
 assert(evidence.refs.length&&evidence.text.includes('https://arxiv.org/'))
 let created=0,destroyed=0
 const model={availability:async()=>'downloadable',create:async()=>{created++;return {prompt:async()=>model.result,destroy:()=>destroyed++}}}
 assert(!await ready(model));await assert.rejects(draft(model,evidence));assert.equal(created,0)
 model.availability=async()=>'available'
 model.result='Invalid [S33]'
 await assert.rejects(draft(model,evidence))
 model.result='Source [S1]'
 assert.equal(await draft(model,evidence),'Source [S1]')
 assert.equal(destroyed,2)
})
