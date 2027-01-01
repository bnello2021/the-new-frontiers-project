import test from 'node:test'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {motionReport} from '../tools/motion-data.mjs'
import {lookup} from '../lib/library.mjs'
import {dailyFilter} from '../public/brief-answer.mjs'
import {initial,advance,describe,downloadInfo,watchDefinition,labels} from '../lib/daily-ledger.mjs'
import {providers,DAY,iso} from '../lib/daily-sources.mjs'
import {separation} from '../lib/rubin-geometry.mjs'
import {parseDirect,parseFink,targets} from '../lib/rubin.mjs'

const json=key=>JSON.parse(read('public/'+key+'.json'))
const input=json('review/motion/inputs'),checks=json('review/motion/checks')
const report=json('data/motion'),reviews=json('data/motion-reviews')
const ids=['RF0584','RF0602']
const pos=([ra,dec])=>({ra,dec})
const digest=b=>createHash('sha256').update(b).digest('hex')
const close=(a,b,tolerance=0.00001)=>assert(Math.abs(a-b)<tolerance,`${a} vs ${b}`)
const bytes=x=>JSON.stringify(x).replace(/"(\d{18})"/g,'$1')
test('R19 re-derives both alert offsets on a sphere and reports the actual sky coverage',()=>{
 assert.deepEqual(motionReport(),report)
 assert.deepEqual(report.cases.map(t=>t.id),ids)
 assert.equal(report.status,'inconclusive')
 assert.equal(report.counts.romanCoadds,16)
 assert.equal(report.counts.comparisonSources,15)
 for(const row of report.cases){
  const {alert:a,position:p,id,roman}=row
  const c=input.cases[id],result=checks[id]
  close(separation(a,pos(p.predictionDeg)),p.fromPredictionArcsec.alert)
  close(separation(a,pos(c.pin)),c.alert.pinSeparation,0.00006)
  close(Math.hypot(...p.fromPinArcsec.science.map((x,i)=>x-p.fromPinArcsec.predicted[i])),p.fromPredictionArcsec.science)
  close(Math.hypot(...p.shiftArcsec),p.lengthArcsec)
  assert(p.fromPredictionArcsec.science<0.03&&p.fromPredictionArcsec.alert>0.43)
  assert(p.changeOmittingLastEpochArcsec<0.002)
  assert.equal(a.diaSourceId,c.alert.diaSourceId)
  assert.equal(typeof a.diaObjectId,'string')
  assert.equal(a.dipoleFitAttempted,false)
  assert.equal(a.detections,1)
  assert.equal(c.broker['fink-sources'].rows,1)
  assert.equal(roman.excluded,id==='RF0602'?4:0)
  assert.deepEqual(roman.dates,id==='RF0584'?['2026-09-29','2026-10-11']:['2026-10-24','2026-11-12'])
  for(const band of roman.bands)assert.equal(c.roman.filter(t=>t.band===band&&t.prefix).length,4)
  for(const t of result.roman){
   const src=c.roman.find(v=>v.prefix===t.prefix)
   assert(t.covered===t.total&&t.minContributors>0&&t.errorArcsec<0.02)
   for(const part of [...src.ranges.data,...src.ranges.context]){
    assert(part.start>0&&part.start+part.bytes<=src.size)
    assert.match(part.sha256,/^[a-f0-9]{64}$/)
   }
  }
  assert.equal(c.roman.filter(t=>t.excluded).length,roman.excluded)
  assert(c.roman.every(t=>!t.excluded||(!t.prefix&&!t.ranges)))
  assert.equal(result.target.science.boundary,false)
  assert.equal(result.target.template.boundary,false)
 }
})
test('R19 reports contrary measurements, sensitivity and denominators without treating other alerts as standards',()=>{
 const visited=new Set()
 for(const {id,fit:f,comparisons:c,position:p}of report.cases){
  const {controls,target}=checks[id]
  assert.equal(f.variants,18)
  assert.equal(f.shiftPreferred,f.variants)
  assert(f.weightedSums.shift<f.weightedSums.fixedAtPrediction)
  assert(f.weightedSums.shift<f.weightedSums.fixedAtAlert)
  assert.equal(target.difference.count,f.pixels)
  const [light,err]=f.netChangeNjy
  close(f.netRatio,light/err)
  assert(f.netRatio<2&&f.netRatio>1)
  assert.equal(f.netRatioRange[1]>2,id==='RF0602')
  assert.equal(f.extraAtAlertRatioRange[1]>3,id==='RF0584')
  assert(f.extraAtAlertRatioRange[0]<2)
  const sample=controls.sample
  assert.equal(sample.length,id==='RF0584'?10:5)
  assert.equal(c.positive,sample.length)
  assert.equal(c.screened,44)
  close(c.mismatch,(target.directDelta-light)/target.template.amplitude)
  assert(c.sampleShiftArcsec[2]<p.lengthArcsec)
  for(const v of sample){
   const r=input.cases[id].controls.candidates.find(z=>z.id===v.id)
   assert.equal(r.reason,'test')
   assert.equal(r.visit,input.cases[id].alert.visit)
   assert.equal(r.detector,input.cases[id].alert.detector)
   assert(!visited.has(v.id))
   visited.add(v.id)
   for(const t of [v.primary,v.recentered]){
    close(t.mismatch,(t.science-t.template-t.comboChange)/t.template)
    assert(t.mismatch>0&&!t.boundary)
   }
  }
 }
 assert.equal(visited.size,15)
})
test('The reviewer packet stays anonymous and its first responses and downloads remain verifiable',()=>{
 const html=read('public/motion/index.html','utf8')
 const prompt=read('public'+reviews.prompt.path,'utf8')
 assert(!/RF0584|RF0602|ALeRCE|Gemini|Claude|RF0|Skydex/i.test(prompt))
 assert.match(prompt,/Do not search/)
 assert.deepEqual(reviews.reviews.map(t=>t.name),['Claude','Gemini'])
 assert.equal(reviews.reviews[0].tools,0)
 assert.match(reviews.reviews[1].model,/Auto/)
 for(const r of reviews.reviews){
  assert(r.response.length>1300)
  assert(/(?:field )?A\b/i.test(r.response)&&/(?:field )?B\b/i.test(r.response))
  assert(html.includes('First response from '+r.name))
 }
 for(const item of Object.values(report.evidence)){
  if(!item.sha256)continue
  const buf=read('public'+new URL(item.url).pathname)
  assert.equal(buf.length,item.bytes)
  assert.equal(digest(buf),item.sha256)
 }
 for(const r of report.cases){
  assert(html.includes('id="'+r.id+'"')&&html.includes(r.alert.diaSourceId))
  for(const url of Object.values(r.pixels)){
   const b=read('public'+new URL(url).pathname)
   assert.equal(b.readUInt32BE(16),320)
   assert.equal(b.readUInt32BE(20),320)
  }
 }
 assert(html.includes('W44')&&html.includes('data-follow="R19"'))
 assert.deepEqual(report.editions.map(t=>t.id),['2026-12-31-pm','2027-01-01-am'])
 assert.equal(report.editions[1].sha256,'0a4f2d818c67550164a0e8b0430a6cea3d7ce3f39cb5a761640cb04a197c2f6f')
})
test('Experiment, record, search and packet clients distinguish live updates from R19 results',()=>{
 const run=lookup('runs',{id:'R19',detail:true})
 assert.deepEqual(run.counts,report.counts)
 assert.deepEqual(run.evidence,report.evidence)
 assert(lookup('runs',{q:'RF0584',kind:'all',outcome:'inconclusive'}).items.some(r=>r.id==='R19'))
 assert.equal(lookup('ask',{q:'What did Claude and Gemini say about the Rubin fields?'}).id,'moving-sources')
 for(const id of ids){
  assert.equal(lookup('record',{id}).followUp.url,report.url+'#'+id)
  assert.equal(lookup('ask',{q:'Did '+id+' brighten?'}).id,'moving-sources')
  const live=lookup('ask',{q:'Latest Rubin alerts for '+id})
  assert.equal(live.id,'rubin-live')
  assert.equal(live.watch,id)
 }
 assert.equal(dailyFilter('what changed for r19 today'),'R19')
 const packet=lookup('task',{id:'W44'})
 assert.deepEqual(packet.records.map(t=>t.id),ids)
 for(const input of [1,3]){
  let offset=0,parts=[]
  while(offset!=null){
   const chunk=lookup('input',{id:'W44',input,offset,bytes:8000})
   assert.equal(chunk.format,'utf8')
   assert.equal(digest(chunk.text),chunk.chunkSha256)
   parts.push(chunk.text)
   assert(chunk.nextOffset==null||chunk.nextOffset>offset)
   offset=chunk.nextOffset
  }
  assert.equal(digest(parts.join('')),packet.inputs[input-1].sha256)
 }
 assert.equal(lookup('input',{id:'W44',input:2}).format,'reference')
})
test('Both original source IDs survive broker deduplication and a later ET edition does not log them again',()=>{
 const watch=watchDefinition('R19')
 assert.deepEqual(watch.records,ids)
 assert.deepEqual(watch.sections,[])
 assert(!labels({kind:'alert',fields:[{section:'C1'}],records:[]}).includes('R19'))
 const time=Date.parse('2027-01-01T13:00:00Z'),alerts=ids.map(id=>input.cases[id].alert)
 const alerce=parseDirect(bytes(alerts.map(a=>({...a,survey_id:'lsst',oid:a.objectId,diaObjectId:a.objectId,measurement_id:a.diaSourceId,band:2,band_map:{2:'r'},mjd:a.mjdTai,visit:+a.visit}))),alerts.map(t=>t.objectId),time-DAY,time)
 const fink=parseFink(bytes(alerts.map(a=>({'r:ra':a.ra,'r:dec':a.dec,'r:diaObjectId':a.objectId,'r:diaSourceId':a.diaSourceId,'r:visit':+a.visit,'r:band':'r','r:midpointMjdTai':a.mjdTai,'r:psfFlux':a.psfFlux,'r:psfFluxErr':a.psfFluxErr,'r:isNegative':false,'r:isDipole':false,'r:pixelFlags_edge':false,'r:psfFlux_flag':false}))))
 function reports(t){
  const out=Object.fromEntries(Object.keys(providers).map(k=>[k,{rows:[],scanned:0,partial:false,checked:iso(t),urls:[],from:iso(t-DAY)}]))
  Object.assign(out.alerce,{rows:alerce,scanned:2,details:{objectIds:alerts.map(a=>a.objectId),searched:targets.distinctSearches,limited:[],failed:[]}})
  Object.assign(out.fink,{rows:fink,scanned:2})
  return out
 }
 const first=advance(initial(),reports(time),time,'scheduled')
 const before=downloadInfo(first)
 const result=describe(first,{view:'changes',watch:'R19'})
 assert.equal(result.items.length,2)
 assert.deepEqual(result.items.map(t=>t.diaSourceId).sort(),alerts.map(a=>a.diaSourceId).sort())
 assert(result.items.every(t=>t.brokers.length===2&&t.watches.includes('R19')&&!t.watches.includes('R18')))
 assert.equal(describe(first,{view:'work',watch:'R19'}).items[0].id,'W44')
 const second=advance(first,reports(time+DAY/2),time+DAY/2,'scheduled')
 assert.equal(describe(second,{view:'changes',watch:'R19'}).items.length,0)
 assert.deepEqual(downloadInfo(first),before)
})
test('The independent timing geometry reproduces the vector gaps, signed mismatch and the two second-round critiques',()=>{
 assert.equal(report.counts.responses,4)
 assert.equal(report.counts.rounds,2)
 const p=read('public'+reviews.timing.prompt.path,'utf8')
 assert.equal(p.length,2978)
 assert(!/RF0584|RF0602|Gemini|Claude|Skydex/i.test(p))
 assert.deepEqual(reviews.timing.reviews.map(t=>t.name),['Claude','Gemini'])
 assert.equal(digest(p),reviews.timing.reviews[0].promptSha256)
 assert.equal(reviews.timing.reviews[0].tools,0)
 assert(reviews.timing.reviews.every(r=>r.response.includes('33.5')&&r.response.includes('41.1')&&r.response.includes('29.5')&&r.response.includes('23.2')))
 for(const r of report.cases){
  const a=input.cases[r.id]
  const t=r.templateTest
  assert.equal(t.templateInstrument,'LSSTCam')
  assert(t.templateMjdMin<=t.templateMjdMean&&t.templateMjdMean<=t.templateMjdMax)
  const dt=(a.alert.mjdTai-t.templateMjdMean)/365.25
  const expected=r.position.motionMasYr.map(v=>v*dt/1000)
  const gap=expected.map((v,i)=>r.position.shiftArcsec[i]-v)
  const adjusted=gap.map((v,i)=>v-t.comparisonMedianArcsec[i])
  close(t.baselineYr,dt)
  close(t.lengthArcsec,Math.hypot(...expected))
  close(t.gapArcsec,Math.hypot(...gap))
  close(t.gapAfterMedianArcsec,Math.hypot(...adjusted))
  close(t.afterMedianFraction,t.gapAfterMedianArcsec/t.lengthArcsec)
  assert.equal(t.variants,9)
  assert.equal(t.shiftPreferred,9)
  const w=t.weightedSums
  assert(w.shift<w.fixedAtAlert&&w.fixedAtAlert<w.fixedAtPrediction&&w.fixedAtPrediction<w.sky)
  assert(w.amplitudeFromTemplate<w.fixedAtPrediction&&w.amplitudeFromScience<w.fixedAtPrediction)
  for(const c of a.controls.candidates.filter(t=>t.reason==='test')){
   assert.equal(c.template.templateInstrument,'LSSTCam')
   assert(c.template.templateMjdMean<a.alert.mjdTai)
  }
 }
 const [a,b]=report.cases.map(t=>t.templateTest)
 assert(a.gapArcsec<b.gapArcsec&&a.gapAfterMedianArcsec>b.gapAfterMedianArcsec)
 assert(a.afterMedianFraction>b.afterMedianFraction)
})
