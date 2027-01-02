/** Read-only queue, provenance and two anonymous handoffs per eligible lead. */
import {site,version} from '../public/settings.mjs'
import {RequestError,validate} from './library.mjs'
import {readLeadEdition,readPrepared} from './today.mjs'
import {downloadInfo} from './daily-ledger.mjs'
import {editionAt,editionKey} from './edition-time.mjs'
import {exampleState,exact,footprints,laterVisit,listGroups,pins,round,seed,sha} from './lead-core.mjs'
import {archiveLinks,productLinks} from './lead-evidence.mjs'
import {followUp} from './lead-followup.mjs'
import {readyStudy,reviewField} from './lead-prep.mjs'

const protocol='newfrontiers.review/1'
const reject=(reason,status=400)=>{throw new RequestError(reason,status)}
const value=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'unknown'
const file=(name,text)=>({filename:name,text,bytes:Buffer.byteLength(text),sha256:sha(text)})
const status=g=>g.item.category==='held'?'held':g.study?.fink.status==='mismatch'?'conflict':
 g.study?.field?g.study.roman.status==='pixels'?'paired-images':'rubin-images':g.study?.later?.field?'rubin-images':'metadata'
const imageKey='Attach the supplied anonymous PNG. All panels span 4.4 arcseconds around the selected alert, north up and east left. Gray-purple means masked or missing data.'
function brief(g,stage){
 const study=g.study
 const extra=study?.later?.field?laterVisit(g):null
 const t=extra||g.item.selected
 const visit=extra?study.later:study
 const picture=stage==='blind'&&visit?.field
 const lines=[
  'Independently review one anonymous astronomical alert. Use only this packet. Do not search the web, consult another answer or try to identify the field.',
  'The alert triggered a position match within two arcseconds of a rounded Roman catalog pin. Chance alignment, motion, subtraction artifacts and true variability can all occur.',
  ...extra?[
   'The first positional match was in the '+g.item.selected.band+' band. The archive had no cutouts for that detection.',
   'Review only the following later visit. It was the first eligible different visit for this catalog object in the same sample, selected by time. All quoted fluxes and any image panels refer only to this later visit. Association can be wrong. Do not infer a change between visits.'
  ]:[],
  'One selected Rubin '+t.band+'-band detection. Rounded separation '+value(t.separation,2)+' arcsec. Signed PSF flux '+value(t.psfFluxNjy)+' +/- '+value(t.psfFluxErrNjy)+' nJy. A positive lobe alone cannot establish brightening.'
 ]
 if(picture){
  lines.push(imageKey,'From left to right, '+picture.panels.join(', ')+'. Rubin science and template use the same display limits. The difference uses orange for positive and blue for negative. A Roman panel, when present, has its own stretch. Display sampling is nearest neighbor.')
 }else if(stage==='blind'){
  lines.push('Metadata only. No image has been supplied. Identify the missing checks and do not claim to see a source.')
 }
 if(stage==='audit'){
  lines.push('This is a numeric audit. No image is supplied. The measurements below are a screening check centered on the selected peak.')
  lines.push(g.item.visits+' distinct unblocked visit(s) for this match in this edition. Two broker reports of a detection count once.')
  if(visit?.photometry){
   lines.push('For each Rubin image the signed aperture is the sum within 4 pixels minus an unweighted mean sky from 9 to 12 pixels times the aperture area. Mask values 0 and 32 only. Require a complete disk and at least 90% of the ring. Errors include shared sky error but assume independent pixels. No aperture correction, motion model or PSF matching between direct images.')
   for(const [name,p] of Object.entries(visit.photometry)){
    const result=p.apertureNjy==null?'withheld for incomplete coverage':value(p.apertureNjy)+' +/- '+value(p.errorNjy)+' nJy'
    lines.push(name+' aperture '+result+'. Disk '+p.diskPixels+' and ring '+p.ringPixels+' retained. Masked '+p.maskedDisk+' and '+p.maskedRing+'.')
   }
  }else lines.push('No verified image measurement is included.')
  if(extra)lines.push('No Roman pixels are supplied for the later position.')
  else if(study?.roman.status==='pixels')lines.push('A Roman F158 image covers '+study.roman.centralCoverage+' of 25 central native pixels. Its earlier image alone cannot establish a motion trajectory.')
  else lines.push('No verified Roman pixel measurement is available in this packet.')
  if(visit?.fink.status==='same-detection')lines.push('An exact broker lookup agreed with the detection. This adds no exposure.')
  if(study?.gaia.within2AtCatalogEpoch!=null)lines.push('Gaia DR3 returned '+study.gaia.within2AtCatalogEpoch+' catalog positions within 2 arcsec of the pin at the catalog epoch. Completeness and later motion are uncertain.')
  if(t.caution||g.item.selected.caution)lines.push('A catalog or image quality caution requires checking for moving objects and detector artifacts.')
 }
 lines.push(stage==='blind'?
  'Describe the evidence and missing evidence separately. Rank plausible explanations. Which observation could rule out your first choice? State whether association, variability or a second source has been established.':
  'Check the arithmetic where possible. Explain selection effects and correlated errors, identify a failure mode, specify a falsifiable next observation and state which claims remain unresolved.')
 lines.push('Respond in plain text. Give no discovery probabilities. Acknowledge missing data instead of inferring it.')
 return file(stage==='blind'?'field.txt':'audit.txt',lines.join('\n\n')+'\n')
}
function handoff(group,stage){
 const state=status(group)
 if(['held','conflict'].includes(state))reject('Check this source in the evidence view before assigning a review.',409)
 const d=brief(group,stage)
 const field=stage==='blind'&&reviewField(group.study)
 // Keep the handoff separate from identifying URLs, record IDs, flags,
 // source labels, initial classifications, prior reports and any answers.
 return {format:protocol,stage,mode:'manual',...d,
  ...group.study?.later?.field?{epoch:'later-visit'}:{},
  ...field?{image:{filename:'field.png',mime:'image/png',bytes:field.bytes,sha256:field.sha256,base64:field.base64}}:{}}
}

