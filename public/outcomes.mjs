import {matchesObservatory} from './observatories.mjs'

const words=value=>value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]+/g)||[]
export function filterResults(items,{q='',observatory='',kind='',outcome=''}={}){
 const terms=words(q)
 return items.filter(r=>{
  if(!matchesObservatory(r,observatory)||kind&&kind!=='all'&&kind!==r.kind||outcome&&outcome!==r.outcome)return false
  const corpus=words([r.id,r.title,r.outcome,r.status,r.summary,r.limits,r.followUp,r.supplement?.summary,...r.observatories,...r.next].join(' ')).join(' ')
  return terms.every(term=>corpus.includes(term))
 })
}
