/** Reproduce W03 offline, or pass an origin to use the public interface without cookies or API keys. */
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {site} from '../public/settings.mjs'
import {resolve} from 'node:path'
const remote=process.argv[2]
const folder=process.argv[3]
const bytes=async path=>{
 if(!remote||remote==='offline')return readFileSync('public'+path)
 const url=new URL(path,remote)
 assert.equal(url.origin,new URL(remote).origin)
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(13000)})
 if(!r.ok)throw new Error(path+' returned '+r.status)
 assert(Number(r.headers.get('content-length'))<=250000)
 let data=Buffer.alloc(0)
 for await(const chunk of r.body){
   assert(data.length+chunk.length<=250000)
   data=Buffer.concat([data,chunk])
 }
 return data
}
const get=async path=>JSON.parse(await bytes(path))
if(remote&&remote!=='offline'){
 const queue=await get('/api/next?who=agent&minutes=15&mb=1&limit=10')
 assert(queue.items.some(q=>q.id==='W03'))
}
const task=await get('/packets/W03.json')
assert.equal(task.id,'W03')
assert(task.inputs.reduce((n,f)=>n+f.bytes,0)<=160000)
const sources=[]
async function input(path){
 const ref=task.inputs.find(x=>x.url===site+path)
 const b=await bytes(path)
 assert.equal(b.length,ref.bytes)
 assert.equal(createHash('sha256').update(b).digest('hex'),ref.sha256)
 sources.push(ref.url)
 return JSON.parse(b)
}
const cases=await input('/data/reviews.json')
const stats=await input('/data/results.json')
const rows=cases.filter(q=>q.group==='benchmark').flatMap(t=>Object.keys(t.truth).map(k=>({
 case:t.case,label:k,section:t.section,line:t.track,targets:t.kind,
 missed:![t.claude.hits,t.gemini.hits,t.detector].some(a=>a.includes(k))})))
const missed=rows.filter(t=>t.missed)
assert.equal(rows.length,stats.models.claude.total)
assert.equal(missed.length,stats.models.joint.allMissed)
const groups=['section','label','line','targets']
const table=['group,value,targets,missed']
for(const col of groups){
 for(const v of Array.from(new Set(rows.map(q=>q[col]))).sort()){
  const group=rows.filter(t=>t[col]===v)
  table.push([col,v,group.length,group.filter(t=>t.missed).length].join(','))
 }
}
const count=f=>rows.filter(t=>f(t)&&t.missed).length+'/'+rows.filter(f).length
const csv=['case,label,section,line,targets',...missed.map(t=>[t.case,t.label,t.section,t.line,t.targets].join(','))]
const report={
 task:task.id,release:task.release,status:'inconclusive',
 method:'For each injected midpoint in benchmark cases only, test membership in all three hit lists at the original eight-pixel threshold. No retraining.',
 evidence:['missed-targets.csv','exposures.csv',...task.inputs.map(p=>p.sha256)],
 result:`${missed.length} of ${rows.length} missed by all three. B with A present ${count(t=>t.label==='B'&&t.targets===2)}. B alone ${count(t=>t.targets===1)}. Added line ${count(t=>t.line)}. Clear ${count(t=>!t.line)}.`,
 limits:'Each section contributes just 24 targets. Targets in a single scene share a background. Companion and single-target groups use different draws. Counts cannot show causation.',
 next:'Use the matched R07 comparison to check the companion hypothesis within the same backgrounds.',
 sources
}
if(folder){
 mkdirSync(resolve(folder),{recursive:true})
 for(const [name,body]of [['missed-targets.csv',csv.join('\n')],['exposures.csv',table.join('\n')],['result.json',JSON.stringify(report,null,2)]]){
  writeFileSync(resolve(folder,name),body+'\n')
 }
}
console.log(JSON.stringify(report))
