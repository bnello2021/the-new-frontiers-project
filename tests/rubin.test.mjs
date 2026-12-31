import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {sky,pixel,separation,crossmatch} from '../lib/rubin-geometry.mjs'
import {
 targets,baseline,taiMJD,utcMillis,parseFink,parseAlerce,parseDirect,parseClasses,parseObjects,
 finkQueries,objectQueries,detectionQuery,mergeDetections,collectAlerce,collectFink,sweepAlerce,
 alertCounts,withVisits,gridInventory
} from '../lib/rubin.mjs'
import {makeLiveRubin} from '../lib/live-rubin.mjs'
import {advance,alertEvent,describe,downloadInfo,due,editionFile,initial,summaryRow,watchDefinition,runQueries} from '../lib/daily-ledger.mjs'
import {providers,DAY,iso} from '../lib/daily-sources.mjs'
import {withBrief,dailyFilter} from '../public/brief-answer.mjs'
import {atom} from '../api/digest.js'

const json=name=>JSON.parse(read('public/data/'+name+'.json','utf8'))
const {alerts:[position,field]}=json('rubin-example')
const am=Date.parse('2026-12-31T13:00:00Z'),pm=am+DAY/2
const start=am-3*DAY
const alID=position.objectId
const finkRow=(row=field)=>({
 'r:diaSourceId':row.diaSourceId,'r:diaObjectId':row.objectId,'r:ra':row.ra,'r:dec':row.dec,
 'r:band':row.band,'r:midpointMjdTai':row.mjdTai,'r:visit':Number(row.visit),
 'r:psfFlux':row.psfFluxNjy,'r:psfFluxErr':row.psfFluxErrNjy,'r:reliability':row.reliability,
 'r:isNegative':row.psfFluxNjy<0,'r:isDipole':false,'r:pixelFlags_edge':false,'r:psfFlux_flag':false
})
// Build the exact integer representation returned by the brokers, without a Number round trip.
const packet=values=>JSON.stringify(values).replace(/"(\d{17,19})"/g,'$1')
const atPosition=parseFink(packet([finkRow(position)]))[0]
const inField=parseFink(packet([finkRow()]))[0]
const classResult={sid:1,oid:alID,lastmjd:position.mjdTai,n_det:1,ranking:1,
 class_name:'bogus',classifier_name:position.models[0].name,probability:position.models[0].score}
const classes=packet({has_next:false,items:[classResult]})
const direct=packet([{survey_id:'lsst',oid:alID,diaObjectId:alID,measurement_id:position.diaSourceId,
 ra:position.ra,dec:position.dec,mjd:position.mjdTai,visit:+position.visit,band:3,psfFlux:position.psfFluxNjy,
 psfFluxErr:position.psfFluxErrNjy,reliability:position.reliability,ssObjectId:0}])
const objects='oid,sid,meanra,meandec,firstmjd,lastmjd,n_det\n'+
 [alID,1,position.ra,position.dec,position.mjdTai,position.mjdTai,1].join(',')+'\n'
const header='oid,measurement_id,ra,dec,mjd,band,visit,psfflux,psffluxerr,reliability,isnegative,isdipole,pixelflags_edge,pixelflags_streakcenter,psfflux_flag,pixelflags_injected,pixelflags_injected_template,timewithdrawnmjdtai,ssobjectid'
const joined=header+'\n'+[alID,position.diaSourceId,position.ra,position.dec,position.mjdTai,3,position.visit,
 position.psfFluxNjy,position.psfFluxErrNjy,position.reliability,false,false,false,false,false,false,false,'',0].join(',')+'\n'
const grid=section=>targets.grids.find(g=>g.id===section)
const empty=(when=am,rows=[])=>({rows,scanned:rows.length,partial:false,checked:iso(when),urls:[],from:iso(when-3*DAY)})
const report=(time=am)=>Object.fromEntries(Object.keys(providers).map(k=>[k,empty(time)]))
const alReport=()=>({...empty(am,[{...atPosition,brokers:['alerce'],flags:['possible artifact'],models:position.models}]),
 details:{objectIds:[alID],searched:targets.distinctSearches,limited:[],failed:[]}})
