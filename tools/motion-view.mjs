import {readFileSync} from 'node:fs'
import {followButton} from '../public/brief-ui.mjs'
import {esc,icon} from '../public/ui.mjs'
import {site,repo} from '../public/settings.mjs'
const load=file=>JSON.parse(readFileSync('public/'+file,'utf8'))
const n=(x,d=0)=>Number(x).toFixed(d).replace('-','−')
const ratio=arr=>arr.map(x=>n(x,2)).join(' to ')
const pm=arr=>arr.map(x=>n(x)).join(' ± ')
const pct=x=>n(100*x,1)+'%'
const local=s=>esc(s.replace(site,''))
const key=(name,label)=>`<span class="mt-key mt-${name}">${label}</span>`
const tags=[['f062','Roman F062'],['f158','Roman F158'],['science','Rubin science'],['template','Rubin template'],['difference','Rubin difference']]
function marks(r){
 const xy=b=>r.position.fromPinArcsec[b].map(v=>(160-320*v/4.4).toFixed(2)).join(' ')
 return `<svg class="mt-marks" viewBox="0 0 320 320" aria-hidden="true" fill="none" stroke-width="2.4">
  <g transform="translate(${xy('predicted')})" stroke="#79ffde"><circle r="17"/><path d="M0 -26v6M0 20v6M20 0h6M-26 0h6"/></g>
  <path transform="translate(${xy('alert')})" stroke="#ffc28b" d="M0 -10L10 0 0 10 -10 0Z"/>
 </svg>`
}
function panels(r){
 const a=r.alias==='A',stamp=marks(r)
 const alt=[a?'Compact source near the middle in optical light.':'A faint central peak against a noisy optical background.',
 'A compact peak in the near infrared.',
 'The current r-band source lies close to its predicted location.',
 'A softer source in the reference image, shifted slightly '+(a?'northeast.':'northwest.'),
 'Mixed signed pixels, with a positive region '+(a?'southwest':'south-southeast')+' of the predicted center.']
 return `<div class="mt-strip">
 ${tags.map(([name,label],i)=>`<a class="mt-panel" href="${local(r.pixels[name])}" data-img="${name}" aria-label="Enlarge ${r.id} · ${label}">
 <span class="mt-panel-head">${label} ${icon('diagonal',14)}</span>
 <span class="mt-tile"><img width="320" height="320" src="${local(r.pixels[name])}" alt="${esc(alt[i])}">${stamp}<span class="mt-scale" aria-hidden="true">1″</span></span></a>`).join('')}
 </div>`
}
function comparison(r){
 const {position:p,fit:f,alert:b}=r
 const rows=[['Current source',p.fromPredictionArcsec.science],['Alert peak',p.fromPredictionArcsec.alert]]
 return `<figure class="mt-chart"><figcaption>Distance from the predicted star</figcaption>
 ${rows.map(([label,value])=>`<div class="mt-bar"><span>${label}</span><span class="mt-track"><i style="width:${value*100/.6}%"></i></span><b>${n(value,3)}″</b></div>`).join('')}
 <div class="mt-legend"><span>0″</span><span>0.2″</span><span>0.4″</span><span>0.6″</span></div></figure>
 <dl class="mt-fit"><div><dt>Template to current</dt><dd>${n(p.lengthArcsec,3)}″</dd></div><div><dt>Alert PSF flux</dt><dd>${pm(b.psfNjy)} nJy</dd></div><div><dt>Change from image fits</dt><dd>${pm(f.netChangeNjy)} nJy</dd></div></dl>`
}
function field(r,inputs){
 const {id,alias,field,name,program,position:p,fit:f,alert:b,roman}=r
 const a=alias==='A'
 return `<article class="mt-field" id="${id}" aria-labelledby="title-${id}">
 <div class="mt-row"><div class="mt-title"><span aria-hidden="true">${alias}</span><div><h2 id="title-${id}">${field}</h2><div class="mt-meta"><a href="/library?record=${id}">${id}</a> · ${name} · Program ${program}</div></div></div>
 <label class="mt-toggle"><input type="checkbox" checked> Show positions</label></div>
 ${panels(r)}
 <div class="mt-caption"><div>${key('ring','Predicted star')} ${key('diamond','Alert peak')} <span class="mt-warm">+ Positive</span> <span class="mt-cool">− Negative</span></div><span>4.4″ across · North ↑ · East ←</span></div>
 <div class="mt-result"><div>
 <h3>${a?'A weak spot remains at the alert peak':'A small brightness change is still possible'}</h3>
 <p>${a?'The current source sits where the earlier track predicts. Its shift from the template points southwest, within '+n(p.angleToMotionDeg,1)+'° of the earlier motion. A model that allows a second source at the alert peak leaves a weak positive signal.':'The current source is close to the prediction even in this noisier field. Its shift points southeast, within '+n(p.angleToMotionDeg,1)+'° of the earlier motion. Fitting that shift leaves a little positive light at the star. Adding a second source at the peak contributes almost nothing.'}</p>
 <p><strong>Next check.</strong> ${esc(r.next)}</p></div><div>${comparison(r)}</div></div>
 <details class="mt-details"><summary>Measurements, alternatives and original observations</summary>
 <div class="mt-reading">
 <p><strong>Earlier track.</strong> ${a?'The B48 row in the Skydex study combines Euclid VIS and DECam measurements with Roman. We checked the Euclid catalog position at IRSA and used the published combined motion.':'We fitted the five published positions from Hubble and Roman, checking the 2004 and 2011 F814W positions against the Hubble Source Catalog. The published December 8 point enters the fit. MAST returned 403 for the four December images, so the displayed pixels cover October and November only.'}
 Motion in east and north is (${p.motionMasYr.map(v=>n(v,2)).join(', ')}) milliarcseconds per year. Dropping the last position moves the prediction by ${n(p.changeOmittingLastEpochArcsec,4)}″.</p>
 <p><strong>Roman.</strong> Four coadds per band, observed ${roman.dates.join(' and ')}. Each panel shows the median with uncovered pixels excluded. All central fitting regions had coverage. The largest difference between a fitted center and the track at that date was ${n(roman.centroidGapArcsec[1],3)}″. The same underlying observations contribute to the prior track.</p>
 <p><strong>Rubin.</strong> ${esc(b.observed.replace('T',' ').replace('Z',' UTC'))} · r band · Visit ${b.visit} · Detector ${b.detector} · Source ${b.diaSourceId}. <a href="${esc(b.alerce)}">ALeRCE</a> and <a href="${esc(b.fink)}">Fink</a> report the same detection. The alert’s aperture estimate was ${pm(b.apertureNjy)} nJy. The pipeline did not attempt a dipole fit. Its false dipole flag cannot rule out a two-lobed pattern.</p>
 <p><strong>Fits on ${f.pixels} pixels.</strong> Weighted residual sums were ${n(f.weightedSums.shift,1)} for a shift, ${n(f.weightedSums.fixedAtPrediction,1)} for a brightness change at the predicted star, and ${n(f.weightedSums.fixedAtAlert,1)} for a single point at the alert. Lower fits better. All ${f.variants} variations favored a shift over a brightness change at the prediction. The fitted change ranged from ${f.netRangeNjy.map(t=>n(t)).join(' to ')} nJy, or ${ratio(f.netRatioRange)} times its formal error.</p>
 <p><strong>Another source?</strong> Adding a third component at the selected peak gave ${pm(f.extraAtAlertNjy)} nJy. Its ratio to formal error varied from ${ratio(f.extraAtAlertRatioRange)}. Choosing the peak from the same data makes those ratios too optimistic for discovery claims. A noiseless, constant-brightness model with the measured shift alone projected ${n(f.modelAtAlertNjy)} nJy onto the alert location in our fit.</p>
 <div class="mt-links"><a href="${esc(r.source)}">Original Skydex study</a><a href="${local(r.edition)}">Saved alert</a>${Object.entries(inputs.fits).map(([key,o])=>`<a href="${esc(o.url)}">${key} FITS</a>`).join('')}<a href="${local(r.watch)}">Latest for ${id}</a></div>
 </div></details></article>`
}

