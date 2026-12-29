import test from 'node:test'
import assert from 'node:assert/strict'
import {collect,confirmFamilies,iso,text,DAY} from '../lib/daily-sources.mjs'
import {initial,advance,describe,researchRecord,runQueries} from '../lib/daily-ledger.mjs'
import {atom} from '../api/digest.js'
const end=Date.parse('2026-12-29T13:00:00Z'),start=end-DAY
const parent='10.5281/zenodo.25672819'
const children=['10.5281/zenodo.25672820','10.1234/test']
const metadata=(id,attributes={})=>({id,attributes:{created:iso(start),updated:iso(end-1),...attributes}})
const input=children.map(id=>metadata(id,{titles:[{title:'Webb <b>galaxy</b>'}],types:{resourceTypeGeneral:'Dataset'},version:'v1',
 relatedIdentifiers:[{relatedIdentifier:parent,relationType:'IsVersionOf'}]}))
const family=metadata(parent,{relatedIdentifiers:children.map(relatedIdentifier=>({relatedIdentifier,relationType:'HasVersion'}))})
const report=(now,rows)=>({checked:iso(now),rows,scanned:rows.length,urls:[]})
const raw=data=>JSON.stringify({data,meta:{total:data.length}})
test('unverified metadata cannot grant a catalog match, become task instructions or create a revision',async()=>{
 const failed=await collect('datacite',start,end,{request:async url=>{
  const params=new URL(url).searchParams
  if(params.get('query').startsWith('doi:'))throw Error('Parent lookup failed')
  assert.match(params.get('fields[dois]'),/types,version/)
  return raw(input)
 }})
 const [row]=failed.rows
 assert.equal(row.parentConfirmed,false)
 assert.equal(row.version,'v1')
 assert.equal(row.resourceType,'Dataset')
 assert.equal(row.title,'Webb galaxy')
 const lead=researchRecord(row)
 assert.equal(lead.record,undefined)
 assert.equal(lead.relation,'unreviewed')
 assert.equal(lead.action,'Review lead')
 assert.match(lead.reason,/unconfirmed/)
 const first=advance(initial(),{datacite:report(end,failed.rows)},end)
 assert.equal(describe(first).counts.doiFamilies,2)
 for(const task of describe(first,{view:'work'}).items){
  assert(new URL(task.evidence).hostname==='newfrontiersproject.org')
  assert(!task.why.includes(row.title))
 }
 const updated={...row,updated:iso(end+1)}
 const late=advance(first,{datacite:report(end+DAY,[updated])},end+DAY)
 assert.equal(late.changes[0].action,'Check metadata')
 const version=advance(late,{datacite:report(end+2*DAY,[{...updated,version:'v2'}])},end+2*DAY)
 assert.equal(version.changes[0].action,'Compare versions')
})
test('only a reciprocal HasVersion link confirms a parent and versions stay individually visible',async()=>{
 for(const inBatch of [true,false]){
  let calls=0
  const result=await collect('datacite',start,end,{request:async url=>{
   calls++
   assert.equal(new URL(url).origin,'https://api.datacite.org')
   if(calls>1){
    assert(new URL(url).searchParams.get('query').includes(parent))
    return raw([family])
   }
   return raw(inBatch?[family,...input]:input)
  }})
  assert.equal(calls,inBatch?1:2)
  assert.equal(result.rows.length,2)
  assert(result.rows.every(t=>t.parentConfirmed))
  assert(result.rows.every(t=>researchRecord(t).record==='RF0243'))
  const issue=advance(initial(),{datacite:report(end,result.rows)},end)
  assert.equal(describe(issue).counts.datasets,2)
  assert.equal(describe(issue).counts.doiFamilies,1)
  const work=describe(issue,{view:'work'}).items
  assert(work.every(t=>t.evidence.startsWith('https://newfrontiersproject.org/')))
  assert(work.every((t,i)=>!i||t.relevance<=work[i-1].relevance))
  assert.equal(work.find(t=>t.id==='W42').priority,42)
 }
 const unlinked=[{source:'https://doi.org/10.1234/unlinked',parent:'https://doi.org/'+parent}]
 await confirmFamilies(unlinked,async()=>raw([family]))
 assert.equal(unlinked[0].parentConfirmed,false)
})
test('strip format and tag characters, quote untrusted Atom titles, preserve normal science text',()=>{
 const title=text('W\u200debb \u2066\u202d\u{E0041}galaxy Hα')
 assert.equal(title,'Webb galaxy Hα')
 const row={id:'arxiv:1234.12345',source:'https://arxiv.org/abs/1234.12345',created:iso(end-100),updated:iso(end-1),revision:'v2',title,observatories:['jwst']}
 const issue=advance(initial(),{arxiv:report(end,[row])},end)
 assert(atom(describe(issue,{view:'digest'})).includes('First match (unreviewed title) “Webb galaxy Hα”'))
})
test('a delayed Thursday preprint survives a weekend and a later revision is logged just once',async()=>{
 const now=Date.parse('2026-12-28T13:00:00Z'),posted=Date.parse('2026-12-24T14:00:00Z')
 const prior=advance(initial(),{arxiv:report(now-DAY/2,[])},now-DAY/2)
 const row={id:'arxiv:1234.00001',revision:'v1',created:iso(posted),updated:iso(posted),title:'Roman galaxies',source:'https://arxiv.org/abs/1234.00001',observatories:['roman']}
 const seen=await runQueries(prior,now,async(key,lo,hi)=>report(now,key==='arxiv'&&lo<=posted&&posted<hi?[row]:[]))
 const issue=advance(prior,seen,now)
 assert.equal(issue.changes.length,1)
 assert(issue.changes[0].late)
 const next=advance(issue,{arxiv:report(now+DAY,[row])},now+DAY)
 assert.equal(next.changes.length,0)
 const revision={...row,updated:iso(now+DAY),revision:'v2'}
 const changed=advance(next,{arxiv:report(now+2*DAY,[revision,revision])},now+2*DAY)
 assert.equal(changed.changes.length,1)
 assert.equal(changed.changes[0].action,'Compare changes')
})