const files=baseline.gridVisits.products.map(t=>({...t,band:'F158',recordmodified:iso(start),pipeline:'1.2.0',
 producturi:'mast:ROMAN/product/'+t.id.replace('-PRODUCT','_coadd.asdf')}))

test('every mapped position is traceable and the 200 unique directions exclude the northern fields',()=>{
 const catalog=json('catalog')
 assert.equal(targets.mapped,241)
 assert.equal(targets.aboveHorizon,205)
 assert.equal(targets.distinctSearches,200)
 assert.deepEqual(targets.grids.filter(t=>t.visible).map(t=>t.id),['C1','C2','C3'])
 for(const p of targets.positions){
  const item=catalog.find(t=>t.id===p.id)
  assert(item.observatories.includes('roman'))
  assert(item.note.includes('Map position'))
  assert.equal(p.visible,Math.abs(targets.latitude-p.dec)<90)
 }
 for(const p of targets.r18){
  assert(!p.visible&&p.maxAltitudeDeg< -13)
  assert.deepEqual(crossmatch(p,targets),{fields:[],records:[]})
 }
 const searches=objectQueries()
 assert.equal(searches.reduce((s,t)=>s+t.size,0),200)
 assert.equal(searches.length,baseline.queries.length)
 assert(searches.every(t=>t.size<=42&&t.url.length<8000))
 assert.equal(new Set(baseline.objectIds).size,14)
 assert(baseline.objectIds.every(t=>typeof t==='string'&&/^\d+$/.test(t)))
 assert.equal(finkQueries(start,am).length,7)
 assert.throws(()=>detectionQuery(['123 OR 1=1'],start,am))
})

test('angular distances respect wrap, pole, repeated directions and an unrounded 2 arcsecond cutoff',()=>{
 const a={ra:0,dec:0}
 assert(Math.abs(separation(a,{ra:359.9999,dec:0})-.36)<1e-8)
 assert(separation({ra:2,dec:90},{ra:160,dec:90})<1e-8)
 const t={radiusArcsec:2,grids:[],positions:['A','B'].map(id=>({...a,id,visible:true}))}
 assert.equal(crossmatch({ra:0,dec:2/3600},t).records.length,2)
 assert.equal(crossmatch({ra:0,dec:2.00001/3600},t).records.length,0)
 assert.deepEqual(crossmatch(a,t).records.map(o=>o.id),['A','B'])
 assert.throws(()=>crossmatch({ra:-1,dec:0},t))
 assert.throws(()=>crossmatch({ra:0,dec:91},t))
 assert.throws(()=>crossmatch({ra:null,dec:2},t))
})

test('grid projections invert saved native Roman cutouts, preserve overlap and reject bounding-cone corners',()=>{
 for(const g of targets.grids.filter(t=>t.visible)){
  for(const [x,y] of [...g.crops,...g.catalogCrops]){
   const p=sky(g.wcs,x+63.5,y+63.5),r=pixel(g.wcs,p)
   assert(Math.hypot(r.x-x-63.5,r.y-y-63.5)<.001)
   const match=crossmatch(p,targets).fields.find(f=>f.section===g.id)
   assert(match.cutout||match.catalogCutout)
  }
  const {wcs:w}=g
  assert.equal(pixel(w,sky(w,-.51,2000)),null)
  assert(pixel(w,sky(w,-.49,2000)))
  assert.equal(pixel(w,sky(w,4999.51,2000)),null)
  assert.equal(pixel(w,{ra:(w.ra_ref+180)%360,dec:-w.dec_ref}),null)
  for(const x of [-.5,4999.5])for(const y of [-.5,4999.5]){
   assert(separation(sky(w,x,y),g.center)<targets.coneArcsec)
  }
 }
 const both=crossmatch(sky(grid('C1').wcs,4900,2300),targets)
 assert.deepEqual(both.fields.map(t=>t.section),['C1','C2'])
 assert.equal(inField.fields[0].section,'C3')
 assert.equal(inField.fields[0].x,1213.319)
 assert.equal(inField.fields[0].y,3377.75)
 assert.equal(inField.records.length,0)
 assert.deepEqual(atPosition.records,[{id:'RF0820',arcsec:.0388}])
 assert.equal(atPosition.fields.length,0)
})

