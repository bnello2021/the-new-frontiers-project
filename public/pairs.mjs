// Both comparisons can use the same verified in-memory cutout, including in-flight reads.
const memo=new Map()
export async function pair(input){
 const key=input.path+'#'+input.sha256
 if(!memo.has(key))memo.set(key,downloadPair(input).catch(error=>{memo.delete(key);throw error}))
 return memo.get(key)
}
async function downloadPair(input){
 const res=await fetch(input.path)
 if(!res.ok)throw Error('Missing data')
 const body=await res.arrayBuffer()
 if(body.byteLength!==input.bytes)throw Error('Length mismatch')
 const bytes=await crypto.subtle.digest('SHA-256',body)
 const hash=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('')
 if(hash!==input.sha256)throw Error('Digest mismatch')
 return body
}
