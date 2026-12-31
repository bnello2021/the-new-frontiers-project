// The J2000 grid convention and zero-based native rows agree with research/scenes.py.
// RA increases toward decreasing x. Do not use a circle as proof of coverage.
const rad=Math.PI/180,deg=1/rad
const rounded=(x,n=8)=>Number(x.toFixed(n))
export const validPoint=(ra,dec)=>Number.isFinite(ra)&&ra>=0&&ra<360&&Number.isFinite(dec)&&Math.abs(dec)<=90

export function separation(a,b){
 const h=Math.sin((b.dec-a.dec)*rad/2)**2+Math.cos(a.dec*rad)*Math.cos(b.dec*rad)*Math.sin((b.ra-a.ra)*rad/2)**2
 return 7200*deg*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))))
}
export function sky(w,x,y){
 const a=w.ra_ref*rad,d=w.dec_ref*rad
 const u=-(x-w.x_ref)*w.pixel_scale_ref*rad,v=(y-w.y_ref)*w.pixel_scale_ref*rad
 const q=Math.cos(d)-v*Math.sin(d)
 return {ra:rounded(((a+Math.atan2(u,q))*deg+360)%360),dec:rounded(Math.atan2(Math.sin(d)+v*Math.cos(d),Math.hypot(u,q))*deg)}
}
export function pixel(w,point){
 const d=point.dec*rad,d0=w.dec_ref*rad,da=(point.ra-w.ra_ref)*rad
 const z=Math.sin(d0)*Math.sin(d)+Math.cos(d0)*Math.cos(d)*Math.cos(da)
 if(z<=0)return null
 const scale=deg/(z*w.pixel_scale_ref)
 const x=w.x_ref-Math.cos(d)*Math.sin(da)*scale
 const y=w.y_ref+(Math.cos(d0)*Math.sin(d)-Math.sin(d0)*Math.cos(d)*Math.cos(da))*scale
 return x>=-0.5&&x<4999.5&&y>=-0.5&&y<4999.5?{x,y}:null
}
export function crossmatch(point,targets){
 if(!validPoint(point.ra,point.dec))throw Error('Invalid sky coordinates')
 const records=[]
 for(const t of targets.positions){
  if(!t.visible)continue
  const arcsec=separation(point,t)
  if(arcsec<=targets.radiusArcsec)records.push({id:t.id,arcsec:rounded(arcsec,4),...(t.moving?{moving:true}:{})})
 }
 records.sort((a,b)=>a.arcsec-b.arcsec||a.id.localeCompare(b.id))
 const fields=[]
 for(const grid of targets.grids){
  if(!grid.visible)continue
  const xy=pixel(grid.wcs,point)
  if(!xy)continue
  const contains=([x,y])=>xy.x>=x-.5&&xy.x<x+127.5&&xy.y>=y-.5&&xy.y<y+127.5
  const crop=grid.crops.find(contains)
  const candidate=grid.catalogCrops?.find(contains)
  const code=n=>String(n).padStart(4,'0')
  fields.push({section:grid.id,x:rounded(xy.x,3),y:rounded(xy.y,3),cell:grid.cell,program:grid.program,
   ...candidate?{catalogCutout:candidate[2]}:{},
   ...crop?{cutout:grid.id+'-'+code(crop[0])+'-'+code(crop[1])}:{}})
 }
 return {records,fields}
}
