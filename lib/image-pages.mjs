/** Retrieve bounded, overlapping release windows. The caller supplies one
 * deadline for the entire query. A failed continuation leaves a labeled sample.
 * A full timestamp bucket may be impossible to split safely by time alone.
 */
export async function collectOverlappingImages(start,end,load,{maxPages=4,clock=Date.now,stopAfter=34000}={}){
 if(!(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<end&&Number.isInteger(maxPages)&&maxPages>=1&&maxPages<=4))throw Error('Invalid limits')
 const deadline=clock()+stopAfter
 const rows=new Map(),pages=[]
 let high=end,partial=true,reason='page limit',scanned=0
 for(let i=0;i<maxPages;i++){
  const budget=deadline-clock()
  if(budget<1){if(!i)throw Error('No time for first read');reason='time budget';break}
  let page
  try{
   page=await load(start,high,budget)
   if(page.rows.length>1000||!Number.isInteger(page.scanned))throw Error('Invalid page')
   for(const row of page.rows){
    const stamp=Date.parse(row.released)
    if(!row.id||!Number.isFinite(stamp)||stamp<start-1||stamp>high)throw Error('Unexpected entry')
   }
  }catch(e){
   if(!i)throw e
   reason='follow-up unavailable'
   break
  }
  const before=rows.size
  for(const row of page.rows)if(!rows.has(row.id))rows.set(row.id,row)
  scanned+=page.scanned
  pages.push({from:new Date(start).toISOString(),endExclusive:new Date(high).toISOString(),
    scanned:page.scanned,returned:page.rows.length,added:rows.size-before,capped:!!page.partial,queries:page.urls})
  if(!page.partial){partial=false;reason='end of range';break}
  if(!page.rows.length){reason='empty capped page';break}
  // Repeat a full second at the boundary. The archive uses fractional MJD
  // values while the public record exposes milliseconds. Deduplicate by id.
  const newUpper=Math.min(...page.rows.map(t=>Date.parse(t.released)))+1000
  if(newUpper>=high||rows.size===before){reason='saturated boundary';break}
  high=newUpper
 }
 return {rows:[...rows.values()],scanned,urls:pages.flatMap(v=>v.queries),pages,partial,reason}
}
