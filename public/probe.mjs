/** Four synchronized panels from a single signed display strip. Numerical outputs use the original arrays. */
export function initProbe(files){
 const el=id=>document.getElementById(id)
 const pick=el('probe-target'),when=el('probe-visit'),zoom=el('probe-zoom')
 const url=new URL(location.href)
 const key=(url.searchParams.get('probe')||'').replace(' ','+')
 if(Object.hasOwn(files,key))pick.value=key
 if(url.searchParams.get('date')==='2')when.value='1'
 if(url.searchParams.get('zoom')==='0')zoom.checked=false
 const imgEls=Array.from(el('probe-view').querySelectorAll('.probe-panels img'))
 const decimal=v=>v.toFixed(3)
 function display(rewrite){
   const record=files[pick.value]
   if(!record)return
   const n=Number(when.value),v=record.visits[n]
   const factor=zoom.checked?Math.min(3.6,64/(record.radiusPixels*1.25+10)):1
   imgEls.forEach((im,i)=>{
     im.style.width=400*factor+'%'
     im.style.left=50-(i+.5)*100*factor+'%'
     im.style.top=50-(n+.5)*100*factor+'%'
     if(im.getAttribute('src')!==record.path)im.src=record.path
   })
   const text=el('probe-numbers')
   text.textContent='At 0° on this visit · All directions '+decimal(v.all)+' · Sectors hidden '+decimal(v.guard)+(v.baseFit?'':' · No center fit on the original')
   const u=new URL(location.href)
   u.searchParams.set('probe',pick.value)
   u.searchParams.set('date',String(n+1))
   if(zoom.checked)u.searchParams.delete('zoom');else u.searchParams.set('zoom','0')
   u.hash='response'
   if(rewrite)history.replaceState(null,'',u)
   const links=el('probe-links')
   links.replaceChildren()
   for(const [title,href] of [['Link to this view',u.href],['All angles as JSON',record.api],['Uncropped panels',record.path],['Original pair',record.pixels]]){
     const link=document.createElement('a')
     link.className='link'
     link.textContent=title
     link.href=href
     links.append(link)
   }
 }
 for(const control of [pick,when,zoom])control.addEventListener('change',()=>display(true))
 display(false)
}
