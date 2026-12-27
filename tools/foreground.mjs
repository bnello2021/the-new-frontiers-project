import {arrow,esc} from '../public/ui.mjs'
import {repo} from '../public/settings.mjs'
import {readJson} from './shell.mjs'

const source=(title,path)=>arrow(repo+'/blob/main/research/'+path,title,true)
const methods=['raw','median','all','guard']
const names=['No subtraction','Circular median','All directions','Two sectors hidden']
const print=x=>Number(x).toFixed(2)
const radius=r=>r.einsteinArcsec?print(r.einsteinArcsec)+'″':'Unreported'

function catalogView(records){
 const first=records[0]
 return `<div id="target-check" class="inspector">
  <div class="inspector-head"><label for="target" class="mono">COWLS position</label>
   <select id="target">${records.map(t=>`<option value="${t.code}">${t.code} · ${t.grade}</option>`).join('')}</select>
   <label class="switch-target"><input id="target-marks" type="checkbox" checked> Show marks</label></div>
  <div class="target-layout"><div><div class="date-pair"><span>Oct 24</span><span>Nov 12</span></div>
   <div class="target-img"><img id="target-image" loading="lazy" width="256" height="256" src="${first.image}" alt="Two Roman dates above and the same dates after sector subtraction below"><svg id="target-svg" aria-hidden="true" viewBox="0 0 256 256"></svg></div></div>
  <div class="target-copy"><div class="meta" id="target-meta">${first.grade} · ${radius(first)}</div>
   <h3 id="target-name">${first.code}</h3>
   <p>The top row shows the two Roman images. The bottom row uses a light fit that leaves out opposing sectors.</p>
   <p><span class="key-ring">Aqua</span> shows the reported Einstein radius when available. <span class="key-spot">Peach</span> marks the ranker’s proposals. Both visits share each set of marks.</p>
   <div class="mono" id="target-result" aria-live="polite"></div>
   <div class="underlinks"><a id="target-json" href="${first.api}">Case JSON</a><a id="target-npy" href="${first.pixels}">Pixels · 131 KB</a></div>
  </div></div></div>`
}

function scaleView(levels){
 const order=Object.entries(levels)
 return `<div class="scale-view inspector"><div class="inspector-head"><strong>Both images located</strong><label for="scale-arm">Treatment
 <select id="scale-arm"><option value="all">All directions</option><option value="raw">No subtraction</option></select></label></div>
 <div class="scale-rows">${order.map(([code,t],i)=>{
    const label=code==='reference'?'14–26 · original':print(t.radius)+' px'
    const a=t.both.all.strict,b=t.both.raw.strict
    return `<button class="scale-level" data-scale="${code}" type="button" aria-pressed="${i===0}" data-all="${a}" data-raw="${b}"><span>${label}</span><span class="meter"><i style="width:${a/99*100}%"></i></span><span>${a}/99</span></button>`
 }).join('')}</div>
 <div class="scale-detail"><img loading="lazy" id="scale-preview" width="256" height="256" src="/examples/scale-reference.png" alt="Two simulated views on the first background, before and after the all-angle light fit">
 <div><span class="eyebrow">One background · two dates</span><h3 id="scale-caption" aria-live="polite">Original size range</h3>
 <p>Select a row to change the simulated lens size. The top images include a simulated foreground galaxy. The bottom ones show what remains after fitting all directions. The source, sky and foreground stay fixed.</p>
 <p class="small">Counts use a four-pixel tolerance. All rows share 99 backgrounds. The first row draws a different radius for each scene.</p>
 </div></div></div>`
}

