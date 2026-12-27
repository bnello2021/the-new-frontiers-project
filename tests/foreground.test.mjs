import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {lookup} from '../lib/library.mjs'
const read=name=>JSON.parse(readFileSync('public/data/'+name+'.json'))
const report=id=>lookup('runs',{id,detail:true}).counts

test('R11 reports all four treatments and preserves the failed stopping rule',()=>{
 const {passed,negatives,primary,sample}=report('R11')
 assert.deepEqual([sample.grid,sample.exclusions.nonfinite,sample.overlap,sample.used,sample.available],[555,31,25,400,499])
 assert.equal(passed,false)
 assert.deepEqual(Object.values(primary.both).slice(1).map(q=>q.pair),[81,185,178,182])
 assert.deepEqual(negatives,{raw:1,median:6,all:0,guard:3})
 assert.deepEqual(primary.both.guard.vsAll,{gain:29,loss:25})
 assert.equal(primary.no_light.all.pair,143)
 const errors=read('control-cases')
 for(const [m,total] of Object.entries(negatives)){
   assert.equal(errors.flagged.filter(r=>r.pairedBy.includes(m)).length,total)
 }
 assert.equal(errors.denominator,1200)
 assert(errors.flagged.filter(r=>r.pairedBy.includes('guard')).every(r=>r.trigger==='second'))
})
test('R12 distinguishes missing radius and invalid crop from no annular match',()=>{
 const c=report('R12')
 assert.deepEqual([c.inFootprint,c.covered,c.withRadius,c.comparisons,c.distinctComparisons],[10,9,8,64,56])
 for(const m of ['raw','median','guard','all']){
   assert.equal(c.catalog[m].two,0)
   assert.equal(c.comparison[m].two,1)
 }
 const r=lookup('case',{id:'COSJ100133 022036'})
 assert.equal(r.code,'COSJ100133+022036')
 assert.equal(r.controls,8)
 assert(r.pixels.endsWith('COSJ100133%2B022036.npy'))
 const no=lookup('case',{id:'COSJ100134+022039'})
 assert.equal(no.einsteinArcsec,null)
 assert.equal(no.guard.two,null)
 assert.throws(()=>lookup('case',{id:'COSJ100135+022033'}),/No valid/)
})
test('R13 counts repeated scales by background, with the paired interval',()=>{
 const {paired,levels}=report('R13')
 assert.equal(Object.keys(levels).length,9)
 const hits=paired.smaller.map(k=>levels[k].both.all.strict)
 assert.deepEqual(hits.sort((a,b)=>a-b),[0,0,0,0,1,19,25])
 assert.equal(paired.smallHits,hits.reduce((a,b)=>a+b,0))
 assert.equal(paired.reference,40)
 assert.equal(paired.blocks,99)
 assert.equal(paired.gain-paired.loss,paired.smallHits-7*paired.reference)
 assert.deepEqual(paired.interval,[-.427128,-.255411])
 assert.equal(lookup('ask',{q:'How did smaller lenses behave?'}).id,'scale')
})
test('the short task is distinct from the example and identifies exact transfers',()=>{
 const packet=lookup('next',{minutes:12,mb:.01,who:'agent'}).items[0]
 assert.equal(packet.id,'W23')
 assert(packet.inputsBytes<10000)
 assert.equal(packet.inputsBytes,readFileSync('public/data/control-cases.json').length)
 assert.equal(packet.packetBytes,readFileSync('public/packets/W23.json').length)
 assert(packet.historyAPI.startsWith('https://api.github.com/search/issues?'))
 assert.equal(lookup('task',{id:'W03'}).type,'replication')
 assert.match(lookup('task',{id:'W03'}).example,/W03\/result.json$/)
})
