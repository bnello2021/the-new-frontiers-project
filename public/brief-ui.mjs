import {site,projectSite,previousSite} from './settings.mjs'
import {esc,icon} from './ui.mjs'
import {lateness} from './brief-answer.mjs'

export const pretty=(d,y=false)=>d?new Date(d).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',...(y?{year:'numeric'}:{})}):'Unknown'
const obs={roman:'Roman',hst:'Hubble',jwst:'Webb',rubin:'Rubin'}
const when=t=>t?pretty(t)+' · '+t.slice(11,16)+' UTC':'No successful check'
const ext=t=>String(t).startsWith('https://')?esc(t):'#'
export const followButton=(key,active=false)=>`<button type="button" class="nf-follow" data-follow="${esc(key)}" aria-label="Watch ${esc(key==='rubin'?'Rubin alerts':key==='rubin-roman'?'Roman and Rubin matches':key)}" aria-pressed="${active}">${icon('mark',16)}<span>${active?'Watching':'Watch'}</span></button>`
export function localHref(t){
 const base=[site,projectSite,previousSite].find(origin=>t.startsWith(origin+'/'))
 return base&&!/^[/\\]/.test(t[base.length+1]||'')?t.slice(base.length):t
}
const href=t=>extOrLocal(localHref(t))
const extOrLocal=t=>/^\/(?![\/\\])/.test(t)?esc(t):ext(t)
const plural=(n,noun,more=noun+'s')=>`${n} ${n===1?noun:more}`
const linkOut=(url,text)=>`<a class="nf-out" href="${ext(url)}" rel="noreferrer" target="_blank">${esc(text)} ${icon('diagonal',14)}</a>`

