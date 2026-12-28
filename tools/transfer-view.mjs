import {readFileSync as read} from 'node:fs'
import {pretty} from '../public/brief-ui.mjs'
import {repo,site} from '../public/settings.mjs'

export function transferView(dates){
 const d=JSON.parse(read('public/data/transfer.json'))
 const table=d.measurements
 const numbers=d.summary.R.contrast
 const rows=[['original','Original'],['sameDate','Same date'],['transferred','Other dates']]
 const trials=table.map(t=>`<tr><th scope="row"><a class="link" href="/positions?position=${t.label}&amp;visit=${t.date}#compare">${t.label} · ${pretty(t.date)}</a></th><td>${t.passed?'Pass':'Rejected'}</td>${rows.map(([key])=>`<td>${t.sums[key].toFixed(3)}</td>`).join('')}</tr>`)
 const serialized=JSON.stringify(table).replaceAll('<','\\u003c')
 return `<section class="nf-report xt-section" id="transfer">
 <div class="nf-label">Cross-date check · W41</div>
 <h2>What if we learn the stripe from the other dates?</h2>
 <p>We changed one part of the test. We took the stripe’s direction, width and distance from the center from three other visits. We used the fourth image to estimate how bright the stripe was, keeping the center hidden. We repeated this for each date at R and C3.</p>
 <div class="xt-highlight">
 <div><span class="nf-label">R · November 6 minus October 29</span><h3>How much did the estimate change?</h3>
 <p>The first fit reduced the apparent change by 64%. The shape from the other dates reduced it by 1.6%. Both figures are limits of the stripe grid, which clips offsets at 5 pixels and width at 3 pixels. Neither is a share of the light. Both fits passed the checks on each side of R on those dates.</p></div>
 <div class="xt-diffs" role="group" aria-label="Change in aperture sum in native units">${rows.map(([key,title])=>`<div class="xt-diff ${key}"><span>${title}</span><div><i style="width:${(numbers[key]/numbers.original*100).toFixed(2)}%"></i></div><strong>+${numbers[key].toFixed(3)}</strong></div>`).join('')}<p>Difference in the sum inside a three-pixel radius, in native image units.</p></div></div>
 <p>On November 6 the line fitted to that image passed three pixels from R. The other dates put it five pixels away, so the model subtracted less light from the center. Even a good fit to the surrounding sky leaves the central brightness uncertain.</p>
 <div class="st-view xt-view" id="compare">
 <div class="st-between"><h3>Compare the two lines</h3>
 <label>Position <select id="xt-pos"><option value="R">R</option><option value="C3">Comparison C3</option></select></label></div>
 <div class="st-tools"><div class="nf-tabs" role="group" aria-label="Visit to hold out">${dates.map((date,i)=>`<button data-xdate="${i}" aria-pressed="${i===3}">${pretty(date)}</button>`).join('')}</div>
 <label><input type="checkbox" id="xt-mark"> Show validation pixels</label></div>
 <div class="xt-grid">
 <figure><canvas width="464" height="464" id="xt-image" aria-label="Roman image with both candidate lines and the hidden center"></canvas>
 <figcaption class="xt-key"><span>Same date</span><span>Other dates</span></figcaption></figure>
 <div class="xt-readout"><div class="st-between"><div class="nf-label" id="xt-title">R · November 6</div><button type="button" class="smallcopy" id="xt-copy" data-copy="${site}/positions?position=R&amp;visit=2026-11-06#compare">Copy view link</button></div>
 <p id="xt-explain">The solid line comes from the displayed image. The broken line comes from three other dates. The circle marks the region withheld from both fits.</p>
 <table class="st-table"><thead><tr><th scope="col">Method</th><th scope="col">Mean error</th><th scope="col">Sum</th></tr></thead>
 <tbody>${rows.map(([key,title])=>`<tr><th scope="row">${title}</th><td id="xt-err-${key}">—</td><td id="xt-sum-${key}">—</td></tr>`).join('')}</tbody></table>
 <p id="xt-gate"></p>
 <p class="st-explainer">Lower error means a closer prediction on the same two sets of pixels. A rejected fit leaves the original sum in place.</p>
 <div class="st-caption" id="xt-state" role="status">The table below lists all eight checks.</div></div>
 </div></div>
 <p>The other dates predicted both sides on three of four visits at R and all four at C3. On October 7 at R, one side gave a negative height, so we kept the original measurement. None of the three usable predictions at R beat the same-date candidate on mean error. Two of four did at C3.</p>
 <p><strong>All eight predictions used the widest stripe we allowed.</strong> At R all four offsets reached the edge of the search range too. The visits share training images. These comparisons cannot establish that a star brightened or that the line came from the detector.</p>
 <details><summary>All eight checks and how to read them</summary>
 <div class="nf-matrix"><table><caption>Three-pixel sums · Pass or rejection refers to the shape from other dates</caption>
 <thead><tr><th scope="col">Visit</th><th scope="col">Decision</th><th scope="col">Original</th><th scope="col">Same date</th><th scope="col">Other dates</th></tr></thead>
 <tbody>${trials.join('')}</tbody></table></div>
 <p>The circle marks the five-pixel hidden radius. Each line marks the center of a model stripe. The overlay uses a separate brightness scale for each image. Turn on validation pixels to see the two sides tested by both methods.</p>
 <p>We measured the median absolute error on each side, then averaged the two medians. The original prediction is a constant from the outer ring. Same-date errors use the initial W37 stripe on W41’s validation area. Sums use each method’s own decision about subtracting a line. The other-date stripe had to beat the constant on both sides. At C3 even the sign of the small change depended on the fit.</p>
 <p>The earlier measurements were public when we set the <a href="${d.plan}">test plan</a>. Reusing a visit in several comparisons does not supply new independent observations. Separate exposures at different detector angles with usable pixel masks would help distinguish a sky feature from an instrumental one.</p></details>
 <div class="nf-links"><a href="/data/transfer.json">Eight comparisons · JSON</a><a href="/examples/W41/result.json">Worked report</a><a href="${repo}/blob/main/research/stripe_transfer.py">Python replay</a><a href="/packets/W41.json">Replication packet</a></div>
 <script type="application/json" id="xt-rows">${serialized}</script><script type="module" src="/transfer.mjs"></script></section>`
}
