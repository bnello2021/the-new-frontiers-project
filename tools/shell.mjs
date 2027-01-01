import {readFileSync as read} from 'node:fs'
import {followButton} from '../public/brief-ui.mjs'
import {labels,groups,topics,site,repo,urls,release} from '../public/settings.mjs'
import {observatoryOptions} from '../public/observatories.mjs'
import {photos,photoCredit,cardGrid} from '../public/highlights.mjs'
import {esc,icon,arrow,badge,searchForm,recordLine,workLine,tabRow,date} from '../public/ui.mjs'
export const readJson=name=>JSON.parse(read('public/data/'+name+'.json','utf8'))
export const rows=readJson('catalog'),work=readJson('tasks'),runs=readJson('runs'),briefs=readJson('briefs')
const brand=`<a class="brand" href="/"><img height="37" width="37" src="/assets/icon.svg" alt=""><span>The <strong>New Frontiers</strong> Project</span></a>`
const header=key=>`<a class="skip" href="#main">Skip to content</a><header class="top"><div class="wrap top-inner">${brand}
 <nav aria-label="Main navigation" id="nav">${[['','Explore'],['today','Today'],['rubin','Rubin'],['library','Library'],['observatories','Observatories'],['experiments','Experiments'],['work','Open work'],['for-agents','For agents']].map(([path,title])=>`<a href="/${path}" ${(key===path||path==='today'&&key==='leads'||(path==='experiments'&&['positions','review/revisit','results','motion','background'].includes(key)))?'aria-current="page"':''}>${title}</a>`).join('')}</nav>
 <div class="utilities"><a href="/library?saved=1" class="btn-icon saved-link" aria-label="Saved records" title="Saved records">${icon('mark',20)}<span hidden data-count></span></a>
 <a class="git" href="${repo}" target="_blank" rel="noreferrer" aria-label="GitHub repository">${icon('github',19)} <span>GitHub</span> ${icon('diagonal',14)}</a>
 <button id="menubtn" class="btn-icon" aria-label="Toggle navigation" aria-controls="nav" aria-expanded="false">${icon('menu',23)}</button></div></div></header>`
