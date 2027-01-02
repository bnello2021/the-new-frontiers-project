import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {decodeStamp,plate,stampTriplet} from '../lib/lead-stamps.mjs'
import {expand} from '../lib/lead-roman.mjs'
import {identity,laterVisit,listGroups,pins,rememberMatches,sha} from '../lib/lead-core.mjs'
import {inspect} from '../lib/lead-evidence.mjs'
import {makePreparer,packetPath,readyStudy} from '../lib/lead-prep.mjs'
import {makeLeads} from '../lib/leads.mjs'
import {memoryStore} from '../lib/today.mjs'
import {initial,downloadInfo} from '../lib/daily-ledger.mjs'
import {editionAt} from '../lib/edition-time.mjs'

const side=25
const point={ra:111.2,dec:-12.3}
const cards=extra=>{
 const reply=Buffer.alloc(2880,32)
 let offset=0
 for(const [key,value] of Object.entries(extra)){
  const literal=typeof value==='string'?"'"+value+"'":String(value)
  const card=key.padEnd(8)+'= '+(key==='SIMPLE'?'T':literal)
  reply.write(card,offset,'ascii')
  offset+=80
 }
 reply.write('END',offset,'ascii')
 return reply
}
const hdu=(type,fn,opt={})=>{
 const mask=type==='MASKPLANE'
 const fields=type?{XTENSION:'IMAGE',EXTNAME:type}:
 {SIMPLE:true,BUNIT:'nJy',CRPIX1:13,CRPIX2:13,WCSAXES:2,
  CDELT1:1,CDELT2:1,CRVAL1:point.ra,CRVAL2:point.dec,PC1_1:-0.2/3600,PC1_2:0,PC2_1:0,PC2_2:0.2/3600}
 const header=cards({...fields,BITPIX:mask?32:-32,NAXIS:2,NAXIS1:side,NAXIS2:side,...opt})
 const data=Buffer.alloc(2880)
 for(let j=0;j<side*side;j++){
  const x=j%side-12,y=Math.floor(j/side)-12
  const v=fn(x,y)
  if(mask)data.writeUInt32BE(v,j*4)
  else data.writeFloatBE(v,j*4)
 }
 return Buffer.concat([header,data])
}
const frame=(opts={})=>Buffer.concat([
 hdu(null,opts.signal||((x,y)=>6+(x===0&&y===0?100:0)),opts.fields),
 hdu('UNCERT',opts.variance||(()=>4),{UTYPE:'VarianceUncertainty',...opts.uncert}),
 hdu('MASKPLANE',opts.mask||(()=>0)),
 hdu('PSFIMAGE',(x,y)=>x||y?0:1)
])

test('the signed aperture and shared-sky variance recover a known point on a flat sky',()=>{
 const center=decodeStamp(frame(),point)
 const p=center.stats
 assert.equal(p.diskPixels,49)
 assert.equal(p.ringPixels,188)
 assert.equal(p.skyNjyPerPixel,6)
 assert.equal(p.apertureNjy,100)
 assert.equal(p.errorNjy,Number((2*Math.sqrt(49+49*49/188)).toFixed(3)))
 const negative=decodeStamp(frame({signal:(x,y)=>x||y?-4:-18}),point)
 assert.equal(negative.stats.apertureNjy,-14)
 assert.equal(center.sample(0,0),106)
 assert.equal(center.sample(20,20),null)
 const tilted=decodeStamp(frame({signal:(x,y)=>100+x+3*y}),point)
 assert.equal(tilted.stats.apertureNjy,0)
 assert.equal(tilted.sample(0.2,0),99)
 assert.equal(tilted.sample(0,0.2),103)
 assert.equal(stampTriplet([center,center,negative]).Difference.apertureNjy,-14)
})

test('mask, coverage, WCS, units, variance and array errors cannot masquerade as complete photometry',()=>{
 assert.equal(decodeStamp(frame({mask:()=>32}),point).stats.apertureNjy,100)
 for(const opts of [{mask:(x,y)=>x||y?0:1},{mask:(x,y)=>Math.hypot(x,y)<9?0:64},
                     {variance:(x,y)=>x||y?4:0},{signal:(x,y)=>x||y?6:NaN}]){
  const f=decodeStamp(frame(opts),point)
  assert.equal(f.stats.apertureNjy,null)
  assert.equal(f.stats.errorNjy,null)
  assert(f.stats.maskedDisk+f.stats.maskedRing>0)
 }
 for(const opts of [{BUNIT:'Jy'},{CUNIT1:'rad'},{CTYPE1:'GLON-TAN'},{BZERO:5},{NAXIS1:22},{CRPIX1:4},{PC1_1:0},{CRVAL1:111.3}]){
  assert.throws(()=>decodeStamp(frame({fields:opts}),point))
 }
 assert.throws(()=>decodeStamp(frame({uncert:{UTYPE:'StdDevUncertainty'}}),point))
 assert.throws(()=>decodeStamp(frame().subarray(0,-3),point))
 assert.throws(()=>decodeStamp(Buffer.alloc(262145),point))
 const x=decodeStamp(frame(),point),y={...x,xy:[12.25,12]}
 assert.throws(()=>stampTriplet([x,y,x]))
})