test('the nearest Roman observation uses the product midpoint and preserves provenance and partial coverage',()=>{
 const v=gridInventory(files,iso(am),true)
 assert.equal(v.products.length,9)
 const expected=withVisits(inField,v).fields[0].nearest
 assert.equal(expected.start,'2026-12-08T03:01:15.793Z')
 assert.equal(expected.daysAfterRoman,23.20657)
 assert(expected.partial&&expected.id.includes(grid('C3').cell))
 const later={...inField,observed:'2026-11-11T23:31:43.111Z'}
 assert(withVisits(later,v).fields[0].nearest.daysAfterRoman<0)
 assert.equal(withVisits(inField,{...v,products:[]}).fields[0].nearest,undefined)
 assert.equal(withVisits(atPosition,v),atPosition)
})

test('exact 64-bit identifiers agree between TAP and the direct broker, with TAI converted to UTC',()=>{
 assert.equal(atPosition.diaSourceId,position.diaSourceId)
 assert.equal(atPosition.objectId,alID)
 assert.equal(atPosition.observed,'2026-12-31T08:01:50.764Z')
 assert.equal(utcMillis(taiMJD(pm)),pm)
 assert.equal(taiMJD(Date.parse('2017-01-01T00:00Z')),57754+37/86400)
 assert(inField.flags.includes('negative flux'))
 assert.deepEqual(parseObjects(objects),[{id:alID,last:position.mjdTai,n:1}])
 const fromTap=parseAlerce(joined,[alID])
 assert.deepEqual(parseDirect(direct,[alID],start,am),fromTap)
 assert.equal(fromTap[0].band,'i')
 assert.equal(parseClasses(classes,[alID]).labels.get(alID)[0].label,'bogus')
 assert.throws(()=>parseAlerce(joined,['10']))
 assert.throws(()=>parseObjects(objects.replace(',1,',',2,')))
 assert.throws(()=>parseDirect(direct,[alID,'10'],start,am))
 assert.throws(()=>parseClasses(classes.replace('false','true'),[alID]))
 assert.throws(()=>parseFink('{"error":"unavailable"}'))
 for(const patch of [{'r:band':'x'},{'r:diaSourceId':'0'},{'r:diaSourceId':'9223372036854775808'},
  {'r:midpointMjdTai':null},{'r:psfFluxErr':-2},{'r:ra':360},{'r:isDipole':'False'}]){
  assert.throws(()=>parseFink(packet([{...finkRow(),...patch}])))
 }
})

test('Fink uses bounded fixed filters, a half-open interval and actual grid or position tests after cone search',async()=>{
 const rows=[start-1,start,am-1,am].map((t,i)=>({...finkRow(), 'r:midpointMjdTai':taiMJD(t),'r:diaSourceId':String(90+i)}))
 const between=await collectFink(start,am,async u=>u.includes('conesearch')?'[]':packet(rows))
 assert.deepEqual(between.rows.map(t=>t.diaSourceId),['92','91'])
 assert.equal(between.rows[0].tags.length,4)
 const outside={...finkRow(),'r:ra':200,'r:dec':15}
 const cone=await collectFink(start,am,async u=>u.includes('conesearch')?packet([outside]):'[]')
 assert.equal(cone.scanned,3)
 assert.equal(cone.rows.length,0)
 const tooMany=Array.from({length:61},(_,i)=>({...finkRow(),'r:diaSourceId':String(i+1)}))
 const clipped=await collectFink(start,am,async u=>u.includes('conesearch')?packet(tooMany):'[]')
 assert.equal(clipped.rows.length,60)
 assert.equal(clipped.reason,'field limit')
 const crowded=await collectFink(start,am,async u=>u.includes('conesearch')?'[]':packet(tooMany.slice(0,26)))
 assert.equal(crowded.rows.length,25)
 assert.equal(crowded.details.limited.length,4)
 assert.equal(crowded.partial,false) // An explicitly selected stream reports its cuts.
 const some=await collectFink(start,am,async u=>u.includes('in_tns')?'unexpected':'[]')
 assert(some.partial&&some.reason==='broker request failed')
 assert.deepEqual(some.details.failed,['in_tns'])
 await assert.rejects(collectFink(start,am,async()=>'<html>'))
})

