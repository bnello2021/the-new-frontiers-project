import {head,readJson,button} from './shell.mjs'
import {esc,arrow} from '../public/ui.mjs'
import {labels} from '../public/settings.mjs'

export function ideas(){
 const notes=readJson('related-methods')
 const order=['M10','M08','M09','M06','M04','M07','M01','M02','M03','M05']
 const evidence={M04:'sectors',M05:'lens',M08:'overlap',M10:'response'}
 return head('Research ideas','Methods worth borrowing','An outside idea, a way to test it on Roman data and a reason it might fail. The source papers are separate from the commissioning index.',button('/data/related-methods.json','Ideas as JSON',true,'code')+button('/work','All open tasks'))+
 `<div class="wrap section-body split docs"><div class="ideas-index">${order.map(k=>{
    const t=notes.find(d=>d.id===k)
    return `<section id="${t.id}"><div class="eyebrow">${t.id} · ${esc(t.basis)}</div><h2>${esc(t.title)}</h2>
    <p>${esc(t.method)} <a rel="noreferrer" href="${esc(t.source)}">${esc(t.by)} (${t.date})</a></p>
    <p><strong>${evidence[k]?'Our experiment':'Try this'}</strong> · ${esc(t.idea)}</p>
    <p class="small"><strong>Where it can fail</strong> · ${esc(t.risk)}</p>
    <div class="underlinks">${evidence[k]?arrow('/experiments#'+evidence[k],'Inspect the result'):''}${arrow('/work?task='+t.task,'Related task · '+t.task)}${arrow('/library?topic='+t.topics[0],labels[t.topics[0]])}</div></section>`
 }).join('')}</div><aside><h2>Choose an idea</h2><div class="resource-list">${order.map(k=>{
   const t=notes.find(s=>s.id===k)
   return `<a href="#${k}" class="resource"><div><strong>${esc(t.basis)}</strong><p>${t.topics.map(id=>labels[id]).join(' · ')}</p></div></a>`
 }).join('')}</div><p>These are possible applications. A link to an earlier method does not mean its authors worked on Roman commissioning images or endorsed our results.</p></aside></div>`
}
