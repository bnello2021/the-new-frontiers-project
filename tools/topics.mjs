import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {site,release,topics,groups} from '../public/settings.mjs'
const briefs=JSON.parse(readFileSync('public/data/briefs.json'))
const adjacent=JSON.parse(readFileSync('public/data/related-methods.json'))
export function byTopic(catalog,tasks,runs){
 mkdirSync('public/topics',{recursive:true})
 return topics.map(([id,name])=>{
   const rows=catalog.filter(r=>r.topics.includes(id))
   const b=briefs.find(q=>q.id===id)
   const counts=Object.fromEntries(Object.entries(groups).map(([source])=>[source,rows.filter(r=>r.source===source).length]))
   const source=b.records.map(key=>catalog.find(r=>r.id===key)).map(({id,title,url,source,observatories})=>({id,title,url,observatories,type:groups[source][0]}))
   const queue=tasks.filter(t=>t.topic===id).map(({id,title,observatories,packet,minutes,mb,who,stage,example,portable})=>({id,title,observatories,packet,minutes,mb,who,stage,example,portable}))
   const prior=runs.filter(r=>queue.some(t=>r.next.includes(t.id))).map(({id,title,status,link,observatories})=>({id,title,status,link,observatories}))
   const base=site+'/topics/'+id
   const raw=rows.map(r=>JSON.stringify(r)).join('\n')+'\n'
   const file={url:base+'.ndjson',bytes:Buffer.byteLength(raw),sha256:createHash('sha256').update(raw).digest('hex')}
   const ideas=adjacent.filter(q=>q.topics.includes(id)).map(q=>({...q,view:site+'/ideas#'+q.id}))
   const observatories=Object.fromEntries([...new Set(rows.flatMap(r=>r.observatories))].map(k=>[k,rows.filter(r=>r.observatories.includes(k)).length]))
   const brief={id,name,release,ideas,observatories,records:rows.length,counts,question:b.question,answer:b.answer,sources:source,work:queue,runs:prior,
     scope:'Entries overlap. Separate plans and reports from measured results. Follow primary sources for updates.',
     list:site+'/api/search?topic='+id,article:site+'/library?topic='+id,download:file}
   const lines=['# '+name+' · The New Frontiers Project',release+' · '+rows.length+' records',brief.scope,'## '+b.question,b.answer,
     ...source.map(s=>'- ['+s.id+' · '+s.title+']('+s.url+')'),...(prior.length?['## Previous experiments',...prior.map(t=>'- ['+t.id+' · '+t.title+' ('+t.status+')]('+t.link+')')]:[]),
     ...(ideas.length?['## Related methods outside the catalog',...ideas.map(t=>'- ['+t.title+']('+t.view+') · '+t.basis+' · [source]('+t.source+')')]:[]),
     '## Open work',...queue.map(t=>'- ['+t.id+' · '+t.title+']('+t.packet+') · '+t.minutes+' min · '+t.mb+' MB'+(t.example?' · [prior result]('+t.example+')':'')),
     '[Full subset]('+file.url+') · [Brief JSON]('+base+'.json) · [Library]('+brief.article+')']
   writeFileSync('public/topics/'+id+'.json',JSON.stringify(brief)+'\n')
   writeFileSync('public/topics/'+id+'.md',lines.join('\n\n')+'\n')
   writeFileSync('public/topics/'+id+'.ndjson',raw)
   return {id,name,records:rows.length,brief:base+'.json',markdown:base+'.md'}
 })
}
