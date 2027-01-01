/** Build public summaries from the released measurements. No network. */
import {readFileSync as read,writeFileSync as write,copyFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {backgroundReport} from './background-data.mjs'
import {motionReport} from './motion-data.mjs'
import {estimate} from './overlap.mjs'
import {external} from './external.mjs'
import {foreground} from './sector-results.mjs'
import {ranking} from './rank.mjs'
import {companion} from './paired.mjs'
import {parse,locationOf,assess} from '../public/review/score.mjs'
const here='research/results/', dir='public/data/', json=(p)=>JSON.parse(read(p,'utf8'))
const sha=b=>createHash('sha256').update(b).digest('hex')
import {raw} from '../public/settings.mjs'
function save(name,doc){write(dir+name+'.json',JSON.stringify(doc)+'\n')}
save('motion',motionReport())
save('background',backgroundReport())
function csv(name){
  // csv.writer outputs one record per line here. One column may contain commas.
  const [keys,...lines]=read(here+name+'.csv','utf8').trim().split(/\r?\n/)
  const labels=keys.split(',')
  return lines.map(line=>{
    const vals=line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(t=>t.replace(/^"|"$/g,''))
    assert.equal(vals.length,labels.length)
    return Object.fromEntries(labels.map((k,i)=>[k,vals[i]]))
  })
}
const total=(r,key)=>r.reduce((a,b)=>a+Number(typeof key==='function'?key(b):b[key]),0)
const count=(r,f)=>r.filter(f).length
function sums(r,keys){return Object.fromEntries(keys.map(k=>[k,total(r,k)]))}
const table=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]))
function change(r,k,alt){
  return {gain:count(r,a=>+a[alt]>+a[k]),loss:count(r,a=>+a[alt]<+a[k]),
          neither:count(r,a=>+a[alt]===0&&+a[k]===0),both:count(r,a=>+a[alt]>0&&+a[k]>0)}
}
const sources=json('research/sources.json'),tiles=Object.keys(sources).filter(x=>x.endsWith('0')).map(s=>s.slice(0,-1))
const test=tiles.flatMap(t=>json(here+t+'-tests.json')), native=tiles.flatMap(t=>csv(t+'-native'))
const follow=tiles.flatMap(t=>csv(t+'-followup')),profile=tiles.flatMap(t=>csv(t+'-profile')),natural=csv('natural')
const unique=r=>new Set(r.map(t=>t.id)).size
assert.equal(unique([...test,...follow,...profile]),native.length)
assert.deepEqual([unique(test),unique(follow),unique(profile)],[600,1200,730])
const byTile=(r,f)=>table(tiles,t=>f(r.filter(q=>q.tile===t)))
function scanStats(r){
 return {n:r.length,one:count(r,b=>+b.confirmed>=1),multi:count(r,b=>+b.recurring_separated>=2),...sums(r,['checked','confirmed','offset_hits','offset_trials'])}
}
const scan=r=>({all:scanStats(r),flagged:scanStats(r.filter(t=>+t.flag)),skipped:0})
const excluded=table(tiles,t=>Object.values(json(here+t+'-excluded.json')).reduce((a,b)=>a+b,0))
const scanAll=scan(native),regions=byTile(native,scan)
for (const t of tiles){regions[t].skipped=excluded[t];scanAll.skipped+=excluded[t]}
const arms=Object.keys(test[0].methods)
function comparison(r){
 return {n:r.length,added:total(r,'kind'),faint:count(r,a=>a.kind>0),strong:count(r,a=>a.kind===2),...table(arms,k=>{
   const subset=r.map(q=>q.methods[k])
   return {...sums(subset,['hits','unmatched','A','B']),controls:total(r.filter(q=>!q.kind),q=>q.methods[k].unmatched),
    more:count(r,x=>x.methods[k].hits>x.methods.baseline.hits),less:count(r,x=>x.methods[k].hits<x.methods.baseline.hits)}
 })}
}
const primary={all:comparison(test),regions:byTile(test,comparison),focus:comparison(test.filter(q=>q.tile[0]==='P')),
 cosmos:comparison(test.filter(q=>q.tile[0]==='C')),withLine:comparison(test.filter(q=>q.track)),withoutLine:comparison(test.filter(q=>!q.track)),
 one:comparison(test.filter(t=>t.kind===1)),two:comparison(test.filter(t=>t.kind===2))}
function stress(rows){
 const fields=Object.hasOwn(rows[0],'profile')?['base','local','borrow','profile','fit']:['base','local','combined','borrow','uncovered','held']
 return table(['near','far'],mode=>{
  const selected=rows.filter(q=>Boolean(+q.near)===(mode==='near'))
  const excludedById=new Set(selected.filter(r=>r.version==='neither'&&(+r.base||+r.profile)).map(r=>r.id))
  return table(['both','second','first','neither'],v=>{
    const r=selected.filter(q=>q.version===v)
    const out={n:r.length,...sums(r,fields)}
    if(!r.length||!fields.includes('profile'))return out
    const sensitivity=r.filter(t=>!excludedById.has(t.id))
    return {...out,...change(r,'base','profile'),withoutPreexisting:{n:sensitivity.length,...sums(sensitivity,['base','profile'])},...sums(r,['base_n','profile_n'])}
  })
 })
}
const groups={raw:{...scanAll,regions},primary,copy:stress(follow),profile:stress(profile),natural:stress(natural)}
const extra={copy:byTile(follow,stress),profile:byTile(profile,stress),natural:byTile(natural,stress),
  gradient:stress(profile.filter(q=>+q.gradient)),flat:stress(profile.filter(q=>!+q.gradient))}
