import {icon,esc,bookmark,date,arrow} from './ui.mjs'
import {labels} from './settings.mjs'
export const photos=[
 ['orion-nebula','Orion Nebula','Clouds of orange dust surround the blue-white center of the Orion Nebula.'],
 ['galactic-center','Galactic Center','Hundreds of thousands of stars crowd the view toward the Milky Way’s center.'],
 ['portrait-of-a-galaxy-in-flux','Fornax A','Shells of stars spread around Fornax A and its companion, NGC 1317.'],
 ['abell-3128','Abell 3128','Galaxies in the direction of the Abell 3128 cluster.']
]
const art={...Object.fromEntries(photos.map(([key,name,alt])=>[key,[name,alt]])),
 'bent-light':['Abell 3128','A blue arc curls around a bright foreground galaxy.'],
 'spirals':['Abell 3128','Two spiral galaxies in a wide Roman field.'],
 'protostar':['Orion Nebula','Protostar HOPS 99 and surrounding dust.'],
 'ngc1317':['NGC 1317','A close view of spiral galaxy NGC 1317.']}
const featured={
 all:[
  [21,'bent-light','Dark matter','Mapping unseen mass behind Abell 3128'],
  [25,'galactic-center','Stars','A census of 57.5 million sources in the Milky Way'],
  [15,'spirals','AI in research','How AI searched 13 million views for cosmic lenses']
 ],
 'dark-matter':[
  [12,'bent-light','Machine learning','Training a lens finder with simulated arcs'],
  [21,'abell-3128','Weak lensing','Reading the distortions of distant galaxies'],
  [10,'galactic-center','Microlensing','Eight flashes with an uncertain origin']],
 exoplanets:[
  [226,'galactic-center','Data set E','Return to Kepler’s planet-hunting field'],
  [11,'protostar','Planet formation','What Roman sees around newborn stars'],
  [52,'orion-nebula','Community code','Searching for planets around white dwarfs']],
 galaxies:[
  [3,'spirals','Early galaxies','How bright was the universe at cosmic dawn?'],
  [2,'ngc1317','RomanXYZ','A galaxy concentration takes shape'],
  [19,'portrait-of-a-galaxy-in-flux','Spectroscopy','What makes a little red dot?']],
 stars:[
  [5,'orion-nebula','Star formation','Which stars belong to Orion?'],
  [25,'galactic-center','Photometry','A reference catalog for a crowded sky'],
  [11,'protostar','Young stars','Disks and the gas that flows away from them']],
 transients:[
  [10,'galactic-center','Short events','Eight brief brightenings in a sea of stars'],
  [45,'portrait-of-a-galaxy-in-flux','RAPID','How a changing source becomes an alert'],
  [228,'spirals','Data set G','Two visits to the COSMOS field']],
 'solar-system':[
  [4,'orion-nebula','Comet C/2024 R4','Tracing a distant comet’s escaping dust'],
  [232,'galactic-center','Data set K','Where to start a moving-object search'],
  [53,'spirals','Software','Connecting detections into possible tracks']],
 cosmology:[
  [3,'spirals','Cosmic dawn','Roman and Euclid see a bright early candidate'],
  [23,'bent-light','Strong lensing','A cluster hidden behind another cluster'],
  [26,'portrait-of-a-galaxy-in-flux','Distances','Measuring the distance to a Fornax dwarf']],
 instruments:[
  [27,'abell-3128','Software','How to explore images larger than memory'],
  [235,'protostar','Calibration','Measuring the effects of ice'],
  [239,'galactic-center','Data set R','What happened before the telescope was focused?']]
}
export const featuredIds=key=>(featured[key]||featured.all).map(x=>'RF'+String(x[0]).padStart(4,'0'))
export function cardGrid(key,rows,bookmarks=new Set()){
 return featured[key].map(([n,src,topic,title],i)=>{
  const r=rows[n-1],label=art[src][0],alt=art[src][1]
  return `<article class="story"><div class="art"><img width="760" height="428" src="/assets/${src}.jpg" alt="${alt}" loading="${i?'lazy':'eager'}"><small class="credit" title="Illustration from Roman’s first images">${label}</small>${bookmark(r,bookmarks.has(r.id))}</div>
   <div class="storytext"><div class="meta"><span class="tone">${topic}</span> <span class="tiny-dot"></span> ${r.date?date(r.date):esc(r.ref)}</div>
   <h3><a href="/library?record=${r.id}" data-record="${r.id}">${esc(title)}</a> ${icon('diagonal',19)}</h3></div></article>`
 }).join('')
}
export function photoCredit(n){
 const [slug,caption]=photos[n]
 return `<a href="https://science.nasa.gov/asset/roman/${slug}/" class="photo-location" target="_blank" rel="noreferrer" aria-label="Roman image and NASA credits for ${caption}">${icon('cross',18)} Roman · ${caption}</a><span class="photo-no">0${n+1} <span>/ 04</span></span>`
}
