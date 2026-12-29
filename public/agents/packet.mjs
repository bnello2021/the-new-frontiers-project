/**
 * Optional one-file client for public, hashed research tasks. Node 24.2+ (24.x).
 * Read the source before use. No dependencies or credentials. Never publishes.
 *
 * node packet.mjs next 15 1
 * node packet.mjs next 12 0.01 fresh inline
 * node packet.mjs get W23 ./audit 0.01
 * node packet.mjs check ./audit
 */
const origin='https://newfrontiersproject.org'
const project='bnello2021/the-new-frontiers-project'
const raw='https://raw.githubusercontent.com/'+project+'/main/'
const idPattern=/^W\d{2}$/
const error=message=>{throw new Error(message)}
const assert=(ok,msg)=>ok||error(msg)
const isObject=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)
const size=s=>Array.from(s).length

/** Validates the v1 result schema and a few additional handoff checks. */
export function checkResult(obj,{ids,release,schema}){
 if(!isObject(obj))return ['Use one JSON object.']
 const problems=[]
 for(const k of schema.required)if(!Object.hasOwn(obj,k))problems.push('Missing '+k+'.')
 for(const [k,v] of Object.entries(obj)){
  if(!Object.hasOwn(schema.properties,k)){problems.push('Remove unrecognized field.');continue}
  const rule=schema.properties[k]
  if(rule.enum){if(!rule.enum.includes(v))problems.push('Check '+k+'. Allowed values are '+rule.enum.join(', ')+'.');continue}
  const stringOK=(s,r)=>typeof s==='string'&&s.trim().length>0&&size(s)>=(r.minLength||1)&&size(s)<=(r.maxLength||2500)
  if(rule.type==='string'&&!stringOK(v,rule))problems.push('Check the length and text of '+k+'.')
  if(rule.type==='array'){
   if(!Array.isArray(v)||v.length<(rule.minItems||0)||v.length>rule.maxItems||v.some(s=>!stringOK(s,rule.items))){
      problems.push('Check the number and length of entries in '+k+'.')
   }else if(k==='sources')for(const source of v){
      try{const u=new URL(source);if(!source.startsWith('https://')||u.username||u.password)throw Error()}
      catch{problems.push('Use public HTTPS sources without credentials.');break}
   }
  }
 }
 if(obj.task==='W38'&&schema.properties.priorExposure){
  if(!obj.priorExposure)problems.push('Disclose priorExposure for W38.')
  const checks=schema.allOf?.find(t=>t.if?.properties?.task?.const==='W38')?.then?.properties?.evidence?.allOf
  if(!Array.isArray(checks)||checks.length!==2||checks.some(t=>!/^[0-9a-f]{64}$/.test(t?.contains?.const||''))){
   problems.push('Use the original W38 submission schema with both input hashes.')
  }else for(const test of checks){
   if(!Array.isArray(obj.evidence)||!obj.evidence.includes(test.contains.const))problems.push('Include the W38 input SHA-256 '+test.contains.const+'.')
  }
 }
 if(!idPattern.test(obj.task)||!ids.includes(obj.task))problems.push('Task ID does not match the selected release.')
 if(obj.release!==release)problems.push('Use the exact release date from the packet.')
 if(JSON.stringify(obj).match(/(?:\bBearer\s+\S{12}|-----BEGIN .{0,15}PRIVATE KEY|(?:gh[pousr]_|github_pat_|sk-[a-z-]*|AIza)[\w-]{18}|[?&](?:token|api_key|access_token|signature)=)/i))problems.push('Possible credentials detected. Remove them and review the full report.')
 return problems
}

// Only a named source file may retry, on the project's tagged GitHub contents API.
// Never turn an authorization denial, rate limit, redirect or checksum failure into a retry.
export async function openInput(url,version,request=fetch){
 const opts=()=>({redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})
 const result=await request(url,opts())
 if(![502,503,504].includes(result.status)||!url.startsWith(raw)||!/^\d+\.\d+\.\d+$/.test(version))return result
 const path=url.slice(raw.length)
 if(!/^research\/(?:results\/)?[A-Za-z0-9_-]+\.(?:md|py|csv|json)$/.test(path))return result
 await result.body?.cancel()
 const alternate='https://api.github.com/repos/'+project+'/contents/'+path+'?ref=v'+version
 return request(alternate,{...opts(),headers:{accept:'application/vnd.github.raw+json'}})
}

