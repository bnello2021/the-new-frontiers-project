import {parse,locationOf} from './score.mjs'
const $=id=>document.getElementById(id)
const padded=n=>String(n).padStart(3,'0')
export function marker({first,last,openSheet}){
 const image=$('sheet'),canvas=$('pick-image'),ctx=canvas.getContext('2d')
 const select=$('which-pair'),txt=$('input'),one=$('mark1'),two=$('mark2')
 let index=first,available=false
 function parsed(){return parse(txt.value,first,last)}
 for(const letter of 'ABCDEFGHIJ-')for(const digit of '0123456789'){
   const v=letter==='-'?'-':letter+digit
   if(letter==='-')continue
   for(const s of [one,two])s.add(new Option(v,v))
 }
 for(const s of [one,two])s.add(new Option('None','-'),0)
 for(let i=first;i<=last;i++)select.add(new Option('Case '+padded(i),i))
 function marks(){return [one.value,two.value].filter(q=>q&&q!=='-')}
 function number(q){return Number(q.case)}
 function progress(){
  const rows=parsed().rows
  const low=first+Math.floor((index-first)/12)*12
  $('progress').textContent=rows.filter(q=>number(q)>=low&&number(q)<low+12).length+' / 12 on this sheet'
 }
 function paint(){
  if(!available)return
  const n=index-first
  ctx.drawImage(image,(n%3)*504,Math.floor((n%12)/3)*284,504,284,0,0,1008,568)
  for(const cell of marks())for(const dx of [0,494]){
   const [x,y]=locationOf(cell)
   ctx.beginPath();ctx.arc(50+dx+(x+.5)*440/128,100+(y+.5)*440/128,21,0,2*Math.PI)
   ctx.lineWidth=7;ctx.strokeStyle='#001018';ctx.stroke()
   ctx.lineWidth=4;ctx.strokeStyle='#73efda';ctx.stroke()
  }
 }
 function current(){
   const row=parsed().rows.find(t=>number(t)===index)
   one.value=row?.cells[0]||'-';two.value=row?.cells[1]||'-'
   $('line').value=row?.track||'U';$('alt').value=row?.reason||'unclear'
   $('record').textContent=row?'Update and continue →':'Record and continue →'
   $('before').disabled=index===first;$('after').disabled=index===last
   select.value=index;progress();paint()
 }
 function change(i){
   if(i<first||i>last)return
   const old=Math.floor((index-first)/12)+1,next=Math.floor((i-first)/12)+1
   if(old!==next)openSheet(next,i)
   else{index=i;current()}
 }
 canvas.onclick=e=>{
  const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*504/rect.width,y=(e.clientY-rect.top)*284/rect.height
  const col=Math.floor((x-(x>=257?272:25))/22),row=Math.floor((y-50)/22)
  if(col<0||col>9||row<0||row>9||!available)return
  const cell='ABCDEFGHIJ'[col]+row
  const next=marks()
  if(next.includes(cell))next.splice(next.indexOf(cell),1)
  else if(next.length===2){$('mark-note').textContent='Two marks already. Remove one before placing another.';return}
  else next.push(cell)
  one.value=next[0]||'-';two.value=next[1]||'-';paint()
  $('mark-note').textContent=next.length?'Marked '+next.join(' and ')+'.':'No marks on this case.'
 }
 for(const sel of [one,two])sel.onchange=paint
 select.onchange=()=>change(Number(select.value))
 $('after').onclick=()=>change(index+1)
 $('before').onclick=()=>change(index-1)
 $('toggle').onclick=()=>{
  const full=$('view').hidden
  $('view').hidden=!full
  $('toggle').textContent=full?'Hide full sheet':'Show full sheet'
  $('toggle').setAttribute('aria-pressed',full)
  if(full)$('view').scrollIntoView({block:'start'})
 }
 $('record').onclick=()=>{
  const {rows,errors}=parsed(),note=$('mark-note'),cells=marks()
  if(!available)return
  if(errors.length){note.textContent='Check pasted lines below first. '+errors[0];return}
  if(cells.length===2&&cells[0]===cells[1]){note.textContent='Choose two different cells, or leave one blank.';return}
  const id=padded(index)
  const line=[id,$('line').value,cells[0]||'-',cells[1]||'-',$('alt').value].join(' ')
  const lines=rows.filter(q=>q.case!==id).map(q=>q.line)
  lines.push(line);lines.sort();txt.value=lines.join('\n')
  $('reply').textContent=''
  note.textContent='Recorded '+id+'. '+lines.length+' of '+(last-first+1)+' saved in this tab.'
  progress()
  if(index<last)change(index+1)
  else $('input').scrollIntoView({block:'center'})
 }
 txt.addEventListener('input',()=>{progress();$('reply').textContent=''})
 let generation=0
 return async(n,target)=>{
   const ver=++generation
   available=false;index=target||first+(n-1)*12
   $('record').disabled=true
   ctx.clearRect(0,0,1008,568)
   try{await image.decode()}catch{if(ver===generation)$('mark-note').textContent='Image unavailable. Try the download link.';return}
   if(ver!==generation)return
   available=true;$('record').disabled=false;current()
 }
}
