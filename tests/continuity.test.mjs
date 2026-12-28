import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import {site,projectSite,previousSite,version,release,repo} from '../public/settings.mjs'
import {format,recordKey,watchKey,maxBytes,readCollection,importCollection,parseCollection} from '../public/collection.mjs'
import {localHref} from '../public/brief-ui.mjs'
import {watches,describe,editionFile,downloadInfo} from '../lib/daily-ledger.mjs'
import {today} from '../lib/today.mjs'
import {forProjectHost} from '../tools/client-compat.mjs'
import {atom} from '../api/digest.js'

const data=name=>JSON.parse(read('public/data/'+name+'.json'))
const seed=data('daily-seed')
const allowed={records:new Set(data('catalog').map(x=>x.id)),watches:new Set(watches.map(x=>x.id))}
const sha=b=>createHash('sha256').update(b).digest('hex')
const file=(records=[],watches=[])=>JSON.stringify({format,records,watches})
function storage(){
 const values=new Map([['unrelated','not part of this export']])
 return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}
}

test('a release has a tagged inventory, citation metadata and canonical links for people and agents',()=>{
 const current=data('index'),info=data('continuity')
 assert.equal(info.source,repo+'/tree/v'+version)
 assert.equal(info.taggedInventory,info.taggedData+'manifest.json')
 assert(info.taggedInventory.endsWith('/v'+version+'/public/data/manifest.json'))
 assert.equal(current.continuity,site+'/data/continuity.json')
 assert.equal(current.citation,info.citation)
 const citation=read('CITATION.cff','utf8')
 assert.equal(citation,read('public/data/CITATION.cff','utf8'))
 for(const field of ['version: "'+version+'"','date-released: "'+release+'"','url: "'+site+'/"'])assert(citation.includes(field))
 for(const path of ['','today','positions','for-agents','about','work','review/revisit']){
  const page=read('public/'+(path?path+'/':'')+'index.html','utf8')
  assert(page.includes('<link rel="canonical" href="'+site+'/'+path+'">'))
 }
 assert(read('public/llms.txt','utf8').includes(current.continuity))
 assert.equal(data('manifest').resources.find(x=>x.name==='CITATION.cff').sha256,sha(citation))
})

test('an export fits every record and watch without unrelated storage or a network lookup',()=>{
 const html=read('public/today/index.html','utf8')
 for(const key of ['records','watches']){
  const ids=html.match(new RegExp('data-'+key+'="([^"]*)"'))[1].split(' ')
  assert.deepEqual(new Set(ids),allowed[key])
 }
 const store=storage(),payload=file([...allowed.records],[...allowed.watches])
 assert(Buffer.byteLength(payload)<=maxBytes)
 const first=importCollection(payload,store,allowed)
 assert.equal(first.addedRecords,allowed.records.size)
 assert.equal(first.addedWatches,allowed.watches.size)
 assert.equal(JSON.stringify(readCollection(store,allowed)),payload)
 assert.equal(store.getItem('unrelated'),'not part of this export')
})

test('list imports merge on both keys and repeated imports add nothing',()=>{
 const db=storage()
 importCollection(file(['RF0001'],['R18']),db,allowed)
 const values=file(['RF0002','RF0001','RF0002'],['hst','hst'])
 const more=importCollection(values,db,allowed)
 assert.deepEqual(more,{records:['RF0001','RF0002'],watches:['R18','hst'],addedRecords:1,addedWatches:1})
 assert.deepEqual(importCollection(values,db,allowed),{...more,addedRecords:0,addedWatches:0})
})

