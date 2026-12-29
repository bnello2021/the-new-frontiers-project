/** Independent check of R16. Count assignments of entire Gemini responses, without Monte Carlo.
 * States describe how many Gemini miss patterns have yet to be assigned.
 * Counts are integers. Convert to floating point only when reporting probabilities.
 */
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const sum=a=>a.reduce((n,x)=>n+x,0n)
const factorial=n=>n<2?1n:BigInt(n)*factorial(n-1)
const mask=(r,who)=>['A','B'].reduce((v,k,i)=>v+((Object.hasOwn(r.truth,k)&&!r[who].hits.includes(k))?1<<i:0),0)
const common=(x,y)=>[0,1,1,2][x&y]
const cross=(a,b)=>{
 const c=Array(a.length+b.length-1).fill(0n)
 a.forEach((x,i)=>b.forEach((y,j)=>{c[i+j]+=x*y}))
 return c
}
export function distribution(rows){
 const left=rows.map(r=>mask(r,'claude'))
 const right=[0,0,0,0]
 for(const r of rows)right[mask(r,'gemini')]++
 const saved=new Map()
 function count(rest){
   const key=rest.join('/')
   if(saved.has(key))return saved.get(key)
   const n=rest.reduce((s,v)=>s+v,0)
   if(n===0)return [1n]
   const hist=Array(2*n+1).fill(0n)
   for(let pattern=0;pattern<rest.length;pattern++){
     const freq=rest[pattern]
     if(!freq)continue
     const offset=common(left[n-1],pattern)
     const next=rest.slice()
     next[pattern]--
     count(next).forEach((f,j)=>{hist[offset+j]+=BigInt(freq)*f})
   }
   saved.set(key,hist)
   return hist
 }
 const result=count(right)
 assert.equal(sum(result),factorial(rows.length))
 return result
}
export function exact(rows){
 const groups=Object.groupBy(rows.filter(r=>r.group==='benchmark'),r=>r.kind+'/'+r.track)
 let hist=[1n],observed=0
 for(const batch of Object.values(groups)){
   observed+=batch.reduce((n,r)=>n+common(mask(r,'claude'),mask(r,'gemini')),0)
   hist=cross(hist,distribution(batch))
 }
 const total=sum(hist)
 const upper=sum(hist.slice(observed))
 const mean=sum(hist.map((v,i)=>v*BigInt(i)))
 const proportion=n=>+(Number(n)/Number(total)).toPrecision(10)
 const end=p=>{
   let before=0n
   return hist.findIndex(n=>{before+=n;return before*1000n>=total*p})
 }
 return {study:'R16',observed,mean:proportion(mean),interval:[end(25n),end(975n)],
    upperFraction:proportion(upper),assignments:total.toString(),atLeastObserved:upper.toString(),
    description:'Count labeled assignments within each of six strata. At each scene, choose one remaining whole Gemini response. The tail counts assignments with at least the observed number of shared misses.',
    probabilities:Object.fromEntries(hist.flatMap((n,i)=>n?[[i,proportion(n)]]:[]))}
}
// Node 22 also backported import.meta.main. Check the version explicitly.
if(typeof process!=='undefined'&&process.versions?.node){
 const [major,minor]=process.versions.node.split('.').map(Number)
 if(import.meta.main!==false&&(major<24||major===24&&minor<2||typeof import.meta.main!=='boolean')){
  throw Error('Use Node 24.2 or later in the Node 24 series.')
 }
}
if(import.meta.main){
 const doc=exact(JSON.parse(readFileSync('public/data/reviews.json')))
 const sim=JSON.parse(readFileSync('public/data/conditional.json'))
 assert.equal(doc.observed,sim.totals.actualUnseen)
 assert.equal(doc.mean,sim.analyticMean)
 if(process.argv.includes('--write'))writeFileSync('public/data/conditional-exact.json',JSON.stringify(doc)+'\n')
 else assert.deepEqual(doc,JSON.parse(readFileSync('public/data/conditional-exact.json')))
 console.log('Exact shuffle check',doc.observed,doc.mean,doc.interval,doc.upperFraction)
}