const fileMeta=(path)=>{const bytes=read(path);return {path,bytes:bytes.length,sha256:sha(bytes),url:raw+path}}
const samples=table(tiles,t=>({array:fileMeta('research/samples/'+t+'.npy'),rows:fileMeta('research/samples/'+t+'.json'),
  first:sources[t+'0'],second:sources[t+'1'],native:fileMeta(here+t+'-native.csv'),test:fileMeta(here+t+'-tests.json'),
  stress:fileMeta(here+t+'-followup.csv'),profile:fileMeta(here+t+'-profile.csv')}))
save('sections',samples);save('by-section',extra)
const key=json(here+'panel-key.json')
save('review-key',key)
const ids=['claude-sonnet','gemini-auto','gemini-pdf-pilot']
const parsed=table(ids,k=>{
 const src='research/reviews/'+k+'.txt'
 const r=parse(read(src,'utf8'))
 assert.deepEqual(r.errors,[])
 assert.equal(r.rows.length,k.includes('pilot')?60:180)
 copyFileSync(src,dir+'reviews/'+k+'.txt')
 return r.rows
})
function grade(row,t) {
 const points=row.cells.map(locationOf)
 // The two midpoints in an image are at least 17 pixels apart.
 // Hence their closed 8-pixel acceptance disks cannot share a mark.
 const distances=Object.entries(t.truth).map(([l,[x,y]])=>[l,Math.min(...points.map(([a,b])=>Math.hypot(a-x,b-y)))])
 const hits=distances.filter(e=>e[1]<=8).map(e=>e[0])
 return {cells:row.cells,track:row.track,reason:row.reason,hits,
  within12:distances.filter(e=>e[1]<=12).map(e=>e[0])}
}
const cases=key.map(t=>{
  let e=test.find(q=>q.id===t.id)
  assert(e)
  const model=ids.slice(0,2).map(k=>grade(parsed[k].find(r=>r.case===t.case),t))
  const r={...t,section:e.tile,ra:e.ra,dec:e.dec,claude:model[0],gemini:model[1]}
  if(t.group==='benchmark')r.detector=['A','B'].filter(l=>e.methods.baseline[l])
  return r
})
const modelStats=(k,code)=>{
 const rows=parsed[k],basic=assess(rows,key)
 if(!code)return basic
 const bench=cases.filter(t=>t.group==='benchmark')
 const nothing=bench.filter(t=>!t.kind),sky=cases.filter(t=>t.group==='unmodified')
 const withTrack=bench.filter(t=>t.track),noTrack=bench.filter(t=>!t.track)
 const h=(t,l)=>t[code].hits.includes(l)
 assert.equal(basic.hits,total(bench,t=>t[code].hits.length))
 return {...basic,A:count(bench,t=>h(t,'A')),Bsolo:count(bench,t=>t.kind===1&&h(t,'B')),Bpair:count(bench,t=>t.kind===2&&h(t,'B')),
       labelsOnEmpty:count(nothing,t=>t[code].cells.length),marksOnSky:total(sky,t=>t[code].cells.length),
       markedSky:count(sky,t=>t[code].cells.length),trackYes:count(withTrack,t=>t[code].track==='Y'),
       trackExtra:count(noTrack,t=>t[code].track==='Y'),trackUnknown:count(bench,t=>t[code].track==='U')}
}
const stars=cases.flatMap(t=>Object.keys(t.truth).map(l=>({
 id:t.case,label:l,c:t.claude.hits.includes(l),g:t.gemini.hits.includes(l),d:t.detector.includes(l)})))
const untouched=cases.filter(t=>t.group==='unmodified')
const joint={both:count(stars,t=>t.c&&t.g),onlyClaude:count(stars,t=>t.c&&!t.g),onlyGemini:count(stars,t=>t.g&&!t.c),
 neither:count(stars,t=>!t.c&&!t.g),hybrid:count(stars,t=>t.g||t.c),detector:count(stars,t=>t.d),
 detectorOnly:count(stars,t=>t.d&&!t.c&&!t.g),allMissed:count(stars,t=>!t.d&&!t.c&&!t.g),
 emptyAgreement:count(untouched,t=>!t.claude.cells.length&&!t.gemini.cells.length),
 bothMarkSky:count(untouched,t=>t.claude.cells.length&&t.gemini.cells.length),
 sharedCellOnSky:count(untouched,t=>t.claude.cells.some(q=>t.gemini.cells.includes(q))),
 trackDisagree:count(untouched,t=>t.claude.track!==t.gemini.track)}
groups.models={claude:modelStats(ids[0],'claude'),gemini:modelStats(ids[1],'gemini'),pilot:modelStats(ids[2]),joint}
save('reviews',cases.map(({claude,gemini,...t})=>{delete claude.within12;delete gemini.within12;return {...t,claude,gemini}}))
groups.companion=companion({csv,save,key:json(here+'paired-key.json'),cases})
groups.ranking=ranking({csv,test,save})
Object.assign(groups,external({csv,test,save,json}))
save('results',groups)
save('reviewer-overlap',estimate(cases))
foreground({csv,json,save})
console.log(JSON.stringify(groups.ranking.primary))
console.log(JSON.stringify(groups.companion))
console.log(JSON.stringify(groups.models))
console.log('Gemini-only cases',stars.filter(t=>t.g&&!t.c).map(q=>q.id+q.label))
console.log('Native disagreements',untouched.filter(t=>t.gemini.cells.length||t.claude.cells.length).map(t=>t.case))