test('ALeRCE search can fall back to the measurement join and a failed direction search stays visible',async()=>{
 const urls=objectQueries().map(t=>t.url)
 const reply=async u=>{
  if(u===urls[0])return 'bad upstream'
  if(urls.includes(u))return objects
  if(u.includes('/object_api/'))return classes
  if(u.includes('lightcurve_api'))return '[]'
  if(u.includes('lsst_detection'))return joined
  throw Error('unexpected query')
 }
 const result=await collectAlerce(start,am,reply)
 assert(result.partial)
 assert.equal(result.details.searched,158)
 assert.equal(result.rows.length,1)
 assert.deepEqual(result.rows[0].flags,['possible artifact'])
 assert(result.urls.some(u=>u.includes('lsst_detection')))
 const saved={objectIds:[alID],checked:iso(am),source:'scheduled search'}
 const fast=await collectAlerce(start,am,async u=>u.includes('object_api')?classes:direct,saved)
 assert(!fast.partial)
 assert.equal(fast.urls.length,2)
 assert.equal(fast.details.targetListAt,saved.checked)
 assert.deepEqual(fast.rows,result.rows)
 const far=await collectAlerce(start,am,async u=>u.includes('object_api')?classes:direct.replace(String(position.ra),'123'),saved)
 assert.equal(far.rows.length,0)
 await assert.rejects(collectAlerce(start,am,async()=>'<html>'))
 const failed=await collectAlerce(start,am,async u=>u.includes('object_api')?'{}':joined,saved)
 assert.equal(failed.reason,'broker request failed')
 assert(failed.rows[0].flags.includes('classification unavailable'))
})

test('one source ID counts once, distinct measurements still belong to one object and disagreements survive',()=>{
 const same={...atPosition,brokers:['alerce'],flags:['possible artifact']}
 const merged=mergeDetections([atPosition,same,{...same,band:'g'},{...same,band:'r'}])
 assert.equal(merged.length,1)
 assert.deepEqual(merged[0].brokers,['alerce','fink'])
 assert.deepEqual(merged[0].flags.sort(),['broker disagreement','possible artifact'])
 const newer={...atPosition,id:'rubin:73',diaSourceId:'73'}
 const measures=[atPosition,newer,inField].map(t=>alertEvent(t))
 assert.deepEqual(alertCounts(measures),{alerts:3,alertObjects:2,romanRubin:3,nearRecords:2,inRomanFields:1})
 for(const t of measures)for(const k of ['rubin','transients','roman','rubin-roman'])assert(t.watches.includes(k))
 assert(measures[0].watches.includes('RF0820')&&measures[0].watches.includes('galaxies'))
 assert(measures[2].watches.includes('R11')&&!measures[2].watches.includes('RF0820'))
 assert(measures.every(t=>!t.watches.includes('R18')))
 const ordinary=alertEvent({...inField,fields:[],tags:['mdwarf_flare']})
 assert(ordinary.watches.includes('stars'))
 assert(!ordinary.watches.includes('rubin-roman')&&!ordinary.watches.includes('roman'))
})

