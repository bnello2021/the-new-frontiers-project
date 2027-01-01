import {createHash} from 'node:crypto'
import {lookup,validate,RequestError} from './library.mjs'
import {cacheSeconds,editionKey} from './edition-time.mjs'
import {today,answerWithEdition} from './today.mjs'
import {reviewLeads} from './leads.mjs'
import {rubinAlerts} from './live-rubin.mjs'
import {latest} from './latest.mjs'
export const route=action=>async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','*')
 res.setHeader('Access-Control-Allow-Methods','GET, HEAD, OPTIONS')
 res.setHeader('Access-Control-Allow-Headers','Accept, If-None-Match, Content-Type')
 res.setHeader('Access-Control-Expose-Headers','ETag, Link, Content-Disposition')
 res.setHeader('Allow','GET, HEAD, OPTIONS')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Link','</openapi.json>; rel="service-desc", </llms.txt>; rel="help"')
 const send=(status,obj)=>{
  res.statusCode=status
  if(!obj)return res.end()
  const body=JSON.stringify(obj)+'\n'
  res.setHeader('Content-Type','application/json; charset=utf-8')
  if(status===200){
   const etag='"'+createHash('sha256').update(body).digest('hex').slice(0,20)+'"'
   res.setHeader('ETag',etag)
   const live=action==='latest',fresh=live&&obj.mode!=='live'?180:1800
   res.setHeader('Cache-Control',action==='ask'?'private, no-cache':'public, max-age=60, s-maxage='+fresh+', stale-while-revalidate=300')
   if(action==='leads')res.setHeader('Cache-Control','public, max-age=0, must-revalidate, s-maxage=30')
   if(action==='rubin'){
     const ttl=Math.min(300,Math.max(0,Math.floor((Date.parse(obj.nextCheckAt)-Date.now())/1000)))
     res.setHeader('Cache-Control','public, max-age=0, must-revalidate, s-maxage='+ttl)
   }
   if(action==='today'){
     if(['newfrontiers.edition/1','newfrontiers.edition/2'].includes(obj.format))res.setHeader('Content-Disposition','attachment; filename="frontiers-'+editionKey(obj)+'.json"')
     const ttl=cacheSeconds(obj)
     res.setHeader('Cache-Control','public, max-age=0, must-revalidate, s-maxage='+ttl)
   }
   if(req.headers['if-none-match']===etag){res.statusCode=304;return res.end()}
  }else res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Length',String(Buffer.byteLength(body)))
  return res.end(req.method==='HEAD'?undefined:body)
 }
 if(req.method==='OPTIONS')return send(204)
 if(!['GET','HEAD'].includes(req.method))return send(405,{error:'Read-only. Use GET.'})
 try{
   const url=new URL(req.url,'https://example.invalid'),params=Object.create(null)
   for(const [key,val] of url.searchParams){
     if(Object.hasOwn(params,key))throw new RequestError('Use each parameter once.')
     params[key]=val
   }
   if(action==='leads')return send(200,await reviewLeads(params,true))
   if(action==='rubin')return send(200,await rubinAlerts(params,true))
   if(action==='ask')return send(200,await answerWithEdition(lookup(action,params,true)))
   return send(200,action==='today'?await today(params,true):action==='latest'?await latest(validate(action,params,true).limit):lookup(action,params,true))
 }catch(e){
   return e instanceof RequestError?send(e.status,{error:e.message,help:'/openapi.json'}):send(500,{error:'Request unavailable',fallback:'/data/index.json'})
 }
}
