import {arrow} from '../public/ui.mjs'

export function estimate(cases){
 const rows=cases.filter(t=>t.group==='benchmark').flatMap(t=>Object.keys(t.truth).map(label=>({
    claude:t.claude.hits.includes(label),gemini:t.gemini.hits.includes(label),
    detector:t.detector.includes(label),group:label==='A'?'bright':t.kind===1?'solo':'paired'
 })))
 const count=(r,f)=>r.filter(f).length
 function calculate(r,first,second){
    const n=count(r,t=>t[first]),m=count(r,t=>t[second]),shared=count(r,t=>t[first]&&t[second])
    const seen=n+m-shared,implied=shared?n*m/shared:null
    return {first,second,firstHits:n,secondHits:m,shared,seen,known:r.length,
      estimated:implied==null?null:+implied.toFixed(4),
      impliedUnseen:implied==null?null:+(implied-seen).toFixed(4),actualUnseen:r.length-seen}
 }
 const pairs=[['claude','gemini'],['claude','detector'],['gemini','detector']]
 return {study:'R14',source:'/data/reviews.json',subset:'R06 benchmark only, one-to-one hits at eight pixels',
   rule:'First hits times second hits divided by shared hits. Undefined at zero shared. Subtract distinct hits for implied unseen.',
   caution:'Retrospective diagnostic. Varying detectability and correlated errors can bias this estimate. The true count is known from injections.',
   all:pairs.map(([a,b])=>calculate(rows,a,b)),
   byType:Object.fromEntries(['bright','solo','paired'].map(group=>[group,calculate(rows.filter(t=>t.group===group),'claude','gemini')]))}
}

export function audit({start,table,end,readJson}){
 const c=readJson('reviewer-overlap')
 const [strict,wide]=[0,-1].map(i=>readJson('scoring-sensitivity').radii.at(i)),cell=readJson('scoring-sensitivity').rule.cellPixels
 const labels={claude:'Claude',gemini:'Gemini',detector:'Detector'}
 return start('overlap','13','Can two reviewers tell us what both missed?','An idea from wildlife surveys · R14')+`
 <p>Imagine tagging animals and then looking again. If the second search finds many familiar individuals, it is tempting to think few remain unseen. What happens when two AI reviewers keep noticing the same easy objects?</p>
 <div class="finding warn"><strong>Overlap suggested five unseen targets. There were 30.</strong><span>Claude found 88 planted targets and Gemini found 28. Their 26 shared successes left 90 distinct finds. The simplest <a href="https://cschwarz-stat-sfu-ca.github.io/Petersen/PetersenMonograph-2025-11-01.html">two-list estimate</a> gives 88 × 28 ÷ 26 ≈ 94.8 in total. Subtract 90 and it suggests only 4.8 remained. We had planted 120. Counts use the published ${strict.radiusPixels}-pixel rule on ${cell}-pixel cells; at one cell width the two reviewers share ${wide.sharedMisses} misses. The wider radius was chosen after the fact and credits more chance matches.</span></div>
 ${table(['Two searches','Shared','Distinct','Implied unseen','Actually missed'],c.all.map(r=>[labels[r.first]+' + '+labels[r.second],r.shared,r.seen,r.impliedUnseen.toFixed(1),r.actualUnseen]),0)}
 <p>All three rows use the same 120 targets. The two models together missed three of the 40 brighter targets and 27 of the 80 fainter ones. A separate image detector recovered 16 of those 30, leaving 14 missed by all three.</p>
 <p class="small">This is a retrospective check with the correct matches already identified. Separate sessions do not ensure independent errors or equal visibility. <a href="https://pubmed.ncbi.nlm.nih.gov/37975066/">Dependence between samples</a> can distort estimates. Do not extrapolate these numbers to the Roman sky.</p>`+
 end([arrow('#models','Reviewers and images'),arrow('/data/reviewer-overlap.json','Calculation and groups'),arrow('#dependence','Test for shared errors')])
}
