/** This module accepts resolved packet references, never a user-supplied path. */
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {site} from '../public/settings.mjs'
const sha=b=>createHash('sha256').update(b).digest('hex')
const root=()=>process.cwd()+'/public'
const allowed=/^\/(?:data\/[A-Za-z0-9_-]+\.(?:json|ndjson|csv)|review\/motion\/(?:inputs|checks)\.json|review\/(?:paired\/)?(?:manifest\.json|instructions\.txt))$/
const imagePath=/^\/(?:examples|cutouts)\/[A-Za-z0-9_+-]{1,80}\.png$/

export function textInput(packet,index,offset,limit,reject){
 const input=packet.inputs[index-1]
 if(!input)reject('Unknown input number. Start at 1 and consult the packet.',404)
 const u=new URL(input.url)
 const source={task:packet.id,release:packet.release,version:packet.version,input:index,...input}
 if(u.origin!==site||!allowed.test(u.pathname)||!input.bytes||!input.sha256){
   return {...source,format:'reference',note:'This input is an image, archive, code or live source. Follow the named source separately. Check its size and permissions first.'}
 }
 const b=readFileSync(root()+u.pathname)
 if(b.length!==input.bytes||sha(b)!==input.sha256)reject('Input version mismatch. Retrieve a fresh task packet.',409)
 if(offset>=b.length||(b[offset]&0xc0)===0x80)reject('Use a returned nextOffset inside this file.')
 let stop=Math.min(b.length,offset+limit)
 if(stop<b.length){
  while((b[stop]&0xc0)===0x80)stop--
  const line=b.lastIndexOf(10,stop-1)
  if(line>=offset+limit*.6)stop=line+1
 }
 const chunk=b.subarray(offset,stop)
 const body=chunk.toString('utf8')
 const meta={...source,offset,nextOffset:stop<b.length?stop:null,chunkBytes:chunk.length,chunkSha256:sha(chunk)}
 if(offset===0&&stop===b.length&&u.pathname.endsWith('.json')){
    return {...meta,format:'json',value:JSON.parse(body)}
 }
 return {...meta,format:'utf8',text:body}
}

export function previewFor(result){
 if(!result.image)return null
 const u=new URL(result.image)
 const path=decodeURIComponent(u.pathname)
 if(u.origin!==site||!imagePath.test(path))return null
 const b=readFileSync(root()+path)
 if(b.length>120000)return null
 return {type:'image',mimeType:'image/png',data:b.toString('base64')}
}
