import {readJson,head,button,select} from './shell.mjs'
import {byObservatory,observatoryOptions} from '../public/observatories.mjs'
import {site} from '../public/settings.mjs'
import {esc,arrow,icon} from '../public/ui.mjs'

export function outcomes(){
 const {items}=readJson('outcomes')
 const experiments=items.filter(t=>t.kind==='experiment').length
 const categories=[['negative','Negative'],['inconclusive','Inconclusive'],['positive','Positive'],['measurement','Measurement']]
 const names=Object.fromEntries(categories)
 const local=url=>url.startsWith(site+'/')?url.slice(site.length):url
 const disclosure='Unblinded results. Finish any blind review before reading this page.'
 return head('Research record','What we’ve tried','Search '+experiments+' experiments and '+(items.length-experiments)+' worked reports. Check what failed, inspect the evidence and choose a next step.',
  button('/work','Open work',true)+button('/data/outcomes.json','Download JSON',false,'code'))+`
 <div class="wrap section-body results-log">
  <p class="hint">${disclosure} These are project results. A negative result applies only to the test described. Completed examples remain available for replication.</p>
  <form class="log-form" id="log-form" action="/results">
   <label class="log-search"><span>Search results</span><input name="q" type="search" placeholder="ID, method or finding" maxlength="260" autocomplete="off"></label>
   ${select('outcome','Finding',categories,'Any finding')}
   ${select('kind','Record type',[['experiment','Experiment'],['report','Worked report']],'All work')}
   ${select('observatory','Observatory',observatoryOptions,'All observatories')}
   <a class="reset" href="/results">Reset</a>
  </form>
  <div class="resultshead"><h2 id="log-total" role="status">${items.length} results</h2><a class="arrow" href="/api/runs?kind=all" id="log-api">Current search as JSON ${icon('diagonal',15)}</a></div>
  <p id="log-empty" hidden>Try a shorter term or <a href="/results">clear the filters</a>. For unreported tasks, check the issue history from <a href="/work">Open work</a>.</p>
  <div class="log-list">${items.map(row=>`<details id="${row.id}">
    <summary><span class="mono">${row.id}</span><strong>${esc(row.title)}</strong>
     <span class="log-label" data-outcome="${row.outcome}">${names[row.outcome]}</span>${icon('down',20)}</summary>
    <div class="log-body">
     <div class="eyebrow">${row.kind==='report'?'Worked report':'Experiment'} · ${row.observatories.map(id=>esc(byObservatory[id].label)).join(' / ')}</div>
     <p>${esc(row.summary)}</p><p><strong>Limits</strong> ${esc(row.limits)}</p>
     ${row.supplement?`<p><strong>Follow-up</strong> ${esc(row.supplement.summary)} <a href="${esc(local(row.supplement.link))}">Measurements and coverage</a></p>`:''}
     ${row.followUp?`<p><strong>Next check</strong> ${esc(row.followUp)}</p>`:''}
     <div class="underlinks">${arrow(local(row.link),row.kind==='report'?'Replicate this task':'Read the experiment')}
      ${arrow(local(row.evidence.url),row.kind==='report'?'Original report':'Evidence file')}
      ${row.correction?.evidence?arrow(local(row.correction.evidence),'Correction evidence'):''}
      ${row.kind==='report'?arrow('/packets/'+row.id+'.json','Task packet'):row.next.map(id=>arrow('/work?task='+id,id)).join('')}
      ${arrow('/results#'+row.id,'Permalink')}</div>
     <p class="log-hash">${row.evidence.bytes.toLocaleString('en-US')} bytes · SHA-256 <code>${row.evidence.sha256}</code></p>
    </div></details>`).join('')}
  </div>
  <noscript>All results are listed here. Use your browser’s Find command to search without JavaScript.</noscript>
 </div><script type="module" src="/results.mjs"></script>`.replace(/[ \t]+$/gm,'')
}
