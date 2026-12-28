import {site,projectSite,previousSite} from './settings.mjs'
import {readCollection,importCollection,maxBytes,fileName} from './collection.mjs'

const byId=id=>document.getElementById(id)
const label=(n,word)=>n+' '+(n===1?word:word==='watch'?'watches':word+'s')
const count=(r,w)=>label(r,'record')+' and '+label(w,'watch')

export function setupTransfer(){
 const box=byId('nf-backup'),hint=byId('nf-transfer-hint'),state=byId('nf-transfer-state')
 const file=byId('nf-file'),open=byId('nf-import'),save=byId('nf-export')
 const allowed={records:new Set(box.dataset.records.split(' ')),watches:new Set(box.dataset.watches.split(' '))}
 const link=(host,name)=>{
  const a=document.createElement('a')
  a.href=host+'/today#nf-backup'
  a.textContent=name
  a.rel='noreferrer'
  return a
 }
 const legacy=[projectSite,previousSite].includes(location.origin)
 if(legacy){
  hint.append('Download here. Then open ',link(site,'newfrontiersproject.org'),' and choose Import lists.')
  box.querySelector('summary').textContent='Move my lists to the new site'
 }else{
  hint.append('Moving from ',link(projectSite,'the Vercel site'),' or ',link(previousSite,'Roman Fieldnotes'),'? Download there. Then come back here and choose Import lists.')
 }
 function reveal(){
  if(location.hash!=='#nf-backup')return
  box.open=true
  box.scrollIntoView({block:'center'})
 }
 window.addEventListener('hashchange',reveal)
 reveal()
 save.onclick=()=>{
  try{
   const selection=readCollection(localStorage,allowed)
   const data=new Blob([JSON.stringify(selection)],{type:'application/json'})
   if(data.size>maxBytes)throw Error('Too large')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(data)
   a.download=fileName
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   state.textContent='Prepared '+count(selection.records.length,selection.watches.length)+'.'
  }catch{state.textContent='Could not read both lists. Check this browser’s site storage and try again.'}
 }
 open.onclick=()=>file.click()
 file.onchange=async()=>{
  const input=file.files[0]
  if(!input)return
  file.value=''
  if(input.size>maxBytes){state.textContent='Choose a New Frontiers file up to 32 KB.';return}
  open.disabled=true
  try{
   const text=await input.text()
   const result=importCollection(text,localStorage,allowed)
   state.textContent='Added '+count(result.addedRecords,result.addedWatches)+'. Now following '+label(result.watches.length,'watch')+' with '+label(result.records.length,'record')+' saved.'
   document.dispatchEvent(new Event('collectionchange'))
  }catch(error){
   state.textContent=error instanceof DOMException?'Could not import. Check file access and this browser’s storage.':'Choose an original New Frontiers lists file. Unexpected format or unknown IDs.'
  }finally{open.disabled=false}
 }
}
