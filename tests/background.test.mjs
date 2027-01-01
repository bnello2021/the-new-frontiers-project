import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {backgroundReport} from '../tools/background-data.mjs'
import {lookup} from '../lib/library.mjs'

const json=f=>JSON.parse(read('public/'+f+'.json','utf8'))
const hash=b=>createHash('sha256').update(b).digest('hex')
const data=json('data/background'),review=json('data/background-reviews'),raw=json('review/background/checks')
const site=read('public/background/index.html','utf8')
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`)
const ratio=p=>p.value/p.error

test('W44 matches the frozen inputs, all six fits and both nested models',()=>{
 assert.deepEqual(data,backgroundReport())
 assert.equal(raw.task,'W44')
 assert.equal(raw.run,'R20')
 assert.deepEqual(Object.keys(raw.inputs).sort(),['checks.json','inputs.json','measurements.npz','motion.py'])
 assert.equal(raw.inputRevision,'b53bc167ce6483e8211e48159872f8bb949dc709')
 assert.deepEqual(raw.cases.map(t=>[t.record,t.disk.used,t.ring.used]),[['RF0584',200,197],['RF0602',199,199]])
 for(const [i,c] of raw.cases.entries()){
  assert.deepEqual(c.exclusions,[])
  const row=data.cases[i]
  assert.equal(c.record,row.id)
  assert.deepEqual(row.fits.map(t=>t.sky),['joint','constant','plane'])
  for(const [j,r] of c.rows.entries()){
   const f=row.fits[j]
   const models=[['net','pair',1],['netWithPeak','extra',1],['peak','extra',2]]
   for(const [key,model,k] of models){
    const base=c.rows[0][model],v=r[model]
    close(v.amps[k],f[key].value,0.000501)
    close(v.error[k],f[key].error,0.000501)
    close(v.shift[k],v.amps[k]-base.amps[k])
    close(v.shiftError[k],f[key].pairedError,0.000501)
    close(v.shift[k],f[key].shift,0.000501)
    if(j===0)assert.equal(v.shiftError[k],0)
    else{
     assert(v.shiftError[k]>0)
     assert(v.shiftError[k]<Math.hypot(v.error[k],base.error[k]))
    }
    for(let p=0;p<v.amps.length;p++){
     close(v.covariance[p][p],v.error[p]**2)
     for(let q=0;q<v.amps.length;q++)close(v.covariance[p][q],v.covariance[q][p])
    }
   }
   const corr=r.extra.covariance[1][2]/(r.extra.error[1]*r.extra.error[2])
   close(corr,f.correlation,0.000501)
   assert(corr<0)
  }
  const orig=row.fits[0][row.focus],alt=row.fits[2][row.focus]
  close(100*alt.shift/orig.value,row.percentChange,0.001)
  close(alt.shift/alt.pairedError,row.pairedRatio,0.001)
  assert(Math.abs(row.pairedRatio)<1.2)
 }
})

test('unmodified separate replies and the correction point back to the exact anonymous numerical request',()=>{
 const prompt=read('public'+review.prompt.path)
 assert.equal(hash(prompt),'02da811982ff306234313e3b08798ff3632b73d6f994160f365ee52c64d207ad')
 assert.equal(prompt.length,review.prompt.bytes)
 assert.doesNotMatch(prompt.toString(),/RF0584|RF0602|https?:|Claude|Gemini|@/)
 assert.deepEqual(review.reviews.map(m=>m.name),['Claude','Gemini'])
 for(const r of review.reviews){
  assert.equal(r.promptSha256,hash(prompt))
  assert.equal(r.responseSha256,hash(r.response))
  assert(r.response.length>250)
  assert(site.includes('First response from '+r.name))
 }
 assert.match(review.reviews[1].model,/revision not displayed/)
 const [a,b]=data.cases
 close(ratio(a.fits[0].peak),2.35,0.01)
 for(const f of b.fits.slice(1)){
  close(ratio(f.net),2.54,0.01)
  assert(ratio(f.netWithPeak)<1.65)
 }
 assert(review.analystNotes.some(k=>k.includes('2.54')&&k.includes('1.53')))
 assert(site.includes('2.54'))
 assert.doesNotMatch(site,/og:image" content="[^"]*</)
})

test('the original motion result, repeat task and fresh independent-visit plan remain linked',()=>{
 const r=lookup('runs',{id:'R20',detail:true})
 assert.deepEqual(r.cases,data.cases)
 assert.deepEqual(r.counts,{fields:2,skyChoices:3})
 assert.deepEqual(r.next,['W45','W44'])
 for(const q of ['How did the background affect RF0584?','What did Claude say in W44?','R20'])assert.equal(lookup('ask',{q}).id,'sky-background')
 for(const q of ['What is W45?','Where are the review packets?'])assert.equal(lookup('ask',{q}).id,'review-queue')
 for(const g of r.cases){
  const t=lookup('record',{id:g.id})
  assert.equal(t.followUp.experiment,'R19')
  assert.equal(t.followUp.background.experiment,'R20')
  assert(t.tasks.includes('W45'))
 }
 assert.equal(json('packets/W44').stage,'repeat')
 assert.equal(json('packets/W45').stage,'fresh')
 assert.equal(json('examples/W44/result').task,'W44')
 assert.equal(json('data/outcomes').items.filter(g=>g.id==='W44').length,1)
 for(const key of ['background','leads','today','experiments','for-agents']){
  const html=read('public/'+key+'/index.html','utf8')
  const tags=html.match(/<meta property="og:image" content="https:\/\/newfrontiersproject.org\/[^"<>]+\.(?:png|jpg)">/g)
  assert.equal(tags?.length,1,key)
  assert(html.includes('href="/leads"'))
 }
})
