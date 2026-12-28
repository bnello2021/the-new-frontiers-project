// Only public record and watch IDs move between origins. Files never leave the browser.
export const recordKey='fieldnotes.saved.1'
export const watchKey='newfrontiers.watches.1'
export const format='newfrontiers.collection/1'
export const maxBytes=32768
export const fileName='new-frontiers-saved.json'

function checked(ids,allowed){
 if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'&&allowed.has(id)))throw Error('Unrecognized selection')
 return [...new Set(ids)]
}

export function readCollection(store,allowed){
 const ids=(key,set)=>checked(JSON.parse(store.getItem(key)??'[]'),set)
 return {format,records:ids(recordKey,allowed.records),watches:ids(watchKey,allowed.watches)}
}

export function parseCollection(text,allowed){
 if(typeof text!=='string'||text.length>maxBytes||new TextEncoder().encode(text).length>maxBytes)throw Error('File too large')
 const input=JSON.parse(text)
 if(input?.format!==format||Object.keys(input).length!==3)throw Error('Unexpected format')
 const records=checked(input.records,allowed.records)
 const watches=checked(input.watches,allowed.watches)
 return {format,records,watches}
}

export function importCollection(text,store,allowed){
 const add=parseCollection(text,allowed)
 const here=readCollection(store,allowed)
 const records=[...new Set([...here.records,...add.records])]
 const watches=[...new Set([...here.watches,...add.watches])]
 const changed=records.length>here.records.length
 const before=store.getItem(recordKey)
 if(changed)store.setItem(recordKey,JSON.stringify(records))
 try{
  if(watches.length>here.watches.length)store.setItem(watchKey,JSON.stringify(watches))
 }catch(error){
  // Undo only the first write if the second one fails (e.g. storage quota).
  if(changed){
   if(before===null)store.removeItem(recordKey)
   else store.setItem(recordKey,before)
  }
  throw error
 }
 return {records,watches,addedRecords:records.length-here.records.length,addedWatches:watches.length-here.watches.length}
}
