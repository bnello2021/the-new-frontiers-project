import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {site,repo,version} from '../public/settings.mjs'

const load=path=>JSON.parse(read(path,'utf8'))
const sha=b=>createHash('sha256').update(b).digest('hex')
const round=value=>Number(value.toFixed(3))
const point=(fit,index)=>({
 value:round(fit.amps[index]),error:round(fit.error[index]),
 shift:round(fit.shift[index]),pairedError:round(fit.shiftError[index])
})
function file(path){
 const b=read('public'+path)
 return {path,url:site+path,bytes:b.length,sha256:sha(b)}
}
export function backgroundReport(){
 const data=load('public/review/background/checks.json')
 const a=load('public/data/background-reviews.json'),prompt=file(a.prompt.path)
 assert.equal(a.prompt.sha256,prompt.sha256)
 assert.equal(a.prompt.bytes,prompt.bytes)
 assert.deepEqual(a.reviews.map(v=>v.name),['Claude','Gemini'])
 for(const r of a.reviews){
  assert.equal(r.promptSha256,prompt.sha256)
  assert.equal(sha(r.response),r.responseSha256)
 }
 for(const [name,ref] of Object.entries(data.inputs)){
  const bytes=read((name==='motion.py'?'research/':'public/review/motion/')+name)
  assert.equal(sha(bytes),ref.sha256)
  assert.equal(bytes.length,ref.bytes)
 }
 const study=load('public/review/motion/inputs.json').cases
 const run=load('content/runs.json').find(t=>t.id==='R20')
 assert.deepEqual(data.cases.map(c=>c.record),Object.values(a.key))
 const cases=data.cases.map((c,i)=>{
  const {record:id,disk,ring,diaSourceId,rows,exclusions}=c
  const t=study[id].alert
  assert.equal(t.diaSourceId,diaSourceId)
  assert.deepEqual(rows.map(r=>r.sky),['joint','constant','plane'])
  assert.equal(exclusions.length+disk.excluded+ring.excluded,0)
  const fits=rows.map(({sky,pair,extra})=>({
   sky,net:point(pair,1),netWithPeak:point(extra,1),peak:point(extra,2),
   correlation:round(extra.covariance[1][2]/extra.error[1]/extra.error[2])
  }))
  const key=i?'net':'peak',joint=fits[0][key],outer=fits[2][key]
  return {id,alias:i?'B':'A',visit:String(t.visit),diaSourceId,observed:t.observed,band:t.band,
    counts:{disk:disk.used,ring:ring.used,excluded:disk.excluded+ring.excluded},fits,
    focus:key,percentChange:round(100*outer.shift/joint.value),pairedRatio:round(outer.shift/outer.pairedError),
    next:i?'Measure brightness on the predicted track in another calibrated r-band visit.':'Fix the sky position before inspecting a new image and fit the moving star and the peak together.'}
 })
 return {run:'R20',task:'W44',status:'inconclusive',title:run.title,summary:run.summary,limits:run.limits,
  url:site+'/background',plan:repo+'/blob/1ef7eddb99c2aa7faeed35e6253ed098057c8709/research/background-plan.md',
  inputRevision:data.inputRevision,units:'nJy. Changes relative to the joint plane have paired errors.',
  methods:repo+'/blob/v'+version+'/research/background.md',
  evidence:{checks:file('/review/background/checks.json'),prompt,reviews:file('/data/background-reviews.json')},
  cases,follow:site+'/api/leads?limit=1',byRecord:Object.fromEntries(cases.map(c=>[c.id,site+'/api/leads?record='+c.id])),next:site+'/packets/W45.json'}
}
