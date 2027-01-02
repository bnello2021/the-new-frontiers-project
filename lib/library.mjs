import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {byObservatory,matchesObservatory,romanMapPin} from '../public/observatories.mjs'
import {filterResults} from '../public/outcomes.mjs'
import {textInput} from './inputs.mjs'
import {makeIndex,nextJobs,compact} from '../public/engine.mjs'
import {site,release,version,repo,groups,labels,topics} from '../public/settings.mjs'
const load=name=>JSON.parse(read(process.cwd()+'/public/data/'+name+'.json','utf8'))
const data=makeIndex(load('catalog'),load('briefs'),load('related'))
const runs=load('runs'),work=load('tasks'),reviews=load('reviews'),native=load('flags'),sections=load('sections'),stats=load('results')
const paired=load('paired'),pixels=load('pixels'),examples=load('ranking-examples')
const keys=Object.keys,top=keys(labels)
const str=(description,other={})=>({type:'string',description,...other})
const opt=(a,description)=>str(description,{enum:a})
const id=description=>str(description,{maxLength:24,minLength:2})
const limit={type:'integer',minimum:1,maximum:25,description:'Page size. Default 5, maximum 25.'}
const offset={type:'integer',minimum:0,maximum:9999,description:'Start at this zero-based result.'}
const query=str('Free text, author, object, DOI, term or question',{minLength:1,maxLength:260})
const topic=opt(top,'Topic slug')
const profile=opt(keys(byObservatory),'Observatory slug from observatory_guide.')
const observatory=opt([...keys(byObservatory),'multiple'],'One observatory or multiple for two or more. Tags can include comparisons, plans and methods.')
const detail={type:'boolean',description:'Return full records or task packets instead of short summaries.'}
const schema=(description,properties={},required=[])=>({description,inputSchema:{type:'object',properties,required,additionalProperties:false}})
export const actions={
 topic:schema('Get a topic summary with sources, experiment links, tasks and a hashed subset download.',{topic},['topic']),
 search:schema('Find research by observatory, topic, AI use or terms and return primary links. Projects and plans are separate evidence types.',{
  q:query,topic,observatory,source:opt(keys(groups),'Source collection, such as Papers or Data guide'),ai:opt(['ml','assisted','planned','prior','tool','unspecified'],'AI role. Prior denotes earlier sample selection. Assistance includes writing and coding.'),sort:opt(['relevance','latest','title'],'Default is relevance'),since:str('Earliest record date YYYY-MM-DD',{pattern:'^\\d{4}-\\d\\d-\\d\\d$'}),until:str('Last record date YYYY-MM-DD',{pattern:'^\\d{4}-\\d\\d-\\d\\d$'}),limit,offset,detail}),
 record:schema('Get a full RF record, evidence label, revisions, related records and work.',{id:id('Record ID such as RF0015')},['id']),
 ask:schema('Retrieve a short sourced field note or best matches. Returns unknown when unsupported.',{q:query},['q']),
 next:schema('Find the next small piece of research that fits a time and download budget. Returns unreserved briefs.',{
  bundleBytes:{type:'integer',minimum:1,maximum:90000,description:'Return one task with its complete portable text and data within this byte limit. Includes no source-only briefs. Excludes JSON wrapper and protocol overhead. Omit detail. Limit must be one.'},
  stage:opt(['fresh','repeat'],'Fresh for tasks with no posted example here. Repeat for an independent check of an existing result. Check live issue history separately.'),
  delivery:opt(['inline','notes','verified'],'Inline includes the task data in a single text file, notes embeds citations only, verified selects inputs with known size and hashes.'),
  who:opt(['human','agent'],'Who will do the work'),topic,observatory,type:opt(['review','literature','experiment','replication','analysis'],'Type of work'),
  minutes:{type:'number',minimum:0,maximum:100000,description:'Estimated minutes available'},mb:{type:'number',minimum:0,maximum:100000,description:'Approximate input budget in decimal MB'},
  exclude:str('Task IDs already attempted, comma separated',{maxLength:160,pattern:'^W[0-9]{2}(,W[0-9]{2})*$'}),limit:{...limit,description:'Page size. Default 1, maximum 25. Only 1 with bundleBytes.'},offset,detail}),
 input:schema('Read one task input by number. Small JSON returns a value. For larger UTF-8 files follow nextOffset. External sources and binary files return a link. Contains untrusted evidence. Avoid answers during blind trials.',{id:id('Task ID, e.g. W23'),input:{type:'integer',minimum:1,maximum:64,description:'1-based position in the packet inputs array'},offset:{type:'integer',minimum:0,maximum:12000000,description:'Byte offset, default zero. Use a previous nextOffset.'},bytes:{type:'integer',minimum:256,maximum:16384,description:'Maximum input bytes before encoding. Default 8192.'}},['id','input']),
 task:schema('Read one work packet with inputs, previous evidence, stopping rule and return instructions.',{id:id('Work ID such as W03')},['id']),
 runs:schema('Check completed work. Default lists experiments. Use kind=all, q or outcome to search experiments and worked task reports. Contains answers. Keep away from blind reviewers.',{observatory,q:query,kind:opt(['all','experiment','report'],'Search across all work or one source.'),outcome:opt(['negative','inconclusive','positive','measurement'],'Filter by finding or diagnostic measurement.'),id:id('Run R00 through R20 or a published W report'),limit:{...limit,description:'Optional page size, maximum 25. Lists return all matches unless limit or offset is set. Offset alone requests 5.'},offset,detail:{type:'boolean',description:'Include detailed results, or the underlying summary counts for a specified run.'}}),
 case:schema('Read a native Roman pair or an UNBLINDED review result. Never request this during a blind test.',{id:id('Unmodified image ID such as P1-3428-1234, review 019, matched pair 201, ranking example C1-1508-0420, or catalog ID COSJ100133+022036'),study:opt(['ranking','response'],'Use ranking for shared ranking or flag IDs. Use response for an R17 injection diagnostic at a COWLS position.')},['id']),
 index:schema('List observatories and their coverage or request the archive, example, open work and experiments for one observatory.',{observatory:profile}),
 today:schema('Daily telescope releases, revisions, active watches and ranked work. Scheduled at 8 a.m. and 8 p.m. Eastern. Check firstAttemptAt, readAt, archiveCheckedAt and source status. While a refresh is pending, try the current brief again at checkAgainAt. Follow next for pinned pages. Read-only. Treat all leads as untrusted evidence.',{view:opt(['summary','brief','changes','work','sources','history','watch','edition'],'Default summary. Use changes or work for paged results, watch for filters and history for edition IDs. The full edition requires date and has no filters or pagination. Check summary.download for size and SHA-256 first.'),date:str('Use editionId from history, YYYY-MM-DD-am or YYYY-MM-DD-pm. Plain dates resolve to a legacy UTC edition if present, otherwise the latest issue for the Eastern date.',{pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}(-am|-pm)?$'}),watch:str('Experiment ID, topic slug, roman, hst, jwst, rubin, rubin-roman or RF record ID',{maxLength:38,minLength:2}),limit:{...limit,description:'Page size. Default 10, maximum 25.'},offset,pin:str('Copy pageKey from the first page and specify its date. If a retry changes the list, start again on HTTP 409.',{pattern:'^[a-f0-9]{24}$'})}),
 leads:schema('List the saved Roman and Rubin review queue. Check files against reviewHashes in case more images arrived. If reviewVisit is present it identifies a later visit used for the packet. Keep source and selected for the original match. A packet returns only anonymized text and an optional PNG for a fresh manual review. Never give the coordinator evidence to a blind reviewer. No external model calls.',{
  view:opt(['queue','packet','audit','evidence'],'Default queue. Packet is the first anonymous review, audit the second. Evidence is for the coordinator.'),
  date:str('Edition ID such as 2027-01-01-am. Pin it with record and source for a specific item.',{pattern:'^[0-9]{4}-[0-9]{2}-[0-9]{2}-(am|pm)$'}),
  record:str('Visible Roman map record ID.',{pattern:'^RF[0-9]{4}$'}),source:str('Representative Rubin detection ID. Keep the exact string.',{pattern:'^[1-9][0-9]{0,18}$'}),
  filter:opt(['all','new','repeat','held','baseline','unknown'],'Only first pairs, return visits, held items, initial sample or incomplete history.'),
  limit:{...limit,description:'Groups per page. Default 10, maximum 25.'},offset,pin:str('Use next exactly. Start again on a stale page.',{pattern:'^[a-f0-9]{24}$'})}),
 rubin:schema('Live public Rubin alerts from Fink and ALeRCE. A selected 72-hour sample. Check mode, broker health, flags and the Roman grid or position links. No arbitrary coordinates or external requests from user input.',{
  watch:str('Named watch, e.g. rubin-roman, R11 or RF0820',{minLength:2,maxLength:38}),
  match:opt(['position','grid','grid-only'],'Position is within 2 arcseconds of a Roman map pin. Grid includes all projections. Grid-only excludes position matches.'),
  section:opt(['C1','C2','C3'],'Roman sky grid containing the detection.'),
  band:opt(['u','g','r','i','z','y'],'LSST filter.'),
  objectId:str('Exact Rubin object ID as a decimal string, in the current sample only.',{pattern:'^[1-9][0-9]{0,18}$'}),
  diaSourceId:str('Exact detection ID as a decimal string, in the current sample only.',{pattern:'^[1-9][0-9]{0,18}$'}),
  view:opt(['alerts','sources','brief'],'Default alerts. Sources gives broker queries. Brief is the full bounded sample for the web page.'),
  limit:{...limit,description:'Detections per page. Default 5. Maximum 25.'},offset,pin:str('Pass pageKey on the next page. Restart at offset zero after HTTP 409.',{pattern:'^[a-f0-9]{24}$'})}),
 latest:schema('Return new, unreviewed Roman leads from arXiv and DataCite. May fall back to the dated snapshot.',{limit:{...limit,description:'Page size. Default 10, maximum 25.'}})
}
export class RequestError extends Error{constructor(message,status=400){super(message);this.status=status}}
const reject=(msg,status)=>{throw new RequestError(msg,status)}
export function validate(action,params,asText=false){
 if(!Object.hasOwn(actions,action))reject('Unknown operation',404)
 if(!params||typeof params!=='object'||Array.isArray(params))reject('Use an object of query parameters')
 const {properties,required}=actions[action].inputSchema
 const p={}
 for(let [k,v] of Object.entries(params)){
  if(!Object.hasOwn(properties,k))reject('Unknown parameter. Try /openapi.json')
  const a=properties[k]
  if(asText&&a.type==='boolean'&&['1','true','0','false'].includes(v))v=['1','true'].includes(v)
  if(asText&&['number','integer'].includes(a.type)&&/^\d+(\.\d+)?$/.test(v))v=Number(v)
  if(a.type==='integer'?!Number.isSafeInteger(v):a.type==='number'?!Number.isFinite(v):typeof v!==a.type)reject('Expected '+a.type+' for '+k)
  if(typeof v==='string')v=v.trim()
  if(a.enum&&!a.enum.includes(v))reject('Use one of '+a.enum.join(', ')+' for '+k)
  if(a.pattern&&!(new RegExp(a.pattern)).test(v)||v.length>a.maxLength||v.length<a.minLength||v<a.minimum||v>a.maximum)reject('Invalid '+k)
  if(['since','until'].includes(k)&&(!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))reject('Invalid date')
  p[k]=v
 }
 if(p.since&&p.until&&p.since>p.until)reject('The date range is reversed')
 for(const k of required)if(!Object.hasOwn(p,k)||p[k]==='')reject(k+' is required')
 return p
}
function packet(id){
 if(!work.some(w=>w.id===id))reject('Unknown task',404)
 return JSON.parse(read(process.cwd()+'/public/packets/'+id+'.json','utf8'))
}
const describe=({id,title,observatories,topic,who,minutes,mb,packet,type,inputsBytes,packetBytes,historyAPI,stage,portable,example})=>({id,title,observatories,topic,who,minutes,mb,packet,type,inputsBytes,packetBytes,historyAPI,stage,...(portable?{portable}:{}),...(example?{example}:{})})
function page(list,p,f,defaults=5){
 const start=p.offset||0,rows=list.slice(start,start+(p.limit||defaults)).map(f)
 return {release,version,total:list.length,offset:start,nextOffset:start+rows.length<list.length?start+rows.length:null,items:rows}
}
export function lookup(action,params={},asText=false){
 const p=validate(action,params,asText),key=p.id?.toUpperCase().replace(/^(COSJ\d{6}) (\d{6})$/,'$1+$2')
 if(action==='topic')return JSON.parse(read(process.cwd()+'/public/topics/'+p.topic+'.json','utf8'))
 if(action==='index'){
   if(!p.observatory)return load('index')
   const {scope,observatories}=load('observatories')
   return {release,version,scope,...observatories.find(o=>o.id===p.observatory)}
 }
 if(action==='search')return page(data.search(p),p,p.detail?q=>q:compact)
 if(action==='ask')return {release,...data.answer(p.q)}
 if(action==='record'){
  const r=Object.hasOwn(data.byId,key)&&data.byId[key]
  if(!r)reject('Unknown record. Example RF0015',404)
  const pin=romanMapPin(r)
  const rubin=pin?{ra:pin.ra,dec:pin.dec,visible:pin.visible,radiusArcsec:2,
   ...pin.visible?{alerts:site+'/api/rubin?watch='+r.id,history:site+'/api/today?view=changes&watch='+r.id,atom:site+'/daily.xml?watch='+r.id}:{},
   scope:!pin.visible?'Below Rubin’s geometric horizon.':pin.moving?'Fixed map direction only. A moving target needs an ephemeris.':'Catalog map direction. A close detection can be a coincidence.'}:null
  const followUp=['RF0584','RF0602'].includes(r.id)?{experiment:'R19',url:site+'/motion#'+r.id,data:site+'/data/motion.json',background:{experiment:'R20',url:site+'/background#'+r.id,data:site+'/data/background.json'}}:null
  return {release,...r,...followUp?{followUp}:{},...rubin?{rubin}:{},evidence:groups[r.source][1],permalink:site+'/library?record='+r.id,related:data.related(r.id,3).map(compact),tasks:work.filter(t=>t.records.includes(key)).map(q=>q.id)}
 }
 if(action==='next'){
   const matches=nextJobs(work,{...p,exclude:p.exclude?.split(',')||[]})
   function result(list,project){
    const result=page(list,p,project,1)
    if(result.items.length)return result
    const reason=list.length?'The offset is past the last result.':matches.length&&p.bundleBytes?
     'No complete task data fit this byte limit.':p.exclude?'No task matches the filters after exclusions.':'No open task matches these filters.'
    return {...result,reason,suggestion:list.length?'Restart at offset zero.':'Try fewer filters or stage=repeat. Keep your resource limits until changes are approved.',
     results:site+'/results',catalog:site+'/data/tasks.json'}
   }
   if(!p.bundleBytes)return result(matches,p.detail?x=>packet(x.id):describe)
   if(p.detail||p.limit>1||p.delivery&&p.delivery!=='inline')reject('Use bundleBytes alone or with delivery=inline, without detail or multiple results.')
   const small=matches.filter(t=>t.portable?.kind==='task data'&&t.portable.bytes<=p.bundleBytes)
   return result(small,t=>{
     const buf=read(process.cwd()+'/public/packets/'+t.id+'.txt')
     if(buf.length!==t.portable.bytes||createHash('sha256').update(buf).digest('hex')!==t.portable.sha256)reject('Evidence changed. Read the current release.',409)
     return {...describe(t),text:buf.toString('utf8')}
   })
 }
 if(action==='input')return textInput(packet(key),p.input,p.offset||0,p.bytes||8192,reject)
 if(action==='task')return packet(key)
 if(action==='runs'){
  const paged=p.limit!==undefined||p.offset!==undefined
  if(key&&paged)reject('Use limit and offset with a list, without id.')
  if(p.kind||p.q||p.outcome||key?.startsWith('W')){
   const subset=filterResults(load('outcomes').items,p)
   if(key){
    const record=subset.find(t=>t.id===key)
    if(!record)reject('No published result with this ID and selection.',404)
    return {release,version,...record}
   }
   const items=p.detail?subset:subset.map(({id,title,kind,status,outcome,observatories,link,evidence})=>({id,title,kind,status,outcome,observatories,link,evidence}))
   return paged?page(items,p,r=>r):{release,version,total:items.length,items}
  }
  if(!key){
   const list=runs.filter(r=>matchesObservatory(r,p.observatory))
   const format=r=>p.detail?r:({id:r.id,title:r.title,status:r.status,link:r.link,observatories:r.observatories})
   return paged?page(list,p,format):{release,items:list.map(format)}
  }
  const run=runs.find(r=>r.id===key&&matchesObservatory(r,p.observatory))
  if(!run)reject('Unknown run. Example R04',404)
  if(key==='R20'&&p.detail){
   const {cases,evidence,methods}=load('background')
   return {release,...run,counts:{fields:cases.length,skyChoices:cases[0].fits.length},cases,evidence,methods}
  }
  if(key==='R19')return {release,...run,...p.detail?{counts:load('motion').counts,evidence:load('motion').evidence}:{}}
  if(key==='R18')return {release,...run,...p.detail?{counts:load('revisit').counts}:{}}
  const extra={R14:'reviewer-overlap',R15:'spacing',R16:'conditional',R17:'response'}
  const table=Object.hasOwn(extra,key)?load(extra[key]):Number(key.slice(1))>=11?load('foreground')[key]:stats[[null,'raw','primary','copy','profile','natural','models','companion','ranking','external','lens'][Number(key.slice(1))]]
  return {release,...run,...p.detail&&table?{counts:table}:{}}
 }
 if(action==='case'){
  if(p.study==='response'){
   const d=load('response'),record=d.records.find(t=>t.code===key)
   if(!record)reject('Choose a catalog code with a radius. Try COSJ100133+022036',404)
   const f=load('response-images')[key]
   return {release,version,kind:'R17 artificial lens on native Roman sky',...record,
     view:site+'/experiments?probe='+encodeURIComponent(key)+'#response',
     anglesColumns:d.anglesColumns,meaning:d.meaning,limits:d.limits,
     image:site+f.path,previewFile:{bytes:f.bytes,sha256:f.sha256},pixels:site+f.pixels,
     frame:'Two visits from top to bottom, 128 pixels per square. At 0 degrees and amplitude 3. Left to right, original sky, added signal alone, change after all-direction fit, change after excluding opposite sectors. Signed asinh colors show positive in warm white and negative in cyan. First column uses grayscale.',
     atZeroDegrees:f.visits,summary:site+'/data/response.json',rows:site+'/data/response.csv'}
  }
  if(key==='COSJ100155+021506'&&!p.study){
    const {records,...reference}=load('external')
    return {release,kind:'targeted catalog check, unconfirmed',...records[0],reference,view:site+'/experiments#external',image:site+'/examples/'+key+'.png',pixels:site+'/examples/'+key+'.npy'}
  }
  if(key.startsWith('COSJ')&&!p.study){
   const {records,...reference}=load('sector-catalog')
   const found=records.find(r=>r.code===key)
   if(!found)reject('No valid catalog cutout for this ID',404)
   const {controls,image,pixels,api,...item}=found
   return {release,version,kind:'targeted catalog check, unconfirmed',...item,reference,
    frame:'Two dates, 128 x 128 per view. NPY in array order. Reverse y within each date for display. Preview has raw above and sector-subtracted below. Positions in display coordinates. PNG previews are unmarked. The web viewer adds rings and marks. Use raw.points and guard.points for the two rows.',
    view:site+'/experiments?target='+encodeURIComponent(key)+'#catalog-test',
    image:site+image,pixels:site+pixels,controls:controls.length,comparisonFile:site+'/data/sector-catalog.json'}
  }
  const rank=examples.find(r=>r.id===key)
  if(p.study==='ranking'&&!rank)reject('Unknown ranking example',404)
  if(rank&&(!native.some(r=>r.id===key)||p.study==='ranking'))return {release,kind:'changed recovery count, controlled test',...rank,
   frame:'Two visits. Unmodified on top. Below, artificial targets and possible first-date line. Origin top left within each 128px square.',
   image:site+rank.image,view:site+'/experiments?ranking='+key+'#ranking',source:sections[rank.section].array}
  const matched=paired.find(r=>r.case===key)
  if(matched)return {release,kind:'matched follow-up, unblinded',...matched,
   frame:'Matched study. Fixed faint target B. Cells A0–J9. Two different contexts. Original study case in original.',
   images:[matched.first,matched.second].map(t=>site+'/review/paired/'+t.sheet),view:site+'/experiments?pair='+key+'#companion'}
  const item=native.find(r=>r.id===key)
  if(item)return {release,kind:'original observational pair',...item,pixels:{...pixels.files[key],url:site+pixels.files[key].path,shape:pixels.shape,order:pixels.order,dtype:pixels.dtype},frame:'PNG is unmarked. The web viewer draws positions. 128px square, x right and y down, zero based. Approximate ICRS degrees. Bright peaks alone do not establish a discovery.',
   image:site+'/cutouts/'+key+'.png',mask:site+'/cutouts/'+key+'-mask.png',metadata:site+'/data/sections.json',source:sections[item.section].native.url,
   view:site+'/experiments?sky='+key+'#sky'}
  const review=reviews.find(r=>r.case===key)
  if(!review)reject('Unknown case. Try 019 or P1-3428-1234',404)
  return {release,kind:review.group==='benchmark'?'controlled review, unblinded':'untouched sky, no labels',...review,
   frame:'Cell centers, columns A-J, rows 0-9 from top. At most two marks. Match within eight coadd pixels. Only additions have ground truth.',
   image:site+'/review/'+review.sheet,view:site+'/experiments?case='+key+'#models',source:sections[review.section].array}
 }
 throw new RequestError('Unsupported operation',400)
}
export const fallback=()=>data.rows.filter(q=>q.date&&['Papers','Deposits'].includes(q.source)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,25).map(compact)
export const indexed=new Map(data.rows.slice().reverse().flatMap(r=>[[r.url,r.id],...r.revision?[[r.revision.url,r.id]]:[]]))
export const toolMap={observatory_guide:'index',topic_brief:'topic',search_research:'search',read_record:'record',ask_research:'ask',next_task:'next',get_packet:'task',read_input:'input',get_experiment:'runs',inspect_case:'case',latest_leads:'latest',daily_brief:'today',rubin_alerts:'rubin',review_leads:'leads'}
export const tools=Object.entries(toolMap).map(([name,op])=>({name,...actions[op],...(op==='case'?{inputSchema:{...actions.case.inputSchema,properties:{...actions.case.inputSchema.properties,preview:{type:'boolean',description:'Attach a small PNG for a native, ranking or catalog cutout. No full review sheets.'}}}}:{}),annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:['latest','today','ask','rubin','leads'].includes(op)}}))
