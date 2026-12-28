import {test} from 'node:test'
import assert from 'node:assert/strict'
import {lookup} from '../lib/library.mjs'

test('visitor questions point to the right source, action or experiment',()=>{
 for(const [id,q] of [
    ['join','How do I get started?'],
    ['projects','Which projects are currently looking at the data?'],
    ['projects','What are the current use cases?'],
    ['agent','Can my AI agent do work in a few minutes?'],
    ['fresh','Can an agent get a fresh task?'],
    ['replications','Where are the worked examples?'],
    ['ai','Who uses machine learning on the Roman data?'],
    ['planet-ai','How can I use AI to search for exoplanets?'],
    ['planet-ai','Can I look for exoplanets with machine learning?'],
    ['exoplanets','How do I get started with exoplanets?'],
    ['response','Does removing foreground galaxy light erase the signal?'],
    ['response','How much of a faint image survives?'],
    ['dependence','How often did this happen in the shuffles?'],
    ['spacing','What did the 11-pixel spacing rule change?'],
    ['latest','What are the latest discoveries?'],
    ['cost','Do bots need an API key?'],
    ['ideas','Research ideas from other disciplines?'],
    ['release','What was released on December 8?']
 ]){
   const a=lookup('ask',{q})
   assert.equal(a.id,id,q)
   assert(a.sources.length)
   assert(a.sources.every(v=>v.source.startsWith('https://')))
 }
 assert.equal(lookup('ask',{q:'How do I get started with farming?'}).kind,'unknown')
 assert.equal(lookup('ask',{q:'How do I get started?'}).sources.at(-1).title,'Try a practice review')
})
