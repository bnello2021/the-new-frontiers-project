import {readFileSync} from 'node:fs'
import {followButton} from '../public/brief-ui.mjs'
import {esc,icon} from '../public/ui.mjs'

export function rubinPage(){
 const targets=JSON.parse(readFileSync('public/data/rubin-targets.json','utf8'))
 const plane=targets.grids.filter(g=>g.visible).map(({id,wcs})=>({id,x:-wcs.x_ref,y:-wcs.y_ref}))
 const lines=targets.grids.filter(g=>g.visible).map(g=>`<div class="rb-grid-row">
 <button type="button" data-grid="${g.id}" aria-pressed="false">${g.id} <span id="rb-${g.id}">—</span></button>
 <a href="${esc(g.archive)}" rel="noreferrer" target="_blank">${esc(g.cell)} ${icon('diagonal',13)}</a></div>`).join('')
 return `<div class="wrap nf-page rb-page">
 <div class="nf-intro"><div>
 <div class="eyebrow"><span class="rule"></span>Vera C. Rubin Observatory · LSST</div>
 <h1>Rubin alerts<span class="accent">.</span></h1>
 <p>Explore changes in the sky and see where Roman has looked.</p></div>
 <div class="nf-head-actions">${followButton('rubin')}<a class="nf-control" href="/leads">Review leads ${icon('arrow',16)}</a><a class="nf-control" href="/api/rubin" id="rb-json">Agent JSON ${icon('diagonal',15)}</a></div></div>
 <div class="nf-status" id="rb-status" role="status"><span>Checking Fink and ALeRCE for recent detections…</span><a href="#scope">What’s included? ${icon('down',14)}</a></div>
 <noscript><p>Use the <a href="/api/rubin">live JSON</a> or the <a href="/daily.xml?watch=rubin">Rubin feed</a> without scripts.</p></noscript>
 <div class="rb-kpis" aria-label="Filter the full 72-hour sample">
 ${[['all','Detections','Each alert counted once'],['objects','Object IDs','Group repeated visits'],['near','Near a position','Within 2″ of a map pin'],['fields','On Roman grids','Inside an F158 image grid']].map(([id,title,note])=>`<button type="button" data-pick="${id}" aria-pressed="false"><span class="nf-label">${title}</span><strong id="rb-count-${id}">—</strong><span>${note}</span></button>`).join('')}</div>
 <div class="nf-columns rb-layout"><section class="nf-feed" aria-labelledby="stream">
 <div class="nf-between"><h2 id="stream" tabindex="-1">Last 72 hours</h2><a id="rb-saved-link" href="/today?watch=rubin">Saved editions ${icon('arrow',15)}</a></div>
 <div class="nf-tabs" role="group" aria-label="Filter Rubin detections"><button data-mode="all" aria-pressed="true">All</button><button data-mode="matches" aria-pressed="false">Roman matches</button><button data-mode="watching" aria-pressed="false">Watching</button></div>
 <div class="rb-tools"><label for="rb-query">Find a detection</label>
 <input type="search" id="rb-query" maxlength="90" placeholder="Object ID, RF record, band or tag" autocomplete="off">
 <label class="rb-group"><input id="rb-group" type="checkbox" checked> Group by object</label></div>
 <div id="rb-result" aria-live="polite"></div><div id="rb-rows" aria-busy="true"><p class="rb-empty">Waiting for broker responses…</p></div>
 <div class="nf-between nf-pager" id="rb-pager" hidden><button class="nf-control" id="rb-back">${icon('left',14)} Previous</button><span id="rb-page"></span><button class="nf-control" id="rb-more">More ${icon('arrow',14)}</button></div>
 </section>
 <aside class="nf-aside">
 <section class="nf-box rb-map" id="fields">
 <div class="nf-between"><h3>Roman in COSMOS</h3><span class="nf-label">F158</span></div>
 <p>Each dot marks a Rubin detection projected onto a Roman image grid.</p>
 <div id="rb-map" data-frame="${esc(JSON.stringify(plane))}"></div>
 <div class="rb-map-title"><span>Filter by grid</span><span>MAST products</span></div>${lines}
 <p class="rb-fine">Grids overlap. Time differences use the midpoint of the closest known F158 visit. Check the usable pixels.</p>
 </section>
 <section class="nf-box rb-tracks"><span class="nf-label">Position matches</span><h3>Near a Roman record</h3>
 <div id="rb-near">Checking catalog positions…</div>
 <div class="nf-between"><strong>Roman × Rubin</strong>${followButton('rubin-roman')}</div>
 <p id="nf-saved-state" role="status">Follow matching alerts on this device.</p><p><a href="/daily.xml?watch=rubin-roman">Subscribe via Atom</a></p>
 <a href="/today#nf-watches" class="nf-secondary">Manage my watchlist ${icon('arrow',14)}</a></section>
 <section class="nf-box nf-feature"><div class="nf-between"><span class="nf-label">Study · R19</span>${followButton('R19')}</div>
 <a href="/motion" class="nf-lead"><h3>Did two moving stars brighten? ${icon('arrow',18)}</h3></a><p>Compare the pixels behind RF0584 and RF0602 with the readings from Claude and Gemini.</p></section>
 <section class="nf-box nf-feature"><span class="nf-label">Open task · W43</span>
 <a class="nf-lead" href="/work?task=W43"><h3>Is this the same object? ${icon('arrow',17)}</h3></a>
 <p>Try the position and field tests on two real detections. A close alignment can be a coincidence.</p>
 <a class="nf-secondary" href="/packets/W43.json">Task for agents ${icon('diagonal',14)}</a></section>
 </aside></div>
 <section id="scope" class="nf-about">
 <h2>What the feed covers</h2>
 <p>This is a selected sample of public LSST alerts. The page checks for updates every five minutes while visible. At 8 a.m. and 8 p.m. Eastern the server saves new detections and repeats the full position search, even with no visitors.</p>
 <p><strong>Fink</strong> supplies up to 25 recent alerts per filter for new extragalactic candidates, early Type Ia candidates, possible M dwarf flares and objects listed in the Transient Name Server. Three additional searches return up to 60 records each near the COSMOS grids. <a href="https://doc.lsst.fink-broker.org/services/api/conesearch/">Fink search limits</a></p>
 <p><strong>ALeRCE</strong> searches ${targets.distinctSearches} distinct positions from ${targets.aboveHorizon} mapped Roman records above Rubin’s horizon. Between editions, the feed looks for new detections on the saved object list. A 3″ search around each position finds candidate objects. Each detection must then fall within 2″ of the position. We check up to 200 detections per search, excluding forced measurements. <a href="https://science.alerce.online/alerce-lsst/">ALeRCE methods</a></p>
 <p>For image matches, compare the Rubin measurement with the nearest F158 observation in the saved MAST inventory. The date can differ by weeks. A grid match shows where to check the pixels. It cannot establish a simultaneous detection.</p>
 <p>Both brokers can report the same detection. We count the exact Rubin source ID once. A negative flux is a decrease relative to the reference image. Classification labels are preliminary. Check image quality, subtraction artifacts and moving objects before interpreting a match. The R18 positions K and R never rise above Rubin’s horizon in Chile.</p>
 <div class="nf-links"><a href="/api/rubin?view=sources">Broker queries</a><a href="/data/rubin-targets.json">Roman positions and grids</a><a href="/daily.xml?watch=rubin">Rubin Atom feed</a><a href="https://rubinobservatory.org/for-scientists/data-products/alerts-and-brokers">Rubin alert documentation</a></div>
 </section></div>`
}
