/** Local-only review notes. No network writes, storage or credentials. */
import {esc} from './ui.mjs'
const slots=['Claude','Gemini']
const drafts=new Map()
export const digest=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
const encode=v=>new TextEncoder().encode(v)
export function download(name,bytes,type){
 const a=document.createElement('a')
 const url=URL.createObjectURL(new Blob([bytes],{type}))
 a.href=url;a.download=name
 document.body.append(a)
 a.click()
 a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),10000)
}
export async function verifyPacket(packet){
 const text=encode(packet.text),img=packet.image
 if(!['blind','audit'].includes(packet.stage)||text.length!==packet.bytes||await digest(text)!==packet.sha256)throw Error('Invalid text')
 if(!img)return null
 const bytes=Uint8Array.from(atob(img.base64),c=>c.charCodeAt(0))
 if(img.mime!=='image/png'||bytes.length!==img.bytes||bytes.length>240000||await digest(bytes)!==img.sha256)throw Error('Invalid image')
 return bytes
}
export function replies(el,packet,id,ref,visit){
 const key=[id,visit?.diaSourceId,packet.stage,packet.sha256,packet.image?.sha256].join('-')
 const state=drafts.get(key)||{open:0,slots:slots.map(model=>({model,text:'',revision:'',locked:false}))}
 drafts.set(key,state)
 function paint(){
  const ready=state.slots.every(s=>s.locked)
  const selected=state.slots[state.open]
  el.innerHTML=`<h3>Compare first answers</h3>
   <p class="ld-sub">Paste answers here after separate manual reviews. Each saved answer stays hidden until both are recorded. Drafts live only in this tab. Export before reloading.</p>
   ${ready?`<div class="ld-response">${state.slots.map(s=>`<div><h4>${s.model} · ${esc(s.revision||'version unreported')}</h4><p>${esc(s.text)}</p></div>`).join('')}</div>
    <label>What agrees, what needs correcting and what would settle it?<textarea id="ld-notes" rows="3" maxlength="8000">${esc(state.notes||'')}</textarea></label>
    <button type="button" class="nf-control" id="ld-export">Download comparison · JSON</button>`:
    `<div class="ld-actions">${state.slots.map((s,i)=>`<button type="button" class="nf-control" data-reviewer="${i}" aria-pressed="${state.open===i}" ${s.locked?'disabled':''}>${s.model}${s.locked?' · saved':''}</button>`).join('')}</div>
    <label>Model or revision, if displayed<input id="ld-revision" maxlength="100" autocomplete="off" value="${esc(selected.revision)}"></label>
    <label>First answer from ${selected.model}<textarea id="ld-answer" rows="5" maxlength="30000" autocomplete="off" placeholder="Use only the answer. Leave account details out.">${esc(selected.text)}</textarea></label>
    <button type="button" class="nf-control" id="ld-lock" ${selected.text.trim()?'':'disabled'}>Save ${selected.model} in this tab</button>`}
   <p class="ld-sub" role="status">${ready?'Both answers are recorded. Nothing has been submitted.':'No information is sent to the site or either model.'}</p>`
  const find=k=>el.querySelector('#ld-'+k)
  if(ready){
   find('notes').oninput=e=>{state.notes=e.target.value}
   find('export').onclick=async()=>{
    const report={format:'newfrontiers.manual-review/1',selection:id,evidence:ref,stage:packet.stage,
     ...visit?{reviewVisit:{source:visit.diaSourceId,visit:visit.visit,band:visit.band,observed:visit.observed}}:{},
     promptSha256:packet.sha256,imageSha256:packet.image?.sha256||null,source:'Operator-entered, unverified replies',
     replies:await Promise.all(state.slots.map(async s=>({model:s.model,revision:s.revision||null,text:s.text,
      sha256:await digest(encode(s.text)),recordedAt:s.time}))),notes:state.notes||''}
    download('review-'+id+'-'+packet.stage+'.json',JSON.stringify(report,null,2)+'\n','application/json')
   }
  }else{
   for(const b of el.querySelectorAll('[data-reviewer]'))b.onclick=()=>{state.open=Number(b.dataset.reviewer);paint()}
   find('revision').oninput=e=>{selected.revision=e.target.value}
   find('answer').oninput=e=>{selected.text=e.target.value;find('lock').disabled=!selected.text.trim()}
   find('lock').onclick=()=>{
    if(!selected.text.trim())return
    selected.locked=true
    selected.time=new Date().toISOString()
    state.open=1-state.open
    paint()
    const next=find('answer')||find('notes')
    next?.focus()
   }
  }
 }
 paint()
}
