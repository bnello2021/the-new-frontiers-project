import {timingSafeEqual} from 'node:crypto'
import {editionAt} from '../lib/edition-time.mjs'
import {scheduledRead,prepareLeads} from '../lib/today.mjs'

// Vercel uses UTC. Only the Eastern cutoff and its recovery window may run.
// The public routes and this function use the same lease and source retry rules.
export function makeRefresh({clock=Date.now,read=scheduledRead,prepare=prepareLeads,secret=process.env.CRON_SECRET}={}){
 return async function refresh(req,res){
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json; charset=utf-8')
  res.setHeader('Allow','GET')
  const finish=(status,data)=>{
   res.statusCode=status
   res.end(JSON.stringify(data)+'\n')
  }
  if(req.method!=='GET')return finish(405,{error:'GET required'})
  const auth=Buffer.from(req.headers.authorization||'')
  const bearer=Buffer.from('Bearer '+secret)
  if(!secret||auth.length!==bearer.length||!timingSafeEqual(auth,bearer))return finish(401,{error:'Unauthorized'})
  const now=clock(),target=editionAt(now)
  const age=now-Date.parse(target.scheduledAt)
  const minute=Math.floor(age/60000)
  // Only the :47 recovery slot is active in the next two hours.
  const later=(minute>=107&&minute<112)||(minute>=167&&minute<172)
  if(age<0||minute>=55&&!later)return finish(200,{status:'outside Eastern window'})
  try{
   const issue=await read()
   const current=issue.editionId===target.editionId&&issue.storage==='durable'&&!issue.notice
   const collecting=issue.storage==='durable'&&issue.refreshState==='collecting'&&issue.pendingEditionId===target.editionId
   const receipt={status:current?'saved':collecting?'collecting':'pending',editionId:issue.editionId,
    ...collecting?{pendingEditionId:issue.pendingEditionId,checkAgainAt:issue.checkAgainAt}:{},
    firstTrigger:issue.firstTrigger,firstAttemptAt:issue.firstAttemptAt,lastSavedAt:issue.readAt,
    health:issue.health,retryAt:issue.retryAt,sha256:issue.download?.sha256}
   if(current){
    try{receipt.leads=await prepare(issue,now+67500)}
    catch{receipt.leads={status:'deferred'}}
   }
   console.info('Edition check',JSON.stringify(receipt))
   return finish(current?200:collecting?202:503,receipt)
  }catch{
   return finish(503,{error:'Edition unavailable'})
  }
 }
}
export default makeRefresh()
