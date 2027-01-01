/** A narrow reader for the public commissioning layout described in R19.
 * Byte slices only. Refuse unfamiliar schemas and unsupported rotations.
 */
import {pixel} from './rubin-geometry.mjs'
import {round,sha} from './lead-core.mjs'
import {ensure} from './lead-stamps.mjs'

const blockBytes=4194304
const width=5000
export function productUrl(product){
 ensure(/^r\d{5}_p_v\d{14}_\d{3}[mp]\d{2}x\d{2}y\d{2}_f158_coadd\.asdf$/.test(product))
 return 'https://mast.stsci.edu/search/roman/api/v0.1/retrieve_product?product_name='+product
}

// A single ASDF lz4 block with a little-endian length prefix. Copy one
// byte at a time for overlapping matches. Check all bounds before writing.
export function expand(bytes){
 ensure(bytes.length>=5&&bytes.length<=4210780&&bytes.readUInt32LE(0)===blockBytes)
 const dst=Buffer.alloc(blockBytes)
 let s=4,d=0
 function length(base){
  if(base!==15)return base
  let n=base
  for(;;){
   ensure(s<bytes.length)
   const v=bytes[s++]
   n+=v
   if(v!==255)return n
  }
 }
 while(s<bytes.length){
  const token=bytes[s++],n=length(token>>>4)
  ensure(d+n<=blockBytes&&s+n<=bytes.length)
  bytes.copy(dst,d,s,s+n)
  d+=n
  s+=n
  if(s===bytes.length)break
  ensure(s+2<=bytes.length)
  const back=bytes.readUInt16LE(s)
  s+=2
  const count=4+length(token&15)
  ensure(back>0&&back<=d&&d+count<=blockBytes)
  for(let k=0;k<count;k++,d++)dst[d]=dst[d-back]
 }
 ensure(d===blockBytes)
 return dst
}

function transform(header){
 const w={}
 ensure(header.includes('rotation_matrix:\n      - [-1.0, 0.0]\n      - [0.0, 1.0]'))
 ensure(header.includes('source: 0\n    datatype: float32\n    byteorder: little\n    shape: [5000, 5000]'))
 ensure(header.includes('source: 2\n    datatype: uint32\n    byteorder: little\n    shape: [1, 5000, 5000]'))
 for(const field of ['x_ref','y_ref','ra_ref','dec_ref','orientation_ref','pixel_scale_ref']){
  const match=[...header.matchAll(new RegExp('^      '+field+': ([^\\n]+)','gm'))]
  ensure(match.length===1&&Number.isFinite(Number(match[0][1])))
  w[field]=Number(match[0][1])
 }
 ensure(w.ra_ref>=0&&w.ra_ref<=360&&Math.abs(w.dec_ref)<90&&
  Math.abs(w.orientation_ref-360*Math.round(w.orientation_ref/360))<1e-8&&
  Math.abs(w.pixel_scale_ref*3600-0.055)<1e-6)
 return w
}

function blockHeader(buf){
 ensure(buf.subarray(0,6).equals(Buffer.from([211,66,76,75,0,48]))&&
  buf.toString('ascii',10,14)==='lz4\0'&&buf.readBigUInt64BE(30)===100000000n)
}
export async function readRoman(candidate,row,fetchRange){
 const url=productUrl(candidate.product)
 const provenance=[]
 let size
 const get=async(start,n)=>{
  ensure(Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(n)&&n>0&&n<=4210780)
  const reply=await fetchRange(url,start,n)
  if(size===undefined)size=reply.size
  ensure(Number.isSafeInteger(size)&&size===reply.size&&size>200000&&start+n<=size&&reply.bytes.length===n)
  provenance.push({start,bytes:n,sha256:sha(reply.bytes)})
  return reply.bytes
 }
 const start=await get(0,65536)
 ensure(start.toString('ascii',0,5)==='#ASDF')
 const tail=await get(size-1024,1024)
 const idx=tail.lastIndexOf('#ASDF BLOCK INDEX')
 ensure(idx>=0)
 const offsets=Array.from(tail.toString('ascii',idx).matchAll(/^- (\d+)$/gm),m=>Number(m[1]))
 ensure(offsets.length>=4&&offsets.every((v,i)=>v<size&&v>(offsets[i-1]||0)))
 ensure(offsets[0]>=65536&&offsets[0]<350000&&offsets[3]-offsets[2]<=3800000)
 const more=await get(65536,offsets[0]+96-65536)
 const head=Buffer.concat([start,more])
 const w=transform(head.toString('utf8',0,offsets[0]))
 const origin=pixel(w,row)
 ensure(origin)
 const cx=Math.round(origin.x),cy=Math.round(origin.y),radius=56
 ensure(Math.min(cx,cy,width-1-cx,width-1-cy)>=radius)
 const at=(x,y)=>4*(x+y*width)
 const low=Math.floor(at(cx-radius,cy-radius)/blockBytes)
 const high=Math.floor(at(cx+radius,cy+radius)/blockBytes)
 ensure(high<=22&&high-low<=1)
 blockHeader(head.subarray(offsets[0]))
 const context=await get(offsets[2],offsets[3]-offsets[2])
 blockHeader(context)
 async function layer(isContext){
  const base=offsets[isContext?2:0]
  let cursor=54
  const blocks=[]
  for(let j=0;j<=high;j++){
   const h=isContext?context.subarray(cursor,cursor+8):j===0?head.subarray(base+cursor,base+cursor+8):await get(base+cursor,8)
   const n=h.readUInt32BE(0)
   ensure(n>=5&&n<=4210780&&h.readUInt32LE(4)===blockBytes&&base+cursor+4+n<=offsets[isContext?3:1])
   if(j>=low){
    const packed=isContext?context.subarray(cursor+4,cursor+4+n):await get(base+cursor+4,n)
    ensure(packed.length===n)
    blocks.push(expand(packed))
   }
   cursor+=4+n
  }
  return Buffer.concat(blocks)
 }
 const mask=await layer(true),science=await layer(false)
 const value=(x,y)=>{
  if(Math.abs(x-cx)>radius||Math.abs(y-cy)>radius)return null
  const i=at(x,y)-low*blockBytes
  const flux=science.readFloatLE(i)
  return mask.readUInt32LE(i)&&Number.isFinite(flux)?flux:null
 }
 let good=0
 for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++)if(value(cx+k,cy+j)!==null)good++
 ensure(good>=20&&value(cx,cy)!==null)
 const sample=(east,north)=>{
  const p=pixel(w,{ra:row.ra+east/(3600*Math.cos(row.dec*Math.PI/180)),dec:row.dec+north/3600})
  return p?value(Math.round(p.x),Math.round(p.y)):null
 }
 return {sample,info:{...candidate,url,size,center:[round(origin.x,5),round(origin.y,5)],
  centralCoverage:good,centralPixels:25,ranges:provenance}}
}
