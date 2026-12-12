// All card and image reads go through this Worker, including public thumbnails.
const schema = [
  'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, owner TEXT NOT NULL, admin INTEGER NOT NULL, expires INTEGER NOT NULL)',
  "CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, effect TEXT NOT NULL, slot INTEGER NOT NULL, asset TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', rev INTEGER NOT NULL, updated INTEGER NOT NULL)",
  'CREATE INDEX IF NOT EXISTS cards_visibility ON cards(status,updated)',
  'CREATE INDEX IF NOT EXISTS cards_owner ON cards(owner)',
  "CREATE UNIQUE INDEX IF NOT EXISTS public_branch ON cards(slot) WHERE status='approved'"
];
const configured = new WeakMap();
const json = (value, status=200, extra={}) => Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra}});
class Problem extends Error { constructor(status,message){super(message);this.status=status} }
function must(ok,status,message){if(!ok)throw new Problem(status,message)}
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const adminHash = 'f8f494e49255eeb9405c16a96abe5dbb249c839c5d4605e484f58185d7d9c489';
async function hash(s){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function cookie(token,age,url){return 'noel_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(url.protocol==='https:'?'; Secure':'')}
function sessionToken(req){return /(?:^|;\s*)noel_session=([a-f0-9-]{36})(?:;|$)/.exec(req.headers.get('cookie')||'')?.[1]}
async function session(req,db){
 const t=sessionToken(req);return t?db.prepare('SELECT owner,admin FROM sessions WHERE token=? AND expires>?').bind(await hash(t),Date.now()).first():null;
}
async function body(req,max){
 must(req.headers.get('content-type')?.startsWith('application/json'),415,'請使用 JSON。');
 must(Number(req.headers.get('content-length')||0)<=max,413,'檔案過大。');
 const reader=req.body?.getReader();must(reader,400,'缺少資料。');
 const chunks=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw new Problem(413,'檔案過大。')}chunks.push(value)}
 try{return JSON.parse(await new Blob(chunks).text())}catch{throw new Problem(400,'無法讀取資料。')}
}
let keys,keysUntil=0;
const decode64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function identity(token,clientId){
 try{
  const [h,p,s]=String(token).split('.'),header=JSON.parse(new TextDecoder().decode(decode64(h)));
  const data=JSON.parse(new TextDecoder().decode(decode64(p))),now=Date.now()/1000;
  must(header.alg==='RS256'&&typeof header.kid==='string'&&data.aud===clientId&&['accounts.google.com','https://accounts.google.com'].includes(data.iss)&&data.exp>now&&data.iat<=now+60&&data.email_verified===true&&typeof data.email==='string'&&typeof data.sub==='string'&&data.sub.length,401,'登入已失效。');
  if(!keys||Date.now()>keysUntil){const r=await fetch('https://www.googleapis.com/oauth2/v3/certs');must(r.ok,503,'Google 登入繁忙。');keys=(await r.json()).keys;keysUntil=Date.now()+3600000}
  const jwk=keys.find(k=>k.kid===header.kid);must(jwk,401,'請重新登入。');
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  must(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode64(s),new TextEncoder().encode(h+'.'+p)),401,'登入驗證失敗。');
  return data;
 }catch(e){if(e instanceof Problem)throw e;throw new Problem(401,'Google 登入驗證失敗。')}
}
const summary="id,owner,title,message,effect,slot,asset<>'' AS asset,status,note,rev,updated";
function view(c,me){
 const mine=c.owner===me?.owner;
 return {id:c.id,title:c.title,message:c.message,effect:c.effect,slot:c.slot,status:c.status,rev:c.rev,mine,note:mine||me?.admin?c.note:'',image:c.asset?'/api/image/'+c.id+'?v='+c.rev:''};
}
function fields(b){
 must(b&&typeof b.title==='string'&&b.title.trim().length<=40&&typeof b.message==='string'&&b.message.trim().length<=140&&['none','glow','rainbow'].includes(b.effect)&&Number.isInteger(b.slot)&&b.slot>=0&&b.slot<120&&['private','pending'].includes(b.status),400,'吊飾設定有誤。');
 return [b.title.trim(),b.message.trim(),b.effect,b.slot];
}
function jpeg(s){
 must(typeof s==='string'&&s.startsWith('data:image/jpeg;base64,'),400,'請選擇可讀取的圖片。');
 let bytes;try{bytes=decode64(s.slice(23))}catch{throw new Problem(400,'圖片格式有誤。')}
 must(bytes.length>4&&bytes.length<=1300000&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217,400,'照片格式或大小不符。');
 return bytes;
}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,db=env.DB;
 if(url.hostname==='christmas.dreamsworld.top'){
  url.protocol='https:';url.host='christmas.app.dreamsworld.top';url.port='';
  return Response.redirect(url.href,308);
 }
 if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
 try{
  must(db,503,'共用樹尚未連接雲端儲存。');
  if(!configured.has(db)){configured.set(db,db.batch(schema.map(s=>db.prepare(s))).catch(e=>{configured.delete(db);throw e}))}
  await configured.get(db);
  if(!['GET','HEAD'].includes(req.method))must(req.headers.get('origin')===url.origin,403,'請從本站操作。');
  const me=await session(req,db);
  if(req.method==='GET'&&path==='/api/me')return json({member:!!me,admin:!!me?.admin,clientId:env.GOOGLE_CLIENT_ID||''});
  if(req.method==='POST'&&path==='/api/login'){
   must(env.GOOGLE_CLIENT_ID,503,'尚未設定 Google 登入。');
   const data=await identity((await body(req,10000)).credential,env.GOOGLE_CLIENT_ID);
   const admin=(await hash(data.email.toLowerCase().trim()))===(env.ADMIN_EMAIL_SHA256||adminHash);
   const token=crypto.randomUUID(),ttl=7*86400;
   await db.batch([db.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()),db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').bind(await hash(token),data.sub,Number(admin),Date.now()+ttl*1000)]);
   return json({member:true,admin},200,{'Set-Cookie':cookie(token,ttl,url)});
  }
  if(req.method==='POST'&&path==='/api/logout'){
   const token=sessionToken(req);if(token)await db.prepare('DELETE FROM sessions WHERE token=?').bind(await hash(token)).run();
   return json({ok:true},200,{'Set-Cookie':cookie('',0,url)});
  }
  if(req.method==='GET'&&path==='/api/cards'){
   const scope=url.searchParams.get('scope')||'public';
   let q=db.prepare("SELECT "+summary+" FROM cards WHERE status='approved' ORDER BY updated DESC");
   if(scope==='mine'){must(me,401,'請先登入。');q=db.prepare('SELECT '+summary+' FROM cards WHERE owner=? ORDER BY updated DESC').bind(me.owner)}
   else if(scope==='review'){must(me?.admin,403,'需要管理員權限。');q=db.prepare("SELECT "+summary+" FROM cards WHERE status IN ('pending','approved') ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, updated")}
   else must(scope==='public',400,'查詢有誤。');
   return json({cards:(await q.all()).results.map(c=>view(c,me))});
  }
  const match=/^\/api\/(cards|image|review)\/([a-f0-9-]+)$/.exec(path);
  must(match&&uuid.test(match[2]),404,'找不到吊飾。');
  const [,action,id]=match;
  if(req.method==='GET'&&action==='image'){
   const photo=await db.prepare("SELECT asset FROM cards WHERE id=? AND asset<>'' AND (status='approved' OR owner=? OR (?=1 AND status='pending'))").bind(id,me?.owner||'',Number(!!me?.admin)).first();
   must(photo,404,'找不到圖片。');
   return new Response(decode64(photo.asset),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  must(me,401,'請先登入。');
  const c=await db.prepare('SELECT '+summary+' FROM cards WHERE id=?').bind(id).first();
  if(action==='review'&&req.method==='POST'){
   must(me.admin,403,'需要管理員權限。');must(c,404,'找不到吊飾。');
   const b=await body(req,2000);const allowed={pending:['approved','rejected'],approved:['removed']};
   must(allowed[c.status]?.includes(b.status)&&b.rev===c.rev,409,'作品已更新，請重新檢查。');
   const note=String(b.note||'').slice(0,160);
   const result=await db.prepare('UPDATE cards SET status=?, note=?, rev=rev+1, updated=? WHERE id=? AND rev=?').bind(b.status,note,Date.now(),id,c.rev).run();
   must(result.meta.changes,409,'作品已更新。');return json({ok:true});
  }
  must(action==='cards'&&(!c||c.owner===me.owner),404,'找不到吊飾。');
  if(req.method==='DELETE'){
   must(c,404,'找不到吊飾。');const b=await body(req,300);
   const result=await db.prepare('DELETE FROM cards WHERE id=? AND owner=? AND rev=?').bind(id,me.owner,b.rev??-1).run();must(result.meta.changes,409,'作品已更新。');
   return json({ok:true});
  }
  must(req.method==='PUT',405,'不支援此操作。');
  const b=await body(req,1800000),[title,msg,effect,slot]=fields(b);
  must(b.rev===(c?.rev??0),409,'作品已更新，請重新開啟。');
  if(!c){const total=await db.prepare('SELECT COUNT(*) AS n FROM cards WHERE owner=?').bind(me.owner).first();must(total.n<120,429,'帳號的吊飾已達 120 枚。')}
  // A bounded JPEG in base64 fits a D1 row. Preserve it on metadata-only edits.
  if(b.image)jpeg(b.image);
  const asset=b.image?b.image.slice(23):b.image===null||!c?'':null;
  must((asset??c?.asset)||msg||title,400,'請加入照片或祝福。');
  const sql=c?db.prepare("UPDATE cards SET title=?,message=?,effect=?,slot=?,asset=COALESCE(?,asset),status=?,note='',rev=rev+1,updated=? WHERE id=? AND owner=? AND rev=?").bind(title,msg,effect,slot,asset,b.status,Date.now(),id,me.owner,b.rev)
   :db.prepare("INSERT INTO cards(id,owner,title,message,effect,slot,asset,status,rev,updated) VALUES(?,?,?,?,?,?,?,?,1,?)").bind(id,me.owner,title,msg,effect,slot,asset,b.status,Date.now());
  const res=await sql.run();must(res.meta.changes,409,'作品已更新。');
  return json({id,rev:b.rev+1});
 }catch(e){
  if(e instanceof Problem)return json({error:e.message},e.status);
  if(/UNIQUE constraint/i.test(String(e)))return json({error:'掛點已被占用，或吊飾已更新。請重新選位。'},409);
  return json({error:'雲端暫時無法完成操作，請稍後再試。'},503);
 }
}};

