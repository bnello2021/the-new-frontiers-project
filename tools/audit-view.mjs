import {arrow} from '../public/ui.mjs'
import {repo} from '../public/settings.mjs'

export function moreChecks({start,table,end,readJson}){
 const tests=readJson('spacing'), c=readJson('conditional'), r=readJson('repeats')
 const exact=readJson('conditional-exact')
 const scoring=readJson('scoring-sensitivity')
 const fewer=scoring.exactTail.ifOneSharedMissFewer
 const levels=tests.levels
 const count=Object.entries(c.histogram)
 const max=Math.max(...Object.values(c.histogram))
 const observed=c.totals.actualUnseen
 const fmt=n=>n.toLocaleString('en-US')
 const bars=count.map(([x,y])=>`<button type="button" aria-label="${x} misses in ${fmt(y)} shuffles" data-n="${x}" data-frequency="${fmt(y)}" class="shuffle-bin${+x>=observed?' tail':''}" style="--height:${(100*y/max).toFixed(3)}%"><span></span><small>${x}</small></button>`).join('')
 const rows=levels.map(r=>[r.scale==='reference'?'Reference':r.separationRange[0].toFixed(2),
     (100*r.fraction).toFixed(1)+'%',r.both.raw,r.both.all,r.no_light.raw,r.no_light.all])
 return start('spacing','14','Could two correct marks fit?','Geometry check · R15')+`
 <p>The detector insists that its two marks be at least 11 pixels apart. It gets credit for a mark within four pixels of the right place. Could that combination make smaller images impossible to find?</p>
 <div class="finding"><strong>Every one of the 891 simulated pairs had room.</strong><span>At 16.11 pixels between the true centers, 97.5% of the integer pairs inside the two circles passed the spacing rule. With a bright simulated galaxy in front, both searches scored zero. Remove just the artificial galaxy and the raw search recovered both centers on 58 of the same 99 skies.</span></div>
 <p>Each recovery column counts successes out of 99. “Gap passes” measures the fraction of possible pairs inside the circles that meet the 11-pixel rule. “Fit” subtracts a model of foreground light. The last two columns remove the simulated foreground galaxy from the input entirely.</p>
 ${table(['Gap in px','Gap passes','Raw','Fit','No galaxy · raw','No galaxy · fit'],rows,4)}
 <p class="small">The reference uses separations from 28.32 to 51.51 pixels. The other rows use catalog radii. These are the same 99 backgrounds at nine sizes. Real peaks have different brightnesses and locations. Counting possible marks cannot predict how often the search will find them.</p>
 <details><summary>How we checked the geometry</summary><p>We reconstructed the centers from the stored radius, offset and direction. Each search circle permits a four-pixel error, so the maximum gap is the true separation plus eight. We then counted every legal integer combination inside the two circles, including the image margins. At the smallest separation of 11.16 pixels, only 59.1% survived. The rule can still remove an otherwise good pair.</p><p>We reproduced all 8,910 strict scores from the rounded table and saved positions. This is a retrospective calculation. Testing a changed detector calls for an independent sample.</p></details>
 <details><summary>Did the misleading pairs stay in place?</summary><p>A second check examined nine selected mistakes from the earlier foreground comparison. Ten method comparisons reuse those nine scenes. When both artificial images were removed, three retained one mark, and none retained two. Five comparisons had fewer than two remaining marks to check. <a href="/data/stability.json">Inspect every distance</a> or <a href="/work?task=W23">repeat the check</a>.</p></details>`+
 end([arrow('#scale','Original scale experiment'),arrow('/data/spacing.json','Geometry and counts'),arrow('/work?task=W29','Bound what a better choice could gain')])+
 start('dependence','15','When two reviewers miss together','Shared errors · R16')+`
 <p>Start with whole scenes from the blind trial. Keep Claude’s answers in place. Shuffle Gemini’s answers among scenes with the same number of targets and the same streak status. When two targets share a scene, keep their answers together. This preserves how often each reviewer found brighter and fainter targets in each group.</p>
 <div class="finding warn"><strong>The reviewers missed 30 planted targets together.</strong><span>In 10,000 shuffles, the mean was 25.4. The middle 95% ran from 22 to 29. Only 77 shuffles reached 30 or more. These numbers hold under one scoring rule and one shuffle. Each answer was a ${scoring.rule.cellPixels}-pixel grid cell scored at ${scoring.rule.publishedRadiusPixels} pixels from its center, and one of the ${scoring.targets} planted targets cannot be hit that way.</span></div>
 <figure class="shuffle"><figcaption>Shared misses across 10,000 shuffles</figcaption><div class="shuffle-key"><span>Fewer than observed</span><span>30 or more</span></div>
 <div class="shuffle-plot" role="group" aria-label="Number missed by both reviewers and frequency">${bars}</div>
 <p id="shuffle-read" class="mono" role="status">30 shared misses · 71 shuffles</p>
 <div class="small">Choose a bar to see how often that count occurred. The horizontal axis counts targets that both reviewers missed. Height shows the number of shuffles.</div></figure>
 <p>Some scenes seem hard for both reviewers even after grouping them this way. They still share the particular galaxy, local noise, target brightness within each class, placement and contact sheet. A reviewer who looks for different features might add more than a third pass over the same view.</p>
 <details><summary>Check the counts and limits</summary>${table(['Shared misses','Shuffles'],count.map(([x,y])=>[x,fmt(y)]),count.findIndex(([x])=>+x===observed))}
 <p>Only benchmark scenes entered this check. The totals are 120 scenes and 120 targets. Each group of 20 scenes has zero, one or two targets and a first-date streak present or absent. A case with zero targets contributes zero misses. The sum of expected shared misses from the group totals is 25.4. The simulated mean is ${c.mean}. A separate <a href="/data/conditional-exact.json">exact count</a> over possible response orders gives ${(100*exact.upperFraction).toFixed(3)}% at or above 30, close to the simulated 0.77%. That figure is specific to the ${scoring.rule.publishedRadiusPixels}-pixel rule and to this shuffle. With one shared miss fewer, ${fewer.sharedMisses} in place of ${observed}, the exact tail would be ${(100*fewer.atLeast).toFixed(1)}%. At eight pixels the exact tail is 3.42% when we also group by sky field and 4.28% when we group by section. At 12.8 pixels, the original grouping gives 18.57% for 19 shared misses. These checks use the same answers and cannot measure completeness on the sky. <a href="/data/scoring-sensitivity.json">See the counts at four match radii</a>. This is a retrospective comparison under a specific shuffle, with no estimate of how many real objects remain unseen.</p></details>
 <details><summary>What changed on the eight repeated controls?</summary>
 ${table(['Reviewer','Cells changed','Hit changed','Moved within tolerance','Reason changed'],['claude','gemini'].map((m,i)=>[i?'Gemini':'Claude',r[m].cellSetChanges,r[m].hitFlips,r[m].movedWithin,r[m].reasonChanges]))}
 <p>Each entry counts cases out of eight. A different grid square can still be close enough to the original target. The pairs were unchanged but the surrounding sheets were different. <a href="/data/repeats.json">See both answers side by side</a>.</p></details>`+
 end([arrow('/data/conditional.json','Counts and histogram'),arrow(repo+'/blob/main/research/audit-plan.md','Methods and limits',true),arrow('/work?task=W28','Divide credit for shared finds'),arrow('/work?task=W30','Omit a sheet')])
}
