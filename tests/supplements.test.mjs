import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {lookup} from '../lib/library.mjs'
const data=name=>JSON.parse(read('public/data/'+name+'.json'))
const sha=b=>createHash('sha256').update(b).digest('hex')

test('R18 additional products retain the original measurements and expose changes in input coverage',()=>{
 const extra=data('r18-followup'),plan=data('r18-inputs'),star=data('star-check')
 assert.equal(sha(read('public'+extra.input)),extra.inputSha256)
 for(const [file,pin] of Object.entries(plan.files)){
  const bytes=read(file)
  assert.deepEqual([bytes.length,sha(bytes)],[pin.bytes,pin.sha256])
 }
 assert.deepEqual(extra.visits.map(t=>t.product),plan.observations.map(t=>t.product))
 assert.equal(new Set(extra.visits.map(t=>t.product)).size,9)
 const old=extra.visits.filter(t=>t.sample==='R18')
 assert.deepEqual(old.map(t=>t.R.nativeSum),star.target.sums)
 for(const row of extra.visits){
  assert(row.archive.startsWith('https://mast.stsci.edu/'))
  assert.equal(row.R.missingInMeasurement,0)
  assert.equal(row.K.missingInMeasurement,0)
  assert.equal(row.R.controls.length,7)
 }
 const input=extra.visits.filter(t=>t.R.inputs).map(t=>t.R.inputs.aperture)
 assert.deepEqual(input.map(a=>a.map(r=>[r.pixels,r.files.length])),[[[29,12]],[[29,2]],[[29,6]],[[29,3]],[[29,1]]])
 const [a,b]=extra.visits.slice(-2)
 assert.equal(b.R.missingInWindow,2)
 assert.equal((Date.parse(b.startUTC)-Date.parse(a.endUTC))/1000,extra.november.gapSeconds)
 assert.equal(extra.november.gapSeconds,82.036)
 assert.equal(extra.november.firstMinusSecond.observed,1.147917)
 assert.equal(extra.november.firstMinusSecond.allSeven.estimate,1.112963)
 const t=extra.transfer
 assert.equal(t.additional.length,5)
 const rms=get=>+Math.sqrt(t.additional.reduce((s,v)=>s+get(v)**2,0)/5).toFixed(6)
 assert.equal(rms(v=>v.observed),t.rmsRaw)
 assert.equal(rms(v=>v.allSeven.residual),t.rmsAdjusted)
 assert.equal(rms(v=>v.withoutNearest.residual),t.rmsWithoutNearest)
 assert(t.rmsRaw<t.rmsWithoutNearest&&t.rmsWithoutNearest<t.rmsAdjusted)
 assert(lookup('task',{id:'W40'}).inputs.some(t=>t.sha256===extra.inputSha256))
})
test('the 600-pair direction check sums to the per-section counts',()=>{
 const audit=data('visit-order')
 for(const [file,expected] of Object.entries(audit.inputs))assert.equal(sha(read('public/data/'+file)),expected)
 const {all,...sections}=audit.results
 assert.equal(all.n_pairs,600)
 assert.deepEqual([all.peaks.forward.test,all.peaks.forward.found,all.peaks.reverse.test,all.peaks.reverse.found],[1080,563,689,563])
 for(const method of ['peaks','masked','selected'])for(const order of ['forward','reverse']){
  for(const k of ['test','found'])assert.equal(all[method][order][k],Object.values(sections).reduce((s,part)=>s+part[method][order][k],0))
  assert.equal(all[method][order].fraction,all[method][order].found/all[method][order].test)
 }
})
test('exact shared-miss tails state their grouping and recompute all four radii',()=>{
 const {radii,regrouped,exactTail}=data('scoring-sensitivity')
 assert.equal(regrouped[0].original.tail,exactTail.atLeastObserved)
 assert.deepEqual(regrouped.map(a=>a.radiusPixels),radii.map(a=>a.radiusPixels))
 for(const [i,row] of regrouped.entries())for(const k of ['original','field','section']){
  assert.equal(row[k].sharedMisses,radii[i].sharedMisses)
  assert(row[k].tail>=0&&row[k].tail<=1)
 }
 assert.equal(regrouped[0].field.tail,.03422742)
 assert.equal(regrouped[0].section.tail,.04284668)
 assert.equal(regrouped[2].section.tail,.3125)
 assert.equal(regrouped[3].original.tail,.185720509)
})
