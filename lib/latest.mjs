import {text,backlinks,confirmFamilies} from './daily-sources.mjs'
import {readFileSync} from 'node:fs'
import {fallback,indexed} from './library.mjs'
import {release,site,version} from '../public/settings.mjs'
const cutoff=new Date().getUTCFullYear()
const adjacent=new Map(JSON.parse(readFileSync('public/data/related-methods.json','utf8')).map(t=>[t.source,{id:t.id,basis:t.basis,view:site+'/ideas#'+t.id}]))
const endpoints={
 arxiv:'https://export.arxiv.org/api/query?'+new URLSearchParams({search_query:'(abs:"Roman commissioning" OR abs:"Roman Space Telescope" OR ti:"Roman") AND cat:astro-ph.*',sortBy:'submittedDate',sortOrder:'descending',max_results:'25'}),
 datacite:'https://api.datacite.org/dois?'+new URLSearchParams({query:`(titles.title:"Roman" OR descriptions.description:"Roman Space Telescope") AND (titles.title:commissioning OR descriptions.description:commissioning) AND publicationYear:[2026 TO ${Math.max(2026,cutoff)}]`,sort:'-created','page[size]':'16','fields[dois]':'titles,created,relatedIdentifiers,types,version','disable-facets':'true'})
}
const clean=s=>text(s,250)
export function readFeed(source,body){
 const rows=[],confirmed=new Set()
 if(source==='arxiv'){
   if(!body.includes('<feed'))throw new Error('Invalid feed')
   for(const [,e]of body.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/g)){
     const key=e.match(/arxiv\.org\/abs\/(\d{4}\.\d{4,5})/)?.[1]
     if(!key)continue
     const title=clean(e.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]),date=e.match(/<published>(\d{4}-\d\d-\d\d)/)?.[1]
     if(!title||!date||!/\bRoman\b/i.test(title+' '+(e.match(/<summary[^>]*>([\s\S]*?)<\/summary>/)?.[1]||'')))continue
     rows.push({title,date,type:'arXiv',source:'https://arxiv.org/abs/'+key})
   }
 }else{
   for(const r of JSON.parse(body).data){
    for(const key of backlinks(r))confirmed.add(key)
    if(typeof r.id!=='string'||r.id.includes('..')||!/^10\.\d{4,9}\/[A-Za-z0-9./_()-]+$/.test(r.id))continue
    const a=r.attributes
    if(a.relatedIdentifiers?.some(t=>t.relationType==='HasVersion'))continue
    const title=clean(a.titles?.[0]?.title)
    const date=(a.created||'').slice(0,10)
    if(!title||!/^\d{4}-\d\d-\d\d$/.test(date))continue
    const parent=a.relatedIdentifiers?.find(q=>q.relationType==='IsVersionOf'&&typeof q.relatedIdentifier==='string'&&!q.relatedIdentifier.includes('..')&&/^10\.\d{4,9}\/[A-Za-z0-9./_()-]+$/.test(q.relatedIdentifier))?.relatedIdentifier
     rows.push({title,date,type:'DataCite',resourceType:clean(a.types?.resourceTypeGeneral),version:clean(a.version),source:'https://doi.org/'+r.id,...parent?{parent:'https://doi.org/'+parent}:{}})
   }
 }
 return rows.filter(q=>q.date>='2026-12-07').map(q=>{
   const exact=indexed.get(q.source)
   const parentConfirmed=q.parent&&confirmed.has(q.parent.toLowerCase()+'|'+q.source.toLowerCase())
   const family=parentConfirmed&&indexed.get(q.parent)
   const context=adjacent.get(q.source)
   return {...q,...context?{context}:{},indexed:!!exact,record:exact||family||null,relation:exact?'exact':family?'version':'unchecked',...q.parent?{parentConfirmed}:{}}
 })
}
async function retrieve(name,url,timeout=9000){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(timeout),headers:{'user-agent':`TheNewFrontiersProject/${version} (+${site}/about)`}})
 if(!r.ok||Number(r.headers.get('content-length'))>550000)throw new Error('Upstream unavailable')
 const pages=[];let length=0
 for await (const chunk of r.body){
   length+=chunk.length
   if(length>550000)throw new Error('Response too large')
   pages.push(chunk)
 }
 const rows=readFeed(name,Buffer.concat(pages).toString('utf8'))
 if(name==='datacite'){
  const check=rows.filter(t=>t.parent&&!t.parentConfirmed)
  await confirmFamilies(check)
  for(const t of check)if(!t.indexed&&t.parentConfirmed&&indexed.has(t.parent)){
   t.record=indexed.get(t.parent)
   t.relation='version'
  }
 }
 return rows
}
let last,waiting
async function refresh(){
 const feeds=Object.keys(endpoints)
 const results=await Promise.allSettled(feeds.map(async k=>{
   // A DataCite query can take over 30 seconds even for one DOI. Let one
   // request finish inside the function budget instead of repeating it.
   if(k==='datacite')return retrieve(k,endpoints[k],38000)
   try{return await retrieve(k,endpoints[k])}
   catch(err){
     // Retry a timed-out read once. Never retry a refusal or rate limit.
     if(err.name!=='TimeoutError')throw err
     return retrieve(k,endpoints[k],4500)
   }
 }))
 const unavailable=feeds.filter((k,i)=>results[i].status==='rejected')
 const newRows=results.flatMap(r=>r.value||[]).sort((a,b)=>b.date.localeCompare(a.date))
 const reason=!newRows.length?'snapshot':unavailable.length?'partial':'live'
 const now=Date.now()
 last={observatory:'roman',readAt:new Date(now).toISOString(),mode:reason,unavailable,
   scope:reason==='snapshot'?'No current entries retrieved. Showing the '+release+' index.':'Unvetted Roman matches from arXiv and DataCite, including forecasts and revisions. Dates reflect submission or DOI registration. An exact record and a version linked to a known parent DOI are distinguished.',
   items:newRows.length?[...new Map(newRows.map(t=>[t.source,t])).values()]:fallback()}
 return last
}
export async function latest(limit=10){
 if(!last||Date.now()-Date.parse(last.readAt)> (last.mode==='live'?3600000:300000)){
  waiting??=refresh().finally(()=>{waiting=null})
  await waiting
 }
 return {...last,items:last.items.slice(0,limit)}
}
