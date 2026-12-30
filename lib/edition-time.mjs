/** UTC instants for Eastern editions. Do calendar arithmetic in local hours, then
 * resolve each boundary separately so a DST change never moves the reading time. */
export const zone='America/New_York'
const HOUR=3600000
const local=new Intl.DateTimeFormat('en-US',{
 timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'
})
const iso=ms=>new Date(ms).toISOString()
function wallHour(ms){
 const values={}
 for(const {type,value} of local.formatToParts(ms))if(type!=='literal')values[type]=Number(value)
 return Date.UTC(values.year,values.month-1,values.day,values.hour)
}
function instant(wall){
 // The two scheduled hours are unambiguous and past any Eastern clock change.
 const result=wall+(wall-wallHour(wall))
 if(wallHour(result)!==wall)throw new RangeError('Invalid Eastern edition boundary')
 return result
}
export const editionKey=state=>state.editionId||state.edition||state.date
export const coverage=state=>state.window||{start:state.day+'T00:00:00Z',endExclusive:state.edition+'T00:00:00Z'}
export function editionAt(now){
 const wall=Math.floor((wallHour(now)-8*HOUR)/(12*HOUR))*12*HOUR+8*HOUR
 const edition=iso(wall).slice(0,10)
 const slot=new Date(wall).getUTCHours()===8?'am':'pm'
 const scheduledAt=iso(instant(wall))
 return {edition,editionId:edition+'-'+slot,slot,timeZone:zone,scheduledAt,nextUpdateAt:iso(instant(wall+12*HOUR)),
  window:{start:iso(instant(wall-12*HOUR)),endExclusive:scheduledAt}}
}
// If collection missed a cutoff, carry the missing interval into the next check. Never
// invent an intervening snapshot. Retries must retain the same start and end.
export function nextEdition(prior,now){
 const target=editionAt(now)
 if(!prior.edition)return target
 if(editionKey(prior)===target.editionId)return {...target,window:prior.window,gap:!!prior.gap}
 const last=Date.parse(coverage(prior).endExclusive)
 const floor=Date.parse(target.scheduledAt)-14*24*HOUR
 if(last<Date.parse(target.scheduledAt))target.window.start=iso(Math.max(last,floor))
 return {...target,gap:last<floor}
}
// Never cache an old feed across a cutoff, even when a source request spans it.
export function cacheSeconds(result,now=Date.now()){
 const until=Date.parse(result.checkAgainAt||result.retryAt||result.nextUpdateAt||editionAt(now).nextUpdateAt)-now
 const cap=result.notice?15:result.health==='partial'?120:600
 return Math.max(0,Math.min(cap,Math.floor(until/1000)-2))
}
