import {readFileSync} from 'node:fs'
import {site} from '../public/settings.mjs'

// Vercel falls through to this route for a missing worked report.
// Keep the JSON contract on misses, and serve exact file bytes on a hit.
export default function example(req,res){
 res.setHeader('Content-Type','application/json; charset=utf-8')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Allow','GET, HEAD, OPTIONS')
 const end=(status,body)=>{res.statusCode=status;res.end(req.method==='HEAD'?undefined:body)}
 if(req.method==='OPTIONS')return end(204)
 if(!['GET','HEAD'].includes(req.method))return end(405,JSON.stringify({error:'GET required'}))
 const url=new URL(req.url,site)
 const id=url.pathname.match(/^\/examples\/(W\d{2})\/result\.json$/)?.[1]||url.searchParams.get('work')
 if(/^W\d{2}$/.test(id)){
  try{return end(200,readFileSync('public/examples/'+id+'/result.json'))}
  catch(error){if(error.code!=='ENOENT')return end(503,JSON.stringify({error:'Report unavailable'}))}
 }
 return end(404,JSON.stringify({error:'No published example for this task.',results:site+'/results',tasks:site+'/data/tasks.json'})+'\n')
}
