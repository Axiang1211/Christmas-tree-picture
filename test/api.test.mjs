import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {localServer} from '../scripts/local.mjs';
import worker from '../src/worker.mjs';
test('short domain redirects before serving assets and preserves path and query',async()=>{
 for(const path of ['/','/cards/42?from=tree&lang=zh','/api/me','//another.example/test']){
  const response=await worker.fetch(new Request('https://christmas.dreamsworld.top'+path),{});
  assert.equal(response.status,308);
  assert.equal(response.headers.get('location'),'https://christmas.app.dreamsworld.top'+path);
 }
});
test('visitor, author, another member and moderator: full publication lifecycle',async()=>{
 const root=await mkdtemp(join(tmpdir(),'noel-test-')),adminEmail='reviewer@example.test',client='test.apps.googleusercontent.com';
 const srv=await localServer({port:0,directory:root,vars:{GOOGLE_CLIENT_ID:client,ADMIN_EMAIL_SHA256:createHash('sha256').update(adminEmail).digest('hex')}});
 const original=globalThis.fetch, {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const key={...publicKey.export({format:'jwk'}),kid:'test',alg:'RS256',use:'sig'};
 globalThis.fetch=(input,...args)=>input==='https://www.googleapis.com/oauth2/v3/certs'?Promise.resolve(Response.json({keys:[key]})):original(input,...args);
 const request=(path,who='',method='GET',data)=>fetch(srv.url+'/api/'+path,{method,headers:{origin:srv.url,cookie:who,'content-type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 async function login(email,extra={}){
  const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),now=Math.floor(Date.now()/1000);
  const payload=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:'https://accounts.google.com',aud:client,iat:now,exp:now+3600,email,email_verified:true,sub:email.split('@')[0],...extra});
  const credential=payload+'.'+sign('sha256',Buffer.from(payload),privateKey).toString('base64url');
  return request('login','','POST',{credential});
 }
 try{
  assert.equal((await login(adminEmail,{email_verified:false})).status,401);
  assert.equal((await login(adminEmail,{aud:'other'})).status,401);
  const cookies=async mail=>(await login(mail)).headers.get('set-cookie').split(';')[0];
  const author=await cookies('author@example.test'),other=await cookies('other@example.test'),admin=await cookies(adminEmail);
  const id=crypto.randomUUID(),path='cards/'+id,photo='image/'+id;
  const c={title:'A star',message:'Merry Christmas',slot:2,effect:'glow',status:'private',rev:0,image:'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8stS1K71jUbq/v7qa+vrqVp7i6uZDJLNIxLM7sSSzEkkk8kmiiiuXC/7vT9F+Rc/iZ//Z'};
  assert.equal((await request(path,'','PUT',c)).status,401);
  const extra='cards/'+crypto.randomUUID();
  assert.equal((await request(extra,author,'PUT',{...c,slot:225})).status,400);
  assert.equal((await request(extra,author,'PUT',{...c,slot:224})).status,200);
  assert.equal((await request(extra,author,'DELETE',{rev:1})).status,200);
  assert.equal((await request(path,author,'PUT',c)).status,200);
  assert.equal((await request(photo,other)).status,404);assert.equal((await request(photo,admin)).status,404);
  assert.equal((await request(photo,author)).status,200);
  assert.equal((await (await request('cards')).json()).cards.length,0);
  assert.equal((await (await request('cards?scope=mine',other)).json()).cards.length,0);
  assert.equal((await request(path,other,'PUT',{...c,rev:1})).status,404);
  const pending={...c,status:'pending',rev:1};delete pending.image;
  assert.equal((await request(path,author,'PUT',pending)).status,200);
  assert.equal((await request(photo)).status,404);assert.equal((await request(photo,admin)).status,200);
  assert.equal((await (await request('cards?scope=review',admin)).json()).cards[0].id,id);
  assert.equal((await request('review/'+id,author,'POST',{rev:2,status:'approved'})).status,403);
  assert.equal((await request('review/'+id,admin,'POST',{rev:1,status:'approved'})).status,409);
  assert.equal((await request('review/'+id,admin,'POST',{rev:2,status:'approved'})).status,200);
  assert.equal((await (await request('cards')).json()).cards[0].id,id);
  assert.deepEqual(Buffer.from(await (await request(photo)).arrayBuffer()),Buffer.from(c.image.split(',')[1],'base64'));
  const id2=crypto.randomUUID();assert.equal((await request('cards/'+id2,other,'PUT',{...c,status:'pending'})).status,200);
  assert.equal((await request('review/'+id2,admin,'POST',{rev:1,status:'approved'})).status,409);
  assert.equal((await request('review/'+id,admin,'POST',{rev:3,status:'removed',note:'Please revise'})).status,200);
  assert.equal((await request(photo+'?v=3')).status,404);assert.equal((await request(photo,author)).status,200);
  assert.equal((await request(path,author,'PUT',{...pending,rev:4,status:'private'})).status,200);
  assert.equal((await request(path,author,'DELETE',{rev:4})).status,409);
  assert.equal((await request(path,author,'DELETE',{rev:5})).status,200);
  assert.equal((await request(photo,author)).status,404);
  assert.equal((await request('logout',author,'POST',{})).status,200);
  assert.equal((await request('cards?scope=mine',author)).status,401);
 }finally{globalThis.fetch=original;await srv.close();await rm(root,{recursive:true,force:true})}
});
