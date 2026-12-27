import {copyFileSync,readFileSync} from 'node:fs'
import {arrow} from '../public/ui.mjs'
import {repo} from '../public/settings.mjs'
import assert from 'node:assert/strict'
export function external({csv,test,save,json}){
 const x=json('research/results/external.json')
 const f=x.records[0]
 assert.equal(x.records.length,1)
 const tally=q=>Number(q.full.some(p=>p.inAnnulus))
 const ext={rows:x.n,covered:x.records.length,code:f.code,radiusArcsec:f.einsteinArcsec,
  distanceArcsec:f.base[0].arcsec,inBand:tally(f),displaced:f.controls.length,displacedInBand:f.controls.reduce((s,t)=>s+tally(t),0)}
 save('external',x)
 copyFileSync('research/results/isothermal.csv','public/data/isothermal.csv')
 const trials=csv('isothermal')
 assert.equal(trials.length,2000)
 const count=(r,t)=>r.filter(t).length
 const lens={}
 for(const c of ['both','no_light','first','second','neither']){
   const rows=trials.filter(t=>t.condition===c)
   assert.equal(new Set(rows.map(t=>t.id)).size,400)
   assert(!rows.some(t=>test.some(q=>t.id===q.id)))
   lens[c]={n:rows.length}
   for(const m of ['base','raw','full']){
     lens[c][m]=Object.fromEntries(['outer','inner','pair','strict'].map(k=>[k,count(rows,t=>+t[m+'_'+k])]))
     lens[c][m].gain=count(rows,t=>+t[m+'_pair']>+t.base_pair)
     lens[c][m].loss=count(rows,t=>+t[m+'_pair']<+t.base_pair)
   }
 }
 return {external:ext,lens}
}
export function physical({start,table,end,results}){
 const f=results.external,l=results.lens
 const name=f.code,src='/examples/'+name
 const method=(text,p)=>arrow(repo+'/blob/main/research/'+p,text,true)
 const row=(name,cond)=>[name,cond.base.pair,cond.raw.pair,cond.full.pair]
 return start('external','08','What does Roman see at a JWST position?','Observed sky · R09')+`
 <p>We projected all 440 positions from the <a href="https://arxiv.org/abs/2503.08777">COSMOS-Web Lens Survey</a> into the two COSMOS strips we already had. Exactly one landed inside. Its position had appeared in our earlier reference list, so this was a targeted check.</p>
 <figure class="real-example"><img loading="lazy" src="${src}.png" width="256" height="128" alt="Two unmodified Roman views centered on a faint extended light source"><figcaption>${name} · F158 · October 24 and November 12, 2026. No additions. The two views have separate noise normalization.</figcaption></figure>
 <p>Both rules proposed the same point ${f.distanceArcsec.toFixed(3)} arcseconds from the catalog center. That distance falls between half and one and a half times the reported Einstein radius of ${f.radiusArcsec.toFixed(3)} arcseconds. An Einstein radius gives a characteristic scale for deflected light.</p>
 <p class="context">There was only one proposal to rank. One of eight shifted centers also had a point in the distance band. A point at the right distance could be part of the foreground galaxy. We need an independent prediction of the image position and an alignment check.</p>
 <div class="underlinks">${arrow(src+'.npy','Native array · 131 KB')}${arrow('/data/external.json','Measurements')}${arrow('https://github.com/Jammy2211/COWLS_COSMOS_Web_Lens_Survey/blob/main/catalogue.csv','COWLS table',true)}</div>`+
 end([method('Selection plan','external-plan.md'),method('Projection code','external.py'),arrow('/work?task=W21','Check the position')])+
 start('lens','09','What if both images come from one source?','Ray tracing on observed backgrounds · R10')+`
 <p>The first artificial curves were independent. For this test we bent the light of a single simulated source around a simple spherical mass. Its two images have a known geometry. We added light from a foreground galaxy and blurred the result a little differently for each date.</p>
 <figure class="real-example lens-figure"><img loading="lazy" src="/examples/isothermal.png" width="256" height="256" alt="The same Roman visits before and after adding light from a simulated galaxy and a multiply imaged source"><figcaption>First test scene, C1-0100-0804. The two original visits are above. The test with artificial light is below.</figcaption></figure>
 <p>We used 400 other COSMOS backgrounds that had been used in the line experiment. None entered the ranking model’s training or earlier transfer test. We kept all weights fixed and required a position within eight pixels of <strong>each</strong> expected center.</p>
 ${table(['400 scenes per row','Baseline','Rank only','Rank + subtraction'],[row('Two dates with foreground',l.both),row('Two dates without foreground',l.no_light),row('First only',l.first),row('Second only',l.second),row('Neither',l.neither)],0)}
 <div class="finding warn"><strong>Better recovery, one extra misleading match.</strong><span>The full model gained 52 pairs and lost six. Across the three negative controls, pair matches rose from one to two. That missed our goal of no increase. At four pixels, recovery was 14 versus 40, with no two-center matches in those controls.</span></div>
 <p>Foreground light made a large difference. Removing that light from the simulation increased the full model’s two-center hits from 75 to 236. In real images we cannot switch a galaxy off. A useful next test would estimate its light without looking at the sectors where an arc might lie.</p>
 <details><summary>What does the simulation leave out?</summary><p>The <a href="https://galaxiesbook.org/chapters/III-04.-Gravitational-Lensing_1-The-lensing-equation.html">singular isothermal sphere</a> has a circular deflection law. Real masses, sources and detector effects are more complicated. We used a Gaussian source, a smooth foreground profile and simple blurring, with no photon noise from the additions. The numbers describe this localization test only.</p></details>`+
 end([method('Simulator','isothermal.py'),arrow('/data/isothermal.csv','All 2,000 trials'),arrow('/work?task=W22','Audit the foreground effect')])
}
