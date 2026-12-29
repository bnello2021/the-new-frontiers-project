import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {groups,topics} from '../public/settings.mjs'
import assert from 'node:assert/strict'
import {extend} from './additions.mjs'
import {byObservatory,validObservatories} from '../public/observatories.mjs'
const page=read('public/archive/Roman-field-guide.html','utf8')
const original=JSON.parse(page.match(/<script type="application\/json" id="[^"]+">([\s\S]*?)<\/script>/)[1])
assert.equal(original.length,891)
const mapping={
 'dark-matter':['Lensing','Microlensing'],
 exoplanets:['Exoplanets','Exoplanets & Exoplanet Formation','Coronagraph'],
 galaxies:['Galaxies','Early galaxies','Active galaxies','Compact galaxies','Active Galaxies & Supermassive Black Holes'],
 stars:['Stars','Stellar motion','Variable stars','Dwarf stars','Stellar Populations','Stellar Physics','Binaries','Gas, dust and star formation','Interstellar Medium'],
 transients:['Transients','Time series','Variable stars','Microlensing'],
 'solar-system':['Solar system','Solar System'],
 cosmology:['Cosmic structure','Large Scale Structure of the Universe','Intergalactic Medium','Distances','Early galaxies'],
 instruments:['Tools','Instrument','Calibration','Catalog checks','Viewer','Methods','Archive','Education','Project infrastructure','Analysis','Spectra','Coronagraph']
}
const extra={
 'dark-matter':/\blens(?:ing|es|ed)?\b|microlens|dark matter|primordial black hole|mass map|shear field|Einstein ring/i,
 exoplanets:/\b(exoplanets?|planets?|planet-mass|protoplanetary|circumstellar|debris dis[ck]s?|coronagraph|kepler|transits?|planetary systems?|planet formation|planetary companions?)\b/i,
 galaxies:/galax|galactic nuclei|quasar|red dots?|cosmic dawn|\bAGN\b|andromeda|cosmos field|abell|elliptical|protocluster/i,
 stars:/\bstars?\b|stellar|dwarf|milky way|cepheid|RR Lyrae|gaia|orion|globular|bulge|binaries|LMC|magellanic|pulsar|novae\b|white dwarfs/i,
 transients:/transient|supernova|nova\b|variable|time.series|time.domain|brightening|fading|changes? in brightness|\bflare|eclips|microlensing|light curves?|kilonova/i,
 'solar-system':/asteroid|kuiper|solar system|comet\b|ecliptic|moving object|\bTNO\b|trans.neptun|centaur|minor planet/i,
 cosmology:/cosmo(log|graphic)|cosmic|dark energy|redshift|reionization|distance ladder|expansion rate|large.scale structure|baryon|first galaxies|proto.cluster|Hubble constant/i,
 instruments:/photometr|calibrat|detect(or|ion efficiency)|software|catalog checks?|bias|systematic|streak|art[ie]fact|pipeline|point.spread|PSF\b|reduc(ing|tion)|simulat|grism|diffraction|extraction|precision|saturation|image quality|focus error|image mosaic/i
}
const override={10:['dark-matter','transients','stars'],42:['galaxies'],43:['galaxies','cosmology'],46:['instruments'],52:['exoplanets','stars'],54:['dark-matter','transients','stars'],222:['cosmology','transients'],223:['stars'],224:['stars','exoplanets'],225:['cosmology','galaxies'],226:['exoplanets','stars'],227:['galaxies','stars','dark-matter'],228:['galaxies','transients'],229:['galaxies','transients'],230:['galaxies','stars'],231:['stars','exoplanets','transients'],232:['solar-system'],233:['stars','transients'],234:['dark-matter','transients','stars'],235:['instruments'],236:['galaxies','instruments','dark-matter'],237:['instruments','stars'],238:['instruments'],239:['instruments'],348:['stars','exoplanets','transients']}
function classify(p,t,i) {
 const direct=Object.keys(mapping).filter(k=>mapping[k].includes(p))
 const candidates=Object.keys(extra).filter(k=>extra[k].test(t))
 let tags=override[i]||[...new Set([...direct,...candidates])]
 if(/minor planet|planetary nebula/i.test(t)&&p!=='Exoplanets')tags=tags.filter(k=>k!=='exoplanets')
 return tags.length?tags:['instruments']
}
const labeled={348:['10.5281/zenodo.25694611','The author reports a single dimming event. Repetition and alternative explanations still need testing.'],353:['10.5281/zenodo.25692374','The later deposit describes a candidate eclipsing red dwarf. Check the period on separate visits.']}
const base=original.map(({g:source,k:ref,p:subject,t:title,a:by,u:url,d:date,ai,v:note},i)=>{
 assert.ok(groups[source]);assert.ok(/^https:\/\//.test(url))
 const topics=classify(subject,title,i+1)
 let data={id:'RF'+String(i+1).padStart(4,'0'),title,source,ref,subject,topics,by,url,date:date||null,ai:ai||null,note:note||''}
 if(labeled[i+1]){let [doi,summary]=labeled[i+1];data.revision={url:'https://doi.org/'+doi,date:'2026-12-27',summary}}
 return data
})
assert.equal(new Set(base.map(r=>r.url)).size,883)
// The original 891 entries are one frozen Roman collection. Never assume
// that an appended record belongs to Roman or infer a tag from a field name.
for(const row of base)row.observatories=['roman']
const baseById=new Map(base.map(row=>[row.id,row]))
// Keep the original index intact and apply the dated review by stable ID and source.
const cycle=JSON.parse(read('public/data/cycle1-ai.json','utf8')).items
assert.equal(new Set(cycle.map(t=>t.id)).size,base.filter(t=>t.source==='Cycle 1').length)
for(const review of cycle){
 const row=baseById.get(review.id)
 assert(row?.source==='Cycle 1'&&row.ref===String(review.program)&&row.url===review.url)
 const label=review.plannedML?'Planned ML':review.evidence==='prior sample selection'?'Prior ML selection':null
 if(row.ai!==label){
  assert(review.reason)
  row.ai=label
  row.note=row.note.split('. ')[0]+'. '+review.reason
 }
}
for(const [key,ids] of Object.entries(JSON.parse(read('content/observatory-links.json','utf8')))){
 assert(Object.hasOwn(byObservatory,key),'Register the observatory first')
 for(const id of ids){
  assert(baseById.has(id),'Unknown original record '+id)
  baseById.get(id).observatories.push(key)
 }
}
assert(base.every(row=>validObservatories(row.observatories)),'Check observatory links')
const rows=extend(base,JSON.parse(read('content/additions.json','utf8')))
const path='public/data/'
write(path+'catalog.json',JSON.stringify(rows)+'\n')
write(path+'records.ndjson',rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
const csv=value=>{let v=String(value??'');return '"'+(/^[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'}
const fields=['id','title','source','ref','subject','topics','by','url','date','ai','note','revision','observatories']
write(path+'catalog.csv',[fields.join(','),...rows.map(r=>fields.map(k=>csv(k==='revision'?r[k]?.url:Array.isArray(r[k])?r[k].join('|'):r[k])).join(','))].join('\n')+'\n')
console.log(topics.map(([k])=>k+' '+rows.filter(q=>q.topics.includes(k)).length).join(', '))
