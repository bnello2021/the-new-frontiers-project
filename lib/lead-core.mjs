/** First matches are relative to the saved sample, never a sky-discovery claim. */
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {separation,validPoint} from './rubin-geometry.mjs'
import {followCount,originalStudy} from './lead-followup.mjs'
import {editionKey} from './edition-time.mjs'
import {site} from '../public/settings.mjs'

const read=name=>JSON.parse(readFileSync('public/data/'+name+'.json','utf8'))
export const seed=read('lead-example')
export const footprints=read('lead-coverage')
const records=new Map(read('catalog').map(t=>[t.id,t]))
export const pins=new Map(read('rubin-targets').positions.filter(t=>t.visible).map(t=>[t.id,t]))
export const exact=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n
export const sha=data=>createHash('sha256').update(data).digest('hex')
export const round=(value,n=3)=>Number.isFinite(value)?Number(value.toFixed(n)):null
const correction=new Set(['withdrawn','injected','injected template','broker disagreement'])
const cautions=new Set(['moving object','possible moving object','possible artifact','edge','streak','PSF fit flag'])
const cmp=(a,b)=>a.observed.localeCompare(b.observed)||a.diaSourceId.localeCompare(b.diaSourceId)
const startKey=x=>x?.editionId||x?.edition||''
const usable=t=>!t.blocked&&!t.initialImport
const fields=['diaSourceId','objectId','visit','observed','ra','dec','band','psfFluxNjy','psfFluxErrNjy']
const cleanRow=row=>Object.fromEntries(fields.map(k=>[k,row[k]??null]))
function grouped(state){
 const groups=new Map()
 for(const row of state.changes){
  if(row.kind!=='alert'||!row.records?.length||!exact(row.diaSourceId)||!validPoint(row.ra,row.dec)||
    !Number.isFinite(Date.parse(row.observed))||!/^[ugrizy]$/.test(row.band))continue
  for(const ref of row.records){
   const pin=pins.get(ref.id)
   if(!pin||separation(pin,row)>2.000001)continue
   const object=exact(row.objectId)?row.objectId:null
   const key=ref.id+':'+(object||'source-'+row.diaSourceId)
   const group=groups.get(key)||new Map()
   const old=group.get(row.diaSourceId)
   const flags=[...new Set([...(old?.flags||[]),...(row.flags||[])])].sort()
   const brokers=[...new Set([...(old?.brokers||[]),...(row.brokers||[])])].sort()
   const blocked=!object||!exact(row.visit)||flags.some(t=>correction.has(t))
   group.set(row.diaSourceId,{...cleanRow(row),objectId:object,flags,brokers,blocked,
    caution:pin.moving||flags.some(t=>cautions.has(t))||false,initialImport:!!row.initialImport,late:!!row.late,
    separation:round(separation(pin,row),4)})
   groups.set(key,group)
  }
 }
 return groups
}

const seeded=stamp=>Object.fromEntries(Object.entries(seed.origins).filter(([,start])=>start<=stamp))
// This small private index is separate from the public edition bytes. Each
// archive keeps only origins for its own rows. Replaying a retry is idempotent.
export function rememberMatches(state,prior){
 const stamp=editionKey(state)
 const index={...seeded(stamp),...prior.registry?.leadFirst}
 const origins={}
 let active=false
 for(const [key,rows] of grouped(state)){
  const anyGood=[...rows.values()].some(t=>!t.blocked)
  if(anyGood&&!index[key])index[key]=stamp
  if(index[key])origins[key]=index[key]
  if(index[key]===stamp&&[...rows.values()].some(usable)||followCount(key.split(':')[0],[...rows.values()]))active=true
 }
 state.registry.leadFirst=index
 const last=prior.leadHistory||[]
 const before=last.filter(id=>id!==stamp)
 if(!before.includes(seed.editionId)&&stamp>seed.editionId&&
   (startKey(prior)===seed.editionId||prior.history?.some(h=>startKey(h)===seed.editionId)))before.push(seed.editionId)
 state.leadHistory=[...active?[stamp]:[],...before].slice(0,30)
 state.leadOrigins=origins
}

export function listGroups(state){
 const stamp=editionKey(state)
 const starts=state.leadOrigins||state.registry?.leadFirst||seeded(stamp)
 const groups=[]
 for(const [key,rows]of grouped(state)){
  const id=key.split(':')[0],record=records.get(id)
  const all=[...rows.values()].sort(cmp)
  // The selection ignores fitted brightness, S/N, broker classifiers and reviewer preferences.
  const main=all.find(usable)||all.find(t=>!t.blocked)||all[0]
  const first=starts[key]||null
  const category=main.blocked?'held':main.initialImport?'baseline':!first?'unknown':first===stamp?'new':'repeat'
  const visits=new Set(all.filter(t=>!t.blocked).map(t=>t.visit))
  const source=main.diaSourceId
  const context=footprints.positions[id]
  const priority=category==='new'?main.caution?1:0:category==='repeat'?2:3
  const matchedStudies=originalStudy(id,main)?['R19','R20']:[]
  const ref=site+'/api/leads?date='+stamp+'&record='+id+'&source='+source
  const item={key,id,title:record.title,objectId:main.objectId,source,first,category,
   status:category==='held'?'held':matchedStudies.length?'published':'awaiting-review',
   studies:matchedStudies,followUpVisits:followCount(id,all),visits:visits.size,detections:all.length,excluded:all.filter(t=>t.blocked).length,
   selected:main,footprints:context?.footprints||0,
   link:site+'/leads?date='+stamp+'&record='+id+'&source='+source,
   packet:main.blocked?null:ref+'&view=packet',evidence:ref+'&view=evidence'}
  groups.push({item,all,priority,record,pin:pins.get(id),candidates:context?.candidates||[]})
 }
 return groups.sort((a,b)=>a.priority-b.priority||cmp(a.item.selected,b.item.selected)||a.item.key.localeCompare(b.item.key))
}
export function exampleState(){
 return {edition:seed.editionId.slice(0,10),editionId:seed.editionId,at:seed.readAt,health:seed.health,
  scheduledAt:seed.scheduledAt,changes:seed.rows.map(t=>({...t,kind:'alert'})),
  leadHistory:[seed.editionId],leadOrigins:seed.origins}
}
const observationKey=(pin,row)=>sha(JSON.stringify({format:1,pin,source:cleanRow(row)}))
export const identity=g=>observationKey(g.pin,g.item.selected)

// A later cutout never replaces the representative, its ID or its evidence.
// listGroups already sorted the group by time and exact detection ID.
export function laterVisit(g){
 const t=g.item.selected
 if(t.blocked||t.initialImport||g.item.category!=='new')return null
 return g.all?.find(v=>usable(v)&&v.objectId===t.objectId&&v.visit!==t.visit&&
  v.diaSourceId!==t.diaSourceId&&v.observed>t.observed)||null
}
export const laterIdentity=(g,t)=>observationKey(g.pin,t)
