/** Sky values in the JSON describe the displayed, y-reversed preview. */
const byId=id=>document.getElementById(id)
const ring=(x,y,r,stroke)=>`<circle cx="${x}" cy="${y}" r="${r}" stroke="${stroke}" fill="none" stroke-width=".77"/>`
function view(){
 const levels=[...document.querySelectorAll('.scale-level')]
 const image=byId('scale-preview'),arm=byId('scale-arm')
 function display(b){
   const key=b.dataset.scale
   for(const el of levels)el.setAttribute('aria-pressed',String(el===b))
   byId('scale-caption').textContent=key==='reference'?'Original size range':b.firstElementChild.textContent+' · '+key
   image.src='/examples/scale-'+encodeURIComponent(key)+'.png'
 }
 for(const b of levels)b.onclick=()=>display(b)
 arm.onchange=()=>{
  for(const b of levels){
   const n=b.dataset[arm.value]
   b.lastElementChild.textContent=n+'/99'
   b.querySelector('i').style.width=(n/99*100)+'%'
  }
 }
}

export async function foreground(json){
 view()
 const cat=await json('sector-catalog'),q=new URL(location.href)
 const picker=byId('target'),marks=byId('target-marks'),svg=byId('target-svg')
 const init=q.searchParams.get('target')?.replace(' ','+')
 if(cat.records.some(t=>t.code===init))picker.value=init
 function show(){
   const r=cat.records.find(t=>t.code===picker.value)
   const [cx,cy]=r.center
   const radius=r.einsteinArcsec
   const html=[]
   for(const [dy,method]of [[0,'raw'],[128,'guard']]){
     for(const dx of [0,128]){
       if(radius)html.push(ring(cx+dx+.5,cy+dy+.5,radius/cat.pixelArcsec,'#68ffdf'))
       for(const p of r[method].points)html.push(ring(dx+p.x+.5,dy+p.y+.5,2.3,'#ffad85'))
     }
   }
   svg.innerHTML=html.join('')
   svg.style.visibility=marks.checked?'visible':'hidden'
   byId('target-name').textContent=r.code
   byId('target-meta').textContent=r.grade+' · '+(radius?radius.toFixed(2)+'″':'No radius')
   byId('target-image').src=r.image
   byId('target-image').alt=r.code+' in October and November, before and after sector subtraction'
   byId('target-json').href=r.api
   byId('target-npy').href=r.pixels
   const tally=t=>t.points.filter(p=>p.inAnnulus).length
   byId('target-result').textContent=radius?'In band · '+tally(r.raw)+' before, '+tally(r.guard)+' after':'Band check unavailable'
 }
 picker.onchange=()=>{
   const url=new URL(location.href)
   url.searchParams.set('target',picker.value)
   url.hash='catalog-test'
   history.replaceState({},'',url)
   show()
 }
 marks.onchange=show
 show()
}
