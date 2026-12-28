import {release} from './settings.mjs'
const form=document.getElementById('nf-vote')
form.addEventListener('submit',event=>{
 event.preventDefault()
 const data=new FormData(form)
 const rows=['K','R'].map(id=>({id,viewOrder:[1,2,3,4].map(i=>data.get(id+i)),assessment:data.get(id)}))
 const output={task:'W38',release,format:'Personal review in shuffled view order',rows}
 const link=document.createElement('a')
 link.download='W38-review.json'
 link.href=URL.createObjectURL(new Blob([JSON.stringify(output,null,2)+'\n'],{type:'application/json'}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 document.getElementById('nf-results').hidden=false
 document.getElementById('nf-voted').textContent='Download requested. No answers sent.'
})