test('reads use a shared five-minute broker sample, validated watches and immutable page pins',async()=>{
 let time=am+6000,calls=0
 const cache=makeLiveRubin({clock:()=>time,lookup:()=>({objectIds:[alID]}),read:async(id,from,to,opts)=>{
  calls++
  assert.equal(to-from,3*DAY)
  if(id==='alerce'){
   assert.deepEqual(opts.objectList.objectIds,[alID])
   return alReport()
  }
  return empty(time,[atPosition,inField])
 }})
 await assert.rejects(cache({watch:'RF9999'}),{status:404})
 await assert.rejects(cache({view:'sources',watch:'roman'}),{status:400})
 await assert.rejects(cache({view:'brief',limit:1}),{status:400})
 await assert.rejects(cache({ra:133}),{status:400})
 assert.equal(calls,0)
 const [first,fields,near,sources]=await Promise.all([
  cache({limit:1}),cache({watch:'R11'}),cache({watch:'RF0820'}),cache({view:'sources'})])
 assert.equal(calls,2)
 assert.equal(first.mode,'live')
 assert.equal(first.total,2)
 assert.equal(sources.items.length,2)
 assert.equal(fields.total,1)
 assert.equal(near.total,1)
 assert(near.items[0].flags.includes('possible artifact'))
 const next=await cache(Object.fromEntries(new URL(first.next).searchParams),true)
 assert.equal(next.next,null)
 assert.notEqual(next.items[0].id,first.items[0].id)
 assert.equal(calls,2)
 time+=300000
 await assert.rejects(cache({pin:first.pageKey,offset:1}),{status:409})
 assert.equal(calls,4)
 const older=makeLiveRubin({clock:()=>time,lookup:()=>null,read:async id=>id==='alerce'?
  {...alReport(),details:{...alReport().details,targetListAt:iso(time-DAY-600000)}}:empty()})
 assert.equal((await older()).mode,'partial')
 assert.match((await older()).notice,/older than one day/)
 const offline=makeLiveRubin({offline:true})
 assert.equal((await offline()).mode,'unavailable')
 assert((await offline()).checks.every(t=>t.rows===null))
 const partial=makeLiveRubin({lookup:()=>null,read:async id=>id==='alerce'?Promise.reject(Error()):empty(am,[inField])})
 assert.equal((await partial()).mode,'partial')
 assert.equal((await partial()).total,1)
})

test('a six-check issue stays immutable and new morning and evening issues run the full broker sweep',async()=>{
 const six=report(am)
 delete six.fink
 delete six.alerce
 const legacy=advance(initial(),six,am,'scheduled')
 const original=downloadInfo(legacy)
 assert.equal(describe(legacy).checks.length,6)
 assert.equal(describe(legacy).counts.alerts,undefined)
 assert.match(withBrief({},describe(legacy,{watch:'rubin'})).answer,/predates/)
 assert.deepEqual(due(legacy,am+3600000),[])
 const queried=[]
 const stub=async(k,from,end,opts)=>{
  queried.push({k,from,end,opts})
  if(k==='alerce')return alReport()
  return empty(end,k==='fink'?[inField,atPosition]:k==='sky'?files:[])
 }
 const first=advance(legacy,await runQueries(legacy,pm,stub),pm,'scheduled')
 assert.equal(first.editionId,'2026-12-31-pm')
 assert.deepEqual(downloadInfo(legacy),original)
 assert.equal(first.history[0].frozenSha256,original.sha256)
 assert.equal(first.firstTrigger,'scheduled')
 assert.equal(describe(first).checks.length,8)
 assert.equal(first.sources.sky.gridVisits.products.length,9)
 assert.deepEqual(first.sources.alerce.currentTargets.objectIds,[alID])
 const changes=describe(first,{view:'changes',watch:'rubin-roman'})
 assert.equal(changes.total,2)
 assert(changes.items.every(t=>t.initialImport&&t.action==='Initial sample'))
 assert(changes.items.some(t=>t.fields[0]?.nearest?.start.startsWith('2026-12-08')))
 const check=downloadInfo(first)
 assert.equal(check.sha256,createHash('sha256').update(JSON.stringify(editionFile(first))+'\n').digest('hex'))
 const second=advance(first,await runQueries(first,pm+DAY/2,stub),pm+DAY/2,'scheduled')
 assert.equal(second.editionId,'2027-01-01-am')
 assert.equal(describe(second,{watch:'rubin'}).counts.alerts,0)
 assert.equal(second.history[0].frozenSha256,check.sha256)
 for(const id of ['fink','alerce']){
  const calls=queried.filter(t=>t.k===id)
  assert.deepEqual(calls.map(c=>c.end),[pm,pm+DAY/2])
  assert(calls.every(c=>c.end-c.from===3.5*DAY&&!c.opts.objectList))
 }
})

