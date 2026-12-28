import {readFileSync as read} from 'node:fs'
import {esc} from '../public/ui.mjs'

export function blind(){
 const prompt=read('public/review/revisit/instructions.txt','utf8').trim()
 const group=(row,n)=>`<fieldset><legend>${row} · View ${n}</legend>${[['Y','Clear'],['U','Unsure'],['N','No peak']].map(([v,label])=>`<label><input type="radio" name="${row}${n}" value="${v}" required><span>${label}</span></label>`).join('')}</fieldset>`
 return `<div class="wrap nf-page nf-blind"><div class="eyebrow">W38 · Blind review sheet</div>
 <h1>Two positions<span class="accent">.</span></h1><p>Look for a compact peak within three pixels of each center. The same location appears in four observations in shuffled order. Each panel spans 29 × 29 pixels. Cyan ticks point to its center. The smoothed copy below each view contains the same data.</p>
 <p>Only this sheet and its instructions load here. Decisions stay in this page until you save a local copy. Avoid the experiment results until you have recorded all eight views.</p>
 <div class="nf-note" id="nf-exposure"><span><strong>Notice · December 28, 2026.</strong> Until version 1.10.1 the Today page showed two of these eight views with their observation dates. If you saw Today before then, record your answers as exposed. The two recorded model responses were given only this image and its prompt, so they are unaffected. The results of this experiment are public. Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.</span></div>
 <div class="nf-links"><a href="/review/revisit/field.png" target="_blank" rel="noreferrer">Full-size PNG ↗</a><a href="/review/revisit/instructions.txt">Exact prompt</a><a href="/packets/W38.json">Blind agent packet</a></div>
 <details><summary>Read the full instructions</summary><p>${esc(prompt)}</p></details>
 <a class="nf-board" href="/review/revisit/field.png" target="_blank" rel="noreferrer"><img src="/review/revisit/field.png" width="1300" height="1372" alt="The two positions K and R in four shuffled views with native pixels and corresponding smoothed panels. Open to enlarge."></a>
 <form id="nf-vote"><h2>Record the eight views</h2><p>Use “Unsure” for a blend. Judge each view separately before proposing an explanation.</p>
 ${['K','R'].map(row=>`<div class="nf-radios">${[1,2,3,4].map(i=>group(row,i)).join('')}</div>
 <label class="nf-extra">${row} · Offsets, interpretation, alternative, next measurement and confidence<textarea name="${row}" rows="3" maxlength="1800" required></textarea></label>`).join('')}
 <div class="nf-links"><button type="submit" class="nf-control">Save my review as JSON</button><span id="nf-voted" role="status"></span></div>
 <div class="nf-note" id="nf-results" hidden><span>Keep your first answer to compare.</span><a href="/positions">Reveal the dates and other reviews →</a></div></form><script type="module" src="/blind.mjs"></script></div>`
}
