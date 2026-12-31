import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {strict as assert} from 'node:assert'
import {rubinLatitude as latitude,rubinAltitude as transit,romanMapPin} from '../public/observatories.mjs'
import {site} from '../public/settings.mjs'
import {sky,validPoint,separation} from '../lib/rubin-geometry.mjs'

const json=name=>JSON.parse(read(name+'.json','utf8'))
const positions=json('public/data/catalog').map(romanMapPin).filter(Boolean)
assert(positions.every(p=>validPoint(p.ra,p.dec)))
const sources={...json('research/sources'),...json('research/sector-sources')}
const inventory=json('public/data/sky-inventory')
const grids=['P1','P2','P3','C1','C2','C3'].map(id=>{
 const first=sources[id+'0'],second=sources[id+'1']
 assert.deepEqual(first.wcs,second.wcs)
 const wcs=first.wcs,center=sky(wcs,2499.5,2499.5),cell=first.name.split('_')[3]
 const program=parseInt(first.name.slice(1,6),10)
 const products=inventory.items.filter(r=>r.section===id)
 assert(products.length&&products.every(r=>r.id.includes(cell)))
 const crops=(id==='C3'?[]:json('research/samples/'+id)).map(r=>{
  assert(r.tile===id&&separation(sky(wcs,r.x+63.5,r.y+63.5),r)<.09)
  return [r.x,r.y]
 })
 const catalogCrops=id==='C3'?json('public/data/sector-catalog').records.map(r=>{
  assert(/^COSJ\d{6}\+\d{6}$/.test(r.code))
  assert(separation(sky(wcs,r.origin[0]+r.center[0],r.origin[1]+r.center[1]),r)<.09)
  return [...r.origin,r.code]
 }):[]
 const query="SELECT TOP 1001 productid,producturi,timmin,timmax,prvversion FROM dbo.CaomPlane WHERE collection='ROMAN' AND datarights='PUBLIC' AND calibrationlevel=3 AND productid LIKE 'r0"+program+"_p_v%_"+cell+"_f158%'"
 const archive='https://mast.stsci.edu/vo-tap/api/v0.1/caom/sync?'+new URLSearchParams({REQUEST:'doQuery',LANG:'ADQL',FORMAT:'json',QUERY:query})
 return {id,cell,program,center,visible:transit(center.dec)>0,wcs,crops,catalogCrops,archive,examples:[first.name,second.name]}
})
const r18=json('public/data/revisit').records.filter(r=>r.role==='target').map(({label,ra,dec})=>({label,ra,dec,maxAltitudeDeg:Number(transit(dec).toFixed(3)),visible:transit(dec)>0}))
const above=positions.filter(p=>p.visible)
const target={format:'newfrontiers.rubin-targets/1',latitude,latitudeSource:'https://rubinobservatory.org/for-scientists/rubin-101',
 scope:'Catalog map positions, not measured centroids. Geometric visibility permits a search but does not guarantee observations. Moving targets require ephemerides. Pixels are zero-based on 5000 by 5000 F158 grids. Crops are [x,y] lower left corners of archived 128-pixel samples. The catalogCrops list adds the COWLS identifier. Check context and masks at each epoch.',
 catalog:site+'/data/catalog.json',inventory:site+'/data/sky-inventory.json',radiusArcsec:2,objectSearchArcsec:3,coneArcsec:196,
 mapped:positions.length,aboveHorizon:above.length,distinctSearches:new Set(above.map(p=>p.ra+','+p.dec)).size,r18,grids,positions}
write('public/data/rubin-targets.json',JSON.stringify(target)+'\n')
console.log('Roman positions',positions.length,'above horizon',above.length,'unique cone centers',target.distinctSearches)
