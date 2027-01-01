import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {discoveryRequest,contains,readProducts,priorProducts} from '../lib/lead-discovery.mjs'
import {footprints,pins,listGroups,exampleState} from '../lib/lead-core.mjs'
import {inspect} from '../lib/lead-evidence.mjs'

const validation=JSON.parse(readFileSync('public/data/lead-discovery.json','utf8'))
const group=id=>({item:{id},pin:pins.get(id)})
const unpack=c=>({info:c.columns.map(name=>({name})),data:c.rows.map(row=>[...row.slice(0,4),c.polygons[row[4]]])})
const [first,second]=validation.cases
const original=listGroups(exampleState())[0]
const when='2027-01-01T01:58:33.070Z'

test('each visible pin has a small, fixed MAST query even if no old image covered it',()=>{
 let indexed=0,byPosition=0
 for(const [id,pin] of pins){
  const req=discoveryRequest(group(id)),url=new URL(req.url)
  assert.equal(url.origin,'https://mast.stsci.edu')
  assert(req.url.length<2048)
  if(req.kind==='cells'){
   const q=url.searchParams.get('QUERY')
   assert(q.includes("datarights='PUBLIC'")&&q.includes('TOP 256')&&q.includes("enrbandpassname='F158'"))
   assert(!q.includes('s_ra'))
   const d=footprints.positions[id]
   assert(d.candidates.every(c=>req.cells.includes(c.product.split('_')[3])))
   assert(d.cells.every(cell=>q.includes(cell)))
   indexed++
  }else{
   const q=JSON.parse(url.searchParams.get('request'))
   assert.equal(q.service,'Mast.Caom.Filtered.Position')
   assert.equal(q.params.position,pin.ra+', '+pin.dec+', 0.000556')
   assert.equal(q.pagesize,256)
   byPosition++
  }
 }
 assert.deepEqual([indexed,byPosition],[171,34])
 assert.throws(()=>discoveryRequest({item:{id:'RF0476'},pin:{ra:Infinity,dec:0}}))
})

test('replay 227 grid rows and 12 position results, including the 189-product field',()=>{
 assert.deepEqual(validation.cases.map(c=>[c.id,c.rows.length,c.matched]),[
  ['RF0584',6,6],['RF0602',6,6],['RF0865',191,189],['RF0573',24,24]
 ])
 assert.equal(footprints.positions.RF0584.cells.length,2)
 for(const c of validation.cases){
  const req=discoveryRequest(group(c.id)),pin=pins.get(c.id)
  assert.equal(req.url,c.grid.url)
  const live=readProducts(JSON.stringify(unpack(c)),req,pin)
  assert.equal(live.returned,c.rows.length)
  assert.equal(live.rejected,0)
  assert.equal(live.limited,false)
  assert.equal(live.rows.length,c.matched)
  assert.equal(live.rows.length,footprints.positions[c.id].footprints)
  const selected=priorProducts(live.rows,[],when)
  assert.deepEqual(selected,footprints.positions[c.id].candidates.slice(0,2))
  if(c.position){
   const ids=live.rows.map(r=>r.product.replace('_coadd.asdf','')).sort()
   assert.deepEqual(ids,c.position.observations)
   const query=JSON.parse(new URL(c.position.url).searchParams.get('request'))
   assert.equal(query.params.position,pin.ra+', '+pin.dec+', 0.000556')
  }
 }
})

test('an empty response, invalid entry, truncated selection and unavailable service stay distinct',async()=>{
 const blank=validation.empty
 const g=group(blank.id),request=discoveryRequest(g)
 assert.deepEqual(JSON.parse(new URL(request.url).searchParams.get('request')),JSON.parse(new URL(blank.url).searchParams.get('request')))
 assert.deepEqual(readProducts(JSON.stringify(blank),request,g.pin),{rows:[],returned:0,rejected:0,limited:false})
 assert.throws(()=>readProducts('{"status":"EXECUTING","data":[]}',request,g.pin))
 const row=second.rows[0]
 const item={obs_id:row[0].slice(0,-8),filters:'F158',calib_level:3,dataRights:'PUBLIC',t_min:row[1],t_max:row[2],s_region:second.polygons[0]}
 const response={status:'COMPLETE',paging:{page:1,rows:4,rowsFiltered:7,pagesFiltered:2},
   data:[item,{...item,dataRights:'PROPRIETARY'},{...item,obs_id:'invalid'},{...item,calib_level:2}]}
 const live=readProducts(JSON.stringify(response),request,pins.get(second.id))
 assert.equal(live.limited,true)
 assert.equal(live.rejected,3)
 assert.equal(live.rows.length,1)
 assert.equal(live.rows[0].version,null)
 assert.equal(priorProducts(live.rows,[],when).length,1)
 const failed=async()=>{throw Object.assign(Error('test'),{name:'TimeoutError'})}
 const gMissing={...original,...g,item:{...original.item,id:g.item.id},candidates:[]}
 const io={read:failed,spent:()=>0}
 const missing=await inspect(gMissing,{io})
 assert.equal(missing.roman.status,'coverage-unverified')
 assert.equal(missing.roman.search.reason,'time limit')
 const fallback=await inspect(original,{io})
 assert.equal(fallback.roman.status,'footprint-only')
 assert.equal(fallback.roman.search.status,'unavailable')
 assert.equal(fallback.roman.tries.length,2)
 assert(fallback.roman.search.options.every(t=>t.origin==='release index'))
})

test('polygon checks handle RA wrap, reversed order, off-field pins and degenerate boundaries',()=>{
 const p={ra:0,dec:0}
 assert(contains(p,'POLYGON 359.96 -0.04 0.04 -0.04 0.04 0.04 359.96 0.04'))
 assert(contains(p,'POLYGON 359.96 0.04 0.04 0.04 0.04 -0.04 359.96 -0.04'))
 assert(!contains(p,'POLYGON 0.1 -0.04 0.14 -0.04 0.14 0.04 0.1 0.04'))
 assert(!contains(p,first.polygons[0]))
 assert.throws(()=>contains(p,'POLYGON 0 0 0 0 0 0 0 0'))
 assert.throws(()=>contains(p,'CIRCLE 0 0 1'))
})

test('a newly released earlier epoch can enter the sample while later or stale interpretations are excluded',()=>{
 const candidates=footprints.positions.RF0584.candidates
 const latest={...candidates[0],product:'r01062_p_v09002001005002_057m50x36y53_f158_coadd.asdf',start:61400,end:61400.5}
 assert.equal(priorProducts([latest],candidates,when)[0].product,latest.product)
 assert(!priorProducts([{...latest,end:61420}],candidates,when).some(v=>v.product===latest.product))
 const changed={...candidates[0],end:61420}
 assert(!priorProducts([changed],candidates,when).some(v=>v.product===changed.product))
 const one=priorProducts([latest,latest],[],when)
 assert.equal(one.length,1)
 const request=discoveryRequest(original),input=unpack(first)
 input.data=Array.from({length:256},()=>input.data[0])
 const duplicate=readProducts(JSON.stringify(input),request,original.pin)
 assert(duplicate.limited&&duplicate.rows.length===1)
})
