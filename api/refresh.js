import {timingSafeEqual} from 'node:crypto'
import {editionAt} from '../lib/edition-time.mjs'
import {scheduledRead} from '../lib/today.mjs'

// Vercel uses UTC. Only the Eastern cutoff and its recovery window may run.
// The public routes and this function use the same lease and source retry rules.
export function makeRefresh({clock=Date.now,read=scheduledRead,secret=process.env.CRON_SECRET}={}){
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
  if(age<0||age>=55*60000)return finish(200,{status:'outside Eastern window'})
  try{
   const issue=await read()
   const current=issue.editionId===target.editionId&&issue.storage==='durable'&&!issue.notice
   const receipt={status:current?'saved':'pending',editionId:issue.editionId,
    firstTrigger:issue.firstTrigger,firstAttemptAt:issue.firstAttemptAt,lastSavedAt:issue.readAt,
    health:issue.health,retryAt:issue.retryAt,sha256:issue.download?.sha256}
   console.info('Edition check',JSON.stringify(receipt))
   return finish(current?200:503,receipt)
  }catch{
   return finish(503,{error:'Edition unavailable'})
  }
 }
}
export default makeRefresh()
