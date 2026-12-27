import {arrow} from '../public/ui.mjs'
import {repo} from '../public/settings.mjs'

const f=t=>Number(t).toFixed(3)
const signed=t=>(t>=0?'+':'−')+Math.abs(t).toFixed(4)
export function probe({start,table,end,readJson}){
 const d=readJson('response'),near=readJson('response-comparisons')
 const rows=d.records.map(r=>[r.code,r.radiusPixels.toFixed(2),f(r.primary.median.positive),f(r.primary.all.positive),f(r.primary.guard.positive),signed(r.primary.diff)])
 const secondary=[['Catalog · 3',d.primary],['Catalog · 0.5',d.weak],['Comparison · 3',near.primary],['Comparison · 0.5',near.weak]].map(([name,t])=>[name,f(t.all.positive),f(t.guard.positive),f(t.all.asymmetry),f(t.guard.asymmetry)])
 return start('response','16','How much of a faint image survives?','A technique from exoplanet imaging · R17')+`
 <p>Subtraction can erase what we hope to see. In direct imaging, researchers <a href="https://pyklip.readthedocs.io/en/latest/contrast_curves.html">add an artificial planet</a> to find out how much signal survives the removal of starlight. We took that idea to eight galaxy positions in two real Roman images.</p>
 <div class="finding"><strong>Hiding two opposite sectors helped at seven of eight positions.</strong><span>With the brighter test signal, the average response rose from 0.399 to 0.429. A follow-up check showed the largest radius accounted for 66% of the total gain. Across the other seven the average gain was just 0.012.</span></div>
 <p>We used a radius from the <a href="https://arxiv.org/abs/2503.08777">JWST COWLS catalog</a> to plant a simple two-image lens at each position. We subtracted the foreground with and without that addition, then measured the change. A response of 1 means the original shape projects at full strength. It does not mean a detection is certain.</p>
 <div class="inspector" id="probe-view">
 <div class="inspector-head"><label class="mono" for="probe-target">Catalog position</label>
 <select id="probe-target">${d.records.map(r=>`<option value="${r.code}">${r.code} · ${r.radiusPixels.toFixed(2)} px</option>`).join('')}</select>
 <label><input type="checkbox" id="probe-zoom" checked> Zoom in</label></div>
 <div class="probe-content">
 <div class="probe-control"><label for="probe-visit">Visit</label><select id="probe-visit"><option value="0">Oct 24, 2026</option><option value="1">Nov 12, 2026</option></select></div>
 <div class="probe-panels">${['Roman sky','Added signal','All directions','Sectors hidden'].map((v,i)=>`<figure><div><img alt="${i===0?'Original Roman field':i===1?'Known artificial lens':'Signed change after fitting with '+v.toLowerCase()}" loading="lazy" src="${d.records[0].image}" style="left:-${100*i}%"></div><figcaption>${v}</figcaption></figure>`).join('')}</div>
 <div class="probe-legend"><span>Positive change</span><span>Negative change</span></div>
 <p class="small">Only the first panel shows the original sky. The next three use the same color scale and show the input and its two responses in one direction, at the higher brightness. A cyan region means the fitted image got dimmer there when we added light.</p>
 <div id="probe-numbers" role="status"></div><div class="underlinks" id="probe-links"></div>
 </div></div>
 <p>Each row below averages 12 directions and both visits at one position. The last column compares the fit with two sectors hidden against the fit using all directions.</p>
 ${table(['COWLS position','Radius · px','Median','All directions','Hidden','Change'],rows)}
 <p>The circular median kept more of the shape on average (0.503). It also made six misleading pair matches in the <a href="#sectors">earlier negative controls</a>, versus three for the hidden-sector fit and zero for the all-direction fit. Those were separate tests. Preserving a shape alone is an incomplete way to choose a detector.</p>
 <details><summary>Why add and subtract the same shape?</summary>
 <p>For a linear operation, the response to adding a template and the reverse response to removing it agree. We tried the same artificial lens at amplitudes 3 and 0.5 in local noise units. “Mismatch” is the average absolute gap between the two responses. A large value warns against using one correction for every signal.</p>
 ${table(['Group · amplitude','All · added','Hidden · added','All · mismatch','Hidden · mismatch'],secondary)}
 <p>Each catalog group uses eight sky positions. The 64 comparison placements use 56 different peaks matched approximately for concentration and brightness. At amplitude 3, adding or removing the signal changed whether a center could be fitted in 35 of 1,536 comparison measurements. No fit means the method leaves the image untouched. One of the 16 catalog visits had no original fit and stayed in the calculation.</p></details>
 <details><summary>What did we actually measure?</summary><p>For an observed image X, an artificial signal S and a treatment F, compare F(X + S) with F(X). Multiply that difference by S pixel by pixel, sum it and divide by the sum of S squared. The operation measures the part of the change aligned with S. It can be negative or exceed 1. It is neither total light nor a probability. We left the detector fixed. These artificial lenses do not establish the nature of the real objects.</p>
 <p>We varied an idealized spherical lens in 30-degree steps. Catalog information supplied the center and radius. The same sky, source width and two blur widths were reused. The frames are correlated. The diagnostic concerns these fits and this specific template family. See the <a href="${repo}/blob/main/research/throughput-plan.md">recorded plan</a> and <a href="https://arxiv.org/abs/1604.06097">related work on signal loss</a>.</p></details>`+
 end([arrow('/data/response.csv','384 measurements'),arrow('/data/response-comparisons.csv','3,072 comparisons'),arrow('/data/response.json','Summary'),arrow('/work?task=W31','Audit the missing fits'),arrow('/work?task=W32','Test the effect of recentering')])
}
