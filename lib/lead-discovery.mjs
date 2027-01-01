/** Small, public, per-position MAST searches. Only a scheduled worker
 * supplies a verified catalog pin. Product URLs never come from the reply.
 */
import {footprints} from './lead-core.mjs'
import {validPoint} from './rubin-geometry.mjs'
import {productUrl} from './lead-roman.mjs'
import {ensure} from './lead-stamps.mjs'

const columns=['productid','timmin','timmax','prvversion','posboundsstcs']
const base='https://mast.stsci.edu/'
const cellName=/^\d{3}[mp]\d{2}x\d{2}y\d{2}$/
const cap=256
export function discoveryRequest({item:{id},pin}){
 const cells=footprints.positions[id]?.cells||[]
 if(cells.length){
  ensure(cells.length<=8&&cells.every(c=>cellName.test(c)))
  const filters=cells.map(c=>"productid LIKE '%"+c+"_f158-PRODUCT'")
  const area=cells.length===1?filters[0]:'('+filters.join(' OR ')+')'
  const query='SELECT TOP '+cap+' '+columns.join(',')+
    " FROM dbo.CaomPlane WHERE collection='ROMAN' AND calibrationlevel=3 AND datarights='PUBLIC' AND enrbandpassname='F158' AND "+area+' ORDER BY timmax DESC'
  const args=new URLSearchParams({REQUEST:'doQuery',LANG:'ADQL',FORMAT:'json',QUERY:query})
  return {kind:'cells',cells,url:base+'vo-tap/api/v0.1/caom/sync?'+args}
 }
 ensure(validPoint(pin.ra,pin.dec))
 const filters=[['obs_collection','ROMAN'],['filters','F158'],['calib_level',{min:3,max:3}],['dataRights','PUBLIC']]
 const request={service:'Mast.Caom.Filtered.Position',params:{
  columns:'obsid,obs_id,t_min,t_max,s_region,filters,dataRights,calib_level,proposal_type',
  filters:filters.map(([paramName,value])=>({paramName,values:[value]})),
  position:pin.ra+', '+pin.dec+', 0.000556'},format:'json',pagesize:cap,page:1}
 return {kind:'position',url:base+'api/v0/invoke?'+new URLSearchParams({request:JSON.stringify(request)})}
}

// A reported tile center can differ substantially from the actual coadd.
// Project its four corners onto the tangent plane before testing membership.
export function contains(pin,stcs){
 ensure(typeof stcs==='string'&&stcs.length<500&&validPoint(pin.ra,pin.dec))
 const [shape,...coords]=stcs.trim().split(/\s+/)
 ensure(shape==='POLYGON'&&coords.length===8)
 const rad=Math.PI/180,d0=pin.dec*rad
 const p=[]
 for(let i=0;i<8;i+=2){
  const ra=Number(coords[i]),dec=Number(coords[i+1])
  ensure(validPoint(ra,dec))
  const a=(ra-pin.ra)*rad,d=dec*rad,c=Math.cos(d)
  const z=Math.sin(d0)*Math.sin(d)+Math.cos(d0)*c*Math.cos(a)
  if(z<0.999)return false
  p.push([c*Math.sin(a)/z,(Math.cos(d0)*Math.sin(d)-Math.sin(d0)*c*Math.cos(a))/z])
 }
 const signs=p.map(([x,y],i)=>x*p[(i+1)%4][1]-y*p[(i+1)%4][0])
 ensure(Math.abs(signs.reduce((a,b)=>a+b,0))>1e-10)
 return signs.every(t=>t>=0)||signs.every(t=>t<=0)
}

export function readProducts(raw,request,pin){
 const r=JSON.parse(raw)
 ensure(Array.isArray(r.data)&&r.data.length<=cap)
 const tap=request.kind==='cells'
 if(tap)ensure(columns.every((c,i)=>r.info?.[i]?.name===c))
 else{
  const empty=r.data.length===0&&r.paging?.page===0&&r.paging?.rowsFiltered===0
  ensure(request.kind==='position'&&r.status==='COMPLETE'&&(r.paging?.page===1||empty)&&r.paging.rows===r.data.length)
 }
 const accepted=new Map()
 let rejected=0
 for(const v of r.data){
  try{
   let key,start,end,version,polygon
   if(tap){
    ensure(Array.isArray(v)&&v.length===5)
    const [pid,t0,t1,ver,bounds]=v
    ensure(typeof pid==='string'&&pid.endsWith('-PRODUCT')&&typeof ver==='string'&&/^\d{1,3}(\.\d{1,3}){1,3}$/.test(ver))
    key=pid.slice(0,-8);start=t0;end=t1;version=ver;polygon=bounds
    ensure(request.cells.includes(key.split('_')[3]))
   }else{
    ensure(v.filters==='F158'&&v.dataRights==='PUBLIC'&&v.calib_level===3&&typeof v.obs_id==='string')
    key=v.obs_id;start=v.t_min;end=v.t_max;version=null;polygon=v.s_region
   }
   const product=key+'_coadd.asdf'
   productUrl(product)
   ensure(Number.isFinite(start)&&Number.isFinite(end)&&start>=60000&&end>=start&&end<100000)
   if(!contains(pin,polygon))continue
   const name=product+'|'+version
   const old=accepted.get(name)
   if(old)ensure(old.start===start&&old.end===end)
   else accepted.set(name,{product,start,end,version})
  }catch{rejected++}
 }
 return {rows:[...accepted.values()],returned:r.data.length,rejected,
  limited:r.data.length===cap||!tap&&(r.paging.pagesFiltered>1||r.paging.rowsFiltered>r.data.length)}
}

function compare(a,b){
 const u=a.version?.split('.').map(Number)||[],v=b.version?.split('.').map(Number)||[]
 for(let i=0;i<Math.max(u.length,v.length);i++)if((u[i]||0)!==(v[i]||0))return (v[i]||0)-(u[i]||0)
 return b.start-a.start||b.product.localeCompare(a.product)
}
// A new result cannot erase the frozen fallback. Always use a product at
// most once and favor a separate observing day for the second attempt.
export function priorProducts(live,indexed,observed){
 const before=Date.parse(observed)/86400000+40587
 const options=new Map()
 const later=new Set(live.filter(t=>t.end>=before).map(t=>t.product))
 for(const t of [...live,...indexed]){
  if(Number.isFinite(t.end)&&t.end<before&&!later.has(t.product)&&!options.has(t.product))options.set(t.product,t)
 }
 const all=[...options.values()].sort(compare)
 const first=all[0],other=first&&all.find(t=>Math.floor(t.start)!==Math.floor(first.start))
 return [first,other||all[1]].filter(Boolean)
}
