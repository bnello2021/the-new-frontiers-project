import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {lookup} from '../lib/library.mjs'
test('a targeted COWLS position is explicitly unconfirmed and gives the same single proposal',()=>{
 const row=lookup('case',{id:'COSJ100155+021506'})
 assert.equal(row.reference.n,440)
 assert.equal(row.controls.length,8)
 assert.equal(row.full.length,1)
 assert.deepEqual(row.full,row.base)
 assert(row.kind.includes('unconfirmed'))
 assert.equal(row.controls.filter(e=>e.full.some(p=>p.inAnnulus)).length,1)
 const npy=readFileSync('public'+new URL(row.pixels).pathname)
 assert.equal(createHash('sha256').update(npy).digest('hex'),row.file.sha256)
})
test('the more physical challenge has a worse control count',()=>{
 const r=lookup('runs',{id:'R10',detail:true}).counts
 assert.equal(r.both.n,400)
 assert.deepEqual([r.both.base.pair,r.both.full.pair,r.both.full.gain,r.both.full.loss],[29,75,52,6])
 assert.deepEqual([r.no_light.base.pair,r.no_light.full.pair],[205,236])
 const falsePairs=['base','full'].map(m=>r.first[m].pair+r.second[m].pair+r.neither[m].pair)
 assert.deepEqual(falsePairs,[1,2])
})
