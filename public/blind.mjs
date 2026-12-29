import {release,site} from './settings.mjs'
const form=document.getElementById('nf-vote')
const asJSON=obj=>JSON.stringify(obj,null,2)+'\n'
const save=(file,text)=>{
 const link=document.createElement('a')
 link.download=file
 link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
form.addEventListener('submit',event=>{
 event.preventDefault()
 const data=new FormData(form)
 const rows=['K','R'].map(id=>({id,viewOrder:[1,2,3,4].map(i=>data.get(id+i)),assessment:data.get(id)}))
 if(rows.some(r=>!r.assessment.trim())){
  document.getElementById('nf-voted').textContent='Include your assessment for both rows.'
  return
 }
 const output={task:'W38',release,priorExposure:data.get('priorExposure'),
  evidence:JSON.parse(form.dataset.hashes),format:'Personal review in shuffled view order',rows}
 const original=asJSON(output)
 const repeat=()=>save('W38-review.json',original)
 repeat()
 for(const field of form.elements)field.disabled=true
 document.getElementById('nf-again').onclick=repeat
 document.getElementById('nf-results').hidden=false
 document.getElementById('nf-voted').textContent='Download requested. No answers sent.'
 // Preserve the first response byte for byte. Only the coordinator's second file uses the report schema.
 const report=document.getElementById('nf-report-form'),state=document.getElementById('nf-report-state')
 report.onsubmit=async ev=>{
  ev.preventDefault()
  const details=new FormData(report)
  state.textContent='Checking the report…'
  try{
   const [{checkResult},schema,bytes]=await Promise.all([
    import('./agents/packet.mjs'),fetch('/data/submission.schema.json').then(r=>r.json()),
    crypto.subtle.digest('SHA-256',new TextEncoder().encode(original))
   ])
   const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
   const votes=r=>r.id+' | '+r.viewOrder.map((v,i)=>(i+1)+':'+v).join(' ')
   const full=rows.map(r=>votes(r)+' | '+r.assessment).join('\n')
   const result=Array.from(full).length<=2500?full:rows.map(votes).join('\n')+'\nSee W38-review.json for the full assessments.'
   const summary={task:output.task,release,priorExposure:output.priorExposure,status:details.get('status'),
    method:'Visual assessment of the eight views in the displayed order on the W38 review sheet.',
    evidence:[...output.evidence,'W38-review.json SHA-256 '+digest],result,limits:details.get('limits'),next:details.get('next'),
    sources:['instructions.txt','field.png'].map(f=>site+'/review/revisit/'+f)}
   const problems=checkResult(summary,{ids:[output.task],release,schema})
   if(problems.length){state.textContent=problems.join(' ');return}
   save('result.json',asJSON(summary))
   state.textContent='Format checked. Keep both files together. Nothing was sent.'
  }catch{state.textContent='Could not check the format. Keep your original review and retry from the secure site.'}
 }
})