test('a partial sweep keeps the previous full list, retries only missing data and merges provenance once',()=>{
 const first=advance(initial(),{...report(),alerce:alReport()},am,'scheduled')
 const row={...inField,id:'rubin:18',diaSourceId:'18'}
 const partial={...alReport(),rows:[],partial:true,reason:'broker request failed',
  details:{searched:158,objectIds:[],failed:['target group 1'],limited:[]}}
 const second=advance(first,{...report(pm),fink:empty(pm,[row]),alerce:partial},pm,'scheduled')
 const delay=45*60000
 assert.equal(describe(second).health,'sample')
 assert.deepEqual(second.sources.alerce.currentTargets,first.sources.alerce.currentTargets)
 assert.deepEqual(due(second,pm+delay-1),[])
 assert.deepEqual(due(second,pm+delay),['alerce'])
 const again={...alReport(),rows:[{...row,brokers:['alerce'],flags:['possible artifact']}],checked:iso(pm+delay)}
 const recovered=advance(second,{alerce:again},pm+delay)
 assert.equal(recovered.firstTrigger,'scheduled')
 assert.equal(recovered.firstAttemptAt,iso(pm))
 assert.equal(describe(recovered).health,'ok')
 assert.equal(recovered.changes.length,1)
 assert.deepEqual(recovered.changes[0].brokers,['alerce','fink'])
 assert.deepEqual(second.changes[0].brokers,['fink'])
 assert.equal(recovered.changes[0].firstSeen,iso(pm))
 const withdrawal={...row,flags:['withdrawn']}
 const correction=advance(recovered,{...report(am+DAY),fink:empty(am+DAY,[withdrawal])},am+DAY)
 assert.equal(correction.changes.length,1)
 assert.equal(correction.changes[0].action,'Check withdrawal')
 assert(correction.changes[0].priorVersion)
 const later=advance(correction,{...report(pm+DAY),fink:empty(pm+DAY,[withdrawal])},pm+DAY)
 assert.equal(later.changes.length,0)
})

test('saved changes, records, Atom, questions and work all use the same watch definitions',()=>{
 const current=advance(initial(),{...report(),fink:empty(am,[inField]),alerce:alReport()},am)
 const paired=describe(current,{watch:'rubin-roman'})
 assert.equal(paired.counts.matched,2)
 assert.equal(paired.counts.alerts,2)
 assert(paired.topWork.some(t=>t.id==='W43'))
 assert.match(withBrief({},paired).answer,/2 Rubin detections/)
 assert.equal(dailyFilter('new rubin roman matches'),'rubin-roman')
 assert.equal(dailyFilter('lsst alerts for rf0820'),'RF0820')
 assert.equal(dailyFilter('new rubin alerts'),'rubin')
 const one=describe(current,{watch:'RF0820',view:'brief'})
 assert.equal(one.counts.alerts,1)
 assert.equal(one.items[0].diaSourceId,position.diaSourceId)
 assert.equal(one.matchedRecords.find(v=>v.id==='RF0820').hits,1)
 assert(one.links.atom.endsWith('/daily.xml?watch=RF0820'))
 const days=[summaryRow(current)],source={days,at:current.at,edition:current.edition,daysChecked:1}
 assert.match(atom(source,watchDefinition('RF0820')),/<entry>/)
 assert.doesNotMatch(atom(source,watchDefinition('R18')),/<entry>/)
 assert.equal(watchDefinition('RF9999'),null)
 const missed=advance(initial(),{...report(),alerce:null},am)
 assert.equal(describe(missed).health,'partial')
 assert.match(withBrief({},describe(missed,{watch:'rubin'})).answer,/Rubin checks incomplete/)
})

test('a long issue keeps alert filters complete past 125 and bounds the downloadable bytes',()=>{
 const detections=Array.from({length:180},(_,i)=>({...inField,id:'rubin:'+(i+1),diaSourceId:String(i+1)}))
 const current=advance(initial(),{...report(),fink:empty(am,detections)},am)
 const b=describe(current,{view:'brief'})
 assert.equal(b.items.length,125)
 assert.equal(b.alertTail.length,55)
 assert.equal(new Set([...b.items,...b.alertTail].map(t=>t.diaSourceId)).size,180)
 const full=advance(initial(),{...report(),fink:empty(am,detections.map(t=>({...t,padding:'x'.repeat(24000)})))},am)
 assert(downloadInfo(full).bytes<=4100000)
 assert(full.sources.fink.omitted>0)
 assert.equal(full.sources.fink.partialReason,'edition byte limit')
 assert.equal(full.changes.length+full.sources.fink.omitted,180)
 assert.deepEqual(Object.keys(full.registry.rubin).sort(),full.changes.map(t=>t.id).sort())
})

