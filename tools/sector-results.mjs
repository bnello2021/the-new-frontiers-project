import {copyFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

export function foreground({csv,json,save}){
 const result=key=>json('research/results/'+key+'.json')
 const methods=['raw','median','all','guard']
 const sum=(rows,k)=>rows.reduce((n,r)=>n+Number(r[k]),0)
 const rows=csv('sector-test')
 const sample=result('sector-sample')
 const conditions=['both','first','second','neither','no_light']
 const primary={}
 const ids=new Set(rows.map(t=>t.id))
 assert.equal(rows.length,sample.used*5)
 assert.equal(ids.size,sample.used)
 for(const cond of conditions){
   const subset=rows.filter(r=>r.condition===cond)
   assert.deepEqual(new Set(subset.map(t=>t.id)),ids)
   assert.equal(subset.length,sample.used)
   primary[cond]={n:subset.length}
   for(const m of methods){
     const counts=Object.fromEntries(['outer','inner','pair','strict','n'].map(k=>[k==='n'?'proposals':k,sum(subset,m+'_'+k)]))
     primary[cond][m]={...counts,
       vsRaw:{gain:subset.filter(t=>t[m+'_pair']>t.raw_pair).length,loss:subset.filter(t=>t[m+'_pair']<t.raw_pair).length},
       vsAll:{gain:subset.filter(t=>t[m+'_pair']>t.all_pair).length,loss:subset.filter(t=>t[m+'_pair']<t.all_pair).length},
       byLine:[0,1].map(flag=>sum(subset.filter(t=>+t.line===flag),m+'_pair')),
       byQuarter:[0,1,2,3].map(q=>sum(subset.filter(t=>Math.floor(+t.order/100)===q),m+'_pair'))}
     assert(subset.every(t=>+t[m+'_strict']<=+t[m+'_pair']&&+t[m+'_n']<=2))
   }
 }
 const negatives=Object.fromEntries(methods.map(m=>[m,conditions.slice(1,4).reduce((s,k)=>s+primary[k][m].pair,0)]))
 const passed=['raw','all'].every(m=>primary.both.guard.pair>primary.both[m].pair&&negatives.guard<=negatives[m])
 const problems=rows.filter(r=>['first','second','neither'].includes(r.condition)&&methods.some(m=>+r[m+'_pair']))
 const xy=t=>t?t.split('|').map(pair=>pair.split(',').map(Number)):[]
 const compact=r=>Object.fromEntries(methods.map(m=>[m,xy(r[m+'_xy'])]))
 const flagged=problems.map(r=>({
    id:r.id,line:!!+r.line,trigger:r.condition,
    pairedBy:methods.filter(m=>+r[m+'_pair']),
    strictBy:methods.filter(m=>+r[m+'_strict']),
    positions:Object.fromEntries(rows.filter(t=>r.id===t.id).map(t=>[t.condition,compact(t)]))
 }))
 save('control-cases',{scope:'Each row is a negative condition with a match to both planted positions by any method. The same sky can appear more than once. All five variants are included for comparison.',denominator:sample.used*3,scenes:sample.used,frame:'Pixels from upper left. Position order is rank. No empty position is a match.',methods:{raw:'unchanged ranker',median:'circular median',all:'all directions',guard:'opposite sectors withheld'},thresholdPixels:8,strictPixels:4,negatives,flagged})
 const cat=result('sector-catalog'),controls=cat.records.flatMap(r=>r.controls)
 const tallies=group=>Object.fromEntries(methods.map(m=>[m,{
  one:group.filter(t=>t[m].one).length,two:group.filter(t=>t[m].two).length
 }]))
 for(const row of cat.records){
   const a=readFileSync('public/examples/'+row.code+'.npy')
   assert.equal(a.length,row.file.bytes)
   assert.equal(createHash('sha256').update(a).digest('hex'),row.file.sha256)
   row.image='/examples/'+encodeURIComponent(row.code)+'-views.png'
   row.pixels='/examples/'+encodeURIComponent(row.code)+'.npy'
   row.api='/api/case?id='+encodeURIComponent(row.code)
 }
 const table={code:cat.section,rows:cat.n,inFootprint:cat.records.length+cat.excluded.length,
   covered:cat.records.length,withRadius:cat.records.filter(r=>r.einsteinArcsec).length,
   catalog:tallies(cat.records),comparison:tallies(controls),comparisons:controls.length,
   distinctComparisons:new Set(controls.map(r=>r.x+','+r.y)).size}
 const scale=result('scale'),blocks=csv('scale-test')
 assert.equal(blocks.length,scale.paired.blocks*9*5)
 assert.equal(new Set(blocks.map(t=>t.id)).size,scale.paired.blocks)
 assert(blocks.every(t=>!ids.has(t.id)))
 for(const [key,l] of Object.entries(scale.levels)){
   for(const c of conditions){
     const t=blocks.filter(r=>r.scale===key&&r.condition===c)
     assert.equal(t.length,99)
     for(const m of ['raw','all']) for(const k of ['strict','pair','n']){
        assert.equal(l[c][m][k],sum(t,m+'_'+k))
     }
   }
 }
 for(const k of ['scale-test','sector-test'])copyFileSync('research/results/'+k+'.csv','public/data/'+k+'.csv')
 save('sector-catalog',cat)
 save('foreground',{R11:{sample,primary,negatives,passed},R12:table,R13:scale})
}
