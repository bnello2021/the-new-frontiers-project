/** Score the matched follow-up from the four raw reviewer files and the detector export. */
import assert from 'node:assert/strict'
import {copyFileSync,readFileSync} from 'node:fs'
import {parse, matches} from '../public/review/score.mjs'

function paired(rows,get) {
  const result={n:rows.length,solo:0,paired:0,gain:0,loss:0,both:0,neither:0}
  for(const r of rows){
    const [x,y]=get(r)
    result.solo+=Number(x)
    result.paired+=Number(y)
    result[x?(y?'both':'loss'):(y?'gain':'neither')]++
  }
  return result
}
const methods=['one','base','three','wide','local','combined']
const reviewers=['claude','gemini']
const mapValues=(keys,fn)=>Object.fromEntries(keys.map(s=>[s,fn(s)]))

export function companion({csv,save,key,cases}) {
  const records=csv('paired')
  const withA=new Map(records.filter(t=>t.condition==='paired').map(t=>[t.id,t]))
  const pairs=records.filter(t=>t.condition==='solo').map(t=>{
    const u=withA.get(t.id)
    assert(u&&u.line===t.line&&u.distance===t.distance)
    return {id:t.id,line:+t.line,dist:+t.distance,...mapValues(methods,m=>[+t[m],+u[m]])}
  })
  assert.equal(new Set(pairs.map(t=>t.id)).size,200)
  const basePart=filter=>paired(pairs.filter(filter),t=>t.base)
  const detector={...mapValues(methods,m=>paired(pairs,t=>t[m])),
    line:basePart(t=>t.line),clear:basePart(t=>!t.line),
    closer:basePart(t=>t.dist<28),farther:basePart(t=>t.dist>=28)}
  assert.equal(key.length,96)
  const scored=key.map(q=>({...q}))
  for(const name of reviewers){
    for(const round of [1,2]){
      const file=`paired-${name}-${round}.txt`
      const path='research/reviews/'+file
      const {rows,errors}=parse(readFileSync(path,'utf8'),201,248)
      assert.deepEqual(errors,[])
      assert.equal(rows.length,48)
      copyFileSync(path,'public/data/reviews/'+file)
      for (const row of rows){
        const q=scored.find(e=>e.round===round&&e.case===row.case)
        const {cells,track,reason}=row
        assert(q&&!q[name])
        const B=matches(cells,[q.truth.B])
        const A=q.truth.A?matches(cells,[q.truth.A]):0
        assert.equal(A+B,matches(cells,Object.values(q.truth)))
        q[name]={cells,track,reason,B,A,unmatched:cells.length-A-B}
      }
    }
  }
  const items=scored.filter(r=>r.round===1).map(r=>{
    const s=scored.find(q=>q.round===2&&q.case===r.case)
    const original=cases.find(t=>t.case===r.original)
    assert(r.id===s.id&&s.id===original.id&&s.track===r.track)
    assert.deepEqual(r.truth.B,s.truth.B)
    assert.deepEqual(r.truth.B,original.truth.B)
    const control=r.condition==='control'
    const [solo,both]=r.condition==='paired'?[s,r]:[r,s]
    assert(control?s.condition==='control':solo.condition==='solo'&&both.condition==='paired')
    assert.deepEqual(both.truth,original.truth)
    const base=pairs.find(p=>p.id===r.id)?.base
    if(!control)assert.equal(base[1],Number(original.detector.includes('B')))
    return {case:r.case,original:r.original,id:r.id,control,base,first:r,second:s}
  })
  const tests=items.filter(t=>!t.control), controls=items.filter(t=>t.control)
  assert.equal(tests.length,40)
  assert.equal(controls.length,8)
  const model=name=>{
    const hit=t=>[t.first[name].B,t.second[name].B]
    const ordered=t=>t.first.condition==='solo'?hit(t):hit(t).reverse()
    const fix=paired(controls,hit)
    const measures=condition=>{
      const views=scored.filter(r=>r.condition===condition)
      return {unmatched:views.reduce((n,t)=>n+t[name].unmatched,0),
              A:views.reduce((n,t)=>n+t[name].A,0)}
    }
    return {...paired(tests,ordered),soloMarks:measures('solo'),pairedMarks:measures('paired'),
      controls:{n:fix.n,round1:fix.solo,round2:fix.paired,both:fix.both,neither:fix.neither,hitFlips:fix.gain+fix.loss,
        cellSetChanges:controls.filter(t=>t.first[name].cells.slice().sort().join()!==t.second[name].cells.slice().sort().join()).length}}
  }
  save('paired-key',key)
  save('paired',items)
  return {detector,matchedBase:paired(tests,t=>t.base),...mapValues(reviewers,model)}
}
