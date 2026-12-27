import {head,rows,button,heading} from './shell.mjs'
import {arrow,esc,badge} from '../public/ui.mjs'
import {site} from '../public/settings.mjs'
const status=['Volunteer classifications','Candidate screening','Roman phase planned','Transient reports','Research event','Instrument test','Reference catalog','Redshift survey','Archive analysis','Unverified candidates','Exploratory analysis','Moving-object search','Independent recheck']
export function projects(){
 const subset=rows.filter(r=>r.source==='Projects')
 return head('Who is working on Roman?','Projects in view','A starting list of teams, searches, volunteer projects and checks on other people’s findings. Each profile links to the original work. Some projects share a dataset or a paper.',button('/library?source=Papers','Read the 27 papers',true,'book')+button('/library?source=Code','See 65 repositories'))+
 `<div class="reading about">
 <section><h2>Which efforts use AI?</h2><p>Two early searches applied image models directly to Roman data. ${arrow('/library?record=RF0012','Nagam and Kelly')} trained networks with artificial arcs. ${arrow('/library?record=RF0015','Lines and collaborators')} adapted models from Euclid. The catalogs used different selection rules and share some objects. Their totals cannot be added to estimate a lens count.</p><p>Other teams use AI to help write code or text. We label those roles separately. The absence of a label leaves the role unknown.</p>
 <div class="underlinks">${arrow('/library?ai=ml','Machine learning')}${arrow('/library?ai=assisted','AI assistance')}${arrow('/experiments#ranking','Our open model')}</div></section>
 <section>${heading('13 project profiles',arrow('/api/search?source=Projects&limit=20&detail=true','All as JSON'))}
 ${subset.map((r,i)=>`<article class="project-profile" id="${r.id}"><div class="meta">${badge(status[i])}<span>${r.id} · ${esc(r.by)}</span></div><h3>${esc(r.title)}</h3><p>${esc(r.note)}</p><div class="underlinks">${arrow(r.url,'Original source',true)}${arrow('/library?record='+r.id,'Record and related work')}</div></article>`).join('')}
 </section><section><h2>What else is going on?</h2><p>The 13 profiles are a selection. The library also covers preprints, alerts, code, deposits and community work. A single investigator can contribute several entries. We keep selected Cycle 1 plans and research teams separate because a future award does not establish use of the commissioning data.</p>
 <div class="underlinks">${arrow('/library?source=Cycle+1','118 plans')}${arrow('/library?source=NASA+teams','49 teams')}${arrow('/library?source=Skydex','426 community reports')}${arrow('/updates','Look for new work')}</div></section></div>`
}
