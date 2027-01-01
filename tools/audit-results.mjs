import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync as read,writeFileSync as write} from 'node:fs'
import {site,release,raw,version} from '../public/settings.mjs'
import {checkResult} from '../public/agents/packet.mjs'

const items={
 W44:['background','inconclusive',
 'Keep both direct positions fixed. In each original difference image fit an eight-pixel disk with a joint sky plane, then with a constant and plane from a disjoint annulus. Repeat with a PSF at the selected alert. Propagate ring and shared-pixel covariance.',
 'RF0584 extra flux changed from +528 ± 225 to +379 ± 212 nJy with the ring plane, a paired shift of −149 ± 125. RF0602 net change rose from +297 ± 161 to +397 ± 157 nJy, a paired shift of +101 ± 104. With the extra PSF the latter estimate is +312 ± 204. All six comparisons succeeded.',
 'One selected visit per field. Conditional errors omit pixel correlations, calibration, PSF error and peak selection. Both external reviewers used the same numbers.',
 'Use W45 to check for a separate r-band visit before looking for a fixed residual at RF0584 or a change along the RF0602 track.'],
 W41:['transfer','inconclusive',
 'Hold out one visit at a time for R and C3. Pick an axial medoid angle and median aligned offset and width on the other three dates. Estimate the held-out background and height outside nine pixels. Test each model on the same two halves outside the hidden five-pixel center. Require lower median absolute error on both halves than a constant before adjusting the aperture.',
 'The transferred shape passed 3 of 4 R visits and 4 of 4 C3 visits. On October 7 at R one side had a negative height. The unchanged estimate was retained. R’s November 6 minus October 29 difference was 1.384743 originally, 0.498742 with separate same-date fits, and 1.362585 with the transferred shape. C3 gave 0.016384, 0.044756 and −0.078163 respectively. Transfer had smaller mean error than the same-date candidate on 0 of 3 comparable R visits and 2 of 4 C3 visits.',
 'The largest allowed width was selected on all eight trials. Each transferred offset at R was at the grid limit. Folds reuse visits. A good prediction on both sides still permits different amounts of light inside. The result cannot establish variability, the cause of the line or the identity of the peak.',
 'W42 adds a simulated stripe only to copies of the November images and checks for changes in October estimates. Seek separate exposures at different detector orientations with masks, registration and a calibrated point spread function.'],
 W37:['streak','inconclusive',
 'Use the W37 plan. Hide the central five-pixel radius. Choose a Gaussian stripe using the outer annulus and accept only when it predicts smaller median errors on both unused inner flanks. Compare unchanged and adjusted radius-three sums, centroids, fixed-template coefficients and local scatter on every date and position.',
 'Thirteen of twenty candidates improved both flanks. At R the November 6 minus October 29 sum changed from 1.384743 to 0.498742 native units, a decrease of 0.886001 or 64%. The centroid shifted by 0.400 pixels on October 29 and 0.283 pixels on November 6. The line passed on only one K visit. It passed on all four C3 comparison visits with angles of 128 to 130 degrees. Across neighboring apertures 364 of 1,376 met the same rule.',
 'These are overlapping windows on selected coadds. The widest tested line was selected in 11 of 13 accepted fits, including all accepted R visits. Stable structure at C3 can be real sky light. There is no independent point spread function, exposure mask or calibrated flux error. The test establishes sensitivity to background choices. A 64% change in the estimate does not assign a physical fraction to the streak.',
 'Use W41 to predict an independent date from the other visits, starting at R and C3. Check detector orientation and single-exposure masks before any variability claim.'],
 W17:['repeats','inconclusive',
 'Compare each unordered cell set, matched B cell, detection and alternative explanation on the eight repeated controls in the two matched review rounds. Use the original grid and eight-pixel radius.',
 'On identical controls Claude changed two sets of marks, one B outcome and zero reasons. One change moved to another cell still within tolerance. Gemini changed three sets, zero B outcomes and two reasons. No Gemini B match moved within tolerance.',
 'The eight pairs appeared in different sheet contexts. They cannot estimate general model reliability or separate context from model sampling.',
 'Test the same lossless image in multiple independently shuffled sheets and single-image presentations under a fixed model revision.'],
 W23:['stability','inconclusive',
 'Match each qualifying method to its own neither proposals using a four-pixel one-to-one assignment. Maximize stable marks, then minimize summed squared distance. Record missing proposals and reuse by method and streak.',
 'Nine skies provided ten comparisons. None retained both positions. Three retained one mark. Median retained one in one of four line cases and one of two clear cases. Guard retained one in its single clear case and zero in both line cases. Raw retained zero in one clear case. The all-direction fit never triggered. Five comparisons had fewer than two available counterfactual marks. No self-comparisons. Two methods reused C3-3684-1252.',
 'Only selected mistakes are included. A missing proposal cannot show that a feature disappeared. These are conditional counts with no population interpretation.',
 'Check saved pixel values around the surviving positions before interpreting them as fixed sky structure.'],
 W25:['spacing','negative',
 'Reconstruct centers from the stored symmetric lens geometry. Enumerate integer marks inside radius four of each center, clipped to 10 through 117. Compare the distance of each pair with 11. Reproduce both original strict scores for all 4,455 rows.',
 'All 891 geometries permit at least one valid pair. At 16.11 pixels, 97.5 percent of in-tolerance integer pairs still qualify. With foreground both methods recover zero of 99. Without added foreground raw recovers 58 and the fit recovers 11. The spacing limit alone cannot make these matches impossible.',
 'A feasible pixel can have no detectable peak. Repeated radii share the same 99 skies. Only scale came from the catalog. Missing light, image blur and actual rankings are still confounded.',
 'Keep spacing fixed. Bound the gains available from choosing between the two observed treatments in W29 before testing a new estimator.'],
 W27:['conditional','positive',
 'CPython 3.12 random.Random MT19937 seed 27122026. Permute whole Gemini responses within the six target-count and streak strata in file order 10,000 times. Count common misses per planted target. Use inverse empirical CDF for the central range.',
 'Out of 120 targets, 88 Claude hits plus 28 Gemini hits minus 26 shared left 30 common misses. The shuffled mean was 25.3904, the analytic expectation 25.4 and the central 95 percent interval 22 to 29. In 77 of 10,000 shuffles both missed at least 30 together.',
 'Retrospective comparison, conditional on exchangeability within broad groups. The background, precise brightness, target position and contact sheet are not controlled. This cannot predict missing real lenses.',
 'Use W30 to omit whole sheets one at a time. Test different image presentations on a fresh sample.']
}