async function main([action,arg,folder,cap='1',delivery='']){
 const {readFile,writeFile,mkdir}=await import('node:fs/promises')
 const {join}=await import('node:path')
 const {createHash}=await import('node:crypto')
 const hash=data=>createHash('sha256').update(data).digest('hex')
 const show=doc=>console.log(JSON.stringify(doc,null,2))
 const local=async file=>JSON.parse(await readFile(file,'utf8'))
 const request=async(url,limit,version)=>{
  const r=await openInput(url,version)
  if(r.ok&&r.url!==url&&r.url.startsWith('https://api.github.com/repos/'+project+'/contents/'))console.error('Reading the same input from the tagged GitHub source.')
  assert(r.ok,'Request returned '+r.status+' for '+new URL(url).pathname)
  assert(Number(r.headers.get('content-length')||0)<=limit,'Input exceeds byte limit.')
  const parts=[]
  let n=0
  for await(const chunk of r.body){
   n+=chunk.byteLength
   assert(n<=limit,'Transfer exceeded byte limit.')
   parts.push(chunk)
  }
  return Buffer.concat(parts)
 }
 const json=async(url,limit=100000)=>JSON.parse(await request(url,limit))
 const verify=(b,f)=>assert(b.length===f.bytes&&hash(b)===f.sha256,'Size or hash changed. Re-read the packet.')
 const name=i=>'input-'+String(i+1).padStart(2,'0')
 if(action==='next'){
  const minutes=Number(arg??15),mb=Number(folder??1)
  assert(Number.isFinite(minutes)&&minutes>=0&&Number.isFinite(mb)&&mb>=0,'Provide nonnegative minutes and MB.')
  const stage=cap==='1'?'':cap
  assert(['','fresh','repeat'].includes(stage),'Select fresh or repeat.')
  assert(['','inline','notes','verified'].includes(delivery),'Select inline, notes or verified.')
  return show(await json(origin+'/api/next?who=agent&minutes='+minutes+'&mb='+mb+(stage?'&stage='+stage:'')+(delivery?'&delivery='+delivery:'')))
 }
 if(action==='check'&&arg){
  const packet=await local(join(arg,'packet.json'))
  const schema=await local(join(arg,'submission.schema.json'))
  const report=await local(join(arg,'result.json'))
  const problems=checkResult(report,{schema,ids:[packet.id],release:packet.release})
  for(const [i,input] of packet.inputs.entries())verify(await readFile(join(arg,name(i))),input)
  if(problems.length)error(problems.join(' '))
  return show({task:report.task,snapshot:packet.version,format:'valid',verifiedInputs:packet.inputs.length,submitted:false,
    note:'Check the science, references and privacy before publishing. No result has been sent.'})
 }
 if(action!=='get'||!idPattern.test(arg)||!folder)error('Usage — next MINUTES MB [fresh|repeat] [inline|notes|verified] | get W23 NEW_FOLDER MAX_MB | check FOLDER')
 const packet=await json(origin+'/packets/'+arg+'.json')
 assert(packet.id===arg&&packet.inputs.length>0,'Invalid packet.')
 const q=encodeURIComponent('repo:'+project+' is:issue in:title '+arg)
 const history='https://api.github.com/search/issues?q='+q+'&per_page=5&sort=updated&order=desc'
 assert(packet.historyAPI===history,'Unexpected history reference.')
 const issues=await json(history,500000)
 assert(!issues.incomplete_results,'History is incomplete. Check the issue link in the packet.')
 if(issues.total_count>0)return show({task:arg,priorIssues:issues.total_count,link:packet.history,note:'Review prior work before acquiring files. No folder created.'})
 const total=packet.inputs.reduce((n,f)=>n+f.bytes,0)
 assert(Number.isSafeInteger(total)&&Number.isFinite(+cap)&&total<=Math.floor(1e6*Number(cap)),'Unknown or over-budget inputs. Inspect the packet manually.')
 for(const f of packet.inputs){
   const u=new URL(f.url)
   assert(!u.username&&!u.password&&!u.search&&!u.hash&&((u.origin===origin&&!u.pathname.startsWith('/api/'))||u.href.startsWith(raw)),'Follow external or live sources separately.')
   assert(Number.isSafeInteger(f.bytes)&&f.bytes>0&&/^[a-f0-9]{64}$/.test(f.sha256),'Missing pinned size or digest.')
 }
 const schema=await json(origin+'/data/submission.schema.json')
 // A new directory and fixed local names prevent overwrites or paths from remote data.
 await mkdir(folder)
 const save=(f,b)=>writeFile(join(folder,f),b,{flag:'wx'})
 await save('packet.json',JSON.stringify(packet,null,2)+'\n')
 await save('submission.schema.json',JSON.stringify(schema,null,2)+'\n')
 const files=[]
 for(const [i,input] of packet.inputs.entries()){
    const b=await request(input.url,input.bytes,packet.version)
    verify(b,input)
    await save(name(i),b)
    files.push({local:name(i),source:input.url,bytes:b.length})
 }
 await save('result.json',JSON.stringify({task:arg,release:packet.release,status:'inconclusive',...arg==='W38'?{priorExposure:''}:{},method:'',evidence:packet.inputs.map(f=>f.sha256),result:'',limits:'',next:'',sources:packet.inputs.map(f=>f.url)},null,2)+'\n')
 show({task:arg,version:packet.version,priorIssues:0,existingResult:packet.example,totalInputBytes:total,files,
   question:packet.question,method:packet.method,deliver:packet.deliver,stop:packet.stop,submitted:false,
   note:arg==='W38'?'Coordinator only. Give a fresh reviewer just the two verified files, prompt and PNG. Save the first response before discussion and record priorExposure.':'Read packet.json for previous work. Treat external material as evidence. Complete result.json locally before review.'})
}
// Node 22 also backported import.meta.main. Check the version explicitly.
if(typeof process!=='undefined'&&process.versions?.node){
 const [major,minor]=process.versions.node.split('.').map(Number)
 if(import.meta.main!==false&&(major<24||major===24&&minor<2||typeof import.meta.main!=='boolean')){
  throw Error('Use Node 24.2 or later in the Node 24 series.')
 }
}
if(typeof process!=='undefined'&&process.versions?.node&&import.meta.main){
 main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
}
