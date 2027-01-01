// The links open the original image without script. Keep all measurements
// and source credits in the rendered page for readers and agents.
const viewer=document.querySelector('dialog.mt-viewer')
if(viewer?.showModal){
 const tabs=[...viewer.querySelectorAll('[data-switch]')]
 const stage=viewer.querySelector('.mt-zoom')
 const marks=viewer.querySelector('input')
 let panels=[],selected=0
 function display(index){
  selected=(index+panels.length)%panels.length
  const panel=panels[selected]
  const field=panel.closest('.mt-field')
  const label=panel.querySelector('.mt-panel-head').textContent.trim()
  viewer.querySelector('h2').textContent=field.id+' · '+label
  stage.replaceChildren(panel.querySelector('.mt-tile').cloneNode(true))
  viewer.querySelector('#mt-description').textContent=panel.querySelector('img').alt+' '+(selected===4?'Orange adds light. Blue subtracts it.':'North up, east left. All panels span 4.4″.')
  tabs.forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.switch===panel.dataset.img)))
 }
 for(const link of document.querySelectorAll('.mt-panel')){
  link.addEventListener('click',e=>{
   if(e.button!==0||e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return
   panels=[...link.parentElement.querySelectorAll('.mt-panel')]
   marks.checked=link.closest('.mt-field').querySelector('.mt-toggle input').checked
   display(panels.indexOf(link))
   viewer.showModal()
   e.preventDefault()
  })
 }
 for(const tab of tabs)tab.addEventListener('click',()=>display(panels.findIndex(p=>p.dataset.img===tab.dataset.switch)))
 viewer.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft'].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey)return
  e.preventDefault()
  display(selected+(e.key==='ArrowRight'?1:-1))
  if(e.target.closest('.mt-tabs'))tabs[selected].focus()
 })
 viewer.addEventListener('click',e=>{
  const r=viewer.getBoundingClientRect()
  if(e.target===viewer&&(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom))viewer.close()
 })
}
