import {checkResult} from './agents/packet.mjs'
import {release} from './settings.mjs'

export async function validation(get){
 const input=document.querySelector('#draft-note')
 const state=document.querySelector('#note-state')
 const check=document.querySelector('#note-check')
 const sample=document.querySelector('#note-sample')
 const reset=document.querySelector('#note-reset')
 const [schema,queue]=await Promise.all([get('/data/submission.schema.json'),get('/data/tasks.json')])
 const ids=queue.map(t=>t.id)
 const feedback=(message,ok=false)=>{
   state.textContent=message
   state.classList.toggle('pass',ok)
 }
 input.oninput=()=>{
   feedback('')
   sample.disabled=input.value.length!==0
 }
 check.disabled=false
 check.onclick=()=>{
   let report
   try{report=JSON.parse(input.value)}catch{return feedback('Paste a single JSON object. Remove Markdown fences or extra text.')}
   const issues=checkResult(report,{schema,release,ids})
   if(issues.length)return feedback(issues.join(' '))
   feedback(report.task+' · Required fields present. Verify the evidence and remove private details before sharing. Nothing was sent.',true)
 }
 sample.onclick=async()=>{
   sample.disabled=true
   try{
     const json=await get('/examples/W03/result.json')
     if(!input.value){
       input.value=JSON.stringify(json,null,2)
       feedback('Example loaded. Try the format check or clear this box for your own report.')
     }
   }catch{feedback('Example unavailable. Paste your own report to continue.');sample.disabled=false}
 }
 reset.onclick=()=>{
   input.value=''
   input.oninput()
   input.focus()
 }
}