export function dailyLayout(fallback,ids){
 return `<div class="wrap nf-page" id="day-top">
 <div class="nf-intro"><div><div class="eyebrow"><span class="rule"></span>Research brief · Closes 8 a.m. and 8 p.m. ET</div><h1>Today<span class="accent">.</span></h1>
 <p>See what changed, follow a result and pick up the next test.</p></div>
 <div class="nf-head-actions"><label>Edition <select id="edition" disabled aria-label="Select daily edition"><option value="">Latest</option></select></label>
 <a class="nf-control" id="json-button" href="/api/today">Agent JSON ${icon('diagonal',15)}</a></div></div>
 <div class="nf-status" id="freshness" role="status">Dated example · ${lateness(fallback)} · Checking the latest available edition…</div>
 <noscript><p>This is the representative release snapshot. <a href="/api/today">Read the current brief in JSON</a>. Enable JavaScript to follow results on this device.</p></noscript>
 <p id="nf-window"></p>
 <div id="nf-numbers">${metrics(fallback)}</div>
 <div class="nf-rubin-line"><div><a href="/rubin"><strong>Rubin alerts</strong> ${icon('arrow',15)}</a><span id="nf-alert-count">Live feed and Roman matches</span></div>
 <div><button data-filter="rubin-roman">Roman × Rubin</button> ${followButton('rubin-roman')}</div></div>
 <div class="nf-columns"><div class="nf-feed">
 <div class="nf-between"><h2>What changed</h2><a id="feed-json" href="/api/today?view=changes">Changes JSON ${icon('diagonal',14)}</a></div>
 <div class="nf-tabs" role="group" aria-label="Show changes"><button data-show="all" aria-pressed="true">All</button><button data-show="images" aria-pressed="false">Images</button><button data-show="alerts" aria-pressed="false">Alerts</button><button data-show="research" aria-pressed="false">Research</button><button data-show="saved" aria-pressed="false">Watching</button></div>
 <div class="nf-filter"><label>Filter <select id="nf-watch-filter" disabled aria-label="Filter by watch"><option value="">All watches</option></select></label><span id="nf-total" aria-live="polite"></span></div>
 <div id="day-rows">${renderItems(fallback.items.slice(0,5))}</div>
 <div class="nf-between nf-pager" id="nf-pager" hidden><button id="nf-back" class="nf-control">${icon('left',16)} Previous</button><span id="nf-page-counter"></span><button id="nf-next" class="nf-control">More ${icon('arrow',16)}</button></div>
 </div><aside class="nf-aside">
 <div class="nf-box nf-feature"><div class="nf-between"><span class="nf-label">Experiment R18</span>${followButton('R18')}</div>
 <a href="/positions" class="nf-lead"><h3>A peak or a streak? ${icon('arrow',18)}</h3></a><p>Two positions in four Roman visits. A correction was published in v1.11.0. Read it after the unlabeled sheet.</p>
 <a href="/review/revisit" class="nf-secondary">Open the unlabeled sheet before the results ${icon('arrow',14)}</a>
 <a href="/positions#correction" class="nf-secondary">Read the correction ${icon('arrow',14)}</a>
 <a href="/positions#transfer" class="nf-secondary">Compare two streak models ${icon('arrow',14)}</a></div>
 <div class="nf-box" id="nf-watches"><div class="nf-between"><h3>My watchlist</h3><button aria-expanded="false" aria-controls="nf-manager" id="nf-edit">Manage</button></div>
 <p id="nf-mine" aria-live="polite">Follow a study, topic or observatory. Choices stay on this device.</p><div id="nf-pins"></div>
 <div class="nf-links nf-atom"><a id="nf-atom" href="/daily.xml">Daily Atom feed ↗</a><button id="nf-copy-feed" type="button">Copy link</button></div>
 <p id="nf-atom-msg" role="status">Select a filter for its feed. Use the link in your feed reader.</p>
 <div id="nf-manager" hidden><div id="nf-choices"></div></div>
 <details id="nf-backup" data-records="${esc(ids.join(' '))}" data-watches="${esc(fallback.watches.map(w=>w.id).join(' '))}">
 <summary>Back up or move my lists</summary>
 <p>Keep your <a href="/library?saved=1">saved records</a> and watches in one file. Importing adds missing items and keeps your current choices. The file stays on your device.</p>
 <p id="nf-transfer-hint"></p>
 <div class="nf-transfer"><button type="button" id="nf-export" class="nf-control">Download lists</button><button type="button" id="nf-import" class="nf-control">Import lists</button>
 <input id="nf-file" type="file" hidden accept=".json,application/json" aria-label="Choose a lists file"></div>
 <p id="nf-transfer-state" role="status"></p></details></div>
 <div class="nf-box nf-feature"><div class="nf-between"><span class="nf-label">Roman × Rubin</span>${followButton('R20')}</div>
 <a href="/leads" class="nf-lead"><h3>Review new leads ${icon('arrow',18)}</h3></a><p>Get review packets from the latest saved edition or see the <a href="/background">R20 background experiment</a> and both reviews.</p></div>
 <div class="nf-box"><div class="nf-between"><h3>Next tests</h3><a href="/api/today?view=work" id="work-json">JSON ${icon('diagonal',13)}</a></div><div id="nf-work">${workItems(fallback.work)}</div>
 <a class="nf-secondary" href="/work">All open work ${icon('arrow',15)}</a></div>
 </aside></div>
 <section class="nf-sources" id="checks"><div class="nf-between"><h2>Source checks</h2><a id="source-json" href="/api/today?view=sources">Queries ${icon('diagonal',15)}</a></div>
 <p>Editions use Eastern time. Source timestamps below use UTC. An unavailable check keeps its last successful date. It never means zero matches. Open a source for its limits and exact queries.</p>
 <div id="nf-health">${health(fallback)}</div></section>
 <div class="nf-export-day" id="nf-export-day" hidden>
 <a class="nf-control" id="nf-day-file" download>Download full edition</a>
 <div><p id="nf-file-info"></p><details><summary>Verify this copy</summary>
 <p>SHA-256 of the full JSON file</p><code id="nf-day-sha"></code><p>Save the file and this checksum together. A retry can change the current edition. <a class="link" href="/about#continuity">How to cite it</a></p></details></div></div>
 <section class="nf-about"><h3>How this brief stays current</h3><p>The server checks eight sources at 8 a.m. and 8 p.m. Eastern, even when nobody visits. For the first two minutes, the site shows the last saved edition until the scheduled update is ready. After that a visit can recover a missed check. The server retries failed sources, so the current edition may change. We show the first check and the last save separately when both are known. A missed interval carries forward for up to 14 days. Totals count archive product rows at the last successful archive check. They are provisional, and several rows can describe one exposure. The two Roman products checked in review carried their observation date as release date, so a Roman zero may not mean no new Roman data. The list also includes late records and revisions. Field checks reflect what the archive returned at the time shown. New leads appear separately from the <a href="/library">reviewed library</a>.</p>
 <p>People and agents can use the same <a href="/api/today?view=history">edition history</a>, <a href="/api/today?view=watch">watch definitions</a> and <a href="/for-agents">research tools</a>. For selected alert detections and grid matches, use <a href="/rubin">Rubin alerts</a>. For recent Roman submissions between editions, use <a href="/updates">the live search</a>.</p></section></div>`
}
function mini(census){
 const list=census.slice(-7),max=Math.max(...list.map(t=>t.roman+t.hst+t.jwst),1)
 return `<div class="nf-mini" aria-hidden="true">${list.map(r=>`<span title="${r.id} · ${r.roman+r.hst+r.jwst}"><i style="height:${Math.max(3,Math.round(100*(r.roman+r.hst+r.jwst)/max))}%"></i></span>`).join('')}</div>`
}
export function metrics(m){
 const a=m.releases,c=m.counts
 const good=id=>m.checks.find(q=>q.id===id)?.status==='ok'
 const watchOK=good('sky')&&good('overlap'),paperOK=good('arxiv')&&good('datacite')
 const hits=c.fields+c.footprints
 return `<div class="nf-strip">
 <div><div class="nf-label">${good('census')?'Archive product rows · provisional':'Count unavailable'}</div><div class="nf-big">${a?.total??'—'} ${a?mini(m.census):''}</div><p>${a?`As of ${when(m.archiveCheckedAt||m.checks.find(c=>c.id==='census')?.lastGood)} · Roman ${a.roman} · Webb ${a.jwst} · Hubble ${a.hst}. A Roman zero may not mean no new Roman data.`:'Totals unavailable'}</p></div>
 <div><div class="nf-label">Research leads</div><div class="nf-big">${paperOK?c.papers+c.datasets:'Partial'}</div><p>${paperOK?`${plural(c.papers,'preprint')} · ${plural(c.datasets,'DataCite record')}${c.doiFamilies<c.datasets?' in '+plural(c.doiFamilies,'DOI group'):''}`:'Check the source limits below'}</p></div>
 <div><div class="nf-label">Field changes</div><div class="nf-big">${watchOK?hits:'Partial'}</div><p>${watchOK?`${m.amounts.sky} Roman products monitored`:'One or more checks incomplete'}</p></div>
 </div>`
}
export function health(m){
 return m.checks.map(c=>`<details><summary><span>${esc(c.label)}</span><span class="nf-timestamp">${c.status==='unavailable'?'Last good · ':''}${when(c.lastGood)}</span><b class="nf-health-${c.status}">${c.status==='ok'?c.gap?'Date gap':'Checked':c.status==='sample'?'Limited':'Unavailable'}</b></summary>
 <div><p>${esc(c.scope)} ${c.partialReason?'Limited by '+esc(c.partialReason)+'. ':''}${c.omitted?c.omitted+' records deferred. ':''}${c.gap?'A gap exceeds the lookback period. Earlier days may be missing.':''}</p>
 <p>${c.rows==null?'No saved response':`${c.scanned} source rows checked · ${c.rows} kept after grouping or filtering`}.</p>${c.selection?`<p>${esc(c.selection.selection)}. ${c.selection.limited?.length?'Selection limits reached for '+esc(c.selection.limited.join(', '))+'. ':''}${c.selection.failed?.length?'Incomplete queries for '+esc(c.selection.failed.join(', '))+'. ':''}${c.selection.searched!=null?c.selection.searched+' distinct positions checked.':''}</p>`:''}
 <div class="nf-links">${c.queries.map((t,i)=>linkOut(t,c.queries.length>1?'Query '+(i+1):'Original query')).join('')}</div></div></details>`).join('')
}
const kinds={alert:'Rubin',dataset:'DataCite',paper:'arXiv',footprint:'ESASky',image:'MAST',field:'Roman WFI',backfill:'MAST'}
export function renderItems(rows){
 return rows.map(t=>{
  if(t.kind==='alert')return alertItem(t)
  const selected=t.watches.filter(k=>/^R[0-9]/.test(k))
  const info=t.kind==='image'?[t.product,t.band,t.instrument,'Program '+t.program].filter(Boolean).join(' · '):t.reason
  const day=t.updated||t.released||t.firstSeen
  return `<article class="nf-item" data-kind="${t.kind}"><div class="nf-context"><span>${kinds[t.kind]} · ${t.observatories.map(k=>obs[k]).join(' + ')}</span>
   <b>${esc(t.action)}</b>${t.late?'<b>Earlier update</b>':''}</div>
   <h3><a href="${ext(t.source)}" target="_blank" rel="noreferrer">${esc(t.title)} ${icon('diagonal',16)}</a></h3>
   <p>${esc(info)}</p><div class="nf-links"><span>${t.released?'Released':t.updated?'Updated':'Seen'} ${pretty(day)}</span>${t.observed?`<span>Observed ${pretty(t.observed,true)}</span>`:''}
   ${t.related?`<a href="${href(t.related)}">Open ${esc(t.record)}</a>`:''}
   ${t.parent?linkOut(t.parent,t.parentConfirmed?'Confirmed parent DOI':'Unconfirmed parent link'):''}
   ${t.resourceType?`<span>${esc(t.resourceType)}</span>`:''}${t.kind==='dataset'&&t.version?`<span>Version ${esc(t.version)}</span>`:''}
   ${selected.slice(0,3).map(id=>`<button data-filter="${id}">${id} ↗</button>`).join('')}
   <details><summary>Evidence</summary><div class="nf-proof">${linkOut(t.source,t.id)}<br>First logged ${when(t.firstSeen)}. ${esc(t.reason)}${t.revision?' '+esc(t.revision):''}</div></details></div></article>`
 }).join('').replace(/[ \t]+$/gm,'')
}
export function workItems(work){
 return work.slice(0,3).map(t=>`<article class="nf-task"><div class="nf-label">${t.id} · ${t.minutes} min${t.stage==='repeat'?' · Replication':''}</div><a href="${href(t.open)}">${esc(t.title)} ${icon('arrow',14)}</a><p>${esc(t.why)}</p><a class="nf-packet" href="${href(t.packet)}">Task packet</a></article>`).join('')||'<p>No task linked to this filter yet. Check the open work queue.</p>'
}

