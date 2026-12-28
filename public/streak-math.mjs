/** Independent display reconstruction from the public NPY pairs and locked line parameters. */
export function readPatch(body,p,index){
 const bytes=new Uint8Array(body),v=new DataView(body)
 if(v.getUint8(0)!==147||String.fromCharCode(...bytes.slice(1,6))!=='NUMPY'||bytes[6]!==1)throw Error('Unexpected array format')
 const start=10+v.getUint16(8,true)
 const header=new TextDecoder().decode(bytes.slice(10,start))
 if(!header.includes("'<f4'")||!header.includes('(2, 128, 128)')||!header.includes("'fortran_order': False")||start+2*128*128*4!==bytes.length)throw Error('Unexpected array shape')
 if(![p.x,p.y].every(n=>Number.isInteger(n)&&n>=14&&n<=113)||![0,1].includes(index))throw Error('Invalid patch')
 const a=[]
 for(let y=-14;y<=14;y++)for(let x=-14;x<=14;x++){
  const i=(index*128+127-(p.y+y))*128+(p.x+x)
  const value=v.getFloat32(start+4*i,true)
  if(!Number.isFinite(value))throw Error('Incomplete patch')
  a.push(value)
 }
 return a
}
export function reconstruct(samples,row){
 const {line,original,corrected}=row
 const radians=line.angle*Math.PI/180
 const u=Math.cos(radians),v=Math.sin(radians)
 return samples.map((value,i)=>{
  const x=i%29-14,y=Math.floor(i/29)-14,r2=x*x+y*y
  const normal=y*u-x*v-line.offset
  const stripe=(line.height||0)*Math.exp(-.5*(normal/line.width)**2)
  return {x,y,r2,raw:value,before:value-original.sky,model:stripe,after:value-corrected.sky-(line.accepted?stripe:0)}
 })
}
export const median=a=>{
 const b=a.slice().sort((x,y)=>x-y),i=Math.floor(b.length/2)
 return b.length%2?b[i]:(b[i-1]+b[i])/2
}
export function metrics(pixels,key){
 const aperture=pixels.filter(p=>p.r2<=9)
 const core=pixels.filter(p=>p.r2<=25)
 const total=(a,fn)=>a.reduce((s,p)=>s+fn(p),0)
 const weight=p=>Math.max(0,p[key])
 const mass=total(aperture,weight)
 const centroid=mass>0?['x','y'].map(d=>total(aperture,p=>p[d]*weight(p))/mass):null
 const profile=p=>Math.exp(-.5*p.r2/1.25**2),sum=total(core,profile)
 const coefficient=total(core,p=>p[key]*profile(p))*sum/total(core,p=>profile(p)**2)
 return {aperture:total(aperture,p=>p[key]),centroid,coefficient,residualRMS:Math.sqrt(total(core,p=>(p[key]-coefficient*profile(p)/sum)**2)/core.length)}
}
