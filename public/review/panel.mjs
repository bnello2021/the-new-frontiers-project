import {parse,assess} from './score.mjs'
import {marker} from './mark.mjs'
const $=id=>document.getElementById(id)
const sheet=$('sheet'),which=$('which'),say=t=>$('message').textContent=t
const prompt=await fetch('/review/instructions.txt').then(r=>r.text())
$('guide').textContent=prompt.trim()
const pad=n=>String(n).padStart(3,'0')
const round=['1','2'].includes(new URLSearchParams(location.search).get('round'))?Number(new URLSearchParams(location.search).get('round')):0
const first=round?201:1,last=round?248:180,limit=round?4:15
const load=marker({first,last,openSheet})
if(round){
 $('series').textContent='Independent review · Set '+round
 document.querySelector('.intro .pill').href='/review/paired/manifest.json'
 $('input').placeholder='201 N - - unclear'
}
for(let i=1;i<=limit;i++)which.add(new Option('Sheet '+i+' of '+limit,i))
let n=1
function openSheet(k,target){
 n=Math.min(limit,Math.max(1,Number(k)||1))
 which.value=n
 const url=round?'/review/paired/pair-'+String(n+4*(round-1)).padStart(2,'0')+'.jpg':'/review/field-'+String(n).padStart(2,'0')+'.jpg'
 $('png').hidden=true; $('png').removeAttribute('href')
 sheet.src=$('save').href=url
 const range=pad(first+n*12-12)+'–'+pad(first+n*12-1)
 sheet.alt='Paired grayscale Roman observations, cases '+range
 history.replaceState({},'',location.pathname+'?sheet='+n+(round?'&round='+round:''))
 $('prev').disabled=n===1;$('next').disabled=n===limit;load(n,target)
 say('Cases '+range+' · Use one pair at a time or download the sheet for another reviewer.')
}
$('prev').onclick=()=>openSheet(n-1)
$('next').onclick=()=>openSheet(n+1)
which.onchange=()=>openSheet(which.value)
openSheet(parseInt(new URLSearchParams(location.search).get('sheet')||'1',10))
$('copy').onclick=async()=>{
 try{
  const item = new ClipboardItem({'image/png': (async()=>{
   await sheet.decode()
   const c=document.createElement('canvas');c.width=sheet.naturalWidth;c.height=sheet.naturalHeight
   c.getContext('2d').drawImage(sheet,0,0)
   $('png').href=c.toDataURL('image/png');$('png').download='field-'+String(n).padStart(2,'0')+'.png';$('png').hidden=false
   return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(),'image/png'))
  })()})
  await navigator.clipboard.write([item]);say('Copied sheet '+n+' as an image. Paste it into a new chat with your reviewer.')
 }catch{say('Use Download JPG, then attach the saved file to your review.')}
}
$('prompt').onclick=async()=>{
 try{await navigator.clipboard.writeText(prompt.trim());say('Review instructions copied.')}
 catch{$('guide').parentElement.open=true;say('Copy the text in the instructions below.')}
}
const msg=t=>$('reply').textContent=t
function check(){
 const {rows,errors}=parse($('input').value,first,last)
 if(errors.length||!rows.length){msg(errors.slice(0,6).join('\n')||'Enter some rows first.');return}
 const ids=new Set(rows.map(q=>q.case)),missing=[]
 for(let i=first;i<=last;i++)if(!ids.has(pad(i)))missing.push(pad(i))
 msg(rows.length+' of '+(last-first+1)+' valid rows. No duplicate IDs. '+(missing.length?'Missing '+missing.slice(0,16).join(', ')+(missing.length>16?' and '+(missing.length-16)+' more.':''):'Complete.'))
 return rows
}
$('check').onclick=check
$('export').onclick=()=>{
 const rows=check();if(!rows)return
 const e=document.createElement('a');e.href=URL.createObjectURL(new Blob([rows.map(x=>x.line).join('\n')+'\n'],{type:'text/plain'}));e.download=round?'roman-paired-'+round+'.txt':'roman-review.txt';e.click();setTimeout(()=>URL.revokeObjectURL(e.href),2000)
}
$('score').onclick=async()=>{
 const q=check();if(!q)return
 try{
  const key=await fetch(round?'/data/paired-key.json':'/data/review-key.json').then(r=>r.json())
  const data=round?key.filter(x=>x.round===round).map(x=>({...x,kind:Object.keys(x.truth).length})):key
  const stats=assess(q,data)
  $('reply').textContent+='\n'+stats.scored+' benchmark cases. '+stats.hits+' of '+stats.total+' planted arcs located. '+stats.other+' unmatched marks. '+stats.native+' additional untouched cases have no answer key. A match tests localization only.'
 }catch{msg('Could not load the scoring key. Your entries are still here.')}
}