const brokerNames={alerce:'ALeRCE',fink:'Fink'}
export function alertItem(t){
 const points=t.records.map(r=>`<a href="/library?record=${esc(r.id)}">${esc(r.id)} · ${r.arcsec.toFixed(3)}″</a>`)
 const fields=t.fields.map(f=>`<a href="/rubin?section=${esc(f.section)}#fields">${esc(f.section)} · (${Math.round(f.x)}, ${Math.round(f.y)})${f.nearest?' · '+esc(f.nearest.start.slice(0,10)):''}</a>`)
 const stamp=t.observed.slice(0,16).replace('T',' ')+' UTC'
 return `<article class="nf-item nf-rubin-item" data-kind="alert">
  <div class="nf-context"><span>Rubin · ${t.brokers.map(id=>brokerNames[id]).join(' + ')}</span><b>${esc(t.action)}</b>${t.late&&!t.initialImport?'<b>Earlier observation</b>':''}</div>
  <h3><a href="${ext(t.source)}" target="_blank" rel="noreferrer">${esc(t.title)} ${icon('diagonal',16)}</a></h3>
  <p>${esc(t.reason)}</p>
  <div class="nf-links">${points.join(' ')}${fields.join(' ')}
  ${t.flags.length?`<span class="nf-alert-warn">${esc(t.flags.join(' · '))}</span>`:''}
  ${t.watches.filter(k=>/^R\d\d$/.test(k)).slice(0,3).map(id=>`<button data-filter="${esc(id)}">${esc(id)} ↗</button>`).join('')}
  <details><summary>Evidence</summary><div class="nf-proof">${linkOut(t.measurements||t.source,t.diaSourceId)}
  <br>Object ${esc(t.objectId||'unassigned')} · ${esc(stamp)} · ${esc(t.band)} band
  <br>RA ${t.ra.toFixed(6)}° · Dec ${t.dec.toFixed(6)}° · ICRS
  <br>Difference flux ${t.psfFluxNjy??'unknown'} nJy · uncertainty ${t.psfFluxErrNjy??'unknown'} nJy
  ${t.models?.length?'<br>Preliminary model labels · '+esc(t.models.map(z=>z.label).join(', ')):''}
  ${t.fields.filter(f=>f.nearest).map(({nearest:n})=>`<br>Closest known Roman visit · ${esc(n.id)} · ${esc(n.start)} · Rubin minus Roman ${n.daysAfterRoman} days`).join('')}
  <br>First logged ${when(t.firstSeen)}. Repeated detections can describe the same object.</div></details></div></article>`
}
