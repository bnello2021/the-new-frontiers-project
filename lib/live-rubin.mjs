import {createHash} from 'node:crypto'
import {site,version} from '../public/settings.mjs'
import {validate,RequestError} from './library.mjs'
import {rubinObjectList} from './today.mjs'
import {collect,iso,DAY} from './daily-sources.mjs'
import {alertEvent,hasWatch} from './daily-ledger.mjs'
import {baseline,rubinProviders,rubinLimits,targets,mergeDetections,alertCounts} from './rubin.mjs'

const ttl=300000
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,24)
const brokers=Object.keys(rubinProviders)
export function makeLiveRubin({clock=Date.now,lookup=rubinObjectList,read=collect,offline=false}={}){
 // All filters see one upstream request set. Only the display depends on input.
 let pending=null,last=null
 async function query(end){
  const start=end-3*DAY
  let visits=baseline.gridVisits
  const results=await Promise.all(brokers.map(async id=>{
   try{
    if(offline)return null
    const objectList=id==='alerce'?await Promise.resolve().then(lookup).catch(()=>null)||baseline:null
    if(objectList?.gridVisits)visits=objectList.gridVisits
    return await read(id,start,end,{timeout:18600,objectList})
   }catch{return null}
  }))
  const checks=brokers.map((id,i)=>{
   const r=results[i]
   return {id,label:rubinProviders[id],status:!r?'unavailable':r.partial?'sample':'ok',
    rows:r?.rows.length??null,scanned:r?.scanned??null,scope:rubinLimits[id],selection:r?.details??null,
    partialReason:r?.reason||null,queries:r?.urls||[]}
  })
  const staleList=checks.find(c=>c.id==='alerce')?.selection?.targetListAt
  const stale=!!staleList&&end-Date.parse(staleList)>DAY
  const mode=checks.every(c=>c.status==='unavailable')?'unavailable':
   checks.some(c=>c.status!=='ok')||stale?'partial':'live'
  const rows=mergeDetections(results.flatMap(r=>r?.rows||[])).map(row=>alertEvent(row,visits))
  const at=clock()
  return {checkedAt:iso(at),romanInventory:{checked:visits.checked,partial:visits.partial,products:visits.products.length},window:{start:iso(start),endExclusive:iso(end)},mode,checks,rows,
   nextCheckAt:iso(Math.max(at+15000,mode==='live'?end+ttl:Math.min(at+90000,end+ttl))),
   ...(stale?{notice:'The ALeRCE position list is older than one day. Check the most recent saved sources.'}:{})}
 }
 return async (input={},text=false)=>{
  const {view='alerts',limit,offset=0,pin,...selection}=validate('rubin',input,text)
  const {watch,match,section,band,objectId,diaSourceId}=selection
  if(watch&&!hasWatch(watch))throw new RequestError('Unknown watch. Use a named watch or a library record ID.',404)
  if(view!=='alerts'&&(limit||input.offset!==undefined||pin)||view==='sources'&&Object.keys(selection).length)throw new RequestError('Use paging only with alerts. Sources cannot be filtered.')
  if(!last||clock()>=Date.parse(last.nextCheckAt)){
   pending??=query(Math.floor(clock()/ttl)*ttl).then(r=>last=r).finally(()=>{pending=null})
   await pending
  }
  const {rows,checks,...stamp}=last
  const matches=rows.filter(t=>(!watch||t.watches.includes(watch))&&(!section||t.fields.some(f=>f.section===section))&&
   (!band||t.band===band)&&(!objectId||t.objectId===objectId)&&(!diaSourceId||t.diaSourceId===diaSourceId)&&
   (!match||(match==='position'?t.records.length:t.fields.length&&(match!=='grid-only'||!t.records.length))))
  const info={version,view,...stamp,watch:watch||null,selection,
   scope:'Selected Rubin difference detections over 72 hours. One row per diaSourceId. Repeated detections are not independent confirmations. Check flags, source coverage and the sky position.',
   bounds:{positionRadiusArcsec:targets.radiusArcsec,visibleRecords:targets.aboveHorizon,positions:targets.distinctSearches,gridCount:targets.grids.filter(g=>g.visible).length},
   links:{live:site+'/rubin',targets:site+'/data/rubin-targets.json',sources:site+'/api/rubin?view=sources',saved:site+'/api/today?view=changes&watch='+(watch||(match||section?'rubin-roman':'rubin'))}}
  if(view==='sources')return {...info,items:checks}
  const status=checks.map(({id,status,rows,scanned,partialReason,selection})=>({id,status,rows,scanned,partialReason,
   failed:selection?.failed??[],limited:selection?.limited??[],...selection?.targetListAt?{targetListAt:selection.targetListAt,targetSource:selection.targetSource}:{}}))
  const counts=alertCounts(matches),total=matches.length
  if(view==='brief')return {...info,total,counts,checks:status,items:matches}
  const pageKey=hash([stamp.window,stamp.mode,status,Object.entries(selection).sort(),matches])
  if(pin&&pin!==pageKey)throw new RequestError('Rubin snapshot changed. Restart at offset zero without a pin.',409)
  const size=limit||5,nextOffset=offset+size<total?offset+size:null
  const next=nextOffset===null?null:site+'/api/rubin?'+new URLSearchParams({...selection,limit:size,offset:nextOffset,pin:pageKey})
  return {...info,total,counts,checks:status,offset,nextOffset,pageKey,next,items:matches.slice(offset,offset+size)}
 }
}
export const rubinAlerts=makeLiveRubin({offline:process.env.FRONTIERS_OFFLINE==='1'})
