import {repo} from '../public/settings.mjs'
import {arrow,icon} from '../public/ui.mjs'
const link=(name,path)=>arrow(repo+'/blob/main/research/'+path,name,true)
const inspect=(k,title,call)=>`<div id="${k}-inspector" class="inspector"><div class="inspector-head"><span class="mono">${title}</span><button class="button" id="${k}-start">${call} ${icon('eye',17)}</button></div><div id="${k}-viewer" hidden></div></div>`
export function companion({start,table,end,results}){
 const {detector,matchedBase,claude,gemini}=results.companion
 const row=(label,r)=>[label,r.n,r.solo,r.paired,r.loss,r.gain]
 return start('companion','06','Does a bright neighbor hide a faint curve?','Matched test · R07')+`
 <p>All 14 targets missed by both reviewers and the detector were the fainter kind, called B. Ten of those shared the image with a brighter curve, called A. To isolate the effect of A, we removed it and left the background, B and any added streak in place.</p>
 <div class="finding"><strong>Adding A cost the detector 42 faint targets.</strong><span>It found B in 146 of 200 scenes without A and in 104 of the same scenes with A. It had two guesses in either version.</span></div>
 ${table(['Search','Scenes','B alone','B with A','Lost','Gained'],[row('Detector · 1 slot',detector.one),row('Detector · 2 slots',detector.base),row('Detector · 3 slots',detector.three)],1)}
 <p>The cost fell to 20 when we allowed a third guess. The wider spacing rule lost 56 at two guesses. This points to competition for a limited number of places on the review list. It says little about how a human would search.</p>
 <h3>How did the models compare?</h3>
 <p>Both models saw 40 of these comparisons from the earlier review. We mixed in eight unchanged pairs, reversed the addition in a separate round and kept the instructions and scoring fixed. Each model made 96 judgments in eight fresh sessions.</p>
 ${table(['Same 40 scenes','Scenes','B alone','B with A','Lost','Gained'],[row('Detector · 2 slots',matchedBase),row('Claude',claude),row('Gemini',gemini)])}
 <p>Gemini’s totals look identical, yet only one of its four hits repeated. Claude kept 24. On the eight unchanged pairs, Claude changed the cells it marked twice and Gemini three times. One of those changes flipped a Claude hit. Neither model shows a large net drop here. With few cases, different sheet contexts and variable outputs, the cause of an individual change is uncertain.</p>
 ${inspect('paired','Same background · two versions','Compare a pair')}
 <details><summary>Run the matched test independently</summary><p>Use the two rounds in separate contexts. Each sheet has ten comparisons and two controls. Each round contains a mix of scenes with and without A. Save the decisions for both rounds before opening the answer key.</p><div class="underlinks">${arrow('/review/?round=1','Round one')}${arrow('/review/?round=2','Round two')}${arrow('/review/paired/manifest.json','Blind manifest')}</div></details>`+
 end([link('Matched design','paired-plan.md'),arrow('/data/paired.json','Unblinded comparisons'),arrow('/work?task=W17','Check the controls')])
}
export function ranking({start,table,end,results}){
 const {primary,companion,shifted}=results.ranking
 const output=(name,m)=>[name,m.hits,m.B,m.A,m.unmatched]
 const shiftedRow=(label,r)=>[label,r.base,r.raw,r.full]
 return start('ranking','07','Which two should we look at first?','Open model · R08')+`
 <p>We kept the detector’s possible locations and changed their order. A small logistic regression model asks how much support a shape has on each date, how concentrated it is, and how closely the two views agree. The full version also sees measurements after subtracting the line from the first date.</p>
 <div class="finding"><strong>21 more targets with the same 366 guesses.</strong><span>We trained on 360 focus-field pairs and evaluated on 240 COSMOS pairs. The full model improved 25 scenes and hurt four. See every gain and loss below.</span></div>
 ${table(['COSMOS','Hits / 240','B / 160','A / 80','Unmatched'],[output('Baseline',primary.base),output('Rank only',primary.raw),output('Rank + subtraction',primary.full)],2)}
 <p>The simpler model tied the full one on the main count. With the same bright-neighbor test in 80 COSMOS windows, the baseline lost ${companion.base.loss} faint targets, the simpler model lost ${companion.raw.loss} and the full model lost ${companion.full.loss}. No method gained a B target in that subset.</p>
 ${inspect('rank','All 25 gains and 4 losses','Inspect a change')}
 <h3>Try a different shape</h3>
 <p>We tested 480 other COSMOS backgrounds. This time the curve had a knot or a dip and slightly different blurring on each date. A brighter target was present on both dates except in the row labeled “B alone.” Each row measures matches at the faint target’s location.</p>
 ${table(['480 locations per row','Baseline','Rank only','Rank + subtraction'],[
 shiftedRow('Both dates, beside A',shifted.both),shiftedRow('Both dates, B alone',shifted.solo),shiftedRow('First date only',shifted.first),shiftedRow('Second date only',shifted.second),shiftedRow('Neither date',shifted.neither)],0)}
 <p>Beside A, the full model recovered 107 more two-date targets. It also produced three more matches across the two one-date tests. A hit on a one-date signal could mislead a search for persistent objects. Always return to the original observations.</p>
 <details><summary>Could this find real gravitational lenses?</summary><p>We do not know. The model learned to rank simple planted shapes. Earlier baseline performance in COSMOS was already known. We froze the new weights before scoring there, but all tests come from the same two fields. The model only reorders existing proposals. A real lens missing from that list stays missing.</p><p>The next test should include realistic lensing, light from the foreground galaxy and new observations, with the same review budget. These scores are unsuitable as probabilities of lensing.</p>
 <div class="underlinks">${link('Study plan','rank-plan.md')}${link('Model source','rank.py')}${link('Transfer recipe','transfer.py')}${arrow('/data/rank-model.json','Weights')}</div></details>`+
 end([arrow('/data/rank-test.csv','Primary rows'),arrow('/data/rank-transfer.csv','Transfer rows'),arrow('/work?task=W19','Study the losses'),arrow('/work?task=W20','Design a physical test')])
}
