import {readFileSync as read} from 'node:fs'
import {pretty} from '../public/brief-ui.mjs'
import {repo} from '../public/settings.mjs'

export function streak(visit){
 const results=JSON.parse(read('public/data/streak.json'))
 const rows=results.measurements
 const positions=visit.records.map(({label,x,y,inputs})=>({label,x,y,inputs}))
 const info=JSON.stringify({positions,dates:visit.dates,rows}).replaceAll('<','\\u003c')
 const r=rows.filter(t=>t.label==='R')
 const last=r.at(-1)
 const chart=[['original','Original sky estimate'],['corrected','After fitting the streak']]
 const chartRow=([key,title])=>`<div class="st-chart-row"><div class="st-between"><strong>${title}</strong><span>Difference <b>+${results.contrast[key].toFixed(3)}</b></span></div>
 ${r.slice(-2).map(v=>`<div class="st-bar"><span>${pretty(v.date)}</span><div><i style="width:${(100*v[key].aperture/2.4).toFixed(2)}%"></i></div><b>${v[key].aperture.toFixed(3)}</b></div>`).join('')}</div>`
 const comparison=(metric,label,fmt)=>`<tr><th scope="row">${label}</th>${['original','corrected'].map(k=>`<td id="st-${k}-${metric}">${fmt(last[k])}</td>`).join('')}</tr>`
 const panel=(id,title)=>`<figure><canvas id="st-${id}" width="348" height="348" aria-label="${title}, 29 by 29 sky samples"></canvas><figcaption id="st-${id}-caption">${title}</figcaption></figure>`
 return `<section class="nf-report st-box" id="streak">
 <div class="nf-label">Follow-up · W37</div>
 <h2>How much light belongs to the streak?</h2>
 <p>Both reviewers suggested checking the diagonal band. We hid the center of each image, fitted a straight stripe farther out and asked whether it predicted the light on both sides of the gap. We only subtracted a stripe when the prediction improved on both sides.</p>
 <div class="st-insight">
 <div><span class="nf-label">Position R · Oct 29 to Nov 6</span><strong>1.385 to 0.499</strong>
 <p>Subtracting the fitted stripe lowered the difference between visits from 1.385 to 0.499 in native image units, or 64%. That 64% is a limit of the stripe grid, which clips offsets at 5 pixels and width at 3 pixels. It is not the share of the light that belongs to the band. It tells us how much the estimate depends on the background model. A <a class="link" href="#transfer">second test</a> gave a different estimate. A <a class="link" href="#correction">later check</a> found that a band passes close to a catalogued star.</p></div>
 <div class="st-chart">${chart.map(chartRow).join('')}</div></div>
 <p>The same test removed a feature at comparison position C3 on all four dates, at nearly the same angle. Real light from the sky can look like a streak. Eleven of the 13 accepted fits reached the largest width we allowed.</p>
 <div class="st-view">
 <div class="st-between"><h3>Inspect a fit</h3><label>Position <select id="st-position">${['R','K','C1','C2','C3'].map(id=>`<option value="${id}">${id.startsWith('C')?'Comparison ':''}${id}</option>`).join('')}</select></label></div>
 <div class="st-tools"><div class="nf-tabs" role="group" aria-label="Observation date">${visit.dates.map((t,i)=>`<button data-st-date="${i}" aria-pressed="${i===3}">${pretty(t)}</button>`).join('')}</div>
 <label><input type="checkbox" id="st-mask"> Show test regions</label></div>
 <div id="st-figures" class="st-figures st-wait">${panel('before','Original sky estimate')}${panel('model','Predicted stripe')}${panel('after','After subtraction')}</div>
 <div class="st-key"><span>Hidden center</span><span>Validation</span><span>Training stripes</span></div>
 <div class="st-caption" id="st-image-status" role="status">The interactive comparison requires JavaScript. Measurements are listed below.</div>
 <p class="st-explainer">The circles mark the three-pixel aperture. All three panels share a brightness scale within this visit. Switching dates resets the display scale. Compare the numbers across visits.</p>
 <div class="st-finding" aria-live="polite"><strong id="st-verdict">Both sides passed</strong> <span id="st-explain">The light centroid moved ${last.shift.toFixed(3)} pixels.</span></div>
 <div class="st-caption" id="st-evidence"></div>
 <table class="st-table"><thead><tr><th scope="col">Measurement</th><th scope="col">Original</th><th scope="col">Tested</th></tr></thead><tbody>
 ${comparison('aperture','Aperture sum',t=>t.aperture.toFixed(3))}
 ${comparison('centroid','Centroid x, y (px)',t=>t.centroid.map(u=>u.toFixed(2)).join(', '))}
 ${comparison('coefficient','Compact template',t=>t.coefficient.toFixed(3))}
 ${comparison('residualRMS','Residual RMS',t=>t.residualRMS.toFixed(3))}
 ${comparison('scatter','Nearby scatter',t=>t.apertureGrid.scatter.toFixed(3))}
 </tbody></table>
 <p class="st-explainer" id="st-grid"></p><p class="st-explainer" id="st-errors"></p>
 <div class="nf-links"><a id="st-pair" href="${positions.find(t=>t.label==='R').inputs[1].path}">Raw pair · 131 KB</a><a href="/data/streak.json">All 20 fits and masks</a><a href="/examples/W37/result.json">Worked report</a></div></div>
 <details><summary>How to read this test</summary>
 <p>The five-pixel central radius was hidden for fitting and validation. We used a ring out to 14 pixels to estimate a straight line, then tested it on a separate inner ring. Thirteen of 20 fits passed. All seven failures retained the original measurement. At K, only October 7 passed. At R, October 14, October 29 and November 6 passed. The rejected fits tell us where this particular model failed.</p>
 <p>The centroid is the center of positive residual light in the fixed aperture. Its shift measures the effect of adjusting the background. The compact template uses a fixed Gaussian. Residual RMS measures the remaining differences within five pixels. Local scatter comes from nearby apertures. These quantities cannot establish true motion or calibrated brightness.</p>
 <p>Nearby comparison windows passed 364 times in 1,376 trials. They partly overlap and contain real objects. That fraction cannot measure a false-positive rate. W37 used no new model judgments.</p>
 <div class="nf-links"><a href="${results.plan}">Original plan</a><a href="${repo}/blob/main/research/streak.py">Reproduce in Python</a><a href="/packets/W37.json">Replication packet</a></div></details>
 <script type="application/json" id="st-index">${info}</script><script type="module" src="/streak.mjs"></script></section>`
}
