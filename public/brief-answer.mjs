import {site,topics} from './settings.mjs'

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
 const record=normalized.match(/\brf\d{4}\b/g)
 if(record?.length===1)return record[0].toUpperCase()
 const rubin=/\b(rubin|lsst)\b/.test(normalized)
 const exp=normalized.match(/\br(?:0\d|1\d|20)\b/g)
 if(exp?.length===1)return exp[0].toUpperCase()
 if(rubin&&/\b(roman|wfirst)\b/.test(normalized))return 'rubin-roman'
 if(rubin)return 'rubin'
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
 if(counts.alerts!=null&&(!label||['rubin','rubin-roman'].includes(label)||counts.alerts)){
  const missing=brief.checks.filter(c=>['fink','alerce'].includes(c.id)&&c.status!=='ok')
  text.push(howMany(counts.alerts,'Rubin detection')+' in the selected changes, '+counts.alertObjects+' distinct object IDs. '+counts.nearRecords+' near Roman catalog positions and '+counts.inRomanFields+' on image grids. These groups can overlap.')
  if(missing.length)text.push('Rubin checks incomplete. Inspect broker status before interpreting the count.')
  text.push('Check image quality and motion before inferring an association.')
 }else if(label==='rubin'||label==='rubin-roman')text.push('This edition predates the Rubin feed.')
 if(partial)text.push('Coverage may be incomplete. Check source dates before interpreting a missing match.')
 text.push('These leads need review. The brief is scheduled for 8 a.m. and 8 p.m. Eastern.')
 return {...note,answer:text.join(' '),edition:brief.edition,editionId:brief.editionId,nextUpdateAt:brief.nextUpdateAt,health:brief.health,watch:label,checked:brief.readAt,firstAttemptAt:brief.firstAttemptAt||null,firstTrigger:brief.firstTrigger||null,archiveCheckedAt:brief.archiveCheckedAt||null,
   ...brief.checkAgainAt?{checkAgainAt:brief.checkAgainAt,refreshState:brief.refreshState,pendingEditionId:brief.pendingEditionId}:{},
   sources:[{title:'Open this brief',source:brief.links.today},{title:'Daily evidence',source:brief.links.changes},...(counts.alerts||label==='rubin'||label==='rubin-roman')&&brief.links.rubin?[{title:'Live Rubin alerts',source:brief.links.rubin}]:[],{title:'Source checks',source:brief.links.sources}]}
}

export const rubinQuery=watch=>'/api/rubin?limit=1'+(watch?'&watch='+encodeURIComponent(watch):'')
export function withRubin(note,feed){
 const c=feed.counts,watch=feed.watch||'rubin'
 const status=feed.mode==='unavailable'?'The two live checks are unavailable. Use the most recent saved edition.':
  'In the selected 72 hours ending '+feed.window.endExclusive+' the '+watch+' filter returned '+c.alerts+
  ' detections across '+c.alertObjects+' distinct object IDs. '+c.nearRecords+' were within 2″ of a Roman map position and '+
  c.inRomanFields+' were on a Roman image grid. These categories can overlap.'
 const text=[status]
 if(watch==='R18')text.push('K and R never rise above Rubin’s horizon. Use the Hubble and Webb checks for those positions.')
 if(feed.mode==='partial')text.push('Some checks are incomplete. A missing match is inconclusive.')
 if(feed.notice)text.push(feed.notice)
 text.push('Different visits can repeat the same artifact. Check flags, dates and pixels before associating a source.')
 return {...note,answer:text.join(' '),checked:feed.checkedAt,mode:feed.mode,window:feed.window,watch,counts:c,
  sources:[{title:'Live Rubin sample',source:site+'/rubin?watch='+watch},{title:'Broker checks',source:feed.links.sources},
   {title:'Roman positions and image grids',source:feed.links.targets},{title:'Saved changes',source:feed.links.saved}]}
}