test('fresh measurements survive a timed-out full TAP sweep, with a retry and no duplicate requests',async()=>{
 const previous={objectIds:[alID],checked:iso(start),source:'scheduled search'}
 const lookups=[]
 const simulated=async u=>{
  lookups.push(u)
  if(u.includes('/object_api/'))return classes
  if(u.includes('/lightcurve_api/'))return direct
  throw new DOMException('timed out','TimeoutError')
 }
 const lost=await sweepAlerce(start,am,simulated,previous)
 assert(lost.partial&&lost.reason==='broker request failed')
 assert.equal(lost.details.searched,0)
 assert.deepEqual(lost.details.priorObjectIds,[alID])
 assert.deepEqual(lost.details.failed,['target search'])
 assert.equal(lost.rows[0].diaSourceId,position.diaSourceId)
 assert.equal(lookups.length,7)
 const first=advance(initial(),{...report(),alerce:{...lost,checked:iso(am)}},am)
 assert.equal(first.sources.alerce.currentTargets,undefined)
 assert.deepEqual(due(first,am+45*60000),['alerce'])
 lookups.length=0
 const full=await sweepAlerce(start,am,async url=>url.includes('tap.alerce')?objects:simulated(url),previous)
 assert(!full.partial)
 assert.equal(full.details.searched,200)
 assert.equal(full.rows.length,1)
 assert.equal(lookups.length,2)
 assert.equal(full.urls.length,7)
 await assert.rejects(sweepAlerce(start,am,async()=>{throw Error('all requests failed')},previous))
})

test('library questions distinguish the live sample, saved editions, watch settings and the two-example task',async()=>{
 const {lookup}=await import('../lib/library.mjs')
 const ask=q=>lookup('ask',{q})
 assert.equal(ask('What Rubin alerts match Roman today?').watch,'rubin-roman')
 assert.equal(ask('What Rubin alerts match Roman today?').id,'daily')
 assert.equal(ask('Live Rubin alerts over Roman').id,'rubin-live')
 assert.equal(ask('Does Rubin have alerts for RF0820?').watch,'RF0820')
 assert.equal(ask('How do I watch Rubin alerts?').id,'watches')
 assert.equal(ask('What is W43?').id,'rubin-check')
 const {withRubin}=await import('../public/brief-answer.mjs')
 const offline=await makeLiveRubin({offline:true})({watch:'R18'})
 assert.match(withRubin({},offline).answer,/never rise/)
 assert.match(withRubin({},offline).answer,/unavailable/)
})

test('narrow agent reads keep filters and full-precision identifiers on every page',async()=>{
 const dual={...atPosition,fields:inField.fields}
 let reads=0
 const live=makeLiveRubin({clock:()=>am,lookup:()=>baseline,read:async id=>{
  reads++
  return empty(am,id==='fink'?[dual,inField]:[])
 }})
 const first=await live({section:'C3',match:'grid',band:'i',limit:1})
 assert.equal(first.total,2)
 const page=await live(Object.fromEntries(new URL(first.next).searchParams),true)
 assert.deepEqual(page.selection,{match:'grid',section:'C3',band:'i'})
 assert.equal(page.total,2)
 assert.notEqual(page.items[0].id,first.items[0].id)
 assert.equal((await live({match:'grid-only'})).total,1)
 assert.equal((await live({match:'position'})).total,1)
 assert.equal((await live({watch:'R11',band:'g'})).total,0)
 assert.equal((await live({section:'C1'})).total,0)
 assert.equal((await live({objectId:field.objectId})).items[0].diaSourceId,field.diaSourceId)
 assert.equal((await live({diaSourceId:position.diaSourceId})).items[0].objectId,alID)
 await assert.rejects(live({objectId:Number(alID)}),{status:400})
 await assert.rejects(live({view:'sources',section:'C1'}),{status:400})
 await assert.rejects(live({section:'P1'}),{status:400})
 assert.equal(reads,2)
 const {lookup}=await import('../lib/library.mjs')
 const entry=lookup('record',{id:'RF0820'}).rubin
 assert(entry.visible&&entry.alerts.endsWith('watch=RF0820'))
 const unavailable=lookup('record',{id:targets.positions.find(t=>!t.visible).id}).rubin
 assert(!unavailable.visible&&!unavailable.alerts)
})

