import {readFileSync as read} from 'node:fs'
import {transferView} from './transfer-view.mjs'
import {streak} from './streak-view.mjs'
import {repo,release,version} from '../public/settings.mjs'
import {icon,esc} from '../public/ui.mjs'
import {followButton,pretty} from '../public/brief-ui.mjs'
const load=k=>JSON.parse(read('public/data/'+k+'.json','utf8'))
const r=load('revisit')
const check=load('star-check')
// Dated views of the W38 sheet belong on this unblinded page only. Keep them out of the browser modules.
function frame(row,view,blurred=false){
 const y=103+row*624+(blurred?294:0)
 return `<svg aria-hidden="true" viewBox="${106+297*view} ${y} 261 261" class="nf-sky" preserveAspectRatio="xMidYMid meet"><image href="/review/revisit/field.png" width="1300" height="1372"/></svg>`
}
const signed=(n,digits=2)=>(n<0?'−':'+')+Math.abs(n).toFixed(digits)
function correction(){
 const {star,controls,extrapolation,projectSearch,bands,otherStars,tolerance,positionK}=check
 const changes=controls.rows.map(t=>t.change)
 const {rPixels,adjacentSharedPixels,rPixelsInBackground}=controls.overlap
 const estimates=extrapolation.leaveOneOut.map(row=>row.predictedAtR)
 const local=check.localSearch.bands
 const distance=(b,n=2)=>Math.abs(b.fromR).toFixed(n)
 const widest=Math.max(...bands.map(b=>Math.abs(b.missAtStarArcsec)))
 const clear=Math.min(...otherStars.stars.flatMap(s=>s.missPixels.map(Math.abs)))
 return `<aside class="nf-callout nf-correction" id="correction"><div class="nf-label">Correction · ${pretty(release,true)}</div>
 <h2>How much of the rise at R comes from nearby light?</h2>
 <p>Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28. At R, a compact peak and light from a nearby band can coexist. Nearby comparison regions reproduce most of the measured rise from October 29 to November 6. A real brightening is not excluded. The earlier pages did not claim a change at R. The W37 report already said the 64% does not assign a physical fraction to the streak.</p>
 <p>The star is ${star.catalog} ${star.sourceId} at G ${star.gMag.toFixed(2)}, about ${star.separationArcsec.toFixed(1)} arcseconds from R on the observation dates. The brightest band on each of the ${bands.length} dates passes within about ${widest.toFixed(1)} arcsec of it, inside a tolerance of ${tolerance.arcsec} arcsec set after the misses were computed. In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec. Those bands miss the two other bright stars in the field by ${Math.floor(clear/10)*10} pixels or more.</p>
 <p>The strongest lines across the whole image miss R by ${bands.slice(0,3).map(t=>distance(t,1)).join(', ')} and ${distance(bands[3])} pixels in date order. A separate search within ${check.localSearch.withinPixels} pixels of R finds lines ${distance(local[1])} and ${distance(local[2])} pixels away on October 14 and 29. On November 6 both searches find the same line. The restricted search returns a maximum even in noise.</p>
 <p>The ${controls.rows.length} comparison apertures along the ${pretty(controls.band)} band changed by ${signed(Math.max(...changes))} to ${signed(Math.min(...changes))} with distance from the star. They extrapolate to ${signed(extrapolation.predictedAtR)} with a line-fit error of about ${extrapolation.standardErrorAtR.toFixed(2)} (${signed(extrapolation.withoutNearestControl.predictedAtR)} without the nearest control) against ${signed(extrapolation.observedAtR,3)} observed.</p>
 <p>${adjacentSharedPixels.filter(x=>x>0).length} of ${adjacentSharedPixels.length} adjacent comparison pairs share pixels. The nearest background ring includes ${rPixelsInBackground[0]} of the ${rPixels} pixels at R. Leaving out one comparison at a time gives ${signed(Math.min(...estimates),3)} to ${signed(Math.max(...estimates),3)}. The line-fit error measures scatter and excludes correlations and model choice.</p>
 <p>The cause of the band is unconfirmed. There is no calibrated bound on an intrinsic change. Our own catalog search used a ${projectSearch.radiusArcsec} arcsecond radius and did not reach the star. K’s four sums are consistent with a constant source given the published local scatter (chi-square about ${positionK.chiSquare.toFixed(1)} for ${positionK.degreesOfFreedom} degrees of freedom). The 64% and 1.6% in the two streak tests below are limits of the stripe grid. Neither is a share of the light.</p>
 <div class="nf-links"><a href="/data/star-check.json">Star, bands and controls · JSON</a><a href="${repo}/blob/v${version}/research/star_check.py">Reproduce in Python</a></div></aside>`
}
function followup(){
 const {visits,november,transfer}=load('r18-followup')
 const [a,b]=visits.slice(-2)
 const value=(row,key)=>row[key].nativeSum.toFixed(3)
 const support=(row,key)=>row[key].inputs?.aperture[0].files.length
 const time=t=>t.slice(11,19)
 return `<section class="nf-report" id="followup">
 <div class="nf-label">Additional check · ${pretty(release,true)} · Roman F158</div>
 <h2>Two observations on November 6</h2>
 <p>R measured ${value(a,'R')} in the first stack and ${value(b,'R')} in the second. All 29 pixels in the aperture used ${support(a,'R')} inputs from WFI16 and WFI13 in the first stack and ${support(b,'R')} from WFI15 in the second. Each observing window lasted about 22 minutes. The ${Math.round(november.gapSeconds)}-second gap between them cannot tell us when or whether the source changed.</p>
 <div class="nf-matrix"><table><caption>November 6, 2026 · times in UTC · sums in native array units</caption>
 <thead><tr><th>Window</th><th>K</th><th>R</th><th>Inputs at R</th><th>Product</th></tr></thead>
 <tbody>${[a,b].map((t,i)=>`<tr><th>${time(t.startUTC)}–${time(t.endUTC)}</th><td>${value(t,'K')}</td><td>${value(t,'R')}</td><td>${support(t,'R')}</td><td>${i?'Additional':'Original'}<small>${esc(t.product.split('_')[2])}</small></td></tr>`).join('')}</tbody></table></div>
 <p>We used the same three-pixel radius and subtracted the median background from 7 to 11 pixels away. Two pixels were missing from the second R window. All pixels used for the aperture and comparison measurements were present.</p>
 <p>The same seven comparisons account for ${november.firstMinusSecond.allSeven.estimate.toFixed(3)} of the ${november.firstMinusSecond.observed.toFixed(3)} difference. Applying that adjustment to five additional products made agreement with October 7 worse. The root mean square difference rose from ${transfer.rmsRaw.toFixed(3)} to ${transfer.rmsAdjusted.toFixed(3)}, or ${transfer.rmsWithoutNearest.toFixed(3)} without the nearest comparison. We had already inspected the images, and the reference has its own uncertainty. We do not apply this adjustment across dates.</p>
 <p>K measured ${value(visits[0],'K')} and ${value(visits[1],'K')} in two October 1 products. Those higher measurements fall outside the original four-date comparison. Their cause is uncertain. None of these sums measures calibrated brightness.</p>
 <div class="nf-links"><a href="/data/r18-followup.json">Nine measurements per target · JSON</a><a href="/data/r18-inputs.json">Products, cutouts and hashes</a><a href="${repo}/blob/v${version}/research/repeat_check.py">Repeat the check</a></div>
 <h3>Next test</h3><p>Compare the four November inputs individually with their quality masks and point spread functions. Check coverage first, then test how much the fitted background changes between detectors.</p>
 <div class="nf-links"><a href="/work?task=W40">W40 · Check coverage</a><a href="/packets/W40.json">Agent packet</a></div>
 </section>`
}
const votes=r.reviews.reviewers
const target=r.records.filter(c=>c.role==='target')
const label={Y:'Clear',U:'Unsure',N:'No peak'}
const metric=d=>d.apertures['3']
function strips(c,i){
 return `<article class="nf-object"><div class="nf-between"><h3>Position ${c.label}</h3><code>${c.id}</code></div>
 <div class="nf-views">${c.epochs.map((t,j)=>{
 const a=votes[0].votes[c.label][j],b=votes[1].votes[c.label][j]
 const different=t.peakMatch?(a!=='Y'||b!=='Y'):(a==='Y'||b==='Y')
 return `<div class="nf-frame ${different?'nf-check':''}">
 <div class="nf-between"><strong>${pretty(t.date)}</strong><span>V${t.view}</span></div>
 <div class="nf-sample" role="img" aria-label="${c.label}, ${pretty(t.date)}, sky cutout centered on the original position">
 <span class="nf-raw">${frame(i,t.view-1)}</span><span class="nf-blur">${frame(i,t.view-1,true)}</span></div>
 <div class="nf-votes"><span>Claude <b class="vote-${a}">${label[a]}</b></span><span>Gemini <b class="vote-${b}">${label[b]}</b></span>
 <span>Detector <b class="vote-${t.peakMatch?'Y':'N'}">${t.peakMatch?'Match':'Miss'}</b></span></div>
 </div>`}).join('')}</div>
 <p>${i===0?'Both reviewers saw a compact peak in three views. On October 14, both were unsure and the detector response was 2.32, below its threshold of 3.25. The reviewers also noticed a diagonal feature in the October 7 view.':'The nearest qualifying peak on October 29 was 5.4 pixels away. On November 6 the detector matched, yet neither reviewer could separate the peak confidently from the bright diagonal band. A later Claude analysis using software also marked October 29 unclear or blended. It was a follow-up on the same images. The two original visual judgments above are preserved.'}</p>
 <div class="nf-links"><span>RA ${c.ra}°</span><span>Dec +${c.dec}°</span><a href="${c.inputs[0].path}">Oct 7 + 14 arrays</a><a href="${c.inputs[1].path}">Oct 29 + Nov 6 arrays</a></div></article>`
}
function measureTable(){
 return `<div class="nf-matrix"><table><caption>Fixed three-pixel aperture sums and nearby scatter</caption><thead><tr><th>Position</th>${r.dates.map(t=>`<th>${pretty(t)}</th>`).join('')}</tr></thead>
 <tbody>${[...target,...r.records.filter(x=>x.role!=='target')].map(c=>`<tr><th>${c.label}</th>${c.epochs.map(e=>`<td>${metric(e).sum.toFixed(3)}<small>${metric(e).scatter.toFixed(3)}</small></td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
const count=(obj,member)=>obj.filter(t=>t[member]).length
export function positions(){
 const trials=load('revisit-trials'),[dec,nov]=trials.visits
 const grid=nov.windows.map(v=>{
  const [,x,y]=v.id.split('-').map(Number)
  const mark=target.find(t=>t.id===v.id)
  return `<rect x="${((x-100)/128*12+1)}" y="${((2258-y)/128*12+1)}" width="10" height="10" rx="1.5" class="${v.status==='scored'?'full':'gap'}${mark?' target':''}"><title>${v.id} · ${v.finitePixels} finite pixels on Nov 6 · none on Dec 1</title></rect>`
 }).join('')
 return `<article class="wrap nf-page nf-study">
 <div class="nf-intro"><div><div class="eyebrow"><a href="/experiments">Experiments</a> &nbsp;/&nbsp; R18 · Roman WFI</div>
 <h1>A peak or a streak<span class="accent">?</span></h1>
 <p>Start with four Roman images, then check five additional products. See how Claude and Gemini read the same pixels independently and where the peak detector disagreed.</p></div>
 <div class="nf-study-cta">${followButton('R18')}<a class="nf-control" href="/today?watch=R18">See updates ${icon('arrow',16)}</a><a href="#followup" class="nf-secondary">See the second November observation ↓</a><span role="status" id="nf-saved-state"></span></div></div>
 <div class="nf-note"><strong>Want to make your own call?</strong> <a href="/review/revisit">Open the unlabeled sheet before reading the results ${icon('arrow',15)}</a></div>
 ${correction()}
 <div class="nf-between nf-comparison"><h2>Four visits, two positions</h2><div class="nf-tabs" role="group" aria-label="Pixel display"><button data-smooth="0" aria-pressed="true">Native</button><button data-smooth="1" aria-pressed="false">Smoothed</button></div></div>
 <p>Each panel shows the central 29 × 29 pixels in the same infrared filter. The center ticks mark the original position. A common display scale is used across dates within each row. The small V numbers give the shuffled view order.</p>
 ${target.map(strips).join('')}
 <section class="nf-report"><h2>What the reviewers saw</h2><p>Claude and Gemini agreed on all eight visual judgments. They saw five compact peaks and marked three views uncertain. These are two readings of the same pixels.</p>
 <p>Both favored a compact source near K and considered blending or background structure. At R, both noticed a diagonal band in three views. Claude rated that interpretation medium confidence. Gemini rated it low. The two services saw the same pixels, so their agreement cannot independently establish a physical source.</p>
 ${votes.map(v=>`<details><summary>${esc(v.name)} · first response</summary><p>${esc(v.interface)} · ${esc(v.model)}</p><blockquote>${esc(v.response)}</blockquote></details>`).join('')}
 <p>Each service received the same <a href="/review/revisit/field.png">PNG</a> and <a href="/review/revisit/instructions.txt">user prompt</a> in separate conversations. Neither received the dates, coordinates, previous scores or the other answer. Model settings and image resampling may differ. <a href="${repo}/blob/main/research/reviews/positions.json">Read the protocol and response text</a>.</p></section>
 <section class="nf-evidence-columns"><div><div class="nf-label">Check 01 · Coverage</div><h2>The December 1 image had no data here</h2>
 <p>We followed up on <a href="/experiments#sky">43 previously flagged windows</a> in field P1. The December 1 image shared the grid, but none of those windows had usable pixels. November 6 covered 34 completely. Only 26 of those contained selected positions.</p>
 <p>All 17 eligible positions that had matched twice before matched again. So did 2 of 20 seen only once. Those two are K and R. Only 2 of 296 deliberately shifted checks matched. The comparisons share a field, and these are descriptive counts.</p></div>
 <div class="nf-cover"><div class="nf-between"><b>43 windows</b><div class="nf-tabs" role="group" aria-label="Coverage date"><button data-coverage="nov" aria-pressed="true">Nov 6</button><button data-coverage="dec" aria-pressed="false">Dec 1</button></div></div>
 <svg role="img" aria-label="Tested positions on a 37 by 17 grid. Two orange cells contain K and R." viewBox="0 0 444 204">
 <defs><pattern id="grid" patternUnits="userSpaceOnUse" width="12" height="12"><path d="M0,12V0H12" fill="none" stroke="#364557"/></pattern></defs><rect width="444" height="204" fill="url(#grid)"/>${grid}</svg>
 <p id="nf-coverage-note" aria-live="polite">${count(nov.windows.map(w=>({eligible:w.status==='scored'})),'eligible')} complete · 9 incomplete · Orange marks K and R.</p></div></section>
 <section class="nf-evidence-columns"><div><div class="nf-label">Check 02 · Brightness</div><h2>Measure even when a peak is missed</h2>
 <p>We summed the light within three pixels of each fixed coordinate and subtracted a local background. All three comparison positions matched on all four dates. The sum at R increased to 2.236 in November, when a bright streak crossed the aperture.</p>
 <p>Light from that streak can enter the measurement. These values alone cannot establish that the source changed. The smaller digits show scatter in nearby apertures, a measure of local variation. A calibrated uncertainty would require more work.</p></div>
 <div>${measureTable()}<p class="nf-legend">Native array units · K and R are the two targets. C1–C3 here denote comparison positions. Their brightness is not known to be constant.</p></div></section>
 ${followup()}
 ${streak(r)}
 ${transferView(r.dates)}
 <aside class="nf-callout"><div class="nf-label">Open test · W42</div><h2>Can a November streak change an October estimate?</h2><p>Add one simulated stripe to a copy of November 6. Leave the October pixels untouched and check whether their measured light changes when they borrow the new shape.</p>
 <div class="nf-links"><a class="nf-control" href="/work?task=W42">Open the test ${icon('arrow',16)}</a><a href="/packets/W42.json">Agent packet</a><a href="/data/revisit.json">Measurements</a></div></aside>
 <section class="nf-report"><h2>Reproduce this check</h2>
 <p>We checked 115 F158 products across six sky cells against 12 from the original study. Three additional P1 coadds were sampled. December 1 was the latest, November 6 used the largest file of that date as a coverage estimate, and October 29 used its first available visit for the targeted follow-up.</p>
 <p>For each image, the peak rule requires a normalized filter response of at least 3.25, a local maximum and a position within three pixels. On October 29, R reached 3.75 locally but failed the full peak rule. The aperture used a background annulus from 7 to 11 pixels. Changing the radius to 2 or 4 pixels is covered in the data file.</p>
 <p>We found no Gaia DR4 catalog positions within five arcseconds, without correcting for proper motion. That radius did not reach ${check.star.catalog} ${check.star.sourceId}, which lies about ${check.star.separationArcsec.toFixed(1)} arcseconds from R. After a MAST position request timed out, six ESASky Hubble and Webb image tables returned no footprint within one arcsecond. Positive controls returned records. The searches have limits in depth and coverage.</p>
 <div class="nf-links"><a href="/data/sky-inventory.json">F158 inventory</a><a href="/data/revisit-trials.json">All windows and archive searches</a><a href="/data/revisit.json">R18 result</a><a href="${repo}/blob/main/research/revisit-plan.md">Study plan</a><a href="${repo}/blob/main/research/revisit.py">Analysis code</a></div>
 <p class="nf-credit">Roman WFI observations from program 1084, courtesy of NASA, STScI and Caltech/IPAC. Processed data retrieved through MAST. Star positions and proper motions from ESA Gaia DR3, processed by DPAC. <a href="/about#credits">Credits and limits</a>.</p></section></article>`
}
