import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {lookup} from '../lib/library.mjs'
import {rpc} from '../lib/mcp.mjs'

const data=path=>readFileSync('public/data/'+path,'utf8')
const avg=rows=>rows.reduce((n,x)=>n+x,0)/rows.length
const same=(x,y,tol=0.00000051)=>assert(Math.abs(x-y)<tol,`${x} differs from ${y}`)
const get=path=>JSON.parse(data(path+'.json'))
function table(file){
 const [header,...values]=data(file+'.csv').trim().split('\n').map(t=>t.split(','))
 return values.map(row=>Object.fromEntries(header.map((k,i)=>[k,['code','sky'].includes(k)?row[i]:row[i]===''?null:+row[i]])))
}
function check(summary,rows){
 assert.equal(summary.n,rows.length)
 assert.equal(summary.noBaseFit,rows.filter(r=>!r.baseFit).length)
 assert.equal(summary.fitFlips,rows.filter(r=>r.baseFit!==r.plusFit||r.baseFit!==r.minusFit).length)
 for(const m of ['raw','median','all','guard']){
   const key=summary[m]
   const plus=rows.map(t=>t[m+'Plus']), minus=rows.map(t=>t[m+'Minus'])
   same(key.positive,avg(plus));same(key.negative,avg(minus))
   same(key.asymmetry,avg(plus.map((x,i)=>Math.abs(x-minus[i]))))
   assert.equal(key.minimum,Math.min(...plus));assert.equal(key.maximum,Math.max(...plus))
   if(m==='raw')for(const x of [...plus,...minus])same(x,1,1e-5)
 }
 same(summary.diff,avg(rows.map(r=>r.guardPlus-r.allPlus)))
}
for(const [file,n,unique] of [['response',8,8],['response-comparisons',64,56]]){
 test(file+' agrees with signed measurements on all placements and rotations',()=>{
   const d=get(file),rows=table(file)
   assert.equal(rows.length,n*48)
   assert.equal(new Set(rows.map(q=>q.sky)).size,unique)
   assert.equal(new Set(rows.map(q=>[q.code,q.placement,q.angle,q.visit,q.amplitude].join('/'))).size,n*48)
   assert.equal(d.records.length,8)
   for(const [key,level] of [['primary',3],['weak',.5]]){
     const batch=rows.filter(r=>r.amplitude===level)
     check(d[key],batch)
     for(const item of d.records){
       const at=batch.filter(r=>r.code===item.code)
       check(item[key],at)
       if(key==='primary'&&item.angles){
         assert.equal(item.angles.length,12)
         for(const [angle,a,b] of item.angles){
           const pair=at.filter(r=>r.angle===angle)
           assert.equal(pair.length,2)
           same(avg(pair.map(r=>r.allPlus)),a)
           same(avg(pair.map(r=>r.guardPlus)),b)
         }
       }
     }
   }
   assert.equal(d.higher,d.records.filter(t=>t.primary.diff>0).length)
 })
}
test('catalog summaries, paired previews and API refer to the same measurements',async()=>{
 const d=lookup('runs',{id:'R17',detail:true}).counts
 assert.equal(d.higher,7)
 const delta=d.records.map(t=>t.primary.diff)
 same(Math.max(...delta)/delta.reduce((a,b)=>a+b),.66,.001)
 assert.equal(d.primary.noBaseFit,12)
 assert.equal(get('response-comparisons').primary.fitFlips,35)
 const signals=table('response')
 for(const t of d.records){
   const args={study:'response',id:t.code}
   const q=lookup('case',args)
   assert.deepEqual(q.angles,t.angles)
   assert.equal(q.atZeroDegrees.length,2)
   for(const visit of q.atZeroDegrees){
     const v=signals.find(s=>s.code===t.code&&s.angle===0&&s.amplitude===3&&s.visit===visit.visit)
     assert.equal(visit.guard,v.guardPlus)
     assert.equal(visit.all,v.allPlus)
     assert.equal(visit.median,v.medianPlus)
     assert.equal(visit.baseFit,!!v.baseFit)
   }
   const reply=(await rpc({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'inspect_case',arguments:{...args,preview:true}}})).body.result
   assert(!reply.isError)
   const png=Buffer.from(reply.content[1].data,'base64')
   assert.equal(createHash('sha256').update(png).digest('hex'),q.previewFile.sha256)
   assert.equal(png.length,q.previewFile.bytes)
   assert.equal(png.readUInt32BE(16),512);assert.equal(png.readUInt32BE(20),256)
 }
 assert.throws(()=>lookup('case',{study:'response',id:'COSJ100134+022039'}))
 assert.throws(()=>lookup('case',{study:'response',id:'001'}))
})
