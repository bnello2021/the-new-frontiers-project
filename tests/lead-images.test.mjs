import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {decodeStamp,plate,stampTriplet} from '../lib/lead-stamps.mjs'
import {expand} from '../lib/lead-roman.mjs'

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