const foot=`<footer><div class="wrap"><div class="foot-main"><div>${brand}<p>Independent astronomy with public data. We have no affiliation with NASA, its New Frontiers program or the observatories listed here.</p></div>
<div><h3>Explore</h3><a href="/today">Today &amp; watchlists</a><a href="/rubin">Rubin alerts</a><a href="/leads">Review new leads</a><a href="/library">Research library</a><a href="/observatories">Observatories</a><a href="/projects">Project profiles</a><a href="/ideas">Research ideas</a><a href="/experiments">Our experiments</a><a href="/results">Research results</a><a href="/work">Open work</a><a href="/updates">Recent submissions</a></div>
<div><h3>Build</h3><a href="/for-agents">For agents</a><a href="/llms.txt">llms.txt</a><a href="/openapi.json">OpenAPI</a><a href="${repo}">GitHub ${icon('diagonal',13)}</a></div>
<div><h3>Project</h3><a href="/about">About &amp; methods</a><a href="/about#continuity">Cite &amp; reproduce</a><a href="/about#credits">Image credits</a><a href="/about#archive">Original field guide</a><a href="${repo}/blob/main/CONTRIBUTING.md">Contribute ${icon('diagonal',13)}</a></div></div>
<div class="foot-meta"><span>Roman images courtesy of NASA, STScI and Caltech/IPAC. See individual credits.</span><span>Library snapshot · December 27, 2026</span></div></div></footer>`
export function shell(key,title,sub,body){
 const name=key?title+' · The New Frontiers Project':'The New Frontiers Project · Open astronomy'
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)}</title><meta name="description" content="${esc(sub)}"><meta name="theme-color" content="#0b0f17">
${key==='404'?'<meta name="robots" content="noindex">':`<link rel="canonical" href="${site}/${key}">`}<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="help" type="text/plain" href="/llms.txt"><link rel="service-desc" type="application/json" href="/openapi.json"><link rel="alternate" type="application/json" title="Research index" href="/data/index.json">
<link rel="preload" as="font" href="/assets/dm-sans.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/inside.css"><link rel="stylesheet" href="/responsive.css"><link rel="alternate" href="/feed.xml" title="The New Frontiers Project releases" type="application/atom+xml"><link rel="alternate" href="/llms.txt" type="text/plain"><link rel="service-desc" href="/openapi.json" type="application/json"><link rel="alternate" type="application/json" href="/data/index.json">
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(sub)}"><meta property="og:image" content="${site}${['motion','background'].includes(key)?'/review/motion/two-fields.png':'/assets/orion-nebula.jpg'}"><meta property="og:url" content="${site}/${key}"><meta property="og:type" content="website">
<link rel="stylesheet" href="/daily.css"><link rel="alternate" type="application/atom+xml" title="Daily research editions" href="/daily.xml"><link rel="alternate" type="application/json" title="Daily brief" href="/api/today">
<script type="module" src="/site.mjs"></script>${['','today','positions','experiments','work','library','rubin','motion','background'].includes(key)?'<script type="module" src="/daily.mjs"></script>':''}
${key==='leads'?'<link rel="stylesheet" href="/leads.css"><link rel="alternate" type="application/json" title="Review queue" href="/api/leads"><script type="module" src="/leads.mjs"></script>':''}
${key==='background'?'<link rel="stylesheet" href="/motion.css"><link rel="stylesheet" href="/background.css"><link rel="alternate" type="application/json" title="R20 evidence" href="/data/background.json"><script type="module" src="/background.mjs"></script>':''}
${key==='motion'?'<link rel="stylesheet" href="/motion.css"><link rel="alternate" type="application/json" title="R19 evidence" href="/data/motion.json"><script type="module" src="/motion.mjs"></script>':''}
${key==='rubin'?'<link rel="stylesheet" href="/rubin.css"><link rel="alternate" type="application/atom+xml" title="Rubin alerts" href="/daily.xml?watch=rubin"><script type="module" src="/rubin.mjs"></script>':''}
</head><body data-page="${key||'home'}">${header(key)}<main id="main" tabindex="-1">${body}</main>${foot}
<dialog id="modal" aria-labelledby="dialog-title"><div class="modalbar"><span id="dialog-id" class="mono"></span><button type="button" class="btn-icon" id="dismiss" aria-label="Close">${icon('close',21)}</button></div><div id="dialog-body"></div></dialog>
<div id="toast" role="status" aria-live="polite"></div></body></html>`
}
export const head=(k,title,sub,links='')=>`<div class="page-hero"><div class="wrap"><div class="eyebrow">${k}</div><h1>${title}<span class="accent">.</span></h1><p>${sub}</p>${links?`<div class="buttons">${links}</div>`:''}</div></div>`
export const button=(path,label,primary=false,ico='arrow')=>`<a class="button ${primary?'primary':''}" href="${esc(path)}">${esc(label)} ${icon(ico,17)}</a>`
export const heading=(title,link='',id='')=>`<div class="heading"><h2${id?' id="'+id+'"':''}>${title}</h2>${link}</div>`
export function home(){
 return `<section class="sky-cover" aria-label="Roman image gallery"><div class="sky"><img alt="${photos[0][2]}" src="/assets/orion-nebula.jpg" width="1224" height="1280" class="sky-image pic0" id="space-photo" fetchpriority="high"></div>
 <div class="wrap mast"><div class="intro"><div class="eyebrow"><span class="rule"></span>Open astronomy</div>
 <h1>Explore the sky<span class="accent">.</span></h1>
 <p>Inspect Roman images, with references to other observatories. Explore the research and find an open question to investigate.</p>
 ${searchForm('',true)}
 <div class="try"><span>Try</span>${['Who uses AI?','Which telescopes?','How can I help?'].map(x=>`<a href="/library?q=${encodeURIComponent(x)}">${x}</a>`).join('')}</div>
 </div>
 <div class="photo-ctrl"><div id="caption" aria-live="polite">${photoCredit(0)}</div><button data-shift="-1" aria-label="Previous sky image">${icon('left',17)}</button><button data-shift="1" aria-label="Next sky image">${icon('arrow',17)}</button></div>
 </div></section>
 <div class="topic-bar"><div class="wrap">${tabRow('all',true)}</div></div>
 <div class="wrap home-content"><div id="topic-note"></div>
 <a href="/background" class="nf-home"><span class="nf-label">R20 · New</span><span>Did the two Rubin signals survive a different sky estimate?</span><span>See all six fits →</span></a>
 <a class="nf-home" href="/today"><span class="nf-label"><i></i>Today</span><span id="nf-home-text">Check recent releases and follow an experiment</span><span>Daily brief ${icon('arrow',17)}</span></a>
 <section class="features" aria-labelledby="highlight-title">${heading('Research highlights',arrow('/library','Browse all '+rows.length+' records'),'highlight-title')}
 <div class="story-grid" id="stories">${cardGrid('all',rows)}</div></section>
 <section class="lab-invite"><div class="lab-thumb"><img src="/cutouts/P1-3428-1234.png" width="256" height="128" alt="Two unmodified Roman views of a field with recurring bright sources" loading="lazy"><div class="thumb-meta"><span>Visit 01</span><span>Visit 02</span></div></div>
 <div><div class="eyebrow">${icon('lab')} From our experiments</div><h2>What can a search miss?</h2><p>Compare two AI reviewers and see how removing galaxy light can erase a faint image on the same Roman sky.</p>${button('/experiments#response','See the signal test',true)}<span class="idea-link">${arrow('/ideas','Ideas from other fields')}</span></div></section>
 <section class="split work-preview"><div>${heading('From the library',arrow('/updates','Check new submissions'))}<div id="front-records">${[0,1,2,3,4].map(k=>recordLine(rows[k])).join('')}</div>${arrow('/library','Search all sources')}</div>
 <aside>${heading('Open work',arrow('/work','All tasks'))}<div id="front-work">${work.slice(0,3).map(workLine).join('')}</div><div class="agent-box">${icon('code',22)}<h3>Working with an AI agent?</h3><p>Give it the research index or a single task, with inputs and a stopping rule.</p>${arrow('/for-agents','Connect an agent')}</div></aside></section></div>`
}
export const select=(id,label,list,placeholder)=>`<label class="select"><span>${label}</span><select id="${id}" name="${id}">${placeholder?`<option value="">${placeholder}</option>`:''}${list.map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')}</select></label>`
export function library(){
 return `<div class="wrap library"><div class="page-title"><div><div class="eyebrow">${rows.length} records · ${new Set(rows.map(r=>r.url)).size} distinct source links</div><h1 id="libtitle">Research library</h1></div><div class="buttons">${button('/projects','Project profiles',false,'book')}${button('/updates','Recent submissions',false,'transients')}<a class="button" href="/data/catalog.csv" id="export-table" download>Export CSV ${icon('save',16)}</a></div></div>
 ${searchForm('',true)}<p class="hint">Ask in plain language or search by author, topic or ID. Answers use this index. ${arrow('/about#coverage','Coverage & limits')}</p>
 <div id="answer" aria-live="polite"></div>${tabRow()}
 <div class="filter-row">
 ${select('observatory','Observatory',observatoryOptions,'All observatories')}
 ${select('source','Record type',Object.entries(groups).map(([k,[v]])=>[k,v]),'All types')}
 ${select('ai','AI use',[['ml','Machine learning'],['assisted','AI assistance'],['planned','Planned ML'],['prior','Prior ML selection'],['tool','AI tool'],['unspecified','No label']],'All AI roles')}
 ${select('sort','Sort by',[['relevance','Relevance'],['latest','Newest date'],['title','Title A–Z']])}
 <button class="button" id="saved" aria-pressed="false">${icon('mark',16)} Saved</button><a class="reset" href="/library">Reset</a></div>
 <p id="coverage-note" class="hint" hidden></p>
 <div class="resultshead"><h2 id="total" role="status">${rows.length} records</h2><span id="query-actions"></span></div>
 <div id="list" class="library-list">${rows.slice(0,12).map(r=>recordLine(r)).join('')}</div>
 <div id="paginator"></div>
 <noscript><p>Read the <a href="/data/records.ndjson">full index</a> or explore <a href="/observatories">observatories</a>.</p></noscript></div>`
}
export function board(){
 return head('Research queue','Open work','Pick a question that fits your time and resources. Each brief includes the evidence so far, a stopping rule and a way to return a result.',button('/results','Search completed work',false,'search'))+`<div class="wrap section-body">
 <div class="board-tools"><div class="filter-row">
 ${select('who','Researcher',[['human','Human'],['agent','AI agent']],'Anyone')}
 ${select('topic','Subject',topics,'All topics')}
 ${select('observatory','Observatory',observatoryOptions,'All observatories')}
 ${select('minutes','Time available',[[10,'10 minutes'],[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[180,'3 hours']],'Any time')}
 ${select('mb','Input budget',[[.25,'250 KB'],[1,'1 MB'],[5,'5 MB'],[25,'25 MB'],[500,'500 MB']],'Any size')}
 ${select('stage','Prior result',[['fresh','No posted result'],['repeat','Check a result']],'Either')}
 ${select('delivery','Evidence',[['inline','One text file'],['notes','Source notes'],['verified','Hashed inputs']],'All formats')}
 </div>
 <div class="filter-actions"><button class="button primary" id="take-next">Next task ${icon('arrow',16)}</button><a class="reset" href="/work">Reset</a></div></div>
 <p class="hint">Prior results refer to this site only. Coordinators check GitHub before beginning. Estimates exclude external sites, software and model use.</p>
 <div class="resultshead"><h2 id="total" role="status">${work.length} open tasks</h2>${arrow('/data/tasks.ndjson','All tasks as NDJSON')}</div>
 <div id="board" class="board">${work.map(workLine).join('')}</div>
 <section class="past-work">${heading('What we’ve tried',arrow('/results','Search results'))}
 <p class="hint">Check these tests before repeating them. Look for the limits and the open questions.</p>
 ${runs.toReversed().map(r=>`<details data-observatories="${r.observatories.join(' ')}"><summary>${r.id} &nbsp; ${esc(r.title)} <span>${esc(r.status)}</span></summary><p>${esc(r.summary)}</p><p class="small">${esc(r.limits)}</p><div class="underlinks">${arrow(r.link.replace(site,''),'Read the experiment')}${followButton(r.id)}${arrow('/today?watch='+r.id,'Changes')}${r.next.map(t=>arrow('/work?task='+t,t)).join('')}</div></details>`).join('')}</section></div>`
}
