import {readJson,button} from './shell.mjs'
import {coverageLabels} from '../public/observatories.mjs'
import {esc,icon,arrow} from '../public/ui.mjs'
import {repo} from '../public/settings.mjs'

const count=(n,label)=>n+' '+label+(n===1?'':'s')
function entry(o,i){
 const show=o.coverage!=='references'
 return `<article id="${o.id}" class="observatory">
 <div class="observatory-name">
 <div class="eyebrow"><span>${String(i+1).padStart(2,'0')}</span> ${esc(coverageLabels[o.coverage])}</div>
 <h2>${esc(o.name)}</h2>
 ${arrow(o.archive,o.provider+' archive',true)}</div>
 <div class="observatory-note"><p>${esc(o.note)}</p>
 <a class="observatory-example" data-record="${o.example.id}" href="/library?record=${o.example.id}">${icon('book',16)}<span>${esc(o.example.title)}</span></a>
 </div><div class="observatory-links">
 ${arrow('/library?observatory='+o.id,count(o.records,'record'))}
${o.openTasks?arrow('/work?observatory='+o.id,count(o.openTasks,'open task')):''}
${show&&o.action?arrow(new URL(o.view).pathname+new URL(o.view).hash,o.action):''}
 <a class="machine-link" href="/api/index?observatory=${o.id}">${icon('code',16)} JSON</a>
 </div></article>`
}
export function observatoryPage(){
 const {observatories,linkedRecords}=readJson('observatories')
 const target=readJson('sector-catalog').records.find(r=>r.code==='COSJ100133+022036')
 return `<div class="wrap observatory-directory">
  <section class="observatory-hero"><div>
  <div class="eyebrow"><span class="rule"></span>Research by telescope</div>
  <h1>Observatories<span class="accent">.</span></h1>
  <p>Our first image collection comes from Roman. Explore ${linkedRecords} records that link two or more telescopes, from planet searches to galaxy spectra.</p>
  <div class="buttons">${button('/library?observatory=multiple','Browse comparisons',true,'book')}${button('/data/observatories.json','Directory JSON',false,'code')}</div></div>
  <a class="observatory-feature" href="/experiments?target=${encodeURIComponent(target.code)}#catalog-test">
  <span class="pair-window"><img alt="The same COSMOS field imaged by Roman on two dates" src="${esc(target.image)}" width="256" height="256"></span>
  <span class="feature-caption"><small>Webb catalog × Roman images</small><strong>One position, two visits ${icon('arrow',18)}</strong></span></a></section>
  <nav aria-label="Jump to an observatory" class="observatory-jump">${observatories.map(o=>`<a href="#${o.id}">${esc(o.label)}</a>`).join('')}</nav>
  <p class="hint">A record can appear under several telescopes. Linked research includes studies, tools and plans. Open a record to check what the authors used.</p>
  <div class="observatory-rows">${observatories.map(entry).join('')}</div>
  <div class="observatory-end"><h2>Bring another archive into view</h2>
  <p>Share an observation or study with its original link, telescope, instrument, data release and a question someone can check.</p>
  <div class="buttons">${button(repo+'/issues/new?template=source.md','Propose a source',false,'diagonal')}${button('/for-agents#observatories','Use the API')}</div></div></div>`
}
