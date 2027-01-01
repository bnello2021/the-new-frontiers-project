/** W45 is a screen on the saved edition, independent of first-pair selection.
 * Always compare the visit to the original. Never use brightness as a cut.
 */
import {readFileSync} from 'node:fs'
import {site} from '../public/settings.mjs'
const sources=JSON.parse(readFileSync('public/data/motion.json','utf8')).cases
const originals=new Map(sources.map(c=>[c.id,c]))

export function isLaterVisit(id,t){
 const a=originals.get(id)?.alert
 return !!a&&t.band===a.band&&!!t.visit&&t.visit!==a.visit&&t.diaSourceId!==a.diaSourceId&&
  Date.parse(t.observed)>Date.parse(a.observed)
}
export const originalStudy=(id,t)=>originals.get(id)?.alert.diaSourceId===t.diaSourceId
const eligible=(id,t)=>!t.initialImport&&!t.blocked&&isLaterVisit(id,t)
export const followCount=(id,rows)=>new Set(rows.filter(t=>eligible(id,t)).map(t=>t.visit)).size
function year(time){
 const ms=Date.parse(time),y=new Date(ms).getUTCFullYear()
 return y+(ms-Date.UTC(y,0,1))/(Date.UTC(y+1,0,1)-Date.UTC(y,0,1))
}
// R19 fitted the motion without the test exposure. Carry it forward in
// the tangent plane, using the same fractional calendar year convention.
function position(c,observed){
 const [ra,dec]=c.position.predictionDeg,[east,north]=c.position.motionMasYr
 const years=year(observed)-year(c.alert.observed)
 return [ra+years*east/(3600000*Math.cos(dec*Math.PI/180)),dec+years*north/3600000].map(x=>Number(x.toFixed(9)))
}
export function followUp(groups){
 const fields=sources.map(c=>{
  const {id,alert:a}=c
  const rows=groups.filter(g=>g.item.id===id)
   .flatMap(g=>g.all.filter(t=>eligible(id,t)).map(t=>({t,ref:g.item.evidence})))
   .sort((a,b)=>a.t.observed.localeCompare(b.t.observed)||a.t.diaSourceId.localeCompare(b.t.diaSourceId))
  const first=rows[0],t=first?.t
  return {id,visit:a.visit,source:a.diaSourceId,observed:a.observed,band:a.band,
   fixedPeakDeg:id==='RF0584'?[a.ra,a.dec]:null,originalPredictionDeg:c.position.predictionDeg,
   motionMasYr:c.position.motionMasYr,distinctLaterVisits:new Set(rows.map(r=>r.t.visit)).size,
   first:t?{visit:t.visit,source:t.diaSourceId,observed:t.observed,sameObject:t.objectId===a.diaObjectId,
    predictionDeg:position(c,t.observed),separationFromPinArcsec:t.separation,flags:t.flags,brokers:t.brokers,
    templateOverlap:'unknown',evidence:first.ref}:null}
 })
 return {task:'W45',packet:site+'/packets/W45.json',fields,
  scope:'Only this saved edition. Later r-band visits within 2 arcsec of the pin count once per field, including returning pairs. The first is selected by time, before considering flux. Confirm the track, flags, detector and template nights separately. Non-alerted observations are missing.',
  projection:'R19 pre-alert linear motion in east and north using calendar years. No parallax or absolute calibration. Positions are a plan for measurement, not a fitted detection.'}
}
