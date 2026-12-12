import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/worker.mjs';
const base=fileURLToPath(new URL('../',import.meta.url));
export async function localServer({port=8787,directory=resolve(base,'.runtime'),vars={}}={}){
 await mkdir(resolve(directory,'photos'),{recursive:true});
 const sqlite=new DatabaseSync(resolve(directory,'noel.sqlite'));
 sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
 class Statement{
  constructor(query,args=[]){this.q=query;this.args=args}
  bind(...args){return new Statement(this.q,args)}
  run(){const t=sqlite.prepare(this.q).run(...this.args);return {meta:{changes:t.changes}}}
  first(){return sqlite.prepare(this.q).get(...this.args)||null}
  all(){return {results:sqlite.prepare(this.q).all(...this.args)}}
 }
 const db={prepare:q=>new Statement(q),batch(stmts){try{sqlite.exec('BEGIN');const res=stmts.map(s=>s.run());sqlite.exec('COMMIT');return Promise.resolve(res)}catch(e){sqlite.exec('ROLLBACK');return Promise.reject(e)}}};
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.m4a':'audio/mp4'};
 const files=resolve(base,'public'),env={...vars,DB:db,
  PHOTOS:{put:(key,bytes)=>writeFile(resolve(directory,'photos',key),bytes),delete:key=>rm(resolve(directory,'photos',key),{force:true}),async get(key){try{return {body:await readFile(resolve(directory,'photos',key))}}catch{return null}}},
  ASSETS:{async fetch(req){const url=new URL(req.url),path=resolve(files,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
   if(!path.startsWith(files+sep))return new Response(null,{status:404});
   try{return new Response(await readFile(path),{headers:{'Content-Type':types[extname(path)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}})}catch{return new Response(null,{status:404})}
  }}};
 const server=createServer(async(req,res)=>{try{
  const opts={method:req.method,headers:req.headers};if(!['HEAD','GET'].includes(req.method)){opts.body=req;opts.duplex='half'}
  const response=await worker.fetch(new Request('http://'+req.headers.host+req.url,opts),env);
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end()}});
 await new Promise((ok,bad)=>{server.once('error',bad);server.listen(port,'127.0.0.1',ok)});
 return {url:'http://127.0.0.1:'+server.address().port,db:sqlite,close:()=>new Promise(ok=>server.close(()=>{sqlite.close();ok()}))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const service=await localServer({port:Number(process.env.PORT||8787),vars:{GOOGLE_CLIENT_ID:process.env.GOOGLE_CLIENT_ID||''}});console.log('Starlit Noël  '+service.url);
}
