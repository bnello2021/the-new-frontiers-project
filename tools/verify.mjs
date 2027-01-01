/** Offline integrity, provenance and linkage checks. No network, no writes. */
import {readFileSync as read,existsSync,readdirSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {site,repo,raw,topics,groups,release} from '../public/settings.mjs'
import {lookup} from '../lib/library.mjs'
const json=path=>JSON.parse(read(path,'utf8'))
const data=n=>json('public/data/'+n+'.json')
const lines=path=>read(path,'utf8').trim().split('\n').map(row=>JSON.parse(row))
const digest=b=>createHash('sha256').update(b).digest('hex')
const catalog=data('catalog'),tasks=data('tasks'),runs=data('runs'),directory=data('index')
const ids=new Set(catalog.map(r=>r.id)),verified=new Set()
function verify(path,entry){
 const b=read(path)
 assert.equal(entry.bytes??entry.size,b.length,path+' length')
 assert.equal(entry.sha256,digest(b),path+' content')
 verified.add(path)
}
function local(url){
 if(url.startsWith(raw))return url.slice(raw.length)
 const u=new URL(url,site)
 if(u.origin!==site)return null
 return 'public'+decodeURIComponent(u.pathname)
}
function checkURL(url,parent){
 if(!url||url.startsWith('data:')||url.startsWith('#'))return
 const path=local(url)
 if(!path||path.startsWith('public/api/'))return
 if(path==='public/mcp'||path==='public/daily.xml'){
  const route=JSON.parse(read('vercel.json')).rewrites.find(r=>r.source===path.slice(6))
  assert(route&&existsSync(route.destination.slice(1)+'.js'),parent+' needs a deployed route for '+url)
  return
 }
 assert(existsSync(path),parent+' links to missing '+path)
 if(statSync(path).isDirectory())assert(existsSync(path+'/index.html'),path+' index missing')
}
assert.equal(directory.release,release)
verify(local(directory.client.url),directory.client)
assert.equal(directory.records,catalog.length)
assert.equal(directory.distinctSourceLinks,new Set(catalog.map(r=>r.url)).size)
assert.equal(directory.openTasks,tasks.filter(t=>t.status==='open').length)
assert.equal(directory.researchRuns,runs.length)
assert.equal(ids.size,catalog.length)
assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length)
assert.equal(new Set(runs.map(t=>t.id)).size,runs.length)
assert.deepEqual(lines('public/data/records.ndjson'),catalog)
assert.deepEqual(lines('public/data/tasks.ndjson'),tasks)
const changes=lines('public/data/changes.ndjson')
assert.deepEqual(changes.flatMap(t=>t.tasks).sort(),tasks.map(t=>t.id).sort())
assert.deepEqual(changes.flatMap(t=>t.runs).sort(),runs.map(t=>t.id).sort())
assert.equal(changes.at(-1).version,directory.version)
assert.equal(read('public/data/catalog.csv','utf8').trim().split('\n').length,catalog.length+1)
assert.equal(Object.keys(data('related').vectors).length,ids.size)
for(const row of catalog){
 assert(/^RF\d{4}$/.test(row.id))
 assert.equal(new URL(row.url).protocol,'https:')
 assert(Object.hasOwn(groups,row.source))
 assert(row.topics.length&&row.topics.every(id=>topics.some(([key])=>id===key)))
 assert.equal(dataModel(row.id).length,32)
}
function dataModel(id){
 dataModel.cache??=data('related')
 return dataModel.cache.vectors[id]
}
for(const r of data('briefs')){
 for(const ref of r.records)assert(ids.has(ref),r.id+' unknown reference')
 checkURL(r.path,r.id)
}
for(const t of tasks){
 const packet=lookup('task',{id:t.id})
 assert.equal(packet.id,t.id)
 if(packet.portable)verify(local(packet.portable.url),packet.portable)
 assert.equal(packet.release,release)
 assert(packet.history.startsWith(repo+'/issues?')&&packet.submit.startsWith(repo+'/issues/new?'))
 assert(packet.method&&packet.deliver&&packet.stop&&packet.inputs.length)
 assert(packet.records.every(r=>ids.has(r.id)))
 let total=0
 for(const input of packet.inputs){
   checkURL(input.url,t.id)
   if(input.sha256){verify(local(input.url),input);total+=input.bytes}
 }
 assert(total<=packet.mb*1e6,t.id+' exceeds the published budget for named inputs')
 for(const path of [t.markdown,t.packet])checkURL(path,t.id)
}
for(const t of runs){
 assert(t.next.every(k=>tasks.some(w=>w.id===k)))
 for(const path of [t.link,t.data])checkURL(path,t.id)
}
for(const item of Object.values(data('background').evidence))verify(local(item.url),item)
for(const item of Object.values(data('motion').evidence)){
 if(item.sha256)verify(local(item.url),item)
}
for(const r of data('manifest').resources)verify(local(r.url),r)
for(const d of directory.topics){
 const summary=lookup('topic',{topic:d.id})
 verify(local(summary.download.url),summary.download)
 assert.equal(summary.records,d.records)
 assert.deepEqual(lines(local(summary.download.url)),catalog.filter(t=>t.topics.includes(d.id)))
 checkURL(d.markdown,d.id)
}
for(const dir of ['public/review','public/review/paired']){
 for(const t of json(dir+'/manifest.json'))verify(dir+'/'+t.file,t)
}
for(const section of Object.values(data('sections'))){
 for(const f of Object.values(section))if(f.path)verify(f.path,f)
}
const pixels=data('pixels')
assert.equal(Object.keys(pixels.files).length,data('flags').length)
for(const {id}of data('flags')){
 const f=pixels.files[id]
 verify(local(f.path),f)
 for(const ext of ['.png','-mask.png'])checkURL('/cutouts/'+id+ext,id)
}
for(const t of Object.values(data('response-images'))){verify(local(t.path),t)}
for(const r of data('sector-catalog').records){
 verify(local(r.pixels),r.file)
 checkURL(r.image,r.code)
 assert.equal(lookup('case',{id:r.code}).pixels,site+r.pixels)
}
for(const k of Object.keys(data('foreground').R13.levels))checkURL('/examples/scale-'+k+'.png',k)
for(const r of data('ranking-examples'))checkURL(r.image,r.id)
for(const f of readdirSync('public',{recursive:true}).filter(s=>s.endsWith('.html')&&!s.startsWith('archive'))){
 const page=read('public/'+f,'utf8')
 for(const [,url]of page.matchAll(/\s(?:href|src|action)="(.*?)"/g))checkURL(url.replaceAll('&amp;','&'),f)
 const keys=[...page.matchAll(/\sid="(.*?)"/g)].map(m=>m[1])
 assert.equal(new Set(keys).size,keys.length,f+' duplicate id')
 assert(!/href="undefined|src="undefined|\[object Object\]/.test(page),f)
}
const checked=data('manifest').examples
assert.equal(checked.length,tasks.filter(w=>w.example).length)
for(const ex of checked){
 const work=lookup('task',{id:ex.task})
 assert.equal(work.stage,'repeat')
 assert.equal(work.example,ex.result.url)
 for(const f of [ex.result,...ex.evidence])verify(local(f.url),f)
 const body=json(local(ex.result.url))
 assert.equal(body.task,ex.task)
 for(const input of work.inputs)assert(body.evidence.includes(input.sha256))
}
const sample=json('public/examples/W03/result.json')
for(const k of data('submission.schema').required)assert(Object.hasOwn(sample,k))
assert(sample.evidence.includes(digest(read('public/data/reviews.json'))))
assert(sample.evidence.includes(digest(read('public/data/results.json'))))
console.log('Verified',verified.size,'distinct file hashes,',catalog.length,'records,',tasks.length,'packets and',runs.length,'experiment links.')