export function extension({start,table,end}){
 const {R11:x,R12:y,R13:z}=readJson('foreground')
 const levels=z.levels
 const catalog=readJson('sector-catalog')
 const primary=x.primary
 const summary=methods.map((m,i)=>{
   const t=primary.both[m]
   return [names[i],t.pair,t.strict,t.vsRaw.gain+' / '+t.vsRaw.loss,x.negatives[m]]
 })
 return start('sectors','10','Can we subtract the galaxy and keep both images?','Fresh sky · R11')+`
 <p>A bright galaxy can obscure the two images of a source behind it. We tried predicting its light from other directions. For each point we left out a wedge around that point and another on the opposite side, where the second image might hide.</p>
 <p>The test used 400 new pairs from one other part of COSMOS. We added simulated lenses and galaxies. Each method had the same frozen ranker and at most two guesses. We counted a success only when both landed near the expected centers.</p>
 ${table(['Galaxy fit','Within 8 px','Within 4 px','Gained / lost','Misleading pairs'],summary,2)}
 <p class="small">Each recovery column is out of 400. Gains and losses compare with no subtraction at eight pixels. The last column uses 1,200 control trials on the same backgrounds, with a signal on only one date or neither date.</p>
 <div class="finding warn"><strong>Four more recoveries came with three misleading pairs.</strong><span>Hiding two sectors gained 29 pairs and lost 25 against the all-direction fit. The three extra control matches were all signals planted on the second date alone. This failed the <a href="${repo}/blob/90d915b/research/sector-plan.md">planned test</a>.</span></div>
 <details><summary>What worked, and when did it hurt?</summary>
 <p>Using every direction recovered 178 of 400 pairs, with zero paired matches on the negative controls in this sample. When we left the simulated foreground out, applying that same fit dropped recovery from 233 to 143. Knowing when to subtract matters.</p>
 <p>The foreground estimate uses the current visit alone. A smooth peak near the middle sets the center. We fit a constant plus a twofold angular variation on rings, limiting the influence of outliers. See the <a href="/examples/sector-example.png">first example</a> in five rows, from observed sky to injection, median, all directions and sector exclusion.</p>
 <p><a href="https://arxiv.org/abs/2411.07492">Earlier lens searches</a> also removed galaxy light. We adapted the idea of leaving observations out of their own prediction from <a href="https://proceedings.mlr.press/v97/batson19a.html">self-supervised denoising</a>. Its statistical guarantees do not apply to these correlated pixels.</p></details>`+
 end([source('Fixed estimator','sector_fit.py'),arrow('/data/sector-test.csv','2,000 trials'),arrow('/work?task=W23','Recheck misleading pairs')])+
 start('catalog-test','11','What appears at known sky positions?','Observed light only · R12')+`
 <p>We chose the new strip because it covered ten positions in the JWST <a href="https://arxiv.org/abs/2503.08777">COSMOS-Web Lens Survey</a>. Nine gave usable Roman images on both dates. Eight also had a published estimate of the Einstein radius, the characteristic angular size of a lens.</p>
 ${catalogView(catalog.records)}
 <p>We asked whether a pair of marks lay on roughly opposite sides of the center, at distances between half and one and a half times the reported radius. No method passed at any of the eight positions. One of ${y.comparisons} comparison placements passed with each method.</p>
 <p class="small">The comparison peaks were selected by brightness and concentration. There were ${y.distinctComparisons} distinct peaks and some were reused. Their true lens status is unknown. We cannot infer a discovery or rule out any target.</p>
 <details><summary>All nine positions and the exclusion</summary>
 ${table(['Catalog ID','Grade','Radius','Marks in band · raw / after sectors'],catalog.records.map(r=>[esc(r.code),esc(r.grade),radius(r),r.einsteinArcsec?[r.raw,r.guard].map(m=>m.points.filter(p=>p.inAnnulus).length).join(' / '):'No radius']))}
 <p>${catalog.excluded.map(t=>esc(t.code)).join(', ')} lacked a complete valid window. Grades are copied from the original catalog. A foreground galaxy, an unrelated star or a fitting residual can all land in the search band.</p></details>`+
 end([arrow('/data/sector-catalog.json','All positions and comparisons'),source('Method','sectors.py'),arrow('/work?task=W24','Audit the comparison set')])+
 start('scale','12','Our test lenses were the wrong size','Matched simulations · R13')+`
 <p>The original simulations used radii of 14–26 pixels. Seven catalog radii were smaller, and the eighth was larger. We replayed the same source on 99 remaining backgrounds, changing the radius to each of the eight measured values. Only the radii came from the catalog.</p>
 <div class="finding"><strong>Recovery fell from 40.4% to 6.5% at smaller sizes.</strong><span>The all-direction fit recovered 40 of 99 reference pairs, then 45 of 693 trials at the seven smaller sizes. It never recovered both centers at the four smallest sizes.</span></div>
 ${scaleView(levels)}
 <p>The drop at small sizes gives us a concrete reason to treat misses cautiously. Our search keeps marks at least 11 pixels apart. For the smallest simulated lens the two centers are just over 11 pixels apart. Blur and galaxy subtraction could also contribute.</p>
 <details><summary>How uncertain is the difference?</summary><p>At the seven smaller sizes, six trials improved and 241 lost a recovery relative to their own reference. We resampled the 99 complete background blocks 10,000 times. The estimated drop was 33.9 percentage points with a 95% bootstrap interval of 25.5 to 42.7 points. The interval describes this simplified simulation on this sample.</p>
 <p>The foreground light, source width and brightness stayed fixed while the source offset scaled with radius. A simulated sphere does not reconstruct a real galaxy. We selected the all-direction correction after R11. Results for wider tolerances and first-only, second-only, neither and no-foreground cases are in the linked files.</p></details>`+
 end([source('Design','scale-plan.md'),arrow('/data/foreground.json','All counts'),arrow('/data/scale-test.csv','4,455 trials'),arrow('/work?task=W25','Study the spacing rule')])
}