const digest=b=>createHash('sha256').update(b).digest('hex')
const file=p=>{const b=read('public'+p);return {url:site+p,bytes:b.length,sha256:digest(b)}}
export function publishExamples(tasks){
 const schema=JSON.parse(read('public/data/submission.schema.json'))
 const original=JSON.parse(read('research/audit-inputs.json'))
 const examples=[]
 for(const t of tasks.filter(t=>t.example)){
   const p=JSON.parse(read('public/packets/'+t.id+'.json'))
   const dir='/examples/'+p.id
   const paths=[]
   if(t.id==='W03'){
     paths.push(dir+'/exposures.csv',dir+'/missed-targets.csv')
   }else{
     const [key,status,method,result,limits,next]=items[t.id]
     const path='/data/'+key+'.json'
     if(!existsSync('public'+path)||JSON.parse(read('public'+path)).task!==p.id)throw Error('Run research/audits.py before publishing')
     const inputs=p.inputs.map(t=>t.sha256)
     if(JSON.stringify(inputs)!==JSON.stringify(Object.values(original[p.id])))throw Error('Audit input changed. Review before publishing.')
     const report={task:p.id,release,status,method,evidence:[site+path,file(path).sha256,...inputs],result,limits,next,
       sources:[...p.inputs.map(t=>t.url),site+path,...(p.id==='W44'?[JSON.parse(read('public'+path)).plan,site+'/review/background/checks.json',site+'/data/background-reviews.json']:['W37','W41'].includes(p.id)?[JSON.parse(read('public'+path)).plan,'https://github.com/bnello2021/the-new-frontiers-project/blob/main/research/'+(p.id==='W41'?'stripe_transfer':'streak')+'.py']:['https://github.com/bnello2021/the-new-frontiers-project/blob/main/research/audit-plan.md'])]}
     mkdirSync('public'+dir,{recursive:true})
     write('public'+dir+'/result.json',JSON.stringify(report,null,2)+'\n')
     paths.push(path)
   }
   const path=dir+'/result.json'
   const doc=JSON.parse(read('public'+path))
   const problems=checkResult(doc,{schema,release,ids:[p.id]})
   if(problems.length)throw Error(problems.join(' '))
   examples.push({task:p.id,result:file(path),evidence:paths.map(file)})
 }
 return examples
}
// Editorial categories describe the test result, never the status of a sky object.
// A completed report can still have an open task for replication.
function publishOutcomes(tasks,examples){
 const runs=JSON.parse(read('public/data/runs.json'))
 const negative=new Set(['R02','R10','R11','R12','R13'])
 const records=runs.toReversed().map(r=>{
  const result=r.data.startsWith(raw)?r.data.slice(raw.length):'public'+new URL(r.data).pathname
  const bytes=read(result)
  return {id:r.id,title:r.title,kind:'experiment',status:r.status,observatories:r.observatories,
   outcome:negative.has(r.id)?'negative':['R18','R19','R20'].includes(r.id)?'inconclusive':'measurement',
   summary:r.summary,limits:r.limits,next:r.next,link:r.link,
   evidence:{url:r.data.replace(raw,raw.replace('/main/','/v'+version+'/')),bytes:bytes.length,sha256:digest(bytes)},
   ...r.correction?{correction:r.correction}:{},...r.supplement?{supplement:r.supplement}:{}}
 })
 for(const e of examples.toReversed()){
  const task=tasks.find(t=>t.id===e.task)
  const log=JSON.parse(read('public/examples/'+task.id+'/result.json'))
  records.push({id:task.id,title:task.title,kind:'report',status:log.status,outcome:log.status,observatories:task.observatories,
   summary:log.result,limits:log.limits,followUp:log.next,next:[task.id],link:site+'/work?task='+task.id,evidence:e.result})
 }
 const description='Completed experiments and worked task reports, including failed controls. Unblinded.'
 const data={release,version,description,items:records}
 write('public/data/outcomes.json',JSON.stringify(data)+'\n')
 return {name:'outcomes.json',description,...file('/data/outcomes.json')}
}
if(import.meta.main){
 const path='public/data/manifest.json'
 const inventory=JSON.parse(read(path))
 const tasks=JSON.parse(read('public/data/tasks.json'))
 inventory.examples=publishExamples(tasks)
 inventory.resources=inventory.resources.filter(r=>r.name!=='outcomes.json')
 inventory.resources.push(publishOutcomes(tasks,inventory.examples))
 write(path,JSON.stringify(inventory)+'\n')
}