test('the field display has signed colors, a common direct scale and a distinct missing-pixel color',()=>{
 const row={sample:(x,y)=>x>0?0:1}
 const diff={sample:(x,y)=>x<0?null:y>0?10:-10}
 const p=plate([row,row,diff])
 assert.deepEqual(p.panels,['Science','Template','Difference'])
 assert.deepEqual(p.ranges[0],p.ranges[1])
 assert.deepEqual(p.ranges[2],[-10,10])
 const bytes=Buffer.from(p.base64,'base64')
 const data=inflateSync(bytes.subarray(41,41+bytes.readUInt32BE(33)))
 const pixel=(x,y)=>{
  const index=(3*p.width+1)*y+1+3*(x+284)
  return Array.from(data.subarray(index,index+3))
 }
 assert.deepEqual(pixel(2,1),[255,160,83])
 assert.deepEqual(pixel(2,135),[67,188,235])
 assert.deepEqual(pixel(130,2),[82,78,91])
 assert.throws(()=>plate([row,row]))
})

test('Roman block decompression checks uncompressed length and overlapping copies',()=>{
 const size=4194304
 // LZ4 run of one repeated byte followed by eight literal bytes.
 const more=size-1-8-4-15
 const block=Buffer.concat([Buffer.from([0,0,64,0,0x1f,42,1,0]),Buffer.alloc(Math.floor(more/255),255),
   Buffer.from([more%255,0x80,1,2,3,4,5,6,7,8])])
 const result=expand(block)
 assert.equal(result.length,size)
 assert.equal(result[size-9],42)
 assert.equal(result[size-1],8)
 assert.throws(()=>expand(block.subarray(1)))
 assert.throws(()=>expand(block.subarray(0,-1)))
 block[6]=0
 assert.throws(()=>expand(block))
})

