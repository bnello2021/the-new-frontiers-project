import {createHash} from 'node:crypto'
import {digestSource} from '../lib/today.mjs'
import {cacheSeconds,editionKey} from '../lib/edition-time.mjs'
import {watches} from '../lib/daily-ledger.mjs'
import {lateness} from '../public/brief-answer.mjs'
import {site,projectName,projectSite} from '../public/settings.mjs'

// Atom IDs are opaque. Leave them unchanged so existing readers recognize older entries.
const identifier=url=>projectSite+url.slice(site.length)
const xml=value=>String(value).toWellFormed().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;')
const link=href=>'<link rel="alternate" href="'+xml(href)+'"/>'
const plural=n=>n+' '+(n===1?'change':'changes')

export function atom(source,watch){
 const criteria=watch?'watch='+watch.id:''
 const title=projectName+' · '+(watch?(watch.kind==='experiment'?watch.id+' · ':'')+watch.label:'Daily brief')
 const self=site+'/daily.xml'+(criteria?'?'+criteria:'')
 const home=site+'/today'+(criteria?'?'+criteria:'')
 const entries=source.days.map(day=>{
  const match=day.digest?.[watch?.id||'all']
  if(watch&&!match)return ''
  const page=site+'/today?date='+editionKey(day)+(criteria?'&'+criteria:'')
  const n=watch?match.count:day.items
  const label=day.date+(day.slot==='am'?' · closed 8 a.m. ET':day.slot==='pm'?' · closed 8 p.m. ET':'')
  const sentence=text=>text[0].toUpperCase()+text.slice(1)+'.'
  const window=day.window&&day.slot!=='utc'?day.window.start+' to '+day.window.endExclusive+' (exclusive)':day.windowDay+' UTC'
  const text=['Covers '+window+' and earlier updates.',sentence(lateness(day)),
   day.firstAttemptAt?'First check '+day.firstAttemptAt+' ('+day.firstTrigger+'). Last saved '+day.checkedAt+'.':'',
   watch?'':day.released==null?'Release totals unavailable.':day.released+' archive product rows at the last successful archive check'+(day.archiveCheckedAt?' on '+day.archiveCheckedAt:'')+' (provisional). A Roman zero may not mean no new Roman data.',
   day.health==='ok'?'':'Coverage is incomplete. See source checks.',match?'First match (unreviewed title) “'+match.first+'”':'','Check the evidence before treating a lead as a finding.'].filter(Boolean).join(' ')
  return '<entry><id>'+xml(identifier(page))+'</id><title>'+xml(label+' · '+plural(n)+(watch?' for '+watch.id:''))+'</title><updated>'+xml(day.checkedAt)+'</updated>'+link(page)+'<summary type="text">'+xml(text)+'</summary></entry>'
 }).join('\n')
 return '<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><title>'+xml(title)+'</title><id>'+xml(identifier(self))+'</id><link rel="self" type="application/atom+xml" href="'+xml(self)+'"/>'+link(home)+'<updated>'+xml(source.readAt)+'</updated><author><name>'+xml(projectName)+'</name></author><subtitle>'+xml((source.notice?source.notice+' ':'')+(watch?'Matching editions among the last 31 saved briefs. ':'The last 31 saved briefs. ')+'Public metadata. Checks start at 8 a.m. and 8 p.m. Eastern, even without a visit.')+'</subtitle>\n'+entries+'\n</feed>\n'
}

export default async function digest(req,res){
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS')
 res.setHeader('Access-Control-Allow-Headers','If-None-Match, Accept')
 res.setHeader('Access-Control-Expose-Headers','ETag')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Allow','GET, HEAD, OPTIONS')
 const end=(code,body='')=>{res.statusCode=code;res.end(req.method==='HEAD'?'':body)}
 if(req.method==='OPTIONS')return end(204)
 if(!['GET','HEAD'].includes(req.method))return end(405)
 try{
  const q=new URL(req.url,site).searchParams
  const watch=watches.find(w=>w.id===q.get('watch'))
  if(q.size&&(q.size!==1||!watch))return end(400,'Use a single named watch from /api/today?view=watch.')
  const source=await digestSource()
  const body=atom(source,watch)
  const etag='"'+createHash('sha256').update(body).digest('hex').slice(0,24)+'"'
  const ttl=cacheSeconds(source)
  res.setHeader('Content-Type','application/atom+xml; charset=utf-8')
  res.setHeader('ETag',etag)
  res.setHeader('Cache-Control','public, max-age=0, must-revalidate, s-maxage='+ttl)
  if(req.headers['if-none-match']===etag)return end(304)
  return end(200,body)
 }catch{return end(503,'Daily brief unavailable.')}
}
