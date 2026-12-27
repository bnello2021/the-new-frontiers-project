export function parse(txt,first=1,last=180) {
 const rows=[],errors=[],seen=new Set()
 txt.trim().split(/\r?\n/).forEach((src,i)=>{
  if(!src.trim())return
  const p=src.trim().split(/\s+/)
  const [id,tr,a,b,c]=p
  if(p.length!==5||!/^\d{3}$/.test(id)||Number(id)<first||Number(id)>last||
     !/^[YNU]$/.test(tr)||![a,b].every(s=>/^(?:[A-J][0-9]|-)$/.test(s))||
     !/^(?:galaxy|star|streak|noise|blend|unclear)$/.test(c)||a==='-'&&b!=='-'||a!=='-'&&a===b){
   errors.push('Check the format on line '+(i+1)+'.');return
  }
  if(seen.has(id)){errors.push('Duplicate case '+id);return}
  seen.add(id)
  rows.push({case:id,track:tr,cells:[a,b].filter(x=>x!=='-'),reason:c,line:p.join(' ')})
 })
 return {rows,errors}
}
export function locationOf(cell){
 return [(cell.charCodeAt(0)-64.5)*12.8-.5,(Number(cell[1])+.5)*12.8-.5]
}
export function matches(cells,targets,radius=8){
 const points=cells.map(locationOf)
 let best=0
 function tryOrder(i,remain,h){
  if(i===points.length){best=Math.max(best,h);return}
  tryOrder(i+1,remain,h)
  remain.forEach(([x,y],k)=>{if(Math.hypot(points[i][0]-x,points[i][1]-y)<=radius)tryOrder(i+1,remain.filter((v,j)=>j!==k),h+1)})
 }
 tryOrder(0,targets,0)
 return best
}
export function assess(rows,key){
 const ref=new Map(key.map(k=>[k.case,k]))
 const result={total:0,hits:0,other:0,native:0,scored:0}
 for(const row of rows){
  const t=ref.get(row.case)
  if(t.group==='unmodified'){result.native++;continue}
  const n=matches(row.cells,Object.values(t.truth))
  result.total+=t.kind
  result.scored++
  result.hits+=n
  result.other+=row.cells.length-n
 }
 return result
}
