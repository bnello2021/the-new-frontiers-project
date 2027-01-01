import {readFileSync as read} from 'node:fs'
import {esc,icon} from '../public/ui.mjs'
import {followButton} from '../public/brief-ui.mjs'

const load=f=>JSON.parse(read('public/data/'+f+'.json','utf8'))
const labels={joint:'Joint plane',constant:'Ring average',plane:'Ring plane'}
const metrics={net:'Net change',netWithPeak:'Net with peak',peak:'Extra peak'}
const sign=x=>(x>=0?'+':'−')+Math.round(Math.abs(x))
const estimate=x=>sign(x.value)+' ± '+Math.round(x.error)
const shift=x=>x.pairedError?sign(x.shift)+' ± '+Math.round(x.pairedError):'Baseline'
function figure(r,key){
 const x=v=>Math.round((v+400)*1000/1200)/10
 return `<div class="bg-figure" data-figure="${key}" ${key!==r.focus?'hidden':''}>
 <div class="bg-axis"><span>−400</span><span>0</span><span>+400</span><span>+800</span></div>
 ${r.fits.map(f=>{
  const t=f[key]
  return `<div class="bg-row"><div><span>${labels[f.sky]}</span><b>${estimate(t)}</b></div>
   <div class="bg-track" aria-hidden="true"><i style="left:${x(t.value-t.error)}%;right:${100-x(t.value+t.error)}%"><span></span></i></div></div>`
 }).join('')}
 <div class="bg-delta"><span>Ring plane minus joint fit</span><strong>${shift(r.fits[2][key])} nJy</strong></div></div>`
}
function field(r){
 const a=r.alias==='A'
 return `<article id="${r.id}" class="bg-card">
 <div class="mt-row"><div><div class="eyebrow">Field ${r.alias} · ${r.id}</div><h2>${a?'Does the peak remain?':'Did the star brighten?'}</h2></div>
 <a class="bg-cut" href="/motion#${r.id}"><img width="68" height="68" src="/review/motion/${r.id}-difference.png" alt="Open the Rubin difference image for ${r.id}"></a></div>
 <div class="bg-switch" role="group" aria-label="Measurement for ${r.id}" hidden>${Object.entries(metrics).map(([k,t])=>`<button type="button" data-series="${k}" aria-pressed="${k===r.focus}">${t}</button>`).join('')}</div>
 <div aria-live="polite">${Object.keys(metrics).map(k=>figure(r,k)).join('')}</div>
 <p>${a?'The extra peak weakens by 28% when the sky comes from a ring around the star. The shift is only 1.19 times its paired error. A second source remains uncertain.':'The estimated change rises 34% with a ring sky. Let a second source share the signal and the ring-plane estimate falls to +312 ± 204 nJy. A genuine change is still uncertain.'}</p>
 <div class="mt-meta">${r.counts.disk} disk pixels · ${r.counts.ring} ring pixels · ${r.counts.excluded} rejected</div></article>`
}
function table(r){
 return `<section class="bg-data"><h3>${r.id} <small>Visit ${r.visit}</small></h3>
 <table><caption>Estimates and changes from the joint fit in nJy</caption>
 <thead><tr><th scope="col">Sky</th>${Object.values(metrics).map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead>
 <tbody>${r.fits.map(f=>`<tr><th scope="row">${labels[f.sky]}</th>${Object.entries(metrics).map(([k,label])=>`<td data-label="${label}"><span>${estimate(f[k])}</span><small>${shift(f[k])}</small></td>`).join('')}</tr>`).join('')}</tbody></table></section>`
}
export function backgroundPage(){
 const report=load('background'),audit=load('background-reviews')
 return `<div class="wrap nf-page mt-page bg-page">
 <header class="mt-intro">
 <div class="mt-row"><div class="eyebrow"><span class="rule"></span>R20 · W44 · January 1, 2027</div><div class="nf-head-actions">${followButton('R20')}<a class="nf-control" href="/data/background.json">Agent JSON ${icon('diagonal',14)}</a></div></div>
 <h1>What changes when we measure<br class="bg-wide"> the sky differently<span class="accent">?</span></h1>
 <p><strong>One signal weakened. The other grew.</strong> We measured the same two Rubin alerts three ways. Neither gives enough evidence for a second source or a change in brightness.</p>
 <nav class="mt-nav" aria-label="Study sections"><a href="/motion">Original images</a><a href="#test">Sky test</a><a href="#results">All six fits</a><a href="#reviews">Claude &amp; Gemini</a><a href="#next">Next observation</a><a href="#reproduce">Data &amp; code</a></nav>
 </header>
 <section id="test" class="mt-section"><div class="bg-pair">${report.cases.map(field).join('')}</div>
 <p class="bg-fine">Dots show estimated flux in nanojanskys (nJy). Bars show one formal error on a shared scale. The vertical line marks zero. Each field contains one Rubin visit.</p>
 <details class="mt-help"><summary>How to read the three measurements</summary>
 <p>When we subtract the older image of a moving star, its shift can leave a bright spot beside a dark one. We fit this shift in every row. <strong>Net change</strong> measures how much brighter or fainter the star appears. <strong>Net with peak</strong> lets a possible second source share the light. <strong>Extra peak</strong> measures how much that second source would contribute.</p>
 <p>The joint plane estimates the background and the star together. The other fits estimate either a constant or a tilted plane in a ring around the star. The same pixels appear in multiple estimates. We included this overlap when we calculated the uncertainty on their differences.</p></details></section>
 <section class="mt-section" id="results"><div class="mt-section-head"><div class="eyebrow">One image per field · three sky models</div><h2>All six comparisons</h2>
 <p>Each cell shows the estimate and its formal error, then the difference from the joint fit and its paired error. All six fits succeeded. The disk has an 8-pixel radius and the ring spans 9 to 12 pixels. Values round independently.</p></div>
 ${report.cases.map(table).join('')}
 <p class="mt-reading">These estimates use the measured centers in <a class="link" href="/motion#timing">R19</a>. The stars and alert peaks overlap. Assigning more light to one can leave less for the other. We picked the peaks from these same images, so their apparent strength can be exaggerated.</p></section>
 <section id="reviews" class="mt-section"><div class="mt-section-head"><div class="eyebrow">Independent review · one supervised round</div><h2>What would convince the reviewers?</h2>
 <p>Both received the same rounded measurements in fresh sessions. Neither saw the other response. They evaluated one shared analysis, with no new observations.</p></div>
 <div class="mt-reviewers">${audit.reviews.map((r,i)=>`<div><h3>${r.name} <small>${i?'Auto · revision unknown':'Opus 5.6'}</small></h3>
 <p>${i?'Recommended independent images with positions fixed in advance. Did not choose a field. Warned that fitting at an already selected peak can exaggerate a weak signal.':'Would spend the next observation on RF0584. A measurement precise to about 100 nJy could test whether the extra peak persists at the same position.'}</p>
 <details><summary>First response from ${r.name}</summary><blockquote>${esc(r.response)}</blockquote></details></div>`).join('')}</div>
 <div class="mt-reading"><p><strong>Our numerical correction.</strong> ${esc(audit.analystNotes[1])}</p><p>${esc(audit.analystNotes[2])}</p></div>
 <div class="mt-links"><a href="/review/background/request.txt">Anonymous prompt</a><a href="/data/background-reviews.json">Review record and notes</a></div></section>
 <section id="next" class="mt-section"><div class="mt-section-head"><div class="eyebrow">Follow-up priority</div><h2>Start with RF0584</h2>
 <p>The sky test weakens the extra peak. Its fixed position still gives us a clear test in a new image. We would set that position before looking, then fit it alongside the moving star. For RF0602 we would measure brightness along the predicted track using a different reference night.</p></div>
 <div class="mt-links"><a href="/work?task=W45">W45 · Find a separate visit</a><a href="/leads#follow-up">Check the latest edition</a><a href="/rubin?watch=R20">Live Rubin matches</a></div></section>
 <section id="reproduce" class="mt-section"><div class="mt-section-head"><div class="eyebrow">Reproduce the experiment</div><h2>Check every number</h2><p>We fixed the plan before fitting and checked the results with a second calculation. The source files include all sky coefficients and the shared uncertainty calculation.</p></div>
 <div class="mt-links"><a href="${report.plan}">Recorded plan</a><a href="${report.methods}">Methods and code</a><a href="/review/background/checks.json">Full numerical results</a><a href="/packets/W44.json">W44 inputs</a><a href="/examples/W44/result.json">Worked report</a></div></section>
 </div>`
}
