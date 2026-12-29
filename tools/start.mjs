import {createServer} from 'node:http'
import {readFileSync as read,existsSync,statSync} from 'node:fs'
import {resolve,extname,sep} from 'node:path'
import {route} from '../lib/http.mjs'
import {actions} from '../lib/library.mjs'
import {mcp} from '../lib/mcp.mjs'
import digest from '../api/digest.js'
import example from '../api/example.js'
import refresh from '../api/refresh.js'
const types={'.cff':'application/yaml','.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.svg':'image/svg+xml','.css':'text/css','.xml':'application/xml','.json':'application/json','.txt':'text/plain','.md':'text/markdown','.ndjson':'application/x-ndjson','.csv':'text/csv','.pdf':'application/pdf','.zip':'application/zip','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'}
const root=resolve('public')
const policy=JSON.parse(read('vercel.json')).headers.find(rule=>rule.source.includes('?!archive/')).headers[0].value
const port=Number(process.env.PORT)||4173
const app=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
  if(!path.startsWith('/archive/'))res.setHeader('Content-Security-Policy',policy)
  if(/^\/examples\/W\d{2}\/result\.json$/.test(path))return example(req,res)
  if(path==='/api/refresh')return await refresh(req,res)
  if(path==='/daily.xml'||path==='/api/digest')return await digest(req,res)
  if(path==='/mcp'||path==='/api/mcp')return await mcp(req,res)
  if(path.startsWith('/api/')&&Object.hasOwn(actions,path.slice(5)))return await route(path.slice(5))(req,res)
  let file=resolve(root,'.'+path)
  if(file!==root&&!file.startsWith(root+sep)){res.writeHead(404);return res.end()}
  if(existsSync(file)&&statSync(file).isDirectory())file=resolve(file,'index.html')
  if(!existsSync(file)||!statSync(file).isFile()){
   file=resolve(root,'404.html')
   res.statusCode=404
  }
  const type=types[extname(file)]||'application/octet-stream'
  const body=read(file)
  res.setHeader('Content-Type',type+(/text|application\/(json|xml)/.test(type)?'; charset=utf-8':''))
  res.setHeader('Content-Length',body.length)
  res.setHeader('Access-Control-Allow-Origin','*')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.end(req.method==='HEAD'?undefined:body)
 }catch(e){res.statusCode=400;res.end('Invalid request')}
})
app.listen(port,'127.0.0.1',()=>console.log('The New Frontiers Project on http://127.0.0.1:'+port))
