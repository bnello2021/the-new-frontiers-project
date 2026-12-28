import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {site,projectSite} from '../public/settings.mjs'

// The v1.6 and v1.7 one-file clients restrict downloads to their original
// host. Keep them working without disabling that check or copying the inputs.
export function forProjectHost(packet){
 return {...packet,inputs:packet.inputs.map(item=>item.url.startsWith(site+'/')
  ?{...item,url:projectSite+item.url.slice(site.length)}:item)}
}

if(import.meta.main){
 const folder='public/packets/client-v1/'
 mkdirSync(folder,{recursive:true})
 const read=path=>JSON.parse(readFileSync(path,'utf8'))
 for(const {id} of read('public/data/tasks.json')){
  if(!/^W\d{2}$/.test(id))throw Error('Unexpected packet ID')
  const packet=read('public/packets/'+id+'.json')
  writeFileSync(folder+id+'.json',JSON.stringify(forProjectHost(packet))+'\n')
 }
}