test('the time plot shows only measured flux, uncertainty and actual timestamps',async()=>{
 const {fluxFigure}=await import('../public/rubin-curve.mjs')
 assert.equal(fluxFigure([position]),'')
 assert.equal(fluxFigure([field,position]),'') // Same exposure.
 const late={...position,observed:iso(am),psfFluxErrNjy:null}
 const html=fluxFigure([field,late,{...position,psfFluxNjy:null}])
 assert.equal(html.match(/<circle/g).length,2)
 assert.equal(html.match(/<title>/g).length,2)
 assert(html.includes('rb-zero')&&html.includes(field.diaSourceId))
 assert(!/NaN|Infinity|undefined|null/.test(html))
 const zero=fluxFigure([position,late].map(r=>({...r,psfFluxNjy:0,psfFluxErrNjy:0})))
 assert(!/NaN|Infinity|undefined/.test(zero)&&zero.includes('rb-zero'))
})

test('a scheduled retry reuses only complete, identical groups for the same cutoff and rechecks measurements',async()=>{
 const jobs=objectQueries().map(q=>q.url)
 const saved={objectIds:[alID],checked:iso(start),source:'prior complete sweep'}
 let skip=jobs[3],active=0,parallel=0
 const calls=[]
 const readOne=async url=>{
  calls.push(url)
  if(jobs.includes(url)){
   parallel=Math.max(parallel,++active)
   await new Promise(resolve=>setImmediate(resolve))
   active--
  }
  if(skip===url)throw Error('timed out')
  if(jobs.includes(url))return objects
  if(url.includes('object_api'))return classes
  if(url.includes('lightcurve_api'))return direct
  throw Error('unexpected')
 }
 const result=await sweepAlerce(start,am,readOne,saved)
 assert.equal(result.partial,true)
 assert.equal(parallel,3)
 assert.equal(result.completedGroups.length,4)
 assert.equal(result.details.searched,158)
 assert.deepEqual(result.details.failed,['target group 4'])
 const prior=advance(initial(),{...report(),alerce:{...result,checked:iso(am)}},am,'scheduled')
 assert.equal(prior.sources.alerce.completedGroups.length,4)
 assert(!JSON.stringify(editionFile(prior)).includes('completedGroups'))
 skip=null
 calls.length=0
 let late
 const retry=am+46*60000
 const replies=await runQueries(prior,retry,async(key,from,to,opts)=>{
  assert.equal(key,'alerce')
  assert.equal(opts.completedGroups.length,4)
  late=await sweepAlerce(from,to,readOne,saved,opts.completedGroups)
  return late
 })
 assert.deepEqual(calls.filter(u=>jobs.includes(u)),[jobs[3]])
 assert.equal(calls.filter(u=>u.includes('lightcurve_api')).length,1)
 assert.equal(late.urls.filter(u=>jobs.includes(u)).length,5)
 assert.equal(late.details.groups.filter(g=>g.reused).length,4)
 assert.equal(late.details.searched,200)
 assert(!late.partial)
 const fixed=advance(prior,replies,retry)
 assert.equal(fixed.sources.alerce.completedGroups,undefined)
 assert.equal(fixed.sources.alerce.currentTargets.objectIds[0],alID)
 assert.equal(fixed.changes.length,1)
 assert.equal(fixed.firstTrigger,'scheduled')
 calls.length=0
 const fresh=await sweepAlerce(start,pm,readOne,saved,result.completedGroups)
 assert.equal(calls.filter(u=>jobs.includes(u)).length,5)
 assert(fresh.details.groups.every(g=>!g.reused))
 calls.length=0
 const altered=result.completedGroups.map((g,i)=>i?g:{...g,id:'replaced'})
 await sweepAlerce(start,am,readOne,saved,altered)
 assert.equal(calls.filter(u=>jobs.includes(u)).length,2)
})