export function describeLead(g,stamp){
 const availability=status(g)
 const held=['held','conflict'].includes(availability)
 return {...g.item,availability,...held?{status:'held',packet:null}:{},
  audit:held?null:g.item.packet.replace('view=packet','view=audit'),
  ...g.study?.later?.field?{reviewVisit:laterVisit(g)}:{},
  ...held?{}:{reviewHashes:{blind:brief(g,'blind').sha256,audit:brief(g,'audit').sha256,png:reviewField(g.study)?.sha256||null}},
  assessedAt:g.study?.checkedAt||null,
  romanSearch:g.study?.roman.search?{status:g.study.roman.search.status,method:g.study.roman.search.kind,
   matched:g.study.roman.search.matched??null,selectedFrom:g.study.roman.search.options?.find(t=>t.product===g.study.roman.product)?.origin||null}:null,
  appearance:stamp===g.item.first?'first in the saved sample':'other or incomplete history'}
}
function details(g,stamp){
 const {item,record,pin,study}=g
 const links=item.selected.blocked?null:archiveLinks(item.selected,pin)
 const {field:originalField,later,...checks}=study||{}
 if(later){
  const {field:omitted,...provenance}=later
  checks.later=provenance
 }
 const field=originalField||later?.field
 const entry=describeLead(g,stamp)
 return {...entry,record:{id:record.id,title:record.title,source:record.url,library:site+'/library?record='+item.id,
  ra:pin.ra,dec:pin.dec,moving:!!pin.moving},detectionsInEdition:g.all,
  roman:{coverage:site+'/data/lead-coverage.json',indexedAt:footprints.sources[0].at,candidates:productLinks(g)},
  queries:links,checks:study?checks:null,
  plate:field?{...field,base64:undefined,...entry.reviewVisit?{source:entry.reviewVisit.diaSourceId,visit:entry.reviewVisit.visit}:{}}:null,
  review:entry.packet?{mode:'manual',blindSha256:entry.reviewHashes.blind,auditSha256:entry.reviewHashes.audit,
    instructions:'Give the first prompt and its PNG, when present, to separate fresh sessions. Save both first replies. Use separate new sessions for the numerical audit. Keep source identities and earlier replies out of both rounds.'}:null,
  next:entry.status==='held'?'Resolve the quality or broker conflict first.':
    'Check masks and dates, verify independent visits and set any fitted positions before viewing a new image. Save inconclusive results.'}
}
export function makeLeads({load=readLeadEdition,prepared=readPrepared,clock=Date.now,offline=false}={}){
 return async function review(input={},asText=false){
  const args=validate('leads',input,asText)
  const {date,record,source,view='queue',filter='all',offset=0,limit=10}=args
  if(date){
   const day=date.slice(0,10)
   if(!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)reject('Use a real edition date.')
  }
  if(record&&!pins.has(record))reject('Use the ID of a mapped, visible Roman position.',404)
  if(source&&!exact(source))reject('Use an exact detection ID.')
  if(view!=='queue'&&(!date||!record||!source))reject('Use date, record and source from a queue row for this view.')
  if(view!=='queue'&&['limit','offset','filter','pin'].some(k=>Object.hasOwn(args,k)))reject('Use queue filters only for the list.')
  if(args.pin&&!date)reject('Pin the edition date as well as the page key.')
  let result,notice
  try{result=await load(date)}
  catch(e){
   // A local in-memory close can exist without any historical editions.
   // Only the known, bundled example may fill that specific absence.
   if(e instanceof RequestError){
    if(!offline||date!==seed.editionId||e.status!==404)throw e
   }else notice='The archive could not be read.'
  }
  if(!result){
   if(date&&date!==seed.editionId)reject('That edition is unavailable.',503)
   if(!offline&&date&&notice)reject('Edition storage unavailable.',503)
   result={state:exampleState(),storage:'example'}
   notice=(notice?notice+' ':'')+'Showing the saved January 1 morning example. Live status is unavailable.'
  }
  const {state,storage}=result
  const stamp=editionKey(state),all=listGroups(state)
  if(date&&date!==stamp)reject('Requested edition unavailable.',503)
  const archived=storage==='archive'
  const current=editionAt(clock())
  if(!date&&stamp!==current.editionId&&storage!=='example')notice='The current edition has not been saved yet. These are the last available matches.'
  if(all.some(g=>g.item.category==='new')&&storage!=='example'&&stamp!==seed.editionId){
   let cache
   try{cache=await prepared(stamp)}catch{notice='Image evidence is temporarily unavailable. Showing the saved positions.'}
   for(const g of all)g.study=readyStudy(g,cache,stamp)
  }else for(const g of all)g.study=readyStudy(g,null,stamp)
  const ref=storage==='example'?seed.sources.at(-1):downloadInfo(state)
  const health=state.sources?['fink','alerce'].map(id=>({id,status:state.sources[id]?.health||'unavailable',
   checked:state.sources[id]?.checked||null,partial:state.sources[id]?.partialReason||null})):null
  const base={format:'newfrontiers.leads/1',version,editionId:stamp,storage,scheduledAt:state.scheduledAt,
   readAt:state.at,download:{url:ref.url,bytes:ref.bytes,sha256:ref.sha256},brokers:health,
   nextUpdateAt:!archived&&storage!=='example'?current.nextUpdateAt:null,...notice?{notice}:{},
   scope:'Selected Rubin detections within 2 arcsec of visible Roman catalog pins. First means the first logged object and record pair in this sample. A visit can trigger multiple detections. The field grid alone is insufficient.',
   reviewMode:'manual',selection:'Earliest eligible detection in this edition for each object and pin. No visit is selected by fitted strength. When reviewVisit is present, its later visit supplies the review image and numbers. The original source ID and selected metadata stay fixed.'}
  const matches=all.filter(g=>(!record||g.item.id===record)&&(!source||g.item.source===source))
  if(view!=='queue'){
   const g=matches[0]
   if(!g)reject('No matching representative in this edition. Reload the queue.',404)
   if(view==='evidence')return {...base,item:details(g,stamp)}
   return handoff(g,view==='packet'?'blind':'audit')
  }
  const items=matches.map(g=>describeLead(g,stamp))
  const counts={all:items.length,new:0,repeat:0,held:0,baseline:0,unknown:0}
  for(const item of items)counts[item.status==='held'?'held':item.category]++
  const rows=items.filter(g=>filter==='all'||(g.status==='held'?'held':g.category)===filter)
  const pageKey=sha(JSON.stringify([ref.sha256,version,record||'',source||'',filter,rows])).slice(0,24)
  if(args.pin&&args.pin!==pageKey)reject('The queue changed. Start at the first page again.',409)
  const nextOffset=offset+limit<rows.length?offset+limit:null
  const next=nextOffset==null?null:site+'/api/leads?'+new URLSearchParams({...args,date:stamp,limit,offset:nextOffset,pin:pageKey})
  return {...base,view,filter,followUp:followUp(all),counts,total:rows.length,offset,limit,pageKey,nextOffset,next,
   recent:[...new Set([...(state.leadHistory||[]),...stamp===seed.editionId?[stamp]:[]])].slice(0,30),
   items:rows.slice(offset,offset+limit)}
 }
}
export const reviewLeads=makeLeads({offline:process.env.VERCEL_ENV!=='production'})
