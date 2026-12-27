import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {rpc}=await import('../lib/mcp.mjs')
function emit(obj){process.stdout.write(JSON.stringify(obj)+'\n')}
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 try{
  if(Buffer.byteLength(line)>32768)throw new Error('large')
  const {body}=await rpc(JSON.parse(line))
  if(body!==undefined)emit(body)
 }catch{emit({jsonrpc:'2.0',error:{code:-32700,message:'Expected one JSON message, up to 32 KiB'}})}
}
