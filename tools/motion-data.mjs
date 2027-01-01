/** Build the concise, machine-readable R19 report from the offline replay. */
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {site,repo} from '../public/settings.mjs'
const dir='/review/motion/'
const json=path=>JSON.parse(read('public'+path,'utf8'))
const round=(n,d=5)=>Number(n.toFixed(d))
const range=a=>[round(Math.min(...a)),round(Math.max(...a))]
const pair=(a,b)=>[round(a),round(b)]
function artifact(path){
 const bytes=read('public'+path)
 return {url:site+path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
}
export function motionReport(){
 const raw=json(dir+'inputs.json'),all=json(dir+'checks.json'),report=json('/data/motion-reviews.json')
 for(const f of [raw.archive,report.image,report.prompt,report.timing.prompt]){
  const {sha256,bytes}=artifact(f.path)
  assert.equal(f.sha256,sha256)
  assert.equal(f.bytes,bytes)
 }
 assert.deepEqual(Object.keys(raw.cases),Object.keys(all))
 const cases=Object.entries(raw.cases).map(([id,row])=>{
  const {alert,astrometry,broker,field,program,alias,name}=row
  const {trajectory:m,target:t,checks:x,controls:c,roman,timeTest:timing}=all[id]
  const a=id==='RF0584'
  const d=t.difference,grid=t.sensitivity
  const pred=timing.mean.fit
  assert.equal(row.template.templateInstrument,'LSSTCam')
  assert(Math.abs(Math.hypot(...m.pm)*timing.mean.years/1000-timing.mean.length)<1e-9)
  assert.equal(report.key[alias],id)
  assert.equal(alert.detections,1)
  assert.equal(broker['fink-sources'].sameMeasurement,true)
  assert.equal(grid.length,18)
  assert.equal(roman.length,8)
  assert.match(alert.diaSourceId,/^\d{18}$/)
  assert.equal(c.sample.length,row.controls.eligible.test)
  const gaps=c.sample.map(r=>r.primary.mismatch)
  const pos=m.predFromPin.map((p,j)=>round(p+t.scienceResidual[j],6))
  const ref=pos.map((p,j)=>round(p-t.shift[j],6))
  return {
   id,alias,name,field,program,link:site+'/motion#'+id,
   finding:a?'The current source lies near the predicted position. Motion can explain much of the residual. A weak second component at the selected peak remains sensitive to the fit.':
    'The current source lies near the predicted position. Motion fits much of the pattern. A small positive net component remains plausible in this noisier image.',
   next:a?'Test for a repeat at the offset coordinate in a different visit after fitting the moving source and registering nearby stars.':
    'Measure flux along the predicted track in later r-band images. Use an independently calibrated reference and non-alerted comparison stars.',
   watch:site+'/today?watch='+id,edition:site+'/today?date=2027-01-01-am&watch='+id+'&show=alerts',
   source:astrometry.origin,codeRevision:astrometry.revision,
   roman:{bands:['F062','F158'],dates:[...new Set(roman.map(c=>c.date))],products:roman.length,excluded:row.roman.filter(t=>!t.prefix).length,
    centroidGapArcsec:range(roman.map(t=>t.errorArcsec)),coverage:roman.every(t=>t.covered===t.total),minContributors:Math.min(...roman.map(t=>t.minContributors))},
   alert:{diaSourceId:alert.diaSourceId,diaObjectId:alert.objectId,observed:alert.observed,visit:alert.visit,detector:alert.detector,band:alert.band,ra:alert.ra,dec:alert.dec,
    detections:alert.detections,forcedRows:alert.forcedRows,dipoleFitAttempted:alert.dipoleFitAttempted,isDipole:alert.isDipole,
    psfNjy:[alert.psfFlux,alert.psfFluxErr],apertureNjy:[alert.apFlux,alert.apFluxErr],psfRatio:round(x.psfFluxOverError),apertureRatio:round(x.apertureOverError),
    alerce:broker.dia.url,fink:broker['fink-sources'].url,reportedBy:['ALeRCE','Fink'],preliminaryClassifier:alert.models[0]},
   position:{pinDeg:row.pin,motionMasYr:m.pm.map(n=>round(n)),predictionDeg:m.prediction.map(n=>round(n,9)),fromPinArcsec:{predicted:m.predFromPin.map(n=>round(n,6)),science:pos,template:ref,alert:m.alertFromPin.map(n=>round(n,6))},
    fromPredictionArcsec:{science:round(t.directSep),alert:round(t.alertSep),alertAlternateMotion:round(x.altDistance)},changeOmittingLastEpochArcsec:round(m.changeOmitLatest),
    shiftArcsec:t.shift.map(n=>round(n)),lengthArcsec:round(t.size),angleToMotionDeg:round(t.pmAngle,2),freeGradientAngleDeg:round(x.gradientAngle,2)},
   fit:{pixels:d.count,weightedSums:{shift:round(d.motion.chi),fixedAtPrediction:round(d.atStar.chi),fixedAtAlert:round(d.atAlert.chi),shiftPlusChange:round(d.combo.chi)},
    netChangeNjy:pair(d.combo.amps[1],d.combo.err[1]),netRatio:round(d.combo.amps[1]/d.combo.err[1]),extraAtAlertNjy:pair(d.withOffset.amps[2],d.withOffset.err[2]),extraAtAlertRatio:round(d.withOffset.amps[2]/d.withOffset.err[2]),
    modelAtAlertNjy:round(t.estimate),directDeltaNjy:pair(t.directDelta,t.directErr),aperturesNjy:t.radii.map(v=>({radiusPx:v.radius,value:pair(v.net,v.formal)})),
    variants:grid.length,shiftPreferred:grid.filter(v=>v.betterThanFlux>0).length,netRangeNjy:range(grid.map(v=>v.amp)),netRatioRange:range(grid.map(v=>v.amp/v.sigma)),extraAtAlertRatioRange:range(grid.map(v=>v.offsetAmp/v.offsetError))},
   templateTest:{...row.template,source:broker.templateTiming.url,baselineYr:round(timing.mean.years,7),
    expectedArcsec:timing.mean.vector.map(n=>round(n,7)),lengthArcsec:round(timing.mean.length,7),lengthRangeArcsec:[timing.max.length,timing.min.length].map(n=>round(n,7)),
    spreadDays:round(timing.spanDays,7),trackSpanArcsec:round(timing.predictedSmear,7),
    discrepancyArcsec:timing.mean.gap.map(n=>round(n,7)),gapArcsec:round(timing.mean.distance,7),shiftFormalArcsec:timing.shiftFormal.map(n=>round(n,7)),
    comparisonMedianArcsec:c.primary.vector.map(n=>round(n,7)),gapAfterMedianArcsec:round(timing.afterMedian,7),
    afterMedianFraction:round(timing.afterMedian/timing.mean.length),weightedSums:{sky:round(timing.skyOnly),shift:round(pred.motion.chi),
     fixedAtPrediction:round(pred.atStar.chi),fixedAtAlert:round(pred.atAlert.chi),amplitudeFromScience:round(timing.fixedAmplitudes.science),amplitudeFromTemplate:round(timing.fixedAmplitudes.template)},
    variants:timing.variants.length,shiftPreferred:timing.variants.filter(v=>v.improvement>0).length,netChangeNjy:pair(pred.combo.amps[1],pred.combo.err[1]),extraAtAlertNjy:pair(pred.withOffset.amps[2],pred.withOffset.err[2])},
   comparisons:{screened:row.controls.candidates.length,used:c.sample.length,positive:gaps.filter(n=>n>0).length,mismatch:round(c.target.primary.mismatch),
    sampleMismatch:c.primary.mismatch.map(n=>round(n)),sampleShiftArcsec:c.primary.shift.map(n=>round(n)),recenteredMismatch:round(c.target.recentered.mismatch),sampleMedianRecentered:round(c.recentered.mismatch[1])},
   pixels:Object.fromEntries(['f062','f158','science','template','difference'].map(p=>[p,site+dir+id+'-'+p+'.png']))
  }
 })
 return {
  run:'R19',asOf:raw.retrieved,status:'inconclusive',url:site+'/motion',task:site+'/packets/W44.json',live:site+'/api/rubin?watch=R19',
  title:'Did two moving stars brighten?',
  conclusion:'The two direct Rubin sources are consistent with the earlier tracks. A shift between the reference and current images fits both residuals better than a pure brightness change at the prediction. Neither one-visit alert establishes variability, a separate transient or a stellar class.',
  selection:'Two map records with single new Rubin detections in the January 1 morning edition after the December 31 evening baseline. Selected within 2 arcseconds of rounded pins. Prior positions from Skydex. No population inference.',
  counts:{records:cases.length,detections:cases.length,romanCoadds:cases.reduce((n,x)=>n+x.roman.products,0),comparisonSources:cases.reduce((n,x)=>n+x.comparisons.used,0),reviewers:report.reviews.length,rounds:2,responses:report.reviews.length+report.timing.reviews.length},
  definitions:{templateTest:'Geometry fixed from pre-alert motion and the LSSTCam template weighted mean time at the detection. No Rubin image centers were fitted for this prediction. The gap is a vector distance. Subtracting the median comparison vector is a stress test. The afterMedianFraction denominator is the predicted displacement length. The first fit uses measured image centers.',vectors:'East, north. Distances in arcseconds. The shift goes from the fitted template center to the science center.',flux:'nJy pairs give value and formal error. Ratios are descriptive. The motion-plus-change fit uses the two direct centers. The extra-at-alert column adds a third component at the selected peak.',score:'Weighted squared residual sum on the same difference pixels with the same local plane. Lower fits better. Direct centers are estimated from related images.',comparison:'Mismatch = (science amplitude − template amplitude − fitted net change) / template amplitude. Sample triplets give minimum, median and maximum. Other alerts from the same detector and visit are diagnostic only.'},
  limits:['No independent repeat visit in these broker records. The prior motion is linear. Earliest, weighted mean and latest template times are known. We have not fitted the individual constituent exposures. Blends, registration, color, parallax, kernel mismatch and noise could all matter.',
   'Image pixels and model terms are correlated. The sample and peaks were selected in the same data. Formal errors exclude selection and model uncertainty. Classifier labels are preliminary.',
   'The image reviews shared a plate and the numerical reviews shared the same fit summaries. They provide no independent observations.'],
  reviews:{Claude:'Motion residual preferred in both fields. Warned that knowing the direction could bias the reading.',Gemini:'Extrapolation error favored for A, template mismatch or noise for B. Left both associations open.',timing:{Claude:'Priority A for the directional mismatch and the possible extra source.',Gemini:'Priority B for the larger raw mismatch and possible brightness change.',audit:'Both recovered the vectors. The median-subtracted mismatch is smaller for B both absolutely and relative to the predicted track. These comparison alerts cannot calibrate the shifts.'}},
  cases,editions:raw.editions,
  evidence:{inputs:artifact(dir+'inputs.json'),measurements:artifact(raw.archive.path),checks:artifact(dir+'checks.json'),reviews:artifact('/data/motion-reviews.json'),plate:artifact(report.image.path),instructions:artifact(report.prompt.path),timingInstructions:artifact(report.timing.prompt.path),replay:repo+'/blob/v1.13.0/research/motion.py',methods:repo+'/blob/v1.13.0/research/motion.md'}
 }
}
