// Stable slugs are shared by the browser, HTTP and MCP clients.
// Coverage describes what this project has in hand, not what an archive offers.
export const observatories=[
 {id:'roman',label:'Roman',name:'Nancy Grace Roman Space Telescope',aliases:['Roman','Nancy Grace Roman','Roman Space Telescope'],
  coverage:'images',archive:'https://archive.stsci.edu/missions-and-data/roman',provider:'MAST',
  note:'Inspect the same field on two dates. Our image experiments use Roman commissioning data from programs 1084 and 1049.',
  example:'RF0012',action:'Compare two visits',path:'/experiments#sky'},
 {id:'jwst',label:'Webb',name:'James Webb Space Telescope',aliases:['JWST','Webb','James Webb','James Webb Space Telescope'],
  coverage:'catalog',archive:'https://archive.stsci.edu/missions-and-data/jwst',provider:'MAST',
  note:'We matched positions from the COSMOS-Web lens catalog to Roman images. The catalog supplies positions and sizes. Roman supplies the pixels.',
  example:'RF0011',action:'Inspect the catalog match',path:'/experiments#catalog-test'},
 {id:'hst',label:'Hubble',name:'Hubble Space Telescope',aliases:['HST','Hubble','Hubble Space Telescope'],
  coverage:'references',archive:'https://archive.stsci.edu/missions-and-data/hst',provider:'MAST',
  note:'Compare views of stellar nurseries taken years apart, or follow measurements of stars moving across the COSMOS field.',example:'RF0011'},
 {id:'euclid',label:'Euclid',name:'Euclid',aliases:['Euclid'],
  coverage:'references',archive:'https://irsa.ipac.caltech.edu/Missions/euclid.html',provider:'IRSA',
  note:'See how researchers checked a distant galaxy candidate across two telescopes and applied a lens finder trained on Euclid data.',example:'RF0003'},
 {id:'gaia',label:'Gaia',name:'Gaia',aliases:['Gaia'],
  coverage:'references',archive:'https://gea.esac.esa.int/archive/',provider:'ESA',
  note:'Follow studies that combine stellar motions with infrared images to identify stars in Orion and test possible companions.',example:'RF0005'},
 {id:'kepler',label:'Kepler',name:'Kepler Space Telescope',aliases:['Kepler','Kepler Space Telescope'],
  coverage:'references',archive:'https://archive.stsci.edu/missions-and-data/kepler',provider:'MAST',
  note:'Check whether a nearby star could change which star appears to host a planet in a Kepler transit.',example:'RF0488'},
 {id:'rubin',label:'Rubin',name:'Vera C. Rubin Observatory',aliases:['Rubin','Vera C Rubin','Vera C Rubin Observatory','LSST'],
  coverage:'alerts',archive:'https://rubinobservatory.org/for-scientists/data-products/alerts-and-brokers',provider:'Rubin alert',
  note:'Follow public LSST alerts from Fink and ALeRCE. Check how closely a detection lines up with a Roman catalog position or an image grid. A match needs review.',example:'RF0820',action:'Open live alerts',path:'/rubin'},
 {id:'mayall',label:'Mayall / DESI',name:'Mayall Telescope · DESI',aliases:['DESI','Mayall','Mayall Telescope','Mayall DESI'],
  coverage:'references',archive:'https://data.desi.lbl.gov/doc/access/',provider:'DESI',
  note:'Compare quasar spectra from the DESI instrument on the Mayall Telescope with infrared spectra from Roman.',example:'RF0001'},
 {id:'tess',label:'TESS',name:'Transiting Exoplanet Survey Satellite',aliases:['TESS','Transiting Exoplanet Survey Satellite'],
  coverage:'references',archive:'https://archive.stsci.edu/missions-and-data/tess',provider:'MAST',
  note:'Explore a deposited analysis that brings several missions together to check possible planets.',example:'RF0257'},
 {id:'spherex',label:'SPHEREx',name:'SPHEREx',aliases:['SPHEREx'],
  coverage:'references',archive:'https://irsa.ipac.caltech.edu/spherex-archive-documentation/spherex-data-access/',provider:'IRSA',
  note:'Find a deposited study of spectral backgrounds in the Galactic plane and a comparison of possible planets.',example:'RF0273'}
]
export const coverageLabels={alerts:'Live alerts',images:'Image collection',catalog:'Catalog comparison',references:'Linked research'}
export const byObservatory=Object.fromEntries(observatories.map(o=>[o.id,o]))
export const observatoryOptions=[['multiple','2+ telescopes'],...observatories.map(o=>[o.id,o.label])]
export const validObservatories=ids=>Array.isArray(ids)&&ids.length>0&&ids.length===new Set(ids).size&&ids.every(id=>typeof id==='string'&&Object.hasOwn(byObservatory,id))
export const matchesObservatory=(r,id)=>!id||(id==='multiple'?r.observatories?.length>1:r.observatories?.includes(id))

// One map-pin parser serves the directory, the record API and target generation.
export const rubinLatitude=-30.244633333333333
export const rubinAltitude=dec=>90-Math.abs(dec-rubinLatitude)
export function romanMapPin(entry){
 const m=entry.note?.match(/Map position ([\d.]+)°, ([+−-]?[\d.]+)°/)
 if(!entry.observatories.includes('roman')||!m)return null
 const ra=Number(m[1]),dec=Number(m[2].replace('−','-'))
 return {id:entry.id,ra,dec,visible:rubinAltitude(dec)>0,topics:entry.topics,...entry.topics.includes('solar-system')?{moving:true}:{}}
}
