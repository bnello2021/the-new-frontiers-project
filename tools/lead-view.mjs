import {icon} from '../public/ui.mjs'

export function leadPage(){
 return `<div class="wrap nf-page ld-page">
 <div class="nf-intro"><div>
 <div class="eyebrow"><span class="rule"></span>Roman × Rubin · Research queue</div>
 <h1>Review new leads<span class="accent">.</span></h1>
 <p>Check a match, give two reviewers the same anonymous evidence and compare their first answers.</p></div>
 <div class="nf-head-actions"><a class="nf-control" href="/today">Today</a><a class="nf-control" href="/api/leads" id="ld-api">Agent JSON ${icon('diagonal',15)}</a></div></div>
 <div class="ld-banner"><div><span id="ld-stamp" class="nf-label">Reading the latest saved edition…</span>
 <p id="ld-live" role="status"></p></div>
 <label>Edition <select id="ld-date" aria-label="Choose an edition" disabled><option value="">Latest saved</option></select></label></div>
 <div id="ld-notice" class="ld-note" hidden></div>
 <div class="ld-desk">
 <aside aria-label="Review queue"><div class="ld-sort"><h2>Matches</h2>
 <label><select id="ld-filter" aria-label="Filter matches" disabled><option value="all">All</option></select></label></div>
 <div id="ld-list" class="ld-list" aria-live="polite"></div>
 <div class="ld-pager" hidden><button class="nf-control" id="ld-prev" type="button">Previous</button><button class="nf-control" id="ld-next" type="button">Next</button></div>
 <p class="ld-sub">New means the first logged pairing of a Rubin object and a Roman catalog position. Multiple visits can share one row. A match within 2″ can be a coincidence.</p>
 <a class="ld-more" href="/background">R20 · See a completed study ${icon('arrow',16)}</a></aside>
 <section id="ld-selected" tabindex="-1" aria-label="Selected review packet" aria-busy="true"><h2>Preparing the view…</h2></section>
 </div>
 <section id="follow-up" aria-label="Later visit check" hidden></section>
 <details class="ld-methods" id="method"><summary>How the queue and manual reviews work</summary>
 <p>The existing 8 AM and 8 PM Eastern checks group public Rubin alerts within 2″ of visible Roman catalog pins. A grid crossing alone does not qualify. We show the earliest eligible detection in each group. A repeated broker report is the same detection.</p>
 <p>For a new pair, the server looks for earlier public Roman F158 images at MAST. The dated footprint table is a fallback. A failed lookup leaves coverage uncertain. New matches can include a small Roman cutout, three Rubin images, an aperture check, a direct Fink lookup and a Gaia DR3 comparison. Masked, absent or unsupported data are labeled. An alert can come from noise, a moving object, an artifact or a change in brightness. No match is automatically added to the reviewed library.</p>
 <p>If all three cutouts are missing from the first visit, we can check the next eligible visit for that object. Both brokers must agree on the later detection. A “Later visit” label means the packet uses that visit alone. A difference between filters cannot by itself show a change in brightness.</p>
 <p>A scheduled retry can add a verified Roman panel while keeping the original Rubin panels. Check the hashes on the same files for both reviewers. Reload the queue if the file set changes.</p>
 <p>Give each reviewer the same files in a fresh chat. Record the first answers before revealing the source or opening a second round. Use a new chat for the numerical audit. Earlier reviews and publications can bias a reader.</p>
 <p>This site makes no model calls and collects no replies. The comparison tool holds drafts in this tab until you reload or close it. Download a copy to keep it. Use the TXT file for a byte-for-byte comparison. A clipboard can change line endings. Review each claim and remove private details before sharing a report.</p>
 <a href="/for-agents" class="ld-more">Agent instructions</a> · <a href="https://github.com/bnello2021/the-new-frontiers-project/blob/main/research/lead-packets.md" class="ld-more">Selection and image checks</a> · <a class="ld-more" href="/data/lead-coverage.json">Roman footprint index</a> · <a class="ld-more" href="/data/lead-discovery.json">Archive checks</a> · <a href="/leads?date=2027-01-01-am" class="ld-more">January 1 example</a></details>
 <noscript>Use <a href="/api/leads">the JSON queue</a> for the latest edition or read <a href="/background">the published W44 analysis</a>. Interactive review tools require JavaScript.</noscript>
 </div>`
}
