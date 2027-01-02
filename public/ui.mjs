import {labels,topics,repo,groups} from './settings.mjs'
import {byObservatory} from './observatories.mjs'
// A queue link contains a record and an exact Rubin detection. It must
// reach the packet without opening the library's identifying record dialog.
export function pageSelection(page,params){
 if(params.has('record')){
  const record=params.get('record')
  if(page==='leads'&&params.has('source'))return {kind:'review',record,source:params.get('source')}
  return {kind:'record',record}
 }
 return params.has('task')?{kind:'task',task:params.get('task')}:null
}
const lines={
 search:'<circle cx="10" cy="10" r="6.7"/><path d="m15 15 5.3 5.3"/>',
 arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',diagonal:'<path d="M5 19 19 5M7 5h12v12"/>',
 left:'<path d="M20 12H4m6-6-6 6 6 6"/>',chevron:'<path d="m9 6 6 6-6 6"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 mark:'<path d="M6 4a1.8 1.8 0 0 1 1.8-1.5h8.4A1.8 1.8 0 0 1 18 4v17l-6-4.3-6 4.3z"/>',
 save:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
 close:'<path d="M5 5l14 14M5 19 19 5"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 spark:'<path d="M10 3c1 7 1.5 8.5 8 10-6.5 1.5-7 3-8 10-1-7-1.5-8.5-8-10 6.5-1.5 7-3 8-10ZM19 1v6M16 4h6"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 7V5c0-1-1-2-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/>',
 check:'<path d="m4 13 5 5L20 6"/>',
 cross:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M9 12h6m-3-3v6"/>',
 github:'<path fill="currentColor" stroke="none" d="M12 .8a11.4 11.4 0 0 0-3.6 22.2c.56.1.77-.25.77-.54v-2.13c-3.1.68-3.81-1.34-3.81-1.34-.5-1.35-1.25-1.69-1.25-1.69-1.03-.72.08-.71.08-.71 1.13.08 1.73 1.18 1.73 1.18 1.01 1.76 2.65 1.25 3.31.95.1-.75.39-1.26.71-1.55-2.53-.29-5.18-1.28-5.18-5.65 0-1.25.44-2.27 1.16-3.08-.12-.28-.5-1.45.11-3.03 0 0 .95-.3 3.13 1.18a10.91 10.91 0 0 1 5.7 0c2.17-1.48 3.12-1.18 3.12-1.18.62 1.58.23 2.75.11 3.03a4.45 4.45 0 0 1 1.17 3.08c0 4.39-2.66 5.35-5.2 5.64.41.36.77 1.05.77 2.12v3.18c0 .3.2.65.78.54A11.4 11.4 0 0 0 12 .8Z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
 filter:'<path d="M3 7h6M15 7h6M3 17h11m5 0h2"/><circle cx="12" cy="7" r="2.5"/><circle cx="16.5" cy="17" r="2.5"/>',
 all:'<circle cx="12" cy="12" r="9"/><path d="m9.2 9.2 7-2-2 7-7 2z"/><circle cx="12" cy="12" r=".8"/>',
 'dark-matter':'<circle cx="12" cy="12" r="4.7"/><path d="M2 12a10 10 0 0 1 10-10m0 20a10 10 0 0 0 10-10M3 17l4-1M17 8l4-1"/>',
 exoplanets:'<circle cx="12" cy="12" r="7.8"/><ellipse cx="12" cy="12" rx="12" ry="3.3" transform="rotate(-29 12 12)"/>',
 galaxies:'<path d="M20 5C15-1 3 7 6 13c2.4 5 11.3-.5 7-3.2S2 12 4 18M4 19c5 6 17-2 14-8-2.4-5-11.3.5-7 3.2S22 12 20 6"/>',
 stars:'<path d="M9 3c.6 6.1 1.5 8.2 7.5 9.6C10.4 14 9.7 15 9 22 8.2 15 7.2 14 1.5 12.6 7.2 11.2 8.1 9 9 3ZM19 2v6m-3-3h6"/>',
 transients:'<path d="M2 13h4l3-8 4 15 3.5-10 2 3H22"/>',
 'solar-system':'<circle cx="8" cy="15" r="4.2"/><path d="m5 12 9-9m-3 15 10-10m-2-5-7 7"/>',
 cosmology:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7q7 4 14 0M5 17q7-4 14 0"/>',
 instruments:'<path d="m3 11 14-8 4 8L5 15zM12 14l-4 7m4-7 5 7M8 8l3 6"/>',
 book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Zm0 0v14"/>',
 code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16"/>',
 lab:'<path d="M8 3h8m-6 0v7l-6 9c-.6 1 .2 2 1.5 2h13c1.3 0 2.1-1 1.5-2l-6-9V3M8 14h8"/>',
 eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3.6"/>',
 dot:'<circle cx="12" cy="12" r="4" fill="currentColor"/>',
 note:'<path d="M5 3h10l4 4v14H5zM9 11h6m-6 4h5M14 3v5h5"/>',
 play:'<path d="m7 4 12 8-12 8z"/>'
}
export const icon=(name,n=18)=>`<svg class="icon i-${name}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${lines[name]||''}</svg>`
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const date=d=>d?new Date(d+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Undated'
export const badge=s=>`<span class="badge">${esc(s)}</span>`
export const arrow=(href,label,ext=false)=>`<a class="arrow" href="${esc(href)}"${ext?' target="_blank" rel="noreferrer"':''}>${esc(label)} ${icon(ext?'diagonal':'arrow',16)}</a>`
export function bookmark(r,saved=false){return `<button type="button" title="${saved?'Remove from saved':'Save record'}" class="bookmark btn-icon" data-save="${r.id}" aria-label="${saved?'Unsave':'Save'} ${esc(r.title)}" aria-pressed="${saved}">${icon('mark',19)}</button>`}
export const workLine=w=>`<a class="taskline" href="/work?task=${w.id}"><span>${esc(w.title)}</span>${icon('diagonal',16)}<small>${w.minutes} min <b>·</b> ${w.mb} MB <b>·</b> ${w.who==='human+agent'?'Human or agent':w.who==='human'?'Human':'Agent'}</small></a>`
export function searchForm(value='',big=false){
 return `<form action="/library" class="searchbox${big?' hero-search':''}" role="search">${icon('search',23)}<input name="q" aria-label="Search research or ask a question" type="search" maxlength="260" value="${esc(value)}" placeholder="Search or ask a question…" autocomplete="off"><button aria-label="Search" type="submit">${big?'Search ':''}${icon('arrow',19)}</button></form>`
}
export function recordLine(r,saved=false){
 return `<article class="recordline"><div class="mainline"><div class="meta">${badge(groups[r.source][0])} <span>${esc(r.subject)}</span>${r.observatories?.length?`<span class="row-scopes">${r.observatories.map(k=>esc(byObservatory[k].label)).join(' + ')}</span>`:''}${r.ai?`<span class="ai">${icon('spark',13)} ${esc(r.ai)}</span>`:''}</div><h3><a data-record="${r.id}" href="/library?record=${r.id}">${esc(r.title)}</a></h3><p>${esc(r.by)}${r.date?' <b>·</b> '+date(r.date):''}</p></div>${bookmark(r,saved)}</article>`
}
export const tabRow=(active='all',home=false)=>`<nav class="topics" aria-label="Research topics">${[['all','All topics'],...topics].map(([key,title])=>`<a data-topic="${key}" href="${home?'':'/library'}?topic=${key}" ${active===key?'aria-current="page"':''}>${icon(key,17)}${title}</a>`).join('')}</nav>`
