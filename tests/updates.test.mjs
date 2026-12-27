import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {extend} from '../tools/additions.mjs'
const base=JSON.parse(readFileSync('public/data/catalog.json')).slice(0,2)
const entry={...base[0],id:'RF0003',url:'https://example.org/third'}
const first={id:'RF0001',url:'https://example.org/first',summary:'Test revision',date:'2026-12-27'}
test('new catalog rows append safely and parent records retain their version history',()=>{
 const next=extend(base,{records:[entry],revisions:[first,{...first,url:'https://example.org/second'}]})
 assert.equal(next.length,3)
 assert.equal(next[0].url,base[0].url)
 assert.equal(next[0].previousRevisions[0].url,first.url)
 assert.equal(next[0].revision.url,'https://example.org/second')
 assert(!base[0].revision)
 for(const change of [{id:'RF9999'},{url:base[0].url},{url:'http://example.org'},{topics:['Other']},{date:'2026-02-31'}]){
   assert.throws(()=>extend(base,{records:[{...entry,...change}],revisions:[]}))
 }
})
