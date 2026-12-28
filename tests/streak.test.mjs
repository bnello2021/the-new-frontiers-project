import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import {readPatch,reconstruct,metrics,median} from '../public/streak-math.mjs'
import {lookup} from '../lib/library.mjs'

const data=id=>JSON.parse(read('public/data/'+id+'.json'))
const evidence=data('streak'),visit=data('revisit')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const near=(a,b,eps=1e-6)=>assert(Math.abs(a-b)<eps,'mismatch '+a+' vs '+b)
const sample=row=>{
 const i=visit.dates.indexOf(row.date),p=visit.records.find(t=>t.label===row.label)
 const info=p.inputs[Math.floor(i/2)]
 const file=read('public'+info.path)
 assert.equal(sha(file),info.sha256)
 const buf=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength)
 return reconstruct(readPatch(buf,p,i%2),row)
}

test('published W37 input hashes, accepted and failed fits, numerical contrast, and W41 holdout packet',()=>{
 const w=lookup('task',{id:'W37'})
 assert.equal(w.stage,'repeat')
 assert.equal(w.inputs.length,11)
 assert.equal(sha(read('research/streak-plan.md')),evidence.planSHA256)
 for(const input of w.inputs)assert.equal(evidence.inputs['public'+new URL(input.url).pathname],input.sha256)
 const run=lookup('runs',{id:'R18'})
 assert.equal(run.followUp.evidence,'https://newfrontiersproject.org/data/streak.json')
 assert(run.next.includes('W41'))
 const next=lookup('task',{id:'W41'})
 assert.equal(next.stage,'repeat')
 assert.equal(lookup('task',{id:'W42'}).stage,'fresh')
 assert.equal(next.inputs.length,12)
 assert(next.inputs.every(t=>t.sha256))
 assert.equal(next.inputs[0].sha256,sha(read('public/data/streak.json')))
 const all=evidence.measurements
 assert.equal(all.length,evidence.trials)
 assert.equal(new Set(all.map(t=>t.label+t.date)).size,20)
 const yes=all.filter(x=>x.line.accepted)
 assert.equal(yes.length,13)
 assert.equal(yes.filter(t=>t.line.width===3).length,11)
 assert.deepEqual(['R','K','C1','C2','C3'].map(label=>yes.filter(t=>t.label===label).length),[3,1,2,3,4])
 assert.deepEqual(['accepted','usable'].map(k=>all.reduce((s,r)=>s+r.grid[k],0)),[364,1376])
 const [a,b]=all.filter(t=>t.label==='R').slice(2)
 for(const k of ['original','corrected'])near(b[k].aperture-a[k].aperture,evidence.contrast[k])
 near(evidence.contrast.corrected-evidence.contrast.original,evidence.contrast.difference)
 assert.equal(Math.round(100*(1-evidence.contrast.corrected/evidence.contrast.original)),64)
})

test('browser and NumPy replays agree on all central measurements including residuals and centroid shifts',()=>{
 for(const row of evidence.measurements){
  const pixels=sample(row)
  const before=metrics(pixels,'before'),after=metrics(pixels,'after')
  for(const [key,t]of [['original',before],['corrected',after]]){
   for(const metric of ['aperture','coefficient','residualRMS'])near(row[key][metric],t[metric])
   for(const j of [0,1])near(row[key].centroid[j],t.centroid[j])
   const local=pixels.filter(p=>p.r2>=49&&p.r2<=121).map(p=>p.raw-(key==='corrected'&&row.line.accepted?p.model:0))
   near(median(local),row[key].sky)
  }
  near(row.shift,Math.hypot(...after.centroid.map((v,i)=>v-before.centroid[i])))
  if(!row.line.accepted)assert.deepEqual(after,before)
 }
})

test('recompute held-out support, training heights and the two-sided gate without Python',()=>{
 for(const row of evidence.measurements){
  const pixels=sample(row)
  const {line:t}=row
  const angle=t.angle*Math.PI/180,co=Math.cos(angle),si=Math.sin(angle)
  for(const [i,p] of pixels.entries()){
   const side=p.x*co+p.y*si < -1e-10
   p.d=Math.abs(p.y*co-p.x*si-t.offset)
   p.code=p.r2<=25?'H':p.r2<=81?p.d<=1.5*t.width?(side?'a':'b'):'v':p.r2>196?'.':p.d<=t.width?(side?'A':'B'):p.d>=2.5*t.width?'s':'t'
   assert.equal(p.code,t.mask[Math.floor(i/29)][i%29])
  }
  const group=code=>pixels.filter(p=>p.code===code)
  const background=median(group('s').map(p=>p.raw))
  near(t.background,background)
  assert.equal(group('H').length,81)
  const nullSky=median(pixels.filter(p=>p.r2>81&&p.r2<=196).map(p=>p.raw))
  near(t.trainingMedian,nullSky)
  const halves=['A','B'].map(code=>median(group(code).map(p=>(p.raw-background)/Math.exp(-.5*(p.d/t.width)**2))))
  near(t.height,Math.min(...halves))
  for(const [i,k]of ['a','b'].entries()){
   assert(group(k).every(p=>p.r2>25&&p.r2<=81))
   assert.equal(group(k).length,t.testPixels[i])
   const none=median(group(k).map(p=>Math.abs(p.raw-nullSky)))
   const stripe=median(group(k).map(p=>Math.abs(p.raw-background-p.model)))
   near(none,t.errors[i].constant)
   near(stripe,t.errors[i].line)
   assert.equal(stripe<none,t.improved[i])
  }
  assert.equal(t.accepted,t.improved.every(Boolean))
 }
})
