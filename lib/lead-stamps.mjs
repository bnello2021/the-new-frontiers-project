/** Strict, bounded reader for the four-HDU uncompressed Rubin alert format.
 * Accept only known units, shape and sky coordinates. This is a screening
 * aperture at the selected peak. It does not perform motion photometry.
 */
import {crc32,deflateSync,inflateSync} from 'node:zlib'
import {separation} from './rubin-geometry.mjs'
import {round,sha} from './lead-core.mjs'

export const planes=['Science','Template','Difference']
export function ensure(ok){if(!ok)throw Error('Unsupported public image')}
const pad=n=>Math.ceil(n/2880)*2880
function hdu(buf,start,expected,bits){
 const header=Object.create(null)
 let offset=start
 for(;offset<start+2880*4&&offset+80<=buf.length;offset+=80){
  const name=buf.toString('ascii',offset,offset+8).trim()
  if(name==='END')break
  if(buf[offset+8]!==61)continue
  const value=buf.toString('ascii',offset+10,offset+80).split('/')[0].trim()
  ensure(!Object.hasOwn(header,name))
  header[name]=value.startsWith("'")?value.slice(1,-1).trim():value==='T'?true:Number(value)
 }
 ensure(offset+80<=buf.length&&buf.toString('ascii',offset,offset+8).trim()==='END')
 if(expected)ensure(header.XTENSION==='IMAGE'&&header.EXTNAME===expected)
 else ensure(header.SIMPLE===true&&header.BUNIT==='nJy')
 ensure(header.BITPIX===bits&&header.NAXIS===2&&(header.BZERO??0)===0&&(header.BSCALE??1)===1)
 const n=header.NAXIS1
 ensure(n===header.NAXIS2&&Number.isInteger(n)&&n>=5&&n<=96)
 const pos=pad(offset+80),end=pos+pad(4*n*n)
 ensure(end<=buf.length)
 const data=bits===32?new Uint32Array(n*n):new Float32Array(n*n)
 for(let i=0;i<data.length;i++)data[i]=bits===32?buf.readUInt32BE(pos+4*i):buf.readFloatBE(pos+4*i)
 return {header,n,data,end}
}

export function decodeStamp(bytes,row){
 ensure(Buffer.isBuffer(bytes)&&bytes.length<=262144)
 const {header:h,n,data,end}=hdu(bytes,0,null,-32)
 const variance=hdu(bytes,end,'UNCERT',-32)
 const mask=hdu(bytes,variance.end,'MASKPLANE',32)
 const psf=hdu(bytes,mask.end,'PSFIMAGE',-32)
 ensure(mask.n===n&&variance.n===n&&variance.header.UTYPE==='VarianceUncertainty'&&psf.end===bytes.length)
 ensure(h.WCSAXES===2&&h.CDELT1===1&&h.CDELT2===1&&n>=25)
 // Rubin's current cutouts omit CTYPE/CUNIT. Reject incompatible explicit coordinates.
 ensure((h.CUNIT1??'deg')==='deg'&&(h.CUNIT2??'deg')==='deg')
 ensure((h.CTYPE1??'RA---TAN')==='RA---TAN'&&(h.CTYPE2??'DEC--TAN')==='DEC--TAN')
 ensure([h.CRVAL1,h.CRVAL2,h.CRPIX1,h.CRPIX2].every(Number.isFinite))
 ensure(separation({ra:h.CRVAL1,dec:h.CRVAL2},row)<0.001)
 const x=h.CRPIX1-1,y=h.CRPIX2-1
 ensure(Math.min(x,y,n-1-x,n-1-y)>=12)
 const [a,b,c,d]=[h.PC1_1,h.PC1_2,h.PC2_1,h.PC2_2].map(v=>v*3600)
 const det=a*d-b*c
 ensure(Math.abs(det)>0.032&&Math.abs(det)<0.05&&Math.max(...[a,b,c,d].map(Math.abs))<=0.23)
 const usable=i=>Number.isFinite(data[i])&&Number.isFinite(variance.data[i])&&variance.data[i]>0&&
  (mask.data[i]===0||mask.data[i]===32)
 const disk=[],ring=[]
 let nDisk=0,nRing=0
 for(let i=0;i<n*n;i++){
  const r=Math.hypot((i%n)-x,Math.floor(i/n)-y)
  if(r<=4){nDisk++;if(usable(i))disk.push(i)}
  else if(r>=9&&r<12){nRing++;if(usable(i))ring.push(i)}
 }
 const sum=(array,field)=>array.reduce((v,i)=>v+field[i],0)
 const sky=ring.length?sum(ring,data)/ring.length:null
 const enough=disk.length===nDisk&&ring.length>=nRing*0.9
 const stats={diskPixels:disk.length,ringPixels:ring.length,maskedDisk:nDisk-disk.length,maskedRing:nRing-ring.length,
  skyNjyPerPixel:round(sky),apertureNjy:enough?round(sum(disk,data)-disk.length*sky):null,
  errorNjy:enough?round(Math.sqrt(sum(disk,variance.data)+(disk.length/ring.length)**2*sum(ring,variance.data))):null}
 function sample(east,north){
  const u=Math.round(x+(d*east-b*north)/det),v=Math.round(y+(a*north-c*east)/det)
  const i=u+n*v
  return u>=0&&v>=0&&u<n&&v<n&&usable(i)?data[i]:null
 }
 return {sample,stats,xy:[x,y],cd:[a,b,c,d],size:n}
}