// Some broker histories include earlier detections without alert cutouts.
const now=Date.parse('2027-01-02T13:00:00Z')
const pin=pins.get('RF0514')
function observation(n,overrides={}){
 return {kind:'alert',records:[{id:pin.id}],ra:pin.ra+n/1e5,dec:pin.dec,
  visit:String(2027010100020+n),objectId:'888888888888888123',diaSourceId:String(899999999999999001n+BigInt(n)),
  observed:new Date(now-5400000+n*60000).toISOString(),flags:[],band:n===0?'z':'i',
  psfFluxNjy:n===0?5678:11+n,psfFluxErrNjy:2,brokers:['alerce'],...overrides}
}
function setup(rows=[observation(1),observation(0)]){
 const state={...initial(),...editionAt(now),at:new Date(now).toISOString(),changes:rows}
 rememberMatches(state,initial())
 const group=listGroups(state)[0]
 return {group,state}
}
function finkRow(t){
 const a={diaSourceId:t.diaSourceId,diaObjectId:t.objectId,visit:t.visit,band:t.band,
  ra:t.ra,dec:t.dec,psfFlux:t.psfFluxNjy,psfFluxErr:t.psfFluxErrNjy,
  midpointMjdTai:(Date.parse(t.observed)+37000)/86400000+40587}
 return Object.fromEntries(Object.entries(a).map(([k,v])=>['r:'+k,v]))
}
async function runLater(group,{rows=[observation(1)],first=404,broken=false}={}){
 const seen=[]
 const io={spent:()=>0,read:async input=>{
  const url=new URL(input)
  if(url.hostname==='api.lsst.fink-portal.org')return {bytes:Buffer.from(JSON.stringify(rows.map(finkRow)))}
  if(url.hostname!=='api-lsst.alerce.online')throw Error('No other archive')
  const id=url.searchParams.get('measurement_id')
  const plane=url.searchParams.get('stamp_type')
  seen.push(id)
  const row=group.all.find(t=>id===t.diaSourceId)
  if(id===group.item.source&&first){
   const status=plane==='cutoutTemplate'?first:404
   throw Object.assign(Error('Not available'),{status})
  }
  return {bytes:frame({fields:{CRVAL1:row.ra,CRVAL2:row.dec,...broken&&plane==='cutoutScience'?{BUNIT:'ADU'}:{}}})}
 }}
 const result=await inspect(group,{io,clock:()=>now})
 return {result,seen}
}
test('next visit is chronological within a pair and independent of brightness',()=>{
 const a=observation(0)
 const rows=[observation(6,{psfFluxNjy:1e7}),observation(5,{psfFluxNjy:-3}),
  observation(4,{initialImport:true}),observation(3,{flags:['withdrawn']}),
  observation(2,{visit:a.visit}),observation(1,{observed:a.observed}),a]
 const {group}=setup(rows)
 assert.equal(laterVisit(group).diaSourceId,observation(5).diaSourceId)
 assert.equal(laterVisit(setup([a]).group),null)
 assert.equal(laterVisit(setup([a,observation(1,{objectId:'113481234567899123'})]).group),null)
})
test('only three missing panels allow a switch and the next detection must match Fink',async()=>{
 const {group}=setup()
 for(const first of [0,403,429,500]){
  const {result,seen}=await runLater(group,{first})
  assert.equal(seen.length,3)
  assert.equal(!!result.field,!first)
  assert(!result.later)
 }
 const conflict=await runLater(group,{rows:[observation(0,{band:'r'}),observation(1)]})
 assert.equal(conflict.result.fink.status,'mismatch')
 assert.equal(conflict.seen.length,3)
 for(const rows of [[],[observation(1,{visit:'123'})],[observation(1,{psfFluxNjy:-11})]]){
  const {result,seen}=await runLater(group,{rows})
  assert.equal(seen.length,3)
  assert.equal(result.later.fink.status,rows.length?'mismatch':'not-returned')
  assert(!result.later.field)
 }
 const {result,seen}=await runLater(group,{broken:true})
 assert.equal(seen.length,6)
 assert(!result.later.field)
 assert(!result.later.photometry)
})
test('a later Rubin triplet stays separate from the first visit for storage, evidence and both reviews',async()=>{
 const {group,state}=setup()
 const original=downloadInfo(state)
 const store={...memoryStore(),mode:'durable'}
 const prepare=makePreparer({store,clock:()=>now,readEdition:async()=>({state}),acquire:async g=>{
  const {result}=await runLater(g)
  // Coverage of the original position cannot make this a paired image.
  result.roman={status:'pixels',centralCoverage:25}
  return result
 }})
 const request={editionId:state.editionId,readAt:state.at}
 const saved=await prepare(request,now+50000)
 assert.equal(saved.images,1)
 assert.equal((await prepare(request,now+50000)).status,'ready')
 const db=(await store.read(packetPath(state.editionId))).value
 const entry=db.entries[identity(group)]
 assert.equal(entry.attempts,1)
 assert.equal(entry.fink.status,'not-returned')
 assert.equal(entry.later.fink.status,'same-detection')
 assert(!entry.photometry&&!entry.field)
 assert.equal(entry.later.photometry.Difference.apertureNjy,100)
 assert.equal(entry.later.field.panels.length,3)
 assert.deepEqual(downloadInfo(state),original)
 const load=makeLeads({clock:()=>now,load:async()=>({state,storage:'durable'}),prepared:async()=>db})
 const [g]=(await load()).items
 assert.equal(g.source,observation(0).diaSourceId)
 assert.equal(g.selected.band,'z')
 assert.equal(g.reviewVisit.band,'i')
 assert.equal(g.availability,'rubin-images')
 const at=url=>load(Object.fromEntries(new URL(url).searchParams))
 const evidence=(await at(g.evidence)).item
 assert.equal(evidence.plate.source,g.reviewVisit.diaSourceId)
 assert.equal(evidence.checks.later.source,evidence.plate.source)
 assert(!JSON.stringify(evidence).includes('base64'))
 const first=await at(g.packet),audit=await at(g.audit)
 assert(!audit.image)
 assert.equal(g.reviewHashes.png,sha(Buffer.from(first.image.base64,'base64')))
 assert.equal(g.reviewHashes.audit,sha(audit.text))
 assert.equal(g.reviewHashes.blind,sha(first.text))
 for(const p of [first,audit]){
  assert.equal(p.epoch,'later-visit')
  assert.match(p.text,/first positional match was in the z band/)
  assert.match(p.text,/later visit/)
  assert.match(p.text,/i-band detection/)
  assert.match(p.text,/12\.0 \+\/- 2\.0 nJy/)
  assert.doesNotMatch(p.text,/5678|[0-9]{7}|RF05|https?:|Roman F158|2027-/)
 }
 assert.match(audit.text,/No Roman pixels/)
 assert.match(audit.text,/Difference aperture 100\.0/)
 for(const changed of [{flags:['injected']},{ra:pin.ra},{visit:'777'}, {band:'z'}]){
  const {group:other}=setup([observation(0),observation(1,changed)])
  assert.equal(readyStudy(other,db,state.editionId),null)
 }
 entry.later.field.base64='wrong'
 assert.equal(readyStudy(group,db,state.editionId),null)
})
