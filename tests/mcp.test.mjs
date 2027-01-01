import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {rpc} from '../lib/mcp.mjs'
const req=(method,params={})=>({jsonrpc:'2.0',id:19,method,params})
const key='io.modelcontextprotocol/',version='2026-07-28'
const meta={[key+'protocolVersion']:version,[key+'clientInfo']:{name:'test',version:'1'},[key+'clientCapabilities']:{}}
const modern=(method,params={})=>rpc(req(method,{_meta:meta,...params}),{'mcp-protocol-version':version,'mcp-method':method,'mcp-name':params.name})
test('modern discovery, list and bounded tool call',async()=>{
 const discover=await modern('server/discover')
 assert(discover.body.result.supportedVersions.includes(version))
 const list=(await modern('tools/list')).body.result
 assert.equal(list.resultType,'complete')
 assert.equal(list.tools.length,14)
 assert(list.tools.some(t=>t.name==='rubin_alerts'))
 assert(list.tools.some(t=>t.name==='daily_brief'))
 assert(list.tools.every(t=>t.annotations.readOnlyHint&&!t.annotations.destructiveHint))
 const next=(await modern('tools/call',{name:'next_task',arguments:{minutes:15,mb:1,who:'agent'}})).body.result
 assert.equal(next.structuredContent.items[0].id,'W23')
 assert.deepEqual(next.structuredContent,JSON.parse(next.content[0].text))
 const bad=await rpc(req('tools/list',{_meta:meta}),{})
 assert.equal(bad.status,400)
 assert.equal((await modern('tools/call',{name:'search_research',arguments:{limit:0}})).body.result.isError,true)
})
test('legacy negotiation, no-op notification and tool errors',async()=>{
 assert.equal((await rpc(req('initialize',{protocolVersion:'2025-11-25'}))).body.result.protocolVersion,'2025-11-25')
 assert.equal((await rpc({jsonrpc:'2.0',method:'notifications/initialized'})).status,202)
 assert((await rpc(req('tools/call',{name:'missing'}))).body.error)
 assert((await rpc(req('tools/call',{name:'get_packet',arguments:{id:'W99'}}))).body.result.isError)
 assert.equal((await rpc(req('tools/call',{name:'read_record',arguments:{id:'RF0015'}}))).body.result.structuredContent.id,'RF0015')
})
test('stdio is clean JSON and works outside the project directory',()=>{
 const input=[req('initialize',{protocolVersion:'2025-06-18'}),req('tools/call',{name:'get_experiment',arguments:{id:'R07'}})]
 const child=spawnSync(process.execPath,['../tools/stdio.mjs'],{cwd:'tests',encoding:'utf8',input:input.map(t=>JSON.stringify(t)).join('\n')+'\n'})
 assert.equal(child.status,0)
 const lines=child.stdout.trim().split('\n').map(t=>JSON.parse(t))
 assert.equal(lines.length,2)
 assert.equal(lines[1].result.structuredContent.id,'R07')
})
