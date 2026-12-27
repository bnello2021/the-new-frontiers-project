import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lookup} from '../lib/library.mjs'
import {parse,assess,locationOf,matches} from '../public/review/score.mjs'
const data=name=>JSON.parse(readFileSync('public/data/'+name+'.json'))
const trial=n=>lookup('runs',{id:n,detail:true}).counts
test('the repeated peaks screen and its displaced comparison use the correct denominators',()=>{
 const q=trial('R01')
 assert.deepEqual([q.all.n,q.skipped,q.flagged.n,q.flagged.one,q.flagged.multi],[2530,615,95,52,21])
 const counts=data('flags').flatMap(r=>r.proposals)
 assert.deepEqual([counts.length,counts.filter(t=>t.repeat).length,q.flagged.offset_hits,q.flagged.offset_trials],[109,73,6,872])
 const sky=lookup('case',{id:'P1-3428-1234'})
 assert.deepEqual(sky.pixels.shape,[2,128,128]);assert.equal(sky.pixels.bytes,131200)
 assert.equal(data('flags').filter(e=>e.on===null).length,3)
})
test('combined result, artificial persistence and transfer controls',()=>{
 const a=trial('R02').all,b=trial('R03').near,c=trial('R04').near,d=trial('R05').near
 assert.deepEqual([a.added,a.baseline.hits,a.combined.hits,a.baseline.unmatched,a.combined.unmatched],[600,412,381,624,508])
 assert.deepEqual([b.both.base,b.both.borrow,b.second.base,b.second.borrow],[423,437,289,422])
 assert.deepEqual([c.both.gain,c.both.loss,c.both.base,c.both.profile,c.second.base,c.second.profile],[37,37,559,559,399,71])
 assert.deepEqual([d.both.n,d.both.base,d.both.profile,d.second.base,d.second.profile],[92,73,73,47,10])
 assert.deepEqual(d.second.withoutPreexisting,{n:82,base:37,profile:5})
})
test('review parser enforces unique keys, grid limits and one-to-one assignment',()=>{
 assert.equal(parse('001 Y A0 A0 unclear').errors.length,1)
 assert.equal(parse('001 N K7 - blend').errors.length,1)
 assert.equal(parse('201 U - - unclear',201,248).rows.length,1)
 assert.equal(parse('001 Y A0 B2 galaxy\n001 N - - noise').errors.length,1)
 const pt=locationOf('D2')
 assert.equal(matches(['D2'],[pt,pt]),1)
 assert.equal(matches(['D2','D3'],[pt],18),1)
 assert.equal(matches(['D2'],[[pt[0]+8,pt[1]]]),1)
 assert.equal(matches(['D2'],[[pt[0]+8.01,pt[1]]]),0)
})
test('model totals, overlap and 14 shared misses are derived from the raw responses',()=>{
 const q=trial('R06'),rows=data('reviews'),answerKey=data('review-key')
 for(const [name,model,n]of [['claude','claude-sonnet',88],['gemini','gemini-auto',28]]){
   const parsed=parse(readFileSync('public/data/reviews/'+model+'.txt','utf8'))
   assert.equal(parsed.rows.length,180);assert.equal(parsed.errors.length,0)
   assert.equal(assess(parsed.rows,answerKey).hits,n);assert.equal(q[name].hits,n)
 }
 const records=rows.filter(r=>r.group==='benchmark')
 assert.equal(rows.length-records.length,60)
 const missed=records.flatMap(t=>Object.keys(t.truth).filter(k=>![t.claude.hits,t.gemini.hits,t.detector].some(h=>h.includes(k))))
 assert.equal(missed.length,14);assert(missed.every(k=>k==='B'))
 assert.deepEqual(records.filter(t=>t.gemini.hits.some(k=>!t.claude.hits.includes(k))).map(t=>t.case),['019','176'])
 assert.equal(q.joint.detectorOnly,16)
})
test('matched companion test tracks losses, gains, unchanged images and order',()=>{
 const dataRows=data('paired'),q=trial('R07')
 assert.equal(dataRows.filter(t=>t.control).length,8)
 assert.equal(dataRows.filter(t=>t.first.condition==='paired').length,20)
 assert.equal(dataRows.filter(t=>t.second.condition==='paired').length,20)
 assert.equal(dataRows.filter(t=>t.control&&t.first.claude.B!==t.second.claude.B).length,1)
 for(const t of dataRows)assert.deepEqual(t.first.truth.B,t.second.truth.B)
 assert.deepEqual([q.detector.base.solo,q.detector.base.paired,q.detector.base.loss],[146,104,42])
 assert.deepEqual([q.claude.solo,q.claude.paired,q.gemini.solo,q.gemini.paired,q.gemini.gain,q.gemini.loss],[28,27,4,4,3,3])
 assert.equal(lookup('case',{id:'201'}).images.length,2)
})
test('unchanged number of ranked proposals and all four regressions are visible',()=>{
 const q=trial('R08')
 assert.deepEqual(data('rank-model').sections,['P1','P2','P3'])
 assert.equal(q.primary.base.hits,trial('R02').cosmos.baseline.hits)
 for(const arm of ['base','raw','full'])assert.equal(q.primary[arm].hits+q.primary[arm].unmatched,366)
 assert.deepEqual([q.primary.full.hits,q.primary.full.improved,q.primary.full.worse],[234,25,4])
 const rows=data('ranking-examples')
 assert.equal(rows.length,29)
 assert.equal(rows.filter(t=>t.gain<0).length,4)
 for(const t of rows)assert.equal(lookup('case',{id:t.id,study:'ranking'}).gain,t.gain)
 assert.deepEqual([q.shifted.both.base,q.shifted.both.full,q.shifted.first.full,q.shifted.second.full],[313,420,8,18])
})
