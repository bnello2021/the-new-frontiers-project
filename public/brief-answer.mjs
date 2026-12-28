import {topics} from './settings.mjs'

/** Select one supported public filter locally. Free-form user text never reaches archive queries. */
export function dailyFilter(normalized){
 const exp=normalized.match(/\br(?:0\d|1[0-8])\b/g)
 if(exp?.length===1)return exp[0].toUpperCase()
 const missions=[[/\b(?:roman|wfirst)\b/,'roman'],[/\b(?:jwst|webb)\b/,'jwst'],[/\b(?:hst|hubble)\b/,'hst']]
 const keys=[...missions.filter(([re])=>re.test(normalized)).map(([,id])=>id),...topics.filter(([id])=>new RegExp('\\b'+id.replaceAll('-',' ').replace(/s$/,'s?')+'\\b').test(normalized)).map(([id])=>id)]
 return keys.length===1?keys[0]:null
}
export const dailyQuery=watch=>'/api/today'+(watch?'?watch='+encodeURIComponent(watch):'')

export function withBrief(note,brief){
 const label=brief.watch,counts=brief.counts,day=brief.window.start.slice(0,10)
 const partial=brief.health!=='ok'||!!brief.notice
 const howMany=(n,noun)=>n+' '+noun+(n===1?'':'s')
 const time=brief.slot==='am'?'8 a.m. ET':brief.slot==='pm'?'8 p.m. ET':'UTC'
 const text=['The '+brief.edition+' '+time+' edition covers '+(time==='UTC'?day:brief.window.start+' up to '+brief.window.endExclusive)+' and earlier updates.']
 if(brief.notice)text.push(brief.notice)
 if(label){
  text.push('For '+label+', '+howMany(counts.matched,'change')+' matched the available checks.')
 }else{
  if(brief.releases&&brief.checks.find(t=>t.id==='census')?.status==='ok'){
   const {total,roman,jwst,hst}=brief.releases
   text.push(howMany(total,'image product')+' released (Roman '+roman+', Webb '+jwst+', Hubble '+hst+').')
  }
  const available=id=>brief.checks.find(t=>t.id===id)?.status!=='unavailable'
  const parts=[
   available('arxiv')?howMany(counts.papers,'preprint'):'arXiv unavailable',
   available('datacite')?howMany(counts.datasets,'DataCite record'):'DataCite unavailable',
   available('sky')&&available('overlap')?howMany(counts.fields+counts.footprints,'field or footprint change'):'field checks incomplete'
  ]
  text.push(parts.join(' · ')+'.')
 }
 if(partial)text.push('Coverage may be incomplete. Check source dates before interpreting a missing match.')
 text.push('These leads need review. The brief refreshes on the first read after 8 a.m. and 8 p.m. Eastern.')
 return {...note,answer:text.join(' '),edition:brief.edition,editionId:brief.editionId,nextUpdateAt:brief.nextUpdateAt,health:brief.health,watch:label,checked:brief.readAt,
   sources:[{title:'Open this brief',source:brief.links.today},{title:'Daily evidence',source:brief.links.changes},{title:'Source checks',source:brief.links.sources}]}
}