export function stampTriplet(frames){
 const first=frames[0]
 ensure(frames.length===3&&frames.every(f=>f.size===first.size&&
  f.cd.every((v,i)=>Math.abs(v-first.cd[i])<1e-6)&&f.xy.every((v,i)=>Math.abs(v-first.xy[i])<0.0001)))
 return Object.fromEntries(planes.map((label,i)=>[label,frames[i].stats]))
}

// Tiny RGB PNGs have no EXIF, text, coordinates, filenames or links.
// An identical array of pixels is supplied to both independent readers.
function chunk(type,bytes){
 const head=Buffer.from(type,'ascii')
 const out=Buffer.alloc(bytes.length+12)
 out.writeUInt32BE(bytes.length,0)
 head.copy(out,4)
 bytes.copy(out,8)
 out.writeUInt32BE(crc32(bytes,crc32(head)),bytes.length+8)
 return out
}
function png(width,height,data){
 const hdr=Buffer.alloc(13)
 hdr.writeUInt32BE(width,0)
 hdr.writeUInt32BE(height,4)
 hdr[8]=8
 hdr[9]=2
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),
  chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))])
}
const clamp=x=>Math.min(1,Math.max(0,x))
const mix=(a,b,t)=>a.map((x,i)=>Math.round(x+clamp(t)*(b[i]-x)))
function scale(series,signed){
 const values=series.flat().filter(Number.isFinite).sort((a,b)=>a-b)
 ensure(values.length>=256)
 const p=f=>values[Math.floor((values.length-1)*f)]
 const lo=p(0.02),hi=p(0.995),extent=Math.max(Math.abs(lo),Math.abs(hi),1e-10)
 return {range:signed?[-extent,extent]:[lo,hi],
  color:v=>signed?mix([31,39,52],v<0?[67,188,235]:[255,160,83],Math.abs(v)/extent):
   mix([13,21,36],[255,252,228],Math.asinh(5*clamp((v-lo)/(hi-lo||1)))/Math.asinh(5))}
}
const side=136,gap=6
const grid=panel=>Array.from({length:side*side},(_,i)=>
 panel.sample((0.5-(i%side+0.5)/side)*4.4,(0.5-(Math.floor(i/side)+0.5)/side)*4.4))

// Only our own saved RGB strip is eligible. Verify its digest, fixed
// PNG framing, compression bound and unfiltered rows before copying.
function copyRubin(field,bytes,stride){
 const width=3*side+2*gap,line=1+3*width
 ensure(field.width===width&&field.height===side&&field.arcsec===4.4&&field.format==='image/png'&&
  field.panels.join('|')===planes.join('|')&&field.ranges.length===3&&
  field.ranges.every(r=>r.length===2&&r.every(Number.isFinite))&&field.base64.length<=320000)
 const file=Buffer.from(field.base64,'base64')
 ensure(file.length===field.bytes&&file.length>57&&sha(file)===field.sha256)
 const expected=png(width,side,Buffer.alloc(0))
 ensure(file.subarray(0,33).equals(expected.subarray(0,33))&&file.subarray(-12).equals(expected.subarray(-12)))
 const compressed=file.subarray(41,-16)
 ensure(file.subarray(33,-12).equals(chunk('IDAT',compressed)))
 const src=inflateSync(compressed,{maxOutputLength:line*side})
 ensure(src.length===line*side)
 for(let y=0;y<side;y++){
  ensure(src[y*line]===0)
  src.copy(bytes,y*stride+1+3*(side+gap),y*line+1,(y+1)*line)
 }
}
function draw(samples,scales,saved){
 const n=samples.length+(saved?3:0)
 ensure(n===3||n===4)
 const width=side*n+gap*(n-1),stride=1+3*width
 const bytes=Buffer.alloc(stride*side)
 if(saved)copyRubin(saved,bytes,stride)
 for(let k=0;k<samples.length;k++){
  const colors=new Map()
  for(let i=0;i<side*side;i++){
   const v=samples[k][i]
   if(!colors.has(v))colors.set(v,v===null?[82,78,91]:scales[k].color(v))
   bytes.set(colors.get(v),1+Math.floor(i/side)*stride+(k*(side+gap)+(i%side))*3)
  }
 }
 const file=png(width,side,bytes)
 return {format:'image/png',width,height:side,arcsec:4.4,panels:[...n===4?['Roman F158']:[],...planes],
  ranges:[...scales.map(s=>s.range),...saved?.ranges||[]],sha256:sha(file),bytes:file.length,base64:file.toString('base64')}
}
export function plate(frames,roman){
 ensure(frames.length===3)
 const samples=[...roman?[roman]:[],...frames].map(grid)
 const shared=scale(samples.slice(-3,-1),false)
 return draw(samples,[...roman?[scale([samples[0]],false)]:[],shared,shared,scale([samples.at(-1)],true)])
}
// A second pass can add Roman pixels without another broker download,
// repeating the aperture calculation or rescaling any of the three panels.
export function addRomanPanel(field,roman){
 const pixels=grid(roman)
 return draw([pixels],[scale([pixels],false)],field)
}
