/** Merge editorial changes after indexing the frozen release. No network. */
import assert from 'node:assert/strict'
import {validObservatories} from '../public/observatories.mjs'
import {groups,labels} from '../public/settings.mjs'

const fields=['id','title','source','ref','subject','topics','by','url','date','ai','note','observatories']
function date(d){
 assert(/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d).toISOString().slice(0,10)===d,'Use an ISO publication date')
}
function url(s){
 const u=new URL(s)
 assert(u.protocol==='https:'&&!u.username&&!u.password,'Use a public primary HTTPS source without credentials')
 return u.href
}
function plain(t){
 assert(typeof t==='string'&&t.trim()&&t.length<=1500&&!/[\u0000-\u001F]/.test(t),'Use short, nonempty plain text without line breaks')
}
export function extend(base,changes){
 const rows=structuredClone(base)
 const urls=new Set(base.map(r=>url(r.url)))
 for(const row of changes.records){
   assert.deepEqual(Object.keys(row).sort(),[...fields].sort(),'Use the same record fields as the initial release')
   assert.equal(row.id,'RF'+String(rows.length+1).padStart(4,'0'),'Append a new ID without reordering older records')
   assert(!urls.has(url(row.url)),'Duplicate primary source. Add a revision to its parent instead.')
   assert(validObservatories(row.observatories),'Choose one or more distinct registered observatories')
   assert(Object.hasOwn(groups,row.source),'Choose a known source type')
   assert(Array.isArray(row.topics)&&row.topics.length&&row.topics.every(k=>Object.hasOwn(labels,k)),'Choose known topics')
   for(const k of ['title','by','ref','note','subject'])plain(row[k])
   if(row.ai!==null)plain(row.ai)
   date(row.date)
   rows.push(structuredClone(row))
   urls.add(url(row.url))
 }
 for(const {id,summary,url:link,date:d} of changes.revisions){
   const row=rows.find(t=>t.id===id)
   assert(row,'Unknown parent record')
   date(d)
   plain(summary)
   const u=url(link)
   assert(u!==url(row.url)&&u!==row.revision?.url,'Identical URL cannot identify a later version')
   if(row.revision){
     assert(d>=row.revision.date,'Add revisions in chronological order')
     row.previousRevisions=[...(row.previousRevisions||[]),row.revision]
   }
   row.revision={url:u,summary,date:d}
 }
 return rows
}
