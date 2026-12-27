import {icon,esc,arrow} from './ui.mjs'
import {locationOf} from './review/score.mjs'
const $=s=>document.querySelector(s)
const active=id=>$('#'+id).checked
const option=(id,label,on=false)=>`<label><input type="checkbox" id="${id}"${on?' checked':''}> ${label}</label>`
const tone={target:'#50efcc',base:'#ff9d69',alternate:'#c2afff'}
export function compare({image,frame,json,failure}) {
 async function viewer(ranking,parameter) {
   const key=ranking?'rank':'paired'
   const id=ranking?'id':'case'
   const out=$('#'+key+'-viewer')
   const data=await json(ranking?'ranking-examples':'paired')
   const caption=ranking?'Controlled ranking example':'Matched comparison'
   const button=$('#'+key+'-start')
   button.hidden=true
   out.hidden=false
   out.innerHTML=`<div class="options compare-ctrl"><label>Show<select id="${key}-filter"><option value="all">All ${data.length}</option>${ranking?
    '<option value="up">25 gains</option><option value="down">4 losses</option>':
    '<option value="tests">40 test pairs</option><option value="control">8 controls</option><option value="claude">Claude changed hit</option><option value="gemini">Gemini changed hit</option>'}
    </select></label><div class="stepper"><button class="btn-icon" id="${key}-prev" aria-label="Previous ${caption.toLowerCase()}">${icon('left')}</button><select id="${key}-pick" aria-label="${caption}"></select><button class="btn-icon" id="${key}-next" aria-label="Next ${caption.toLowerCase()}">${icon('arrow')}</button></div></div>
    <div class="toggles"><label>${ranking?'View':'Version'}<select id="${key}-view"></select></label><span id="${key}-hint"></span></div>
    <canvas id="${key}-canvas" width="1008" height="${ranking?504:568}" role="img" aria-label="${caption}, two observations with optional marks"></canvas>
    <div class="options">${option(key+'-truth','Planted locations',true)}${option(key+'-one',ranking?'Baseline':'Claude',ranking)}${option(key+'-two',ranking?'Ranked':'Gemini',ranking)}</div>
    <div class="sky-read" aria-live="polite" id="${key}-note"></div>`
   const pick=$('#'+key+'-pick'),filter=$('#'+key+'-filter'),choose=$('#'+key+'-view')
   const note=$('#'+key+'-note'),hint=$('#'+key+'-hint')
   const canvas=$('#'+key+'-canvas'),ctx=canvas.getContext('2d')
   let set,row,img,token=0
   function update(value){
     set=data.filter(r=>{
       const test=filter.value
       if(test==='all')return true
       if(ranking)return test==='up'?r.gain>0:r.gain<0
       if(test==='control'||test==='tests')return r.control===(test==='control')
       return !r.control&&r.first[test].B!==r.second[test].B
     })
     pick.replaceChildren(...set.map(r=>new Option((ranking?'':'Pair ')+r[id],r[id])))
     if(set.some(r=>r[id]===value))pick.value=value
   }
   function render(){
     if(!img)return
     const original=ranking&&choose.value==='sky'
     const trial=ranking?row:row[choose.value]
     if(ranking){
       ctx.imageSmoothingEnabled=false
       ctx.drawImage(img,0,original?0:128,256,128,0,0,1008,504)
     }else{
       const n=Number(row.case)-201
       ctx.drawImage(img,(n%3)*504,Math.floor(n%12/3)*284,504,284,0,0,1008,568)
     }
     const labels=['-truth','-one','-two'].map(k=>$('#'+key+k))
     for(const label of labels)label.disabled=original
     if(original)return
     const show=([x,y],radius,color,label)=>{
       for(let d=0;d<2;d++){
         const x0=ranking?504*d:50+494*d
         const scale=(ranking?504:440)/128
         frame(ctx,x0+(x+.5)*scale,(ranking?0:100)+(y+.5)*scale,radius,color,label)
       }
     }
     if(active(key+'-truth'))for(const [k,p]of Object.entries(trial.truth))show(p,31,tone.target,k)
     const [one,two]=ranking?[row.base,row.full]:[trial.claude.cells.map(locationOf),trial.gemini.cells.map(locationOf)]
     if(active(key+'-one'))for(const xy of one)show(xy,21,tone.base,ranking?'B0':'C')
     if(active(key+'-two'))for(const xy of two)show(xy,14,tone.alternate,ranking?'R':'G')
   }
   async function view(){
     const ticket=++token
     img=null
     ctx.clearRect(0,0,canvas.width,canvas.height)
     const tr=ranking?row:row[choose.value]
     const original=ranking&&choose.value==='sky'
     hint.textContent=ranking?(original?'No additions or overlays':row.track?'Test arcs + added line':'Test arcs only'):(tr.condition==='control'?'Unchanged control':tr.condition==='paired'?'A + B together':'B alone')
     const path=ranking?row.image:'/review/paired/'+tr.sheet
     const ref=ranking?'/api/case?study=ranking&id='+row.id:'/api/case?id='+row.case
     const url=new URL('/experiments',location.origin)
     url.searchParams.set(parameter,row[id])
     url.hash=ranking?'ranking':'companion'
     function findings(trial){
       const marks=r=>(r.cells.join(' / ')||'No marks')+(r.B?' · hit':' · miss')
       return `<tr><th>${trial.round} · ${trial.condition==='control'?'Control':trial.condition==='solo'?'B alone':'A + B'}</th><td>${marks(trial.claude)}</td><td>${marks(trial.gemini)}</td></tr>`
     }
     note.innerHTML=ranking?
       `<p><strong>${row.id} · ${row.gain>0?'One gained':'One lost'}</strong></p><p>${original?'This is the same patch before any additions. The two methods were scored on the controlled image.':'Green circles mark planted targets. Orange B0 marks baseline guesses and lilac R marks ranked guesses. Both visits show the same locations.'}</p>`:
       `<p><strong>Pair ${row.case} · ${row.id}</strong> &nbsp; The table scores B only. Use the version selector to compare.</p>
       <div class="scrolltable"><table><thead><tr><th>Round</th><th>Claude</th><th>Gemini</th></tr></thead><tbody>${findings(row.first)}${findings(row.second)}</tbody></table></div>`
     note.insertAdjacentHTML('beforeend',`<div class="underlinks">${arrow(ref,'Case JSON')}${ranking?arrow(path,'Original + test PNG'):arrow('/experiments?case='+row.original+'#models','First study')}<button class="smallcopy" data-copy="${esc(url.href)}">${icon('copy',14)}Copy link</button></div>`)
     const im=await image(path)
     if(ticket!==token)return
     img=im;render()
   }
   function move(delta=0,rewrite=true){
     pick.selectedIndex=(pick.selectedIndex+delta+set.length)%set.length
     row=set[pick.selectedIndex]
     if(rewrite){
       const url=new URL(location.href)
       url.searchParams.set(parameter,row[id])
       url.hash=ranking?'ranking':'companion'
       history.replaceState({},'',url)
     }
     choose.replaceChildren(...(ranking?[new Option('With test arcs','test'),new Option('Original sky','sky')]:
        [new Option('Round 1','first'),new Option('Round 2','second')]))
     return view()
   }
   $('#'+key+'-prev').onclick=()=>move(-1).catch(failure)
   $('#'+key+'-next').onclick=()=>move(1).catch(failure)
   filter.onchange=()=>{update(pick.value);move().catch(failure)}
   pick.onchange=()=>move().catch(failure)
   choose.onchange=()=>view().catch(failure)
   for(const suffix of ['-truth','-one','-two'])$('#'+key+suffix).onchange=render
   update(new URLSearchParams(location.search).get(parameter))
   await move(0,false)
 }
 return Promise.all([['paired','pair'],['rank','ranking']].map(async ([k,param])=>{
   $('#'+k+'-start').onclick=()=>viewer(k==='rank',param).catch(failure)
   if(new URLSearchParams(location.search).has(param))await viewer(k==='rank',param)
 }))
}
