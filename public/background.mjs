for(const card of document.querySelectorAll('.bg-card')){
 const group=card.querySelector('.bg-switch')
 group.hidden=false
 group.addEventListener('click',event=>{
  const button=event.target.closest('button[data-series]')
  if(!button)return
  for(const b of group.children)b.setAttribute('aria-pressed',String(b===button))
  for(const panel of card.querySelectorAll('[data-figure]'))panel.hidden=panel.dataset.figure!==button.dataset.series
 })
}
