import assert from 'node:assert/strict'
import {copyFileSync} from 'node:fs'
const total=(a,k)=>a.reduce((n,r)=>n+Number(r[k]),0)
const count=(a,f)=>a.filter(f).length
const methods=['base','raw','full']
const byMethod=f=>Object.fromEntries(methods.map(k=>[k,f(k)]))
const split=(a,id)=>a.filter(t=>t.condition===id)
const parse=r=>r?r.split('|').map(q=>q.split(',').map(Number)):[]
function part(a){
 return {n:a.length,targets:total(a,'kind'),...byMethod(k=>({
   A:total(a,k+'_A'),B:total(a,k+'_B'),hits:total(a,k+'_hits'),unmatched:total(a,k+'_unmatched'),
   improved:count(a,t=>+t[k+'_hits']>+t.base_hits),worse:count(a,t=>+t[k+'_hits']<+t.base_hits),
   fallback:k==='base'?0:total(a,k+'_fallback')
 }))}
}
function pairs(rows,condition){
 const a=split(rows,'solo'),map=new Map(split(rows,condition).map(k=>[k.id,k]))
 return byMethod(m=>{
   const k=m+'_B',paired=a.map(t=>map.get(t.id))
   return {n:a.length,solo:total(a,k),paired:total(paired,k),
    gain:count(a,t=>+map.get(t.id)[k]>+t[k]),loss:count(a,t=>+map.get(t.id)[k]<+t[k])}
 })
}
export function ranking({csv,test,save}){
 const a=csv('rank-test'),b=csv('rank-transfer')
 const primary=split(a,'original')
 assert.equal(primary.length,240)
 assert.equal(split(a,'solo').length,80)
 assert.equal(new Set(b.map(t=>t.id)).size,480)
 assert.equal(b.length,2400)
 const changes=[]
 for(const t of primary){
    const w=test.find(r=>r.id===t.id)
    const baseline=w.methods.baseline
    assert.equal(w.tile[0],'C')
    assert.equal(+t.base_hits,baseline.hits)
    assert.deepEqual(parse(t.base_xy),baseline.proposals.map(p=>p.slice(0,2)))
    if(+t.full_hits!==+t.base_hits)changes.push({id:t.id,section:t.section,truth:w.truth,track:w.track,
      base:parse(t.base_xy),full:parse(t.full_xy),gain:Number(t.full_hits)-Number(t.base_hits),image:'/examples/'+t.id+'.png'})
 }
 for(const t of [...a,...b])for(const m of methods){
    assert.equal(+t[m+'_hits'] + +t[m+'_unmatched'],+t.base_hits + +t.base_unmatched)
 }
 save('ranking-examples',changes)
 for(const name of ['rank-test.csv','rank-transfer.csv','rank-model.json'])copyFileSync('research/results/'+name,'public/data/'+name)
 const transfer=rows=>Object.fromEntries(['both','solo','first','second','neither'].map(v=>{
    const q=split(rows,v)
    return [v,{n:q.length,...byMethod(m=>total(q,m+'_B'))}]
 }))
 return {primary:part(primary),clear:part(primary.filter(t=>!+t.line)),line:part(primary.filter(t=>+t.line)),
    C1:part(primary.filter(t=>t.section==='C1')),C2:part(primary.filter(t=>t.section==='C2')),
    empty:part(primary.filter(t=>+t.kind===0)),companion:pairs(a,'original'),
    shifted:transfer(b),shiftedLine:transfer(b.filter(t=>+t.line)),shiftedClear:transfer(b.filter(t=>!+t.line)),
    shiftedPairs:pairs(b,'both')}
}
