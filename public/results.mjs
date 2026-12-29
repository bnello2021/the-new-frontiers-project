import {filterResults} from './outcomes.mjs'
const form=document.getElementById('log-form')
const total=document.getElementById('log-total')
const api=document.getElementById('log-api')
const empty=document.getElementById('log-empty')
const elements=[...document.querySelectorAll('.log-list details')]
const terms=new URLSearchParams(location.search)
for(const input of form.elements)if(terms.has(input.name))input.value=terms.get(input.name)
function showHash(){
 const item=elements.find(node=>node.id===location.hash.slice(1))
 if(item&&!item.hidden){item.open=true;item.scrollIntoView({block:'start'})}
}
showHash()
window.addEventListener('hashchange',showHash)
async function init(){
 const response=await fetch('/data/outcomes.json',{credentials:'omit'})
 if(!response.ok)throw Error('Results file unavailable')
 const {items}=await response.json()
 function apply(update){
  const args=new URLSearchParams()
  for(const [key,value] of new FormData(form))if(value.trim())args.set(key,value.trim())
  const visible=new Set(filterResults(items,Object.fromEntries(args)).map(t=>t.id))
  for(const row of elements)row.hidden=!visible.has(row.id)
  total.textContent=visible.size+(visible.size===1?' result':' results')
  empty.hidden=visible.size>0
  if(update)history.replaceState(null,'',location.pathname+(args.size?'?'+args:''))
  if(!args.has('kind'))args.set('kind','all')
  api.href='/api/runs?'+args
 }
 form.addEventListener('submit',event=>{event.preventDefault();apply(true)})
 form.addEventListener('input',()=>apply(true))
 apply(false)
}
init().catch(()=>{total.textContent='Filters unavailable. Use Find to search all results.'})