test('invalid imports leave storage unchanged and a second write failure rolls back the first',()=>{
 const db=storage()
 for(const text of [file(['RF9999']),file(['RF0001'],['R99']),file([],['<b>']),file([['RF0001']]),'null','{}','[]','not JSON',
  file().replace('/1','/2'),file().replace('{','{"__proto__":{},'),file()+' '.repeat(maxBytes)]){
  assert.throws(()=>importCollection(text,db,allowed))
  assert.equal(db.getItem(recordKey),null)
  assert.equal(db.getItem(watchKey),null)
 }
 const failed={...db,setItem(key,value){if(key===watchKey)throw Error('Quota'); db.setItem(key,value)}}
 for(const prior of [null,'["RF0001"]']){
  if(prior)db.setItem(recordKey,prior)
  assert.throws(()=>importCollection(file(['RF0002'],['R18']),failed,allowed),/Quota/)
  assert.equal(db.getItem(recordKey),prior)
 }
 db.setItem(watchKey,'broken')
 assert.throws(()=>importCollection(file(['RF0002']),db,allowed))
 assert.equal(db.getItem(recordKey),'["RF0001"]')
 assert.deepEqual(parseCollection(file(),allowed),{format,watches:[],records:[]})
})

test('daily files include the full unfiltered evidence and exclude private bookkeeping',()=>{
 const copy=structuredClone(seed)
 copy.registry.private='never-export-this'
 copy.sources.sky.internal='never-export-this'
 const artifact=editionFile(copy)
 const body=JSON.stringify(artifact)+'\n'
 assert(!body.includes('never-export-this'))
 assert.equal(artifact.format,'newfrontiers.edition/1')
 assert.equal(artifact.checks.length,6)
 assert.equal(artifact.items.length,seed.changes.length)
 const expected={url:site+'/api/today?view=edition&date='+seed.edition,bytes:Buffer.byteLength(body),sha256:sha(body)}
 assert.deepEqual(downloadInfo(copy),expected)
 for(const storage of ['memory','durable','archive']){
  assert.deepEqual(describe(copy,{view:'brief',watch:'R18'},storage).download,expected)
  assert.deepEqual(describe(copy,{view:'edition'},storage),artifact)
 }
 assert.equal(describe(copy).download,null)
 copy.changes[0].title+=' revised'
 assert.notEqual(downloadInfo(copy).sha256,expected.sha256)
})

test('a dated file cannot silently serve a partial page, filter or unspecified date',async()=>{
 for(const params of [{},{date:seed.edition,watch:'R18'},{date:seed.edition,limit:2},{date:seed.edition,offset:0},{date:'2026-02-30'}]){
  await assert.rejects(today({view:'edition',...params}))
 }
})

test('legacy research links stay on the current host and Atom identities survive a domain change',()=>{
 const page='/today?date='+seed.edition
 for(const base of [site,previousSite,projectSite]){
  assert.equal(localHref(base+page),page)
  assert.equal(localHref(base+'//example.org'),base+'//example.org')
 }
 assert.equal(localHref(site+'.example.org/path'),site+'.example.org/path')
 const xml=atom(describe(seed,{view:'digest'}))
 assert(xml.includes('<id>'+projectSite+'/daily.xml</id>'))
 assert(xml.includes('<id>'+projectSite+page+'</id>'))
 assert(xml.includes('href="'+site+'/daily.xml"'))
 assert(xml.includes('href="'+site+page+'"'))
})

test('the previous packet client keeps its origin check and verifies the same input bytes',()=>{
 const [rule]=JSON.parse(read('vercel.json')).routes
 assert.equal(rule.has[0].value,new URL(projectSite).host)
 const source=new RegExp(rule.src)
 assert(!source.test('/packets/../W23.json'))
 assert(!source.test('/packets/W23.md'))
 for(const {id} of data('tasks')){
  assert.equal(('/packets/'+id+'.json').replace(source,rule.dest),'/packets/client-v1/'+id+'.json')
  const packet=JSON.parse(read('public/packets/'+id+'.json'))
  const old=forProjectHost(packet)
  assert.equal(old.id,packet.id)
  assert.equal(old.historyAPI,packet.historyAPI)
  assert.equal(old.inputs.length,packet.inputs.length)
  for(const [i,input] of old.inputs.entries()){
   const current=packet.inputs[i]
   assert.equal(input.url.replace(projectSite+'/',site+'/'),current.url)
   assert.equal(input.bytes,current.bytes)
   assert.equal(input.sha256,current.sha256)
   assert(!input.url.startsWith(site+'/'))
  }
 }
})