function vectors(r){
 const {templateTest:t,position:p}=r
 const [xe,ye,xm,ym]=[t.expectedArcsec,p.shiftArcsec].flatMap(([e,n])=>[117-e*640,27-n*640])
 return `<svg class="mt-vectors" viewBox="0 0 234 164" role="img" aria-label="${r.id}. Template to current displacement. Expected ${n(t.lengthArcsec,3)} arcseconds. Measured ${n(p.lengthArcsec,3)} arcseconds.">
 <g stroke="#314155" fill="none"><path d="M14 27H220M117 4V153"/><circle cx="117" cy="27" r="64" stroke-dasharray="2 5"/><circle cx="117" cy="27" r="128" stroke-dasharray="2 5"/></g>
 <g font-family="monospace" font-size="10" fill="#bdc6d5"><text x="8" y="20">← E</text><text x="125" y="13">N ↑</text><text x="160" y="142">0.1″</text></g>
 <path d="M155 148h64" stroke="#bdc6d5" stroke-width="1.6"/>
 <path d="M117 27L${xm} ${ym}" stroke="#ffb38c" stroke-width="2.2"/>
 <path d="M117 27L${xe} ${ye}" stroke="#74ead5" stroke-width="2.2" stroke-dasharray="4 3"/>
 <path d="M${xm} ${ym}L${xe} ${ye}" stroke="#c0c9d6" stroke-dasharray="1.5 3"/>
 <circle cx="117" cy="27" r="3.6" fill="white"/><circle cx="${xe}" cy="${ye}" r="4.7" fill="#101821" stroke="#74ead5" stroke-width="2"/>
 <rect x="${xm-4}" y="${ym-4}" width="8" height="8" fill="#ffb38c"/></svg>`
}
function timingPanel(rows){
 return `<section class="mt-section" id="timing"><div class="mt-section-head">
 <div class="eyebrow">A second test · Rubin template dates</div>
 <h2>How far should each object have moved?</h2>
 <p>After the first reviews we found the dates behind each reference image. We used each earlier track and the weighted mean date to predict both positions before fitting the difference image. The measured image centers played no part in this prediction.</p></div>
 <div class="mt-times">${rows.map(r=>{
 const t=r.templateTest,p=r.position,a=r.alias==='A'
 return `<div class="mt-time">
 <h3>${r.alias} · ${r.id}</h3><p>${a?'July 29 to Nov 25, 2025':'About 15 minutes on May 24, 2025'}</p>
 <div class="mt-time-grid">${vectors(r)}<div>
 <div class="mt-vector-label"><span>○ Predicted</span><b>${n(t.lengthArcsec,3)}″</b></div>
 <div class="mt-vector-label"><span>■ Measured</span><b>${n(p.lengthArcsec,3)}″</b></div>
 <div class="mt-vector-label"><span>Vector gap</span><b>${n(t.gapArcsec,3)}″</b></div></div></div>
 <p>${a?'Most of the difference is sideways. The direction differs by 19.3°. The star could have moved 0.024″ while the template images accumulated.':'The measured displacement is longer than predicted. All reference images came from one night, so an error on that night could affect the whole template.'}</p>
 </div>`}).join('')}</div>
 <div class="mt-reading"><p>The lines start at a common origin and show displacement. The gap includes direction as well as distance. As a check, we subtracted the median shift of the other selected alerts. The gaps fell to ${rows.map(r=>n(r.templateTest.gapAfterMedianArcsec,3)+'″').join(' and ')}. Those alerts have their own unknown motions.</p>
 <p><strong>With the predicted positions fixed,</strong> the shift still fit better than a brightness change alone in all nine variations per field. The fitted net changes were ${rows.map(r=>pm(r.templateTest.netChangeNjy)+' nJy').join(' and ')}. A change remains unconfirmed in both cases.</p></div>
 <details class="mt-details"><summary>Template timestamps and model checks</summary><div class="mt-reading">
 <p>The <a href="https://sdm-schemas.lsst.io/ppdb.html">Rubin source table</a> gives minimum, weighted mean and maximum exposure times at the alert coordinate. Both templates use LSSTCam. Fink returned these fields when we requested them by object ID. The mean represents a blend of exposures.</p>
 ${rows.map(r=>`<p><strong>${r.id}.</strong> Weighted mean ${r.templateTest.meanUtc.replace('T',' ').replace('Z',' UTC')}, a baseline of ${n(r.templateTest.baselineYr,3)} years. Weighted residual sums were ${n(r.templateTest.weightedSums.sky,1)} for background alone, ${n(r.templateTest.weightedSums.fixedAtPrediction,1)} for a change at the star and ${n(r.templateTest.weightedSums.shift,1)} for predicted motion. A separate fit with an additional source at the selected peak gave ${pm(r.templateTest.extraAtAlertNjy)} nJy there.</p>`).join('')}
 <p>Claude asked about the background-only comparison. We added it after the numerical reviews. As another check we fixed the motion amplitude to the current and reference flux estimates in turn. Both fit better than a change at the star in both fields. Full results are in <a href="/review/motion/checks.json">timeTest</a>.</p></div></details></section>`
}
function reviewPanel(data){
 return `<section id="reviews" class="mt-section"><div class="mt-section-head"><div class="eyebrow">Independent readings</div><h2>Where the reviewers disagreed</h2>
 <p>Claude and Gemini received the same anonymous image and rounded measurements in separate sessions. Neither saw our fits, the broker labels or the other response. Both knew the expected motion, so both could be influenced by it.</p></div>
 <div class="mt-reviewers">${data.reviews.map((item,i)=>`<div>
 <h3>${esc(item.name)} <small>${i?'Auto · version undisclosed':'Opus 5.6'}</small></h3>
 <p>${i?'Questioned both associations. Ranked a prediction error first in A, and a template problem, background or noise first in B.':'Favored a motion residual in both fields. Pointed out that knowing which way the star should move could make noise look convincing.'}</p>
 <details><summary>First response from ${esc(item.name)}</summary><blockquote>${esc(item.response)}</blockquote></details>
 </div>`).join('')}</div>
 <div class="mt-reading"><p><strong>Our check.</strong> The measured direct centers favor Claude’s reading. Gemini’s caution matters because local alignment, blending and noise could affect the fit. The dates became available to us after this first round. A weak aperture sum and a positive point-source fit can coexist when they weight the same positive and negative pixels differently. The corners come from the display footprint. The plate alone cannot establish a mask issue or an extended source.</p>
 <p>Both reviewers withheld a variability claim. Their agreement adds no new exposure. The preliminary ALeRCE classifier labeled both stamps AGN. A single image classifier cannot establish a galaxy nucleus or a stellar type.</p></div>
 <h3>Second round · Which lead comes first?</h3>
 <div class="mt-reading"><p>Two fresh sessions received the same anonymous numerical results and the reference times. Neither saw any of the earlier answers. Both reproduced the predicted shifts and the gaps with and without the comparison adjustment.</p></div>
 <div class="mt-reviewers">${data.timing.reviews.map((item,i)=>`<div><h3>${esc(item.name)} <small>${i?'B first · RF0602':'A first · RF0584'}</small></h3>
 <p>${i?'Ranked the larger raw gap and possible brightening first. Asked for an independent observation in the same band.':'Put the sideways mismatch and extra spot first. Suggested fixing the spot’s coordinates in advance and testing them on a separate exposure.'}</p>
 <details><summary>Numerical audit from ${esc(item.name)}</summary><blockquote>${esc(item.response)}</blockquote></details></div>`).join('')}</div>
 <div class="mt-reading"><p><strong>Our priority is A for position, B for brightness.</strong> Gemini described B’s adjusted gap as relatively large. Its own numbers give a smaller adjusted gap in B, about 14% of the predicted travel versus 32% in A. We would check A’s offset position first and prioritize B for independently calibrated brightness measurements. Neither ranking establishes an event.</p></div>
 <div class="mt-links"><a href="/review/motion/two-fields.png">Original anonymous plate</a><a href="/review/motion/review-request.txt">First prompt</a><a href="/review/motion/timing-request.txt">Timing prompt</a><a href="/data/motion-reviews.json">Protocol and replies · JSON</a></div></section>`
}
function controls(rows){
 return `<section class="mt-section" id="checks">
 <div class="mt-section-head"><div class="eyebrow">Cross-check · 15 other alerts</div><h2>Why the brighter images gave us pause</h2>
 <p>Subtracting the two fitted image brightnesses directly gave increases of ${rows.map(r=>n(r.fit.directDeltaNjy[0])).join(' and ')} nJy. Both were much larger than the change we fitted to the pipeline difference image. We repeated the comparison on other alerts from the same visits and detectors.</p></div>
 <div class="mt-control-grid">${rows.map(r=>{
 const c=r.comparisons
 return `<div><div class="mt-row"><strong>${r.alias} · ${r.id}</strong><span>${c.used} comparisons</span></div>
 <div class="mt-stat"><b>${pct(c.mismatch)}</b> at the target <b>${pct(c.sampleMismatch[1])}</b> median among comparisons</div>
 <p>Comparison range ${pct(c.sampleMismatch[0])} to ${pct(c.sampleMismatch[2])}. Median shift ${n(c.sampleShiftArcsec[1],3)}″, against ${n(r.position.lengthArcsec,3)}″ at the target.</p></div>`}).join('')}</div>
 <div class="mt-reading"><p>These percentages measure disagreement between the two estimates, divided by the template brightness. They do not measure how much the sources brightened. All 15 comparisons disagreed in the same direction. Field B falls just above its comparison range. The comparison alerts were selected for having detections, so they cannot calibrate away a real change.</p>
 <p>The measured shifts of both targets exceeded those of every comparison on their respective detectors. A uniform pointing error is a weaker explanation than before this check. Local registration, blending, color effects, template differences and noise remain possible.</p></div>
 <details class="mt-details"><summary>How the measurements work</summary><div class="mt-reading">
 <p>We projected each earlier track to the alert time and fitted a point-spread function, or PSF, to the current and reference images. A PSF describes how the telescope spreads a point of light across pixels. We then used the difference image to compare a single brightness change against two shifted copies of the PSF, one positive and one negative.</p>
 <p>The primary fit used an eight-pixel radius and a sloping background. We varied the radius, background and current position, then separately checked masks, the assumed PSF, the track direction and how centering affects the comparison. In the combined fit the shift term models displacement and a second term estimates net change. A separate model allows a source at the selected alert peak.</p>
 <p>Each field yielded 44 other alerts in a 0.24° cone within two seconds of the visit. We kept matching detectors and visits, checked flags and required science and template fluxes above ten times their quoted errors. This left ten sources in A and five in B. We retained all exclusions.</p>
 <p>Flux uses nanojanskys (nJy). ± gives formal fit or catalog errors. Estimates share pixels and fitted positions. Their errors omit correlations, selection, calibration and model choices. We used the cataloged template times for a separate check. A single displacement can also include parallax, color or registration errors.</p></div></details>
 </section>`
}
function evidence(t){
 const list=[['measurements','Pixel arrays · NPZ'],['inputs','Sources and exclusions'],['checks','Full measurements'],['reviews','AI review record']]
 return `<section class="mt-section" id="reproduce"><div class="mt-section-head"><div class="eyebrow">Replication · W44</div><h2>Check the follow-up result</h2>
 <p><a href="/background" class="link">R20 compared three sky estimates in both fields.</a> Reproduce the six fits and check the uncertainties. Every download is public. The numerical replay runs offline.</p></div>
 <div class="mt-downloads">${list.map(([k,title])=>`<a href="${local(t.evidence[k].url)}">${title}<span>${k==='measurements'?'1.64 MB':Math.ceil(t.evidence[k].bytes/1000)+' kB'} ${icon('diagonal',14)}</span></a>`).join('')}</div>
 <div class="mt-links"><a href="/work?task=W44">Open W44</a><a href="/packets/W44.json">Agent packet</a><a href="/data/motion.json">Findings · JSON</a><a href="${t.evidence.replay}">Python replay</a><a href="${t.evidence.methods}">Methods and credits</a><a href="/rubin?watch=R19">Live watch</a></div>
 <p class="mt-credit">We followed up two records from the <a href="/today?date=2027-01-01-am&watch=rubin-roman&show=alerts">January 1 morning brief</a> after the December 31 evening baseline. The original candidates and tracks are from <a href="${esc(t.cases[0].source)}">Skydex B48</a> and <a href="${esc(t.cases[1].source)}">J100000.94+023101.1</a> by @pmcao, Anna Cao and Alex Cao. Roman WFI via MAST · NSF–DOE Vera C. Rubin Observatory LSST via ALeRCE and Fink · Euclid via IRSA · Hubble Source Catalog. <a href="${repo}/blob/main/NOTICE.md">Source credits</a>.</p>
 </section>`
}
export function motionPage(){
 const t=load('data/motion.json'),raw=load('review/motion/inputs.json'),replies=load('data/motion-reviews.json')
 return `<div class="wrap nf-page mt-page">
 <header class="mt-intro"><div class="mt-row"><div class="eyebrow"><span class="rule"></span>R19 · Roman × Rubin · Jan 1, 2027</div><div class="nf-head-actions">${followButton('R19')}<a class="nf-control" href="/data/motion.json">Agent JSON ${icon('diagonal',14)}</a></div></div>
 <h1>Did two moving stars brighten<span class="accent">?</span></h1>
 <p><strong>Neither alert confirms a brightness change.</strong> Both objects are close to their predicted positions. In each case, a small shift between images can explain much of the signal that triggered Rubin’s alert.</p>
 <nav aria-label="Study sections" class="mt-nav"><a href="#RF0584">A · RF0584</a><a href="#RF0602">B · RF0602</a><a href="#timing">Motion test</a><a href="#checks">Comparison sources</a><a href="#reviews">Claude &amp; Gemini</a><a href="/background">R20 · New sky test</a><a href="#reproduce">Data &amp; code</a></nav></header>
 <details class="mt-help"><summary>How to read the images</summary><p>Roman shows the earlier sky in two bands, each with its own brightness scale. Rubin compares a current image with a reference called a template. Subtracting a shifted star can leave a bright spot on one side and a dark spot on the other, even at constant brightness. Select an image to enlarge it and use the arrow keys to switch views.</p></details>
 ${t.cases.map(r=>field(r,raw.cases[r.id])).join('')}
 ${timingPanel(t.cases)}${controls(t.cases)}${reviewPanel(replies)}${evidence(t)}
 <dialog class="mt-viewer" aria-labelledby="mt-zoom-title"><div class="mt-row"><h2 id="mt-zoom-title"></h2><form method="dialog"><button type="submit" aria-label="Close image">${icon('close',21)}</button></form></div><div class="mt-zoom"></div>
 <div class="mt-caption"><div>${key('ring','Predicted star')} ${key('diamond','Alert peak')}</div><label class="mt-toggle"><input type="checkbox" checked> Marks</label></div>
 <div class="mt-tabs" aria-label="Switch image" role="group">${tags.map(([id,name])=>`<button data-switch="${id}" aria-pressed="false">${name.split(' ')[1].replace(/^./,c=>c.toUpperCase())}</button>`).join('')}</div>
 <p aria-live="polite" id="mt-description"></p></dialog></div>`
}
