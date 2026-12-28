import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import {readPatch} from '../public/streak-math.mjs'
import {otherShape,replayTransfer,verifyTransfer} from '../public/transfer-math.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex')
const load=name=>JSON.parse(read('public/data/'+name+'.json'))
const transfer=load('transfer'),positions=load('revisit'),streak=load('streak')
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,[a,b].join(' vs '))

test('W41 plan and all twelve inputs agree with the frozen record',()=>{
 assert.equal(sha(read('research/transfer-plan.md')),transfer.planSHA256)
 assert.equal(Object.keys(transfer.inputs).length,12)
 assert.deepEqual(JSON.parse(read('research/audit-inputs.json')).W41,transfer.inputs)
 for(const [path,digest] of Object.entries(transfer.inputs))assert.equal(sha(read(path)),digest)
 assert.equal(sha(read('research/streak.py')),'740735b42cba4213e57425b5c576b609fa89637402380494a9ed5b42d86f281c')
})

test('a stripe wraps at 180 degrees with a matching reversal of its signed offset',()=>{
 const shapes=[[178,-3,1],[0,3,2],[2,2,3]].map(([angle,offset,width])=>({angle,offset,width}))
 assert.deepEqual(otherShape(shapes),{angle:0,offset:3,width:2})
 assert.equal(otherShape([60,120,0].map(angle=>({angle,offset:0,width:2}))).angle,60)
 assert.throws(()=>otherShape(shapes.slice(0,2)))
})

test('W41 held-out visit choices, losses and aperture sums agree with NumPy on every row',()=>{
 assert.equal(transfer.measurements.length,8)
 for(const label of ['R','C3']){
  const p=positions.records.find(v=>v.label===label)
  const held=transfer.measurements.filter(t=>t.label===label)
  const prior=streak.measurements.filter(t=>t.label===label)
  assert.deepEqual(held.map(t=>t.date),positions.dates)
  for(const [k,row] of held.entries()){
   assert.deepEqual(row.training,positions.dates.filter(d=>d!==row.date))
   const bytes=read('public'+p.inputs[Math.floor(k/2)].path)
   const patch=readPatch(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),p,k%2)
   const actual=replayTransfer(patch,prior,k)
   verifyTransfer(actual,row)
   const x=row.transferred
   assert(x.shape.boundaries.includes('width'))
   if(label==='R')assert(x.shape.boundaries.includes('offset'))
   for(const [i,h] of x.heights.entries())near(h,actual.fixed.heights[i])
   near(actual.fixed.background,x.background)
   near(row.sums.transferred-row.sums.original,row.sums.transferredChange)
   near(row.sums.sameDate-row.sums.original,row.sums.sameDateChange)
   if(!row.passed)assert.equal(row.sums.original,row.sums.transferred)
   const check=structuredClone(row)
   check.losses.constant.a+=0.01
   assert.throws(()=>verifyTransfer(actual,check))
  }
  const summary=transfer.summary[label]
  for(const key of ['original','sameDate','transferred'])near(summary.contrast[key],held[3].sums[key]-held[2].sums[key])
  assert.equal(summary.passed,held.filter(row=>row.passed).length)
  assert.equal(summary.beatsSameDate,held.filter(row=>row.losses.transferred?.mean<row.losses.sameDate.mean).length)
 }
})

test('the rejected visit is unaltered and all reported contrasts have explicit denominators',()=>{
 const {R,C3}=transfer.summary
 assert.deepEqual([R.passed,R.n,C3.passed,C3.n],[3,4,4,4])
 assert.deepEqual([R.beatsSameDate,C3.beatsSameDate],[0,2])
 assert.equal(transfer.measurements.filter(t=>t.passed).length,7)
 const failure=transfer.measurements.find(t=>!t.passed)
 assert.equal(failure.label,'R')
 assert.equal(failure.date,'2026-10-07')
 assert(failure.transferred.height<0)
 assert.equal(failure.losses.transferred,undefined)
 assert.equal(failure.sums.transferredChange,0)
 assert.equal((100-100*R.contrast.transferred/R.contrast.original).toFixed(1),'1.6')
 assert.equal((100-100*R.contrast.sameDate/R.contrast.original).toFixed(1),'64.0')
 assert(C3.contrast.original>0&&C3.contrast.transferred<0)
})

test('ranker controls and the stripe comparison keep separate source files',()=>{
 const packet=id=>JSON.parse(read('public/packets/'+id+'.json'))
 const ranker='d2b25c6978951dea5d812a303c019ca187843504976a962108e1136b4a2717ce'
 assert.equal(sha(read('research/transfer.py')),ranker)
 for(const id of ['W18','W20']){
  const source=packet(id).inputs.find(t=>t.url.endsWith('/research/transfer.py'))
  assert.equal(source.sha256,ranker)
  assert(!packet(id).inputs.some(t=>t.url.includes('stripe_transfer.py')))
 }
 const stripe=packet('W42').inputs.find(t=>t.url.endsWith('/research/stripe_transfer.py'))
 assert.equal(stripe.sha256,sha(read('research/stripe_transfer.py')))
 assert.notEqual(stripe.sha256,ranker)
 assert(JSON.parse(read('public/examples/W41/result.json')).sources.some(t=>t.endsWith('/research/stripe_transfer.py')))
})
