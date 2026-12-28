import {readJson,head,button,heading,select,runs} from './shell.mjs'
import {site,repo,raw} from '../public/settings.mjs'
import {icon,esc,arrow} from '../public/ui.mjs'
import {audit} from './overlap.mjs'
import {probe} from './response-view.mjs'
import {moreChecks} from './audit-view.mjs'
import {extension} from './foreground.mjs'
import {physical} from './external.mjs'
import {ranking,companion} from './follow.mjs'
const results=readJson('results')
const scoring=readJson('scoring-sensitivity')
const start=(id,n,title,tag)=>`<section class="chapter" id="${id}"><div class="eyebrow"><span class="experiment-id">${n}</span> ${tag}</div><h2>${title}</h2>`
const method=(name,href)=>arrow(repo+'/blob/main/research/'+href,name,true)
const end=(list)=>`<div class="underlinks">${list.join('')}</div></section>`
const table=(head,body,highlight=-1)=>`<div class="scrolltable"><table><thead><tr>${head.map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${body.map((row,i)=>`<tr class="${i===highlight?'emphasis':''}">${row.map((c,k)=>k===0?`<th scope="row">${c}</th>`:`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const stat=(n,label)=>`<div><strong>${n}</strong><span>${label}</span></div>`
const labNavigation=[['sky','The sky'],['second-look','Second look'],['copy','Copy test'],['subtraction','Line subtraction'],['models','AI reviewers'],['companion','Bright neighbor'],['ranking','Ranking model'],['external','JWST check'],['lens','Ray tracing'],['sectors','Galaxy light'],['catalog-test','Known positions'],['scale','Lens size'],['overlap','Shared misses'],['spacing','Spacing'],['dependence','AI errors'],['response','Signal loss'],['reproduce','Reproduce']]
function sky(){
 return start('sky','01','Look beyond a bright line','Unmodified Roman observations')+`
 <p>We screened 2,530 pairs of 128 × 128 pixel windows from two observing programs. A line finder flagged 95 first visits. If we ignored the entire window, what would we miss?</p>
 <div class="stats">${stat('95','windows with a line flag')}${stat('52','with a recurring point outside the mask')}${stat('21','with at least two separated repeats in a wider scan')}</div>
 <p class="context">A repeat can be an ordinary star, a galaxy or an imaging effect. The detector describes shape. It cannot identify a lens or establish a discovery.</p>
 <div class="inspector" id="sky-inspector">
  <div class="inspector-head"><span class="mono">Original sky</span><div class="stepper"><button class="btn-icon" data-step="-1" aria-label="Previous sky pair">${icon('left')}</button><select id="sky-select" aria-label="Choose one of 95 sky pairs"></select><button class="btn-icon" data-step="1" aria-label="Next sky pair">${icon('arrow')}</button></div></div>
  <div class="pair-view"><canvas width="1024" height="512" id="sky-canvas" role="img" aria-label="Two matched Roman visits with optional masks and review positions"></canvas></div>
  <div class="image-labels" id="dates"></div>
  <div class="options"><label><input id="mask" type="checkbox"> Line mask</label><label><input id="points" type="checkbox" checked> Review positions</label><label><input id="only-two" type="checkbox"> Two marked repeats only</label></div>
  <div class="sky-read" id="sky-read" aria-live="polite"></div></div>
 <p class="small">Both views use the same display stretch after normalization by each visit’s sky and noise. The left image is earlier. The archive provides more information than this grayscale display. Markers are centered on the first visit’s proposals.</p>
 <details><summary>How we counted recurring locations</summary><p>We took the first two separated peaks outside a mask in the first visit and looked for each within three coadd pixels (0.055 arcsec; the detector pixel is 0.11) in the second visit. Every recurrence count here runs that one way. The two visits differ in depth, and the reverse direction is not yet reported. Across the flagged windows 73 of 109 proposed locations recurred. Eight displaced positions per proposal produced 6 matches out of 872 checks. The shifted positions are correlated and are only a rough alignment check.</p><p>Across every usable window 1,947 of 2,699 locations recurred, compared with 44 of 21,592 displaced comparisons. At least one proposal recurred in 1,358 windows. A separate scan without the two-slot cap found two or more separated recurring positions in 604. The 21 count above uses that wider scan.</p>
 <p>All windows come from five F158 coadd sections in the focus and alignment field and COSMOS. We omitted 615 windows with nonfinite pixels. One field accounts for 92 of the 95 flags. The two fields cannot represent the whole sky.</p></details>
 <div class="origin"><h3>Why we started here</h3><p>One catalog called v0257 a streak. Another listed the same location as a possible gravitational lens. That disagreement suggested a test of what gets lost when a reviewer stops at the first explanation.</p>${arrow('/archive/Roman-discovery-lab.html#streak','Examine the original disagreement')}</div>`+end([method('Detection code','detector.py'),arrow('/data/flags.json','95 flags as JSON'),arrow('/work?task=W04','Review five pairs')])
}
function primary(){
 const report=results.primary.all
 return start('second-look','02','Did a second look help?','Primary test · Negative result')+`
 <p>We combined two ideas. Researchers in <a href="https://pubmed.ncbi.nlm.nih.gov/31267480/">visual search</a> study how one finding can distract from another. Remote sensing analysts can mask a damaged strip and keep the rest of the scene. We borrowed both ideas for a simple search with a fixed budget of two proposed locations.</p>
 <div class="finding"><strong>31 fewer recoveries, 116 fewer unmatched marks.</strong><span>The combined method improved one count at the expense of the other. It did not meet the recovery goal.</span></div>
 <p>We planted 600 blurred arcs in 600 real pairs. Each group of 200 received zero, one or two arcs. Half of each group also received a straight line in the first visit. A match was within eight pixels of a planted midpoint, with one mark per target. Real features can account for unmatched marks.</p>
 <div class="inline-title"><h3>Compare search methods</h3>${select('subset','Sample',[['all','All 600 pairs'],['focus','Focus field'],['cosmos','COSMOS holdout'],['withLine','Added line'],['withoutLine','No added line'],['one','One planted arc'],['two','Two planted arcs']])}</div>
 <div id="armtable">${table(['Method','Located','Unmatched','Fainter B'],[['Baseline','baseline'],['Wider search','separate'],['Local mask','local'],['Combined','combined']].map(([n,k])=>[n,report[k].hits,report[k].unmatched,report[k].B]),3)}</div>
 <p class="small" id="arm-note">All 600 cases. The fainter arc B appeared 400 times. On the held-out COSMOS sections the combined method recovered 190 targets versus 213 for the baseline.</p>
 <details><summary>What the comparison can tell us</summary><p>The baseline used an 11-pixel separation. The wider search used 28. A randomized second cue, a random distant candidate and an intentionally harsh discard rule are controls. The latter is an illustration of what blanket rejection would cost. No research team is assumed to use it.</p><p>These are synthetic shapes on real backgrounds, with no physical lens population or human viewing times. Window-level counts cannot determine whether an expert would stop too soon. COSMOS was held back for the primary comparison only. This internal plan has no external registration.</p></details>`+end([method('Original plan','plan.md'),method('Changes after preflight','deviations.md'),arrow('/work?task=W16','Repeat the comparison')])
}
function copyTest(){
 return start('copy','03','When a repair invents a repeat','Stress test · 1,200 other backgrounds')+`<p>Replacing the damaged pixels in visit one with pixels from visit two looked promising on the first 600 pairs. It found 431 targets versus 412 at baseline. We tried the same method on 1,200 different windows and deliberately included features present on only one date.</p>
 ${table(['Within 3 pixels of a simulated line','Raw','Mask','Copy'],[['Added on both dates','423','3','437'],['Added only on date two','289','3','422'],['No addition at test location','95','3','20']],1)}
 <p class="small">Each row uses the same 600 nearby positions. Another 600 have a line 15–30 pixels away. Four versions per background include a first-only control. A location hit is useful for a two-date target and misleading evidence of persistence for a one-date target.</p>
 <div class="finding warn"><strong>Never count a copied pixel as confirmation.</strong><span>Copying recovered 14 more two-date targets but produced 133 additional matches to second-only signals near a line. A no-target control alone would have missed this problem.</span></div>`+end([method('Follow-up plan','followup-plan.md'),method('Paired controls','stress.py'),arrow('/data/by-section.json','Field-level counts')])
}
function subtraction(){
 return start('subtraction','04','Let one visit estimate its own streak','Exploratory follow-up')+`
 <p>Take many cuts across a long line and estimate its typical brightness profile using the median. A short arc occupies only a small fraction of those cuts. Subtract that profile from the first observation using only its own pixels, and ask whether the two dates agree.</p>
 ${table(['Positions','Two dates, raw → adjusted','Second only, raw → adjusted'],[
 ['Near simulated line · 730','559 → 559','399 → 71'],['Far from simulated line · 730','505 → 578','9 → 18'],['On observed line · 92','73 → 73','47 → 10'],['Away from observed line · 95','68 → 72','4 → 4']],2)}
 <p><strong>The first number stayed level but the identities changed.</strong> Near simulated lines, the new method gained 37 and lost 37. On the original line shapes it gained three and lost three. Far from a simulated line, matches to second-only signals increased. The test missed its goal of increasing near-line recovery.</p>
 <details><summary>How well did it transfer to actual line shapes?</summary><p>The 730 backgrounds came from the remaining part of the same scan. Each received near and far variants. We also reused all 95 original line flags, without adding lines, and planted test arcs in their vicinity. Three masks had no eligible interior point. Removing locations where either method already matched without an injection left 82 on-line cases. Matches to second-only signals fell from 37 to 5.</p><p>The 95 flags do not supply a new independent field. A diffraction spike and a satellite streak need not share a profile. This is a method worth retesting on new observations. It is unsuitable as evidence for a discovery on its own.</p></details>`+end([method('Subtraction code','profile_test.py'),method('Transfer plan','natural-plan.md'),arrow('/work?task=W07','Test a new field')])
}
function scoringRule(){
 // Counts come from the published check so the page cannot drift from the evidence.
 const {rule,radii,unreachable,targets}=scoring
 const [strict,wide]=[radii[0],radii.at(-1)]
 const far=unreachable[0]
 return `<p><strong>These counts depend on the scoring rule.</strong> Each answer was a cell of the 10 × 10 grid, ${rule.cellPixels} pixels wide. A cell counted when its center lay within ${strict.radiusPixels} pixels of a planted midpoint. A target can sit up to ${rule.cellHalfDiagonalPixels} pixels from the center of its own cell. One of the ${targets} planted targets is ${far.nearestCenterPixels} pixels from the nearest cell center and cannot be hit. At one cell width, ${wide.radiusPixels} pixels, the same answers score ${wide.claude} for Claude and ${wide.gemini} for Gemini, and the two miss ${wide.sharedMisses} planted targets together. The wider radii were chosen after the fact and credit more chance matches. ${arrow('/data/scoring-sensitivity.json','Counts at four radii')}</p>`
}
function models(){
 return start('models','05','Where did two AI reviewers disagree?','Independent image review')+`
 <p>We gave Claude and Gemini the same anonymous JPEG sheets and instructions in separate fresh sessions. Each marked up to two curves at matching positions on two dates. There were 120 controlled cases with 120 planted arcs in total, plus 60 untouched pairs with no answer key.</p>
 <div class="notice">${icon('eye',21)}<div><strong>Want to try it yourself?</strong> Save your marks before opening the answer viewer. The answer key is a public file, so treat this as practice. ${arrow('/review/','Start a practice review')}</div></div>
 ${table(['Reviewer','Located / 120','Unmatched marks','Added tracks found / 60'],[['Claude Sonnet 5.6','88','11','59'],['Gemini Auto','28','72','58']])}
 ${scoringRule()}
 <div class="overlap"><div class="segments" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="legend"><span>Claude only <b>62</b></span><span>Both <b>26</b></span><span>Gemini only <b>2</b></span><span>Neither <b>30</b></span></div></div>
 <p>The conventional detector found 16 of the 30 that both missed. It used native arrays, while the reviewers had a 10 × 10 grid on JPEGs. Combining predictions adds proposals and can increase errors. The union has a larger budget than any one reviewer.</p>
 <div id="answers" class="inspector"><div class="inspector-head"><span class="mono">Answer viewer</span><button class="button" id="show-case">Reveal a case ${icon('eye',17)}</button></div><div id="case-body" hidden></div></div>
 <details><summary>Did image packaging change the answers?</summary><p>In a separate PDF pilot Gemini returned 60 rows and marked no tracks or arcs. Those cases included 38 added arcs. When reviewed in separate chats one JPEG sheet at a time, 24 of those 60 pairs received curve marks and 19 received track flags. Both format and batch size changed. We cannot isolate the cause.</p><p>The reviewer applications may resize images differently. Gemini’s interface exposed Auto, with no fixed model version. One error on sheet 13 required a retry before any rows were returned. The model outputs are single runs. The scores measure this task, prompt and interface.</p></details>
 <details><summary>What about the 60 unmodified pairs?</summary><p>Neither model marked a curve in 53. Claude marked one case and Gemini marked seven, with one case in common but no shared cell. They disagreed about streaks on six. There is no ground truth for these natural structures. A strong result here would need independent physical evidence.</p></details>`+end([arrow('/review/instructions.txt','The exact instructions'),arrow('/review/manifest.json','Image hashes'),method('Original decisions','reviews'),arrow('/work?task=W03','Audit the 14 misses')])
}
function reproduce(){
 return start('reproduce','17','Reproduce the work','Public methods and data')+`<p>Start with the result tables. For a small rerun, each NumPy array contains 120 two-date windows of unmodified science values, about 15.7 MB. The first ten products require 454.8 MB in partial requests. The separate C3 follow-up adds 84.2 MB from two further products, about 539 MB for both studies. Both recipes verify SHA-256 checksums. Check your connection and storage before running it.</p>
 ${table(['Section','Dates in 2026','Pairs','Pixels','Index'],Object.entries(readJson('sections')).map(([k,v])=>[k,v.first.time.slice(5,10)+' / '+v.second.time.slice(5,10),results.raw.regions[k].all.n,arrow(v.array.url,'NPY',true),arrow(v.rows.url,'JSON',true)]))}
 <p class="small">P1–P3 are in program 1084. C1, C2 and the <a href="/data/foreground.json">C3 follow-up</a> are in program 1049. Coordinates are approximate. Use the full archive WCS for precise astrometry. All dates are UTC.</p>
 <div class="buttons">${button(repo+'/tree/main/research','Reproduction guide',true,'github')}${button('/data/sections.json','Data manifest',false,'code')}${button('/data/results.json','Result tables',false,'save')}</div>`+end([arrow('/archive/Roman-discovery-lab.html','Original pilot'),arrow('/for-agents','Agent interfaces')])
}
export function experiments(){
 return head('Our experiments','Look twice','Can a search find a faint curve next to a bright streak? We tested two ideas on real Roman pixels, measured their failures and asked independent models to look again.',button('#sky','Inspect the images',true,'eye')+button('/review/','Try a practice review')+button('#dependence','Shared AI errors')+button('#response','Signal loss')+button('/positions','Two real positions'))+
 `<div class="wrap" id="positions"><a href="/positions" class="nf-home"><span class="nf-label">R18 · New</span><span>Compare Claude and Gemini on two real positions across four dates</span><span>See the evidence →</span></a><p class="small">Want to examine the images before seeing the results? <a class="link" href="/review/revisit">Open the unlabeled sheet first</a>. The results are public, so note any earlier exposure.</p></div>
 <div class="labnav"><nav aria-label="Experiment chapters" class="wrap">${labNavigation.map(([id,n])=>`<a href="#${id}">${n}</a>`).join('')}</nav></div>
 <div class="reading">${sky()}${primary()}${copyTest()}${subtraction()}${models()}${companion({start,table,end,results})}${ranking({start,table,end,results})}${physical({start,table,end,results})}${extension({start,table,end})}${audit({start,table,end,readJson})}${moreChecks({start,table,end,readJson})}${probe({start,table,end,readJson})}${reproduce()}</div>`
}
