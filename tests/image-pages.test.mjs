import test from 'node:test'
import assert from 'node:assert/strict'
import {collectOverlappingImages as merge} from '../lib/image-pages.mjs'
const t=Date.UTC(2026,11,27),end=t+86400000
const ms=(i,interval=2000)=>t+interval*i
const row=(i,stamp=ms(i))=>({id:'hst:'+i,released:new Date(stamp).toISOString()})
const sample=(n=1152,step=2000)=>Array.from({length:n},(_,k)=>row(n-k-1,ms(n-k-1,step)))
const source=(input,failAt=0)=>{
 let seq=0
 return async(lo,hi)=>{
  if(++seq===failAt)throw Error('retry')
  const results=input.filter(x=>Date.parse(x.released)>=lo&&Date.parse(x.released)<hi).slice(0,1001)
  return {rows:results.slice(0,1000),scanned:results.length,partial:results.length>1000,urls:[]}
 }
}
test('no request beyond a complete first response',async()=>{
 for(const k of [0,1,1000]){
  const x=await merge(t,end,source(sample(k)))
  assert.equal(x.rows.length,k);assert.equal(x.partial,false);assert.equal(x.pages.length,1)
 }
})
test('1,152 products, no duplication across repeated boundaries',async()=>{
 const x=await merge(t,end,source(sample()))
 assert.equal(x.rows.length,1152);assert.equal(x.partial,false)
 assert.deepEqual(x.pages.map(p=>p.added),[1000,152])
 assert.equal(new Set(x.rows.map(r=>r.id)).size,1152)
})
test('same timestamp on opposite sides of boundary',async()=>{
 const z=sample()
 z[1000].released=z[999].released
 const x=await merge(t,end,source(z))
 assert.equal(x.rows.length,z.length);assert.equal(x.partial,false)
})
test('saturated timestamp and page limit stay explicitly partial',async()=>{
 const a=await merge(t,end,source(sample(1152,0)))
 assert.equal(a.partial,true);assert.equal(a.reason,'saturated boundary');assert.equal(a.rows.length,1000)
 const b=await merge(t,end,source(sample()),{maxPages:1})
 assert.equal(b.partial,true);assert.equal(b.reason,'page limit')
})
test('first failure propagates, later failure preserves sample',async()=>{
 await assert.rejects(merge(t,end,source(sample(),1)))
 const a=await merge(t,end,source(sample(),2))
 assert.equal(a.partial,true);assert.equal(a.reason,'follow-up unavailable');assert.equal(a.rows.length,1000)
})
test('time limit preserves sample',async()=>{
 let i=0
 const a=await merge(t,end,source(sample()),{clock:()=>++i,stopAfter:2})
 assert.equal(a.reason,'time budget');assert.equal(a.partial,true);assert.equal(a.pages.length,1)
})
test('a multi-page query handles half-open bounds and duplicate identifiers',async()=>{
 const input=[row(9000,end),...sample(2700),row(0,t),row(9001,t-1500)]
 const a=await merge(t,end,source(input))
 assert.equal(a.partial,false);assert.equal(a.rows.length,2700)
 assert(!a.rows.some(x=>['hst:9000','hst:9001'].includes(x.id)))
})
