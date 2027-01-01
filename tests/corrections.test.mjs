/** Corrections found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28. Offline. No Python and no network. */
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import {matches,locationOf} from '../public/review/score.mjs'
import {tools,lookup} from '../lib/library.mjs'
import {describe} from '../lib/daily-ledger.mjs'
import {version} from '../public/settings.mjs'

const text=path=>read(path,'utf8')
const json=path=>JSON.parse(text(path))
const data=name=>json('public/data/'+name+'.json')
const sha=path=>createHash('sha256').update(read(path)).digest('hex')
const near=(a,b,tolerance)=>assert(Math.abs(a-b)<=tolerance,a+' is not within '+tolerance+' of '+b)
const count=(words,phrase)=>words.split(phrase).length-1
const visible=html=>html.replace(/<head>[\s\S]*?<\/head>|<script[\s\S]*?<\/script>|<svg[\s\S]*?<\/svg>/g,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
const star=data('star-check'),scoring=data('scoring-sensitivity')
const attribution='an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28'
const withdrawn='At R, a compact peak and light from a nearby band can coexist. Nearby comparison regions reproduce most of the measured rise from October 29 to November 6. A real brightening is not excluded.'
const earlier='The earlier pages did not claim a change at R. The W37 report already said the 64% does not assign a physical fraction to the streak.'
const bound='There is no calibrated bound on an intrinsic change.'
const constantK='K’s four sums are consistent with a constant source given the published local scatter (chi-square about 5.0 for 3 degrees of freedom).'
const extrapolated='+1.35 with a line-fit error of about 0.11 (+1.22 without the nearest control) against +1.385 observed'
const tolerated='inside a tolerance of 0.5 arcsec set after the misses were computed'
const caveat='The wider radius was chosen after the fact and credits more chance matches.'
// Evidence published before the review. A correction changes words and adds checks. It never changes these bytes.
const frozen={
 'public/data/revisit.json':'97e485b7a5fbf03b695abbbe9f0786f14a6bcda47dc4c512eb70284243b58023',
 'public/data/streak.json':'5d73ad2ad8eb1e4f16202b0fdd3f3a0a3004968e0ddf0a0620950a38ff92f7a0',
 'public/data/transfer.json':'e20a1bc7d9ccdbc9d6907c891b9edab21ce45034d24697840a31b617796c5238',
 'public/data/reviews.json':'be745d76dc0cc50e9160b3e77f353a8994df3a03d8fc0ec72e0313d9a9a80ff3',
 'public/data/conditional.json':'79615c648db704d781c50c5bcfd559bd35daf12a85ff951335fd40531788c1f5',
 'public/data/conditional-exact.json':'ab606b4cf3ac47d4869ac037fa1fe39f7f2111ebcfe2b5bf7df0e41c5034b13f',
 'public/review/revisit/field.png':'2d2f77b3211514bf92102c0144e58755563e2556820d46b681368d5df5a95a1c',
 'public/review/revisit/instructions.txt':'16551e0ea8e6275a542134eae8a857cb046300fb2f6372a5631e4e4d9fd525c6'
}

test('the evidence published before the review keeps its bytes and both checks pin the files they read',()=>{
 for(const [path,digest] of Object.entries(frozen))assert.equal(sha(path),digest,path)
 for(const check of [star,scoring]){
  assert(Object.keys(check.inputs).length>=2)
  for(const [path,digest] of Object.entries(check.inputs)){
   assert.equal(sha(path),digest,path)
   if(Object.hasOwn(frozen,path))assert.equal(digest,frozen[path])
  }
  assert.equal(check.found,'Found in '+attribution+'.')
 }
 assert(Object.hasOwn(star.inputs,'research/sources.json'))
 const visit=data('revisit')
 for(const input of visit.blindInputs)assert.equal(sha('public'+input.path),input.sha256)
 assert.deepEqual(visit.blindInputs.map(f=>f.sha256.slice(0,8)),['2d2f77b3','16551e0e'])
 const r=visit.records.find(p=>p.label==='R')
 for(const input of r.inputs)assert.equal(star.inputs['public'+input.path],input.sha256)
})

test('the band passes the catalogued star on every fitted date and misses the two other bright stars',()=>{
 const visit=data('revisit'),r=visit.records.find(p=>p.label==='R')
 const rad=Math.PI/180
 const apart=(a,b)=>2*Math.asin(Math.sqrt(Math.sin((b.dec-a.dec)*rad/2)**2+Math.cos(a.dec*rad)*Math.cos(b.dec*rad)*Math.sin((b.ra-a.ra)*rad/2)**2))/rad*3600
 // Proper motion from the catalog epoch, recomputed here. pmra includes cos(dec).
 const moved=(s,day)=>{
  const years=((Date.parse(day)-Date.UTC(2016,0,1))/86400000-.5)/365.25
  return {years,ra:s.ra+s.pmra*years/3.6e6/Math.cos(s.dec*rad),dec:s.dec+s.pmdec*years/3.6e6}
 }
 const s=star.star
 assert.deepEqual([s.catalog,s.sourceId,s.referenceEpoch,s.queried],['Gaia DR3','1652299521073043456',2016,'2026-12-28'])
 assert.deepEqual([s.pmra,s.pmdec],[-3.225272381782861,9.38049703846322])
 assert.deepEqual(s.atObservation.map(t=>t.date),visit.dates)
 for(const at of s.atObservation){
  const now=moved(s,at.date)
  near(at.yearsSinceReferenceEpoch,now.years,1e-4)
  near(at.ra,now.ra,2e-9)
  near(at.dec,now.dec,2e-9)
  near(at.separationArcsec,apart(r,now),1e-3)
  assert(at.displayPixel.every(v=>v<0))
 }
 near(s.separationAtReferenceEpochArcsec,apart(r,s),1e-3)
 assert.equal(s.separationArcsec,s.atObservation.at(-1).separationArcsec)
 assert.equal(s.separationArcsec.toFixed(1),'9.7')
 assert.equal(s.separationAtReferenceEpochArcsec.toFixed(2),'9.63')
 near(Math.hypot(s.eastArcsec,s.northArcsec),s.separationArcsec,0.01)
 const searches=data('revisit-trials').context.filter(c=>c.type==='catalogSearch')
 assert(searches.length>=2&&searches.every(c=>c.radiusArcsec===star.projectSearch.radiusArcsec&&c.radiusArcsec<s.separationAtReferenceEpochArcsec))
 // The projection uses the coadd's own reference point and fits the five published positions closely.
 const frames=Object.entries(json('research/sources.json')).filter(([key])=>key.slice(0,-1)===r.id.split('-')[0]).map(([,v])=>v.wcs)
 assert.equal(frames.length,2)
 for(const w of frames)assert.deepEqual([w.ra_ref,w.dec_ref],[star.fit.tangentPoint.ra,star.fit.tangentPoint.dec])
 assert.deepEqual([star.fit.tangentPoint.ra,star.fit.tangentPoint.dec],[261,71.93222861180432])
 assert(star.fit.rmsPixels<0.001&&star.fit.rmsWithoutRowFlip>10)
 near(star.fit.arcsecPerPixel,0.055,0.0001)
 near(star.fit.arcsecPerPixel,frames[0].pixel_scale_ref*3600,0.0001)
 // Every fitted date is inside the stated tolerance. No band points at either of the other bright stars.
 assert.deepEqual([star.tolerance.arcsec,star.tolerance.pixels],[0.5,+(0.5/star.fit.arcsecPerPixel).toFixed(2)])
 assert(star.tolerance.note.includes('The tolerance was set after the misses were computed.'))
 assert(star.limits.includes('In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec.'))
 // Prose gives only the widest miss, to one decimal: the misses move with the step and origin of the line search.
 const widest=Math.max(...star.bands.map(b=>Math.abs(b.missAtStarPixels*star.fit.arcsecPerPixel)))
 assert.equal(widest.toFixed(1),'0.4')
 for(const path of ['README.md','research/README.md']){
  assert(text(path).includes('within about 0.4 arcsec of '),path)
  assert(text(path).includes(tolerated),path)
  assert(text(path).includes('In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec.'),path)
 }
 assert.deepEqual(star.bands.map(b=>b.date),visit.dates)
 for(const band of star.bands){
  assert(Math.abs(band.missAtStarArcsec)<=star.tolerance.arcsec,band.date)
  assert.equal(band.withinTolerance,true)
  near(band.missAtStarArcsec,band.missAtStarPixels*star.fit.arcsecPerPixel,0.002)
 }
 const last=star.bands.at(-1)
 assert.equal(last.date,star.controls.band)
 assert(Math.abs(last.fromR)<4&&star.bands.slice(0,3).every(b=>Math.abs(b.fromR)>50))
 near(last.fromR,star.controls.perpendicularOffset,1e-9)
 const others=star.otherStars.stars
 // The cone query reached 108 arcsec. The three listed stars are its only entries brighter than G 15.
 assert.equal(star.otherStars.coneRadiusArcsec,108)
 assert(star.otherStars.note.includes('The three stars listed are the only ones brighter than G 15 within 108 arcsec of R in the cone query of 2026-12-28.'))
 assert([s,...others].every(o=>o.gMag<15&&o.separationArcsec<star.otherStars.coneRadiusArcsec))
 assert.deepEqual(others.map(o=>[o.gMag,o.ra,o.dec]),[[13.814145,264.60111891372765,72.99810250848154],[14.7286625,264.6749575094306,72.99164741331882]])
 for(const other of others){
  assert.equal(other.missPixels.length,star.bands.length)
  assert(other.missPixels.every(v=>Math.abs(v)>140))
  near(other.separationArcsec,apart(r,moved(other,star.controls.band)),1e-3)
  assert(other.separationArcsec>2*s.separationArcsec)
 }
})

test('seven comparison apertures along the band extrapolate to the rise observed at R, with a stated error',()=>{
 const visit=data('revisit'),r=visit.records.find(p=>p.label==='R')
 const published=r.epochs.map(e=>e.apertures['3'].sum)
 assert.deepEqual(star.target.dates,visit.dates)
 star.target.sums.forEach((value,i)=>near(value,published[i],1e-6))
 near(star.target.change,published[3]-published[2],1e-6)
 assert.equal(star.extrapolation.observedAtR,star.target.change)
 const rows=star.controls.rows
 assert.equal(rows.length,7)
 assert.deepEqual(star.controls.compare,visit.dates.slice(2))
 for(const row of rows){
  near(row.change,row.sums[3]-row.sums[2],2e-6)
  // The first date has no band at R. Empty sky there should read as nothing.
  assert(Math.abs(row.sums[0])<0.04)
  near(Math.hypot(row.x-r.x,row.y-r.y),row.step,0.01)
 }
 assert(rows.every((row,i)=>!i||row.change<=rows[i-1].change))
 // Ordinary least squares, its error at R and the fit without the nearest control, recomputed here.
 const fit=list=>{
  const n=list.length,mx=list.reduce((t,v)=>t+v.step,0)/n,my=list.reduce((t,v)=>t+v.change,0)/n
  const sxx=list.reduce((t,v)=>t+(v.step-mx)**2,0)
  const slope=list.reduce((t,v)=>t+(v.step-mx)*(v.change-my),0)/sxx,intercept=my-slope*mx
  const scatter=Math.sqrt(list.reduce((t,v)=>t+(v.change-intercept-slope*v.step)**2,0)/(n-2))
  return {slope,intercept,error:scatter*Math.sqrt(1/n+mx*mx/sxx)}
 }
 const all=fit(rows),fewer=fit(rows.slice(1)),e=star.extrapolation
 near(all.slope,e.slopePerPixel,1e-5)
 near(all.intercept,e.predictedAtR,1e-5)
 near(all.error,e.standardErrorAtR,1e-5)
 assert.equal(e.withoutNearestControl.droppedStep,rows[0].step)
 near(fewer.intercept,e.withoutNearestControl.predictedAtR,1e-5)
 near(fewer.error,e.withoutNearestControl.standardErrorAtR,1e-5)
 near(e.predictedAtR/e.observedAtR,e.ratio,1e-3)
 assert.deepEqual([e.predictedAtR.toFixed(2),e.standardErrorAtR.toFixed(2),e.withoutNearestControl.predictedAtR.toFixed(2),e.observedAtR.toFixed(3)],['1.35','0.11','1.22','1.385'])
 // The observed rise lies within one line-fit error of the full fit and within two of the reduced fit.
 assert(Math.abs(e.observedAtR-e.predictedAtR)<e.standardErrorAtR)
 assert(Math.abs(e.observedAtR-e.withoutNearestControl.predictedAtR)<2*e.withoutNearestControl.standardErrorAtR)
 // K is described with the published sums and the published descriptive scatter only.
 const k=visit.records.find(p=>p.label==='K'),sums=k.epochs.map(t=>t.apertures['3'].sum),scatter=k.epochs.map(t=>t.apertures['3'].scatter)
 assert.deepEqual([star.positionK.sums,star.positionK.scatter],[sums,scatter])
 const weights=scatter.map(v=>1/v**2),mean=sums.reduce((t,v,i)=>t+v*weights[i],0)/weights.reduce((t,v)=>t+v,0)
 near(star.positionK.weightedMean,mean,1e-6)
 near(star.positionK.chiSquare,sums.reduce((t,v,i)=>t+weights[i]*(v-mean)**2,0),1e-3)
 assert.deepEqual([star.positionK.chiSquare.toFixed(1),star.positionK.degreesOfFreedom],['5.0',3])
 assert(star.positionK.limit.includes('descriptive local scatter')&&star.positionK.limit.includes('not a calibrated uncertainty'))
 for(const phrase of ['chosen after inspection','share pixels','physical cause',bound])assert(star.limits.includes(phrase),phrase)
 assert(!/45%|70%|223%/.test(star.limits))
 assert.deepEqual(star.controls.overlap,{rPixels:29,adjacentSharedPixels:[7,6,5,8,8,0],rPixelsInBackground:[20,0,0,0,0,0,0]})
 assert.equal(star.localSearch.withinPixels,12)
 assert.match(star.localSearch.limit,/even in noise/)
 assert.deepEqual(star.localSearch.bands.map(b=>Math.abs(b.fromR)),[11.899,6.274,6.293,3.653])
 assert.deepEqual(star.bands.map(b=>Math.abs(b.fromR)),[92.797,102.582,100.808,3.653])
 assert.equal(e.leaveOneOut.length,7)
 for(const omitted of e.leaveOneOut){
  const retained=star.controls.rows.filter(row=>row.step!==omitted.droppedStep)
  assert.equal(retained.length,6)
  const mean=key=>retained.reduce((s,t)=>s+t[key],0)/retained.length
  const x=mean('step'),y=mean('change')
  const slope=retained.reduce((s,r)=>s+(r.step-x)*(r.change-y),0)/retained.reduce((s,r)=>s+(r.step-x)**2,0)
  near(omitted.predictedAtR,y-slope*x,1e-6)
 }
 assert.match(e.note,/correlations/)
})

test('reviewer counts depend on the match radius and the published rule leaves one target out of reach',()=>{
 const scenes=data('reviews').filter(r=>r.group==='benchmark')
 const totals=data('conditional').totals,exact=data('conditional-exact')
 assert.deepEqual(scoring.radii.map(r=>r.radiusPixels),[8,9.06,10,12.8])
 const [first]=scoring.radii
 assert.deepEqual([first.claude,first.gemini,first.sharedHits,first.sharedMisses],[88,28,26,30])
 assert.deepEqual([first.claude,first.gemini,first.sharedHits,first.sharedMisses],[totals.firstHits,totals.secondHits,totals.shared,totals.actualUnseen])
 assert.deepEqual(scoring.radii.map(r=>r.claude+' / '+r.gemini),['88 / 28','91 / 34','93 / 41','93 / 55'])
 scoring.radii.forEach((row,i)=>{
  // The site's own scorer gives the same totals at every radius.
  for(const who of ['claude','gemini'])assert.equal(scenes.reduce((n,r)=>n+matches(r[who].cells,Object.values(r.truth),row.radiusPixels),0),row[who])
  assert(row.sharedHits<=Math.min(row.claude,row.gemini))
  assert(row.sharedHits+row.sharedMisses<=scoring.targets&&row.claude+row.gemini-row.sharedHits+row.sharedMisses===scoring.targets)
  if(!i)return
  const before=scoring.radii[i-1]
  assert(row.claude>=before.claude&&row.gemini>=before.gemini&&row.sharedMisses<=before.sharedMisses)
 })
 assert.equal(scoring.targets,scenes.reduce((n,r)=>n+Object.keys(r.truth).length,0))
 const cells=Array.from('ABCDEFGHIJ').flatMap(c=>Array.from('0123456789',d=>locationOf(c+d)))
 const reach=([x,y])=>Math.min(...cells.map(([a,b])=>Math.hypot(a-x,b-y)))
 const beyond=scenes.flatMap(r=>Object.entries(r.truth).filter(([,p])=>reach(p)>scoring.rule.publishedRadiusPixels).map(([target,p])=>({case:r.case,target,nearestCenterPixels:+reach(p).toFixed(2)})))
 assert.deepEqual(beyond,scoring.unreachable)
 assert.deepEqual(beyond,[{case:'070',target:'B',nearestCenterPixels:8.66}])
 assert.equal(scoring.rule.cellHalfDiagonalPixels,+Math.hypot(6.4,6.4).toFixed(2))
 assert(scoring.rule.cellHalfDiagonalPixels>scoring.rule.publishedRadiusPixels)
 const tail=from=>Object.entries(exact.probabilities).reduce((s,[k,p])=>s+(Number(k)>=from?p:0),0)
 near(scoring.exactTail.atLeastObserved,exact.upperFraction,1e-9)
 assert.equal(scoring.exactTail.ifOneSharedMissFewer.sharedMisses,exact.observed-1)
 near(scoring.exactTail.ifOneSharedMissFewer.atLeast,tail(exact.observed-1),1e-9)
 assert.equal((100*exact.upperFraction).toFixed(3),'0.764')
 assert.equal((100*scoring.exactTail.ifOneSharedMissFewer.atLeast).toFixed(1),'3.7')
 for(const phrase of ['chosen after seeing the results','credits more chance matches','retrospective checks','sky field and section','without stratification by planted brightness'])assert(scoring.limits.includes(phrase),phrase)
})

test('the unresolved status is withdrawn for R without calling the question settled',()=>{
 const runs=data('runs'),run=runs.find(r=>r.id==='R18'),page=text('public/positions/index.html'),shown=visible(page)
 const readme=text('README.md'),research=text('research/README.md'),about=visible(text('public/about/index.html'))
 const entry=json('content/changes.json').find(c=>c.version==='1.11.0'),index=text('public/llms.txt'),briefs=data('briefs')
 assert.equal(run.status,'nearby light can explain most of the rise at R')
 for(const words of [JSON.stringify(runs),JSON.stringify(entry),readme,research,page,about,index,text('public/brief-ui.mjs'),text('public/today/index.html'),JSON.stringify(briefs)]){
  assert(!/remain unresolved|no longer an open|no longer open|is answered|is settled|is resolved/.test(words))
 }
 for(const words of [run.summary,run.correction.summary,readme,shown,about,entry.summary])assert(words.includes(withdrawn),words.slice(0,60))
 assert(!/star.anchored|Gaia DR3|band anchored|brightening|clear peak/i.test(index))
 for(const words of [briefs.find(b=>b.id==='revisit').answer]){
  assert(words.includes(withdrawn))
  assert(/real brightening is not excluded/.test(words))
 }
 assert.deepEqual([count(shown,earlier),count(readme,earlier)],[1,1])
 for(const words of [run.limits,readme,shown,research,star.limits,briefs.find(b=>b.id==='streak').answer])assert(words.includes(bound),words.slice(0,60))
 for(const words of [run.summary,readme,shown,research]){
  assert(words.includes(constantK),words.slice(0,60))
  assert(words.includes(extrapolated),words.slice(0,60))
 }
 for(const words of [JSON.stringify(runs),readme,page,research,JSON.stringify(briefs)]){
  assert(!/45% to 70%|48% to 223%|Position K is consistent|9\.63 arcsec|at R against \+1\.385/.test(words))
  assert(/about 9\.7 arcsec/.test(words))
 }
 for(const phrase of ['unconfirmed','5 arcsec radius','Gaia DR3 1652299521073043456','chosen after seeing the images','not a calibrated uncertainty'])assert(run.limits.includes(phrase),phrase)
 assert.match(run.followUp.summary,/64% is a limit of the stripe grid/)
 assert.match(run.crossDate.summary,/1\.6%, like the 64% from the same-date fit, is a limit of the stripe grid/)
 assert.equal(run.correction.evidence,'https://newfrontiersproject.org/data/star-check.json')
 assert.equal(run.data,'https://newfrontiersproject.org/data/revisit.json')
 for(const phrase of ['id="correction"','How much of the rise at R comes from nearby light?</h2>','Gaia DR3 1652299521073043456','unconfirmed','/data/star-check.json','limit of the stripe grid','Both figures are limits of the stripe grid','passes within about 0.4 arcsec of it, '+tolerated,'by 140 pixels or more','Star positions and proper motions from ESA Gaia DR3, processed by DPAC.'])assert(page.includes(phrase),phrase)
 for(const old of ['64% smaller','by only 1.6%'])assert(!page.includes(old),old)
 assert(!readme.includes('just 1.6%'))
 assert(readme.includes('by more than 140 pixels')&&research.includes('by more than 140 pixels')&&!readme.includes('more than 100 pixels'))
 const note=briefs.find(b=>b.id==='streak').answer
 assert(note.includes('64%')&&note.includes('1.6%')&&note.includes('limits of the stripe grid'))
 for(const words of [run.status,run.summary,run.limits,page,note])assert(!/discover|confirmed (?:that|variable|source)|proves?\b/i.test(words.replace(/unconfirmed|confirmed discovery/g,'')))
 const notice=text('NOTICE.md')
 for(const phrase of ['Gaia Data Release 3 (DR3)','1652299521073043456','2026-12-28','This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium). Funding for the DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement.'])assert(notice.includes(phrase),phrase)
})

test('the brief says when it closes, how late it was collected and what its release count measures',()=>{
 const module=text('public/brief-ui.mjs'),today=text('public/today/index.html')
 for(const page of [module,today]){
  assert(page.includes('Research brief · Closes 8 a.m. and 8 p.m. ET'))
  assert(page.includes('even when nobody visits'))
 }
 for(const source of [module,today,text('public/daily.mjs'),text('api/digest.js'),text('public/brief-answer.mjs'),text('README.md'),text('content/changes.json'),text('public/about/index.html'),text('DAILY.md'),text('lib/daily-sources.mjs')]){
  assert(!/8 AM &amp; 8 PM|Image releases|image releases|image product|not measured by release date|checked so far/.test(source))
 }
 for(const source of [module,today,text('public/daily.mjs'),text('api/digest.js')]){
  // No label gives a clock time as if the brief were issued then. The answer text is tested with the feed.
  for(const found of source.matchAll(/8 (?:AM|PM|a\.m\.|p\.m\.) ET/g))assert(/clos(?:es|ed) $/i.test(source.slice(0,found.index))||/Closes 8 a\.m\. and $/.test(source.slice(0,found.index)),found[0]+' at '+found.index)
 }
 const zero='A Roman zero may not mean no new Roman data.'
 for(const source of [today,text('api/digest.js'),text('public/brief-answer.mjs'),text('README.md'),text('content/changes.json'),text('public/about/index.html')])assert(source.includes(zero),source.slice(0,40))
 const checked='The two Roman products checked in review carried their observation date as release date'
 for(const source of [text('DAILY.md'),text('lib/daily-sources.mjs')])assert(source.includes(checked))
 assert(today.includes('Archive product rows · provisional'))
 assert(text('public/daily.mjs').includes('archive product rows at last check (provisional)'))
 const seed=data('daily-seed'),summary=describe(seed)
 assert.deepEqual(Object.keys(summary.releases),['roman','hst','jwst','total'])
 assert(Number.isInteger(summary.lateMinutes))
 assert(describe(seed,{view:'history'}).items.every(row=>Object.hasOwn(row,'lateMinutes')))
 assert(!JSON.stringify(describe(seed,{view:'edition'})).includes('lateMinutes'))
 assert.match(describe(seed,{view:'sources'}).items.find(c=>c.id==='census').scope,/Archive product rows visible at the last successful archive check.*provisional.*Roman zero may not mean/)
 assert(text('DAILY.md').includes('Archive product rows visible at the last successful archive check'))
 // The dated example names its delay. No rendered page says a time is unrecorded when it has one.
 assert(/Dated example · (?:collected|saved) 51 min after the cutoff/.test(today))
 assert(!today.includes('unrecorded'))
})

test('nothing offered beside the unlabeled sheet shows a dated view or primes a reviewer',()=>{
 const module=text('public/brief-ui.mjs'),today=text('public/today/index.html')
 const box=today.slice(today.indexOf('nf-feature'),today.indexOf('id="nf-watches"'))
 assert(box.includes('Experiment R18')&&box.includes('Open the unlabeled sheet before the results'))
 assert(visible('<i '+box).includes('Two positions in four Roman visits. A correction was published in v1.11.0. Read it after the unlabeled sheet.'))
 for(const page of [module,today,box]){
  assert(!page.includes('field.png'))
  assert(!/Oct 29|Nov 6|anonymous/.test(page))
  assert(!page.includes('/data/revisit.json'))
 }
 // The module and the box name no visit and say nothing about what the correction found.
 for(const page of [module,box])assert(!/Oct(?:ober)? \d|Nov(?:ember)? \d|2026-10-|2026-11-|nf-sky|<image/i.test(page))
 assert(!/\bstar\b|\bband\b|\brise\b|brighten|constant|no longer|second position|position [KR]\b/i.test(visible('<i '+box)))
 assert(!/\bframe\(/.test(module))
 const sheet=text('public/review/revisit/index.html')
 const notice=visible(sheet.slice(sheet.indexOf('id="nf-exposure"')-30,sheet.indexOf('</div>',sheet.indexOf('id="nf-exposure"'))))
 assert(notice.includes('Until version 1.11.0 the Today page showed two of these eight views with their observation dates. If you saw Today before then, record your answers as exposed.'))
 assert(notice.includes('given only this image and its prompt')&&notice.includes(attribution))
 // The notice does not say which views or which position, and the sheet names no date or result.
 assert(!/views? [1-4]|views? (?:one|two|three|four)\b(?! of these)|position [KR]|[KR] row|second position/i.test(notice))
 assert(!/Oct(?:ober)? \d|Nov(?:ember)? \d|2026-10-|2026-11-|Claude|Gemini|\bstar\b|\bband\b|streak/i.test(sheet.replace(/<svg[\s\S]*?<\/svg>/g,'')))
 assert(sheet.includes('/review/revisit/field.png'))
 const offer=describe(data('daily-seed'),{view:'work'}).items.find(t=>t.id==='W38')
 assert(offer&&!/anonymous/i.test(offer.why)&&/unlabeled image sheet/.test(offer.why))
 assert(!text('public/experiments/index.html').includes('Try the anonymous review'))
 // On the results page the offer comes before the correction and calls the sheet unlabeled.
 const positions=text('public/positions/index.html')
 assert(!positions.includes('anonymous sheet'))
 assert(positions.indexOf('Open the unlabeled sheet before reading the results')>0)
 assert(positions.indexOf('Open the unlabeled sheet before reading the results')<positions.indexOf('id="correction"'))
 // The practice review and everything that points to it say practice. Its key is a public file.
 const practice=text('public/review/index.html')
 assert(practice.includes('Practice, answers public.')&&practice.includes('It is not a blind test.')&&practice.includes('within eight coadd pixels'))
 assert(text('public/review/panel.mjs').includes('/data/review-key.json'))
 const join=data('briefs').find(b=>b.id==='join')
 assert.deepEqual([join.path,join.label,join.answer.startsWith('Start with the practice review')],['/review/','Try a practice review',true])
 const sheetTask=data('tasks').find(t=>t.id==='W02')
 assert.equal(sheetTask.title,'Try a practice sheet before seeing the answers')
 assert.equal(json('public/packets/W02.json').stop,'Finish once. Do not resubmit a corrected sheet as a first attempt.')
 assert(json('public/packets/W02.json').inputs.some(f=>f.url.endsWith('/review/instructions.txt')))
 assert(!text('CONTRIBUTING.md').includes('anonymous sheet')&&!text('NOTICE.md').includes('anonymous image sheet'))
 // The W38 packet still names only its two inputs. Field removal from the API is out of scope here.
 assert.equal(json('public/packets/W38.json').inputs.length,2)
 assert.equal(describe(data('daily-seed')).links.replay,'https://newfrontiersproject.org/data/revisit.json')
})

test('counts name their scoring rule and the four smaller statements are corrected',()=>{
 const runs=data('runs'),by=id=>runs.find(r=>r.id===id)
 for(const id of ['R06','R14','R16']){
  assert.match(by(id).summary,/published rule/)
  // The rule sentence itself: the cell size, then the 8-pixel distance from the cell center.
  assert.match(by(id).summary,/12\.8-pixel grid cells?,? scored at 8 pixels from (?:the cell|its) center/,id)
  assert.equal(by(id).correction.evidence,'https://newfrontiersproject.org/data/scoring-sensitivity.json')
 }
 assert(by('R06').summary.includes('93 and 55')&&by('R16').summary.includes('3.7%')&&by('R16').limits.includes('18.57%'))
 for(const phrase of ['is 8.66 pixels from the nearest cell center','The wider radius was chosen after the fact and credits more chance matches.'])assert(by('R06').limits.includes(phrase),phrase)
 const lab=text('public/experiments/index.html')
 const section=id=>visible(lab.slice(lab.indexOf('id="'+id+'"')-20,lab.indexOf('</section>',lab.indexOf('id="'+id+'"'))))
 assert(section('dependence').includes('The reviewers missed 30 planted targets together.'))
 assert(!lab.includes('The reviewers missed 30 targets together.'))
 for(const phrase of ['specific to the 8-pixel rule','the exact tail would be 3.7%','3.42%','4.28%','18.57%'])assert(section('dependence').includes(phrase),phrase)
 for(const phrase of ['These counts depend on the scoring rule.','12.8 pixels wide','is 8.66 pixels from the nearest cell center','score 93 for Claude and 55 for Gemini','The wider radii were chosen after the fact and credit more chance matches.'])assert(section('models').includes(phrase),phrase)
 const rule='Counts use the published 8-pixel rule on 12.8-pixel cells; at one cell width the two reviewers share 19 misses.'
 assert(section('overlap').includes(rule)&&data('briefs').find(b=>b.id==='overlap').answer.includes(rule))
 assert.equal(scoring.radii.at(-1).sharedMisses,19)
 // The one-cell figures never appear without the caveat that the wider radius was chosen afterwards.
 const quoted=[by('R06').summary+by('R06').limits,by('R14').summary,text('README.md').split('\n').find(line=>line.includes('93 and 55')),...data('briefs').map(b=>b.answer).filter(a=>/93 and 55|19 misses/.test(a)),section('overlap')]
 assert.equal(quoted.length,6)
 for(const words of quoted){
  assert(/93 and 55|19 (?:shared )?misses/.test(words))
  assert(words.includes(caveat),words.slice(0,60))
 }
 for(const words of [JSON.stringify(runs),lab,text('research/README.md')])assert(!/lies 8\.66|at least 8\.66/.test(words))
 assert(section('sky').includes('coadd pixels (0.055 arcsec; the detector pixel is 0.11)')&&section('sky').includes('563 of 689 matched in reverse'))
 assert.match(by('R01').summary,/first-visit location was found again within three coadd pixels in the second visit/)
 assert(by('R01').limits.includes('563 of 689 matched in reverse'))
 assert(text('research/README.md').includes('eight coadd pixels'))
 assert(lookup('case',{id:'019'}).frame.includes('Match within eight coadd pixels.'))
 assert.equal(tools.length,14)
 for(const path of ['public/llms.txt','public/agents/guide.md','README.md']){
  assert(!/(?:eleven|twelve|thirteen) read-only/i.test(text(path)),path)
  assert(/fourteen read-only tools/i.test(text(path)),path)
 }
 assert(text('CONTRIBUTING.md').includes('Results will go through public review; none has yet.'))
 const scope='Roman images, with references to other observatories'
 const home=text('public/index.html')
 for(const words of [text('README.md').split('\n')[2],json('package.json').description,text('public/llms.txt').split('\n')[2],json('public/openapi.json').info.description,data('index').scope,text('public/about/index.html'),home.slice(0,home.indexOf('</head>')),visible(home)]){
  assert(words.includes(scope),words.slice(0,80))
 }
 // The sentence a visitor reads on the home page, not only its description for search engines.
 assert(visible(home).includes('Inspect Roman images, with references to other observatories. Explore the research and find an open question to investigate.'))
 for(const path of ['README.md','package.json','public/llms.txt','public/openapi.json','public/data/index.json','public/about/index.html','public/index.html'])assert(!/(?:astronomy|research|index|library|observations) across (?:observatories|telescopes)/.test(text(path)),path)
 const catalog=data('catalog')
 assert.deepEqual([catalog.length,catalog.filter(r=>r.observatories.includes('roman')).length,catalog.filter(r=>r.observatories.join()==='roman').length],[891,891,808])
})

test('the release records the corrections once and lists both checks in the inventory',()=>{
 const changes=text('public/data/changes.ndjson').trim().split('\n').map(line=>JSON.parse(line))
 assert.deepEqual(changes,json('content/changes.json'))
 const i=changes.findIndex(c=>c.version==='1.11.0'),entry=changes[i],runs=data('runs'),tasks=data('tasks')
 assert(i>0)
 assert.equal(changes.filter(c=>c.version==='1.11.0').length,1)
 assert.equal(changes.at(-1).version,version)
 const patch=changes.find(c=>c.version==='1.11.1')
 assert(patch&&patch.action==='correct'&&patch.path==='/today#checks')
 assert(Date.parse(patch.published)>Date.parse(entry.published))
 assert(patch.summary.includes('three retries without a visitor'))
 assert.equal(json('package.json').version,version)
 assert.equal(json('package-lock.json').version,version)
 assert.equal(json('package-lock.json').packages[''].version,version)
 assert.deepEqual([entry.action,entry.title,entry.path],['correct','Corrections after an automated adversarial review','/about#corrections'])
 assert(changes.slice(0,i).every(c=>['initial','extend'].includes(c.action)))
 assert.deepEqual([entry.runs,entry.tasks],[[],[]])
 assert.deepEqual(entry.updatedRuns,runs.filter(r=>r.correction).map(r=>r.id))
 assert(entry.updatedRuns.length===5&&entry.updatedTasks.every(id=>tasks.some(t=>t.id===id))&&entry.updatedTasks.includes('W02')&&entry.updatedTasks.includes('W38'))
 for(const run of runs.filter(r=>r.correction))assert.deepEqual([run.correction.date,run.correction.found],['2026-12-28','Found in '+attribution+'.'])
 for(const phrase of ['Six corrections found in '+attribution+'.','A real brightening is not excluded.','server checks six sources','provisional archive product rows','scoring rule','W38','twelve tools'])assert(entry.summary.includes(phrase),phrase)
 assert(Date.parse(entry.published)>Date.parse(changes[i-1].published))
 assert(text('public/about/index.html').includes('id="corrections"'))
 assert(text('public/feed.xml').includes('<title>Corrections after an automated adversarial review</title>'))
 // Wherever the review is credited it is credited the same way. The release title alone is short.
 const credited=['README.md','research/README.md','DAILY.md','content/runs.json','content/changes.json','public/data/star-check.json','public/data/scoring-sensitivity.json','research/star_check.py','research/scoring_check.py','public/positions/index.html','public/about/index.html','public/review/revisit/index.html']
 const credit=attribution.slice(3)
 for(const path of credited)assert.equal(count(text(path),'adversarial review')-count(text(path),credit),path==='content/changes.json'?1:0,path)
 assert(credited.every(path=>count(text(path),credit)>0))
 const inventory=data('manifest').resources
 for(const name of ['star-check.json','scoring-sensitivity.json']){
  const item=inventory.find(r=>r.name===name)
  assert.equal(item.sha256,sha('public/data/'+name))
  assert.equal(item.bytes,read('public/data/'+name).length)
 }
 for(const [path,digest] of Object.entries(frozen)){
  const item=inventory.find(r=>'public/data/'+r.name===path)
  if(item)assert.equal(item.sha256,digest)
 }
 // No private or account link belongs in a public correction.
 for(const path of ['content/changes.json','content/runs.json','public/data/star-check.json','public/data/scoring-sensitivity.json','README.md','NOTICE.md','research/README.md','research/star_check.py','research/scoring_check.py'])assert(!/claude\.ai|localhost|@gmail|Users[\\/]/i.test(text(path)),path)
})
