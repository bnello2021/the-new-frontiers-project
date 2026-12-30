import {topics} from './settings.mjs'

/** Whole minutes from a cutoff to a collection. Null when either time is missing or the order is impossible. */
export function minutesLate(scheduledAt,collectedAt){
 const elapsed=Date.parse(collectedAt)-Date.parse(scheduledAt)
 return Number.isFinite(elapsed)&&elapsed>=0?Math.floor(elapsed/60000):null
}
/** The delay of an edition or history row. Uses its lateMinutes, else its two times. A response cached
 * from an earlier version has no lateMinutes. */
export function delayOf(row){
 if(Number.isInteger(row?.lateMinutes)&&row.lateMinutes>=0)return row.lateMinutes
 return minutesLate(row?.scheduledAt,row?.firstAttemptAt||row?.readAt||row?.checkedAt)
}
// Minutes under two hours, hours under two days, then days. One decimal at most, never rounded up.
function span(minutes){
 if(minutes<120)return minutes+' min'
 const [size,unit]=minutes<2880?[60,'hours']:[1440,'days']
 return Math.floor(minutes*10/size)/10+' '+unit
}
/** Collection delay in words. First check for new editions, last save when older timestamps are missing.
 * Give the delay when it is known and the collection time when only that is known. Only the words
 * change unit. The lateMinutes field is always whole minutes. */
export function lateness(row){
 const minutes=delayOf(row),collected=Date.parse(row?.firstAttemptAt||row?.readAt||row?.checkedAt)
 const action=row?.firstAttemptAt?'first checked':row?.firstAttemptAt===null?'saved':'collected'
 if(minutes!==null)return action+(minutes<1?' within a minute of the cutoff':' '+span(minutes)+' after the cutoff')
 return Number.isFinite(collected)?action+' '+new Date(collected).toISOString().slice(0,16).replace('T',' ')+' UTC':'collected at an unrecorded time'
}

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
 const cutoff=brief.slot==='am'?'8 a.m. ET':brief.slot==='pm'?'8 p.m. ET':null
 const text=[cutoff?'The '+brief.edition+' edition closed at '+cutoff+' and was '+lateness(brief)+'. It covers '+brief.window.start+' up to '+brief.window.endExclusive+' and earlier updates.':
  'The '+brief.edition+' UTC edition covers '+day+' and earlier updates.']
 if(brief.firstAttemptAt)text.push('First check '+brief.firstAttemptAt+' ('+(brief.firstTrigger==='scheduled'?'scheduled':'reader')+'). Last saved '+brief.readAt+'.')
 if(brief.notice)text.push(brief.notice)
 if(label){
  text.push('For '+label+', '+howMany(counts.matched,'change')+' matched the available checks.')
 }else{
  if(brief.releases&&brief.checks.find(t=>t.id==='census')?.status==='ok'){
   const {total,roman,jwst,hst}=brief.releases
   text.push(howMany(total,'archive product row')+' at the last successful archive check'+(brief.archiveCheckedAt?' on '+brief.archiveCheckedAt:'')+', provisional (Roman '+roman+', Webb '+jwst+', Hubble '+hst+'). A Roman zero may not mean no new Roman data.')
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
 text.push('These leads need review. The brief is scheduled for 8 a.m. and 8 p.m. Eastern.')
 return {...note,answer:text.join(' '),edition:brief.edition,editionId:brief.editionId,nextUpdateAt:brief.nextUpdateAt,health:brief.health,watch:label,checked:brief.readAt,firstAttemptAt:brief.firstAttemptAt||null,firstTrigger:brief.firstTrigger||null,archiveCheckedAt:brief.archiveCheckedAt||null,
   ...brief.checkAgainAt?{checkAgainAt:brief.checkAgainAt,refreshState:brief.refreshState,pendingEditionId:brief.pendingEditionId}:{},
   sources:[{title:'Open this brief',source:brief.links.today},{title:'Daily evidence',source:brief.links.changes},{title:'Source checks',source:brief.links.sources}]}
}
