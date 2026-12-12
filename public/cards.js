(()=>{
'use strict';
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const dialogs=all('dialog'), editor=$('editor'),detail=$('detail'),collection=$('collection'),movieBox=$('movieBox');
const statuses={draft:'本機草稿',private:'私人',pending:'待審核',approved:'已公開',removed:'已下架',rejected:'已退回'};
const photos=new Map(), overlay=$('ornaments'),ink=overlay.getContext('2d');
// IDs 0–119 retain their original coordinates. Insert seven staggered rings between them.
const slots=Array.from({length:225},(_,i)=>{
 const row=i<120?Math.floor(i/15):Math.floor((i-120)/15)+.5;
 const u=.058+row*.119,a=tau*((i%15)/15+row*.061),r=envelope(u)*1.06+4;
 return {x:Math.cos(a)*r,y:treeY(u),z:Math.sin(a)*r,a,level:row*2+1};
});
let account={member:false,admin:false,clientId:''},online=false,shared=[],mine=[],local=[],reviews=[];
let edit=null,seen=null,picking=false,fileBusy=false,saving=false,loading=0,dbPromise;
let front=[],dots=[],timer,playURL='',movieFile,aborter=null;
const fx=NoelMotion;
let detailRow=null,editorHome=null,flight=null,pickTime=0,pickOrigin=null,previousList='',closingPick=null;
const main=document.querySelector('main');
function tell(s,source=$('openLibrary')){
 const toast=$('toast'),host=fx.top()?.open?fx.top():main;
 if(toast.parentNode!==host)host.append(toast);
 toast.hidden=false;toast.textContent=s;clearTimeout(timer);
 fx.expand(toast,source,265);
 timer=setTimeout(()=>fx.run(toast,[{opacity:1},{opacity:0,translate:'-50% -10px'}],175).then(ok=>{if(ok)toast.hidden=true}),3600);
}
function branch(card){return {...project(slots[card.slot]),w:20}}
function show(d,source,home){fx.open(d,source,home)}
function returnBook(){
 const from=fx.top()===detail?(detailRow||$('openLibrary')):fx.origin(fx.top())||$('openLibrary');
 show(collection,from,$('openLibrary'));return listCards();
}
function closePanel(d){
 if(!d?.open||d.hasAttribute('data-exit')||saving||$('decision').open)return;
 if(d===movieBox){
  aborter?.abort();$('moviePlayer').pause();
  if(seen){show(detail,fx.origin(d),detailRow||branch(seen));return}
 }
 if(d===$('loginBox')||(d===detail&&detailRow))return returnBook();
 if(d===editor&&editorHome&&seen){show(detail,editorHome,detailRow||branch(seen));return}
 fx.shrink(d,d===detail&&seen?branch(seen):undefined);
}
for(const close of all('[data-close]'))close.onclick=()=>closePanel(close.closest('dialog'));
for(const d of dialogs)if(d!==$('decision'))d.oncancel=e=>{e.preventDefault();closePanel(d)};
function decision(trigger,action,c){
 const d=$('decision'),deleting=action==='刪除',from=fx.center(trigger);
 d.toggleAttribute('data-danger',deleting);$('decisionTitle').textContent=action+'這枚吊飾？';
 $('decisionText').textContent=c.title||c.message||'照片吊飾';$('reasonField').hidden=deleting;
 $('reason').value='';$('agree').textContent=action;
 d.showModal();fx.expand(d,from);$('decline').focus({preventScroll:true});
 return new Promise(resolve=>{
  let done=false;
  const end=async accept=>{
   if(done)return;done=true;
   const result=accept?$('reason').value:null;
   await fx.shrink(d,from,185);resolve(result);
  };
  d.oncancel=e=>{e.preventDefault();end(false)};
  $('decline').onclick=()=>end(false);$('agree').onclick=()=>end(true);
 });
}
function button(parent,label,action){const b=document.createElement('button');b.className='action';b.textContent=label;
 b.onclick=async()=>{b.disabled=true;try{await action(b)}catch(e){if(detail.open)$('detailError').textContent=e.message;else tell(e.message)}finally{b.disabled=false}};parent.append(b);return b}
function guestDB(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open('starlit-noel-ornaments',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('cards',{keyPath:'id'});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('此瀏覽器無法保存本機草稿。'));});
 return dbPromise;
}
async function localOp(type,arg){
 const db=await guestDB();return new Promise((resolve,reject)=>{
  const tx=db.transaction('cards',type==='getAll'?'readonly':'readwrite'),store=tx.objectStore('cards');
  const req=type==='getAll'?store.getAll():store[type](arg);tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(Error('草稿未儲存，請檢查此瀏覽器的儲存空間。'));
 });
}
async function api(path,method='GET',data){
 const res=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});
 let b;try{b=await res.json()}catch{throw Error('目前是本機模式，共用樹需透過服務網址開啟。')}
 if(!res.ok)throw Error(b.error||'連線失敗。');return b;
}
async function refresh(){
 const token=++loading;
 const drafts=await localOp('getAll').catch(()=>local);
 let state,publicRows=[],myRows=[];
 if(location.protocol==='https:'||location.protocol==='http:'){
  try{state=await api('me');[publicRows,myRows]=await Promise.all([api('cards').then(r=>r.cards),state.member?api('cards?scope=mine').then(r=>r.cards):[]])}
  catch{state=null}
 }
 if(token!==loading)return;
 local=drafts;account=state||{member:false,admin:false,clientId:''};online=!!state;shared=publicRows;mine=myRows;
 const valid=new Set([...mine,...local,...shared,...(account.admin?reviews:[])].map(c=>c.image).filter(Boolean));
 for(const key of photos.keys())if(!valid.has(key)&&key!==edit?.image)photos.delete(key);
 if(!account.admin)reviews=[];
 if(seen&&fx.top()===detail&&detail.open&&!detail.hasAttribute("data-exit")){
  const current=allCards().find(c=>c.id===seen.id);
  if(!current&&!reviews.some(c=>c.id===seen.id)){fx.shrink(detail,$("openLibrary"));seen=null}
  else if(current&&(current.rev!==seen.rev||current.mine!==seen.mine))inspect(current,detailRow||branch(current),!!detailRow);
 }
 if(fx.top()===collection&&collection.open)await listCards();
}
const allCards=()=>[...new Map([...shared,...mine,...local].filter(c=>slots[c.slot]).map(c=>[c.id,c])).values()];
function loadPic(src){
 if(!src)return null;if(photos.has(src))return photos.get(src);
 const img=new Image();img.decoding='async';img.src=src;photos.set(src,img);return img;
}
function ready(img){return img?.complete&&img.naturalWidth>0}
function ease(x){x=clamp(x,0,1);return x*x*(3-2*x)}
// At the full-tree view only the light is visible. Keep the core soft on small screens.
function ornamentLight(g,x,y,w,alpha,slot,t){
 if(alpha<=0)return;
 const pulse=reduced.matches?1:.92+.08*Math.sin(t*2.3+slot*2.4);
 const r=clamp(w*.84,10,32)*pulse;
 g.save();g.globalCompositeOperation='lighter';g.globalAlpha=alpha*pulse;
 const glow=g.createRadialGradient(x,y,0,x,y,r);
 glow.addColorStop(0,'#fff9dfec');
 glow.addColorStop(.105,'#fff1c4ce');
 glow.addColorStop(.24,'#ffda8c75');
 glow.addColorStop(.46,'#ffc46d33');
 glow.addColorStop(.74,'#ffb4540e');
 glow.addColorStop(1,'#ffae4600');
 g.fillStyle=glow;g.fillRect(x-r,y-r,2*r,2*r);g.restore();
}
const firstReady=new WeakMap();
function photoBlend(card,amount){
 if(!card.image||amount<=0)return amount;
 const img=loadPic(card.image);
 if(!ready(img))return img.complete?amount:0;
 if(!firstReady.has(img))firstReady.set(img,time);
 return amount*ease((time-firstReady.get(img))/.22);
}
function project(s){
 const c=Math.cos(yaw),h=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),d=s.x*h+s.z*c;
 const depth=d*cp+s.y*sp,scale=1/(1-depth*.001),k=sceneScale*zoom*scale;
 const x=s.x*c-s.z*h,y=d*sp-s.y*cp;
 // Project the branch tangent and the tree's downward axis through the same camera.
 const side=Math.cos(s.a+yaw),u=x*scale*.001,v=y*scale*.001;
 const xx=Math.sin(s.a+yaw)-u*side*cp,xy=-side*(sp+v*cp);
 const yx=-u*sp,yy=cp-v*sp,face=xx*yy-xy*yx;
 return {x:centerX+x*k,y:centerY+y*k,k,depth,xx,xy,yx,yy,face,front:face>.02};
}
function rounded(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r)}
function art(g,c,x,y,w,h,t){
 g.save();const r=Math.min(w,h)*.07,frame=Math.max(1,w*.019);
 rounded(g,x,y,w,h,r);g.fillStyle='#27314a';g.fill();g.clip();
 const img=loadPic(c.image);
 if(ready(img)){
  const f=Math.min(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*f,ih=img.naturalHeight*f;
  g.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
 }else{
  const grad=g.createLinearGradient(x,y,x+w,y+h);grad.addColorStop(0,'#283e4a');grad.addColorStop(1,'#403758');g.fillStyle=grad;g.fillRect(x,y,w,h);
  g.fillStyle='#f6dc9d';g.font=(h*.38)+'px Georgia';g.textAlign='center';g.textBaseline='middle';g.fillText('✦',x+w/2,y+h/2);
 }
 if(c.effect==='rainbow'){
  const pos=x+w*(.5+.78*Math.sin(t*.78+c.slot)),grad=g.createLinearGradient(pos-w*.30,y,pos+w*.30,y+h*.15);
  ['#ffffff00','#f6a3ce31','#f5eab64a','#a8e9f046','#bfb3ff24','#ffffff00'].forEach((color,i)=>grad.addColorStop(i/5,color));
  g.fillStyle=grad;g.fillRect(x,y,w,h);
 }
 g.restore();g.save();rounded(g,x,y,w,h,r);g.strokeStyle=c.effect==='glow'?'rgba(255,223,156,'+(.7+.25*Math.sin(t*1.6))+')':'#d5bb85';
 if(c.effect==='glow'){g.shadowBlur=Math.min(12,w*.10);g.shadowColor='#ffd591'}g.lineWidth=frame;g.stroke();g.restore();
}
function orient(g,p,x,y,flatten=0){
 const m=1-flatten;
 g.transform(flatten+p.xx*m,p.xy*m,p.yx*m,flatten+p.yy*m,x,y);
}
function hitsCard(p,x,y){
 const dx=x-p.x,dy=y-p.y;
 const u=(p.yy*dx-p.yx*dy)/p.face,v=(p.xx*dy-p.xy*dx)/p.face;
 return Math.abs(u)<=p.w/2+5&&Math.abs(v)<=p.h/2+5;
}
// Track the real branch as the tree turns. The card settles into its own light.
function hang(card,source){
 const sample=$('sample'),r=sample.getBoundingClientRect(),v=fx.center(sample);
 const start=r.top<0||r.bottom>innerHeight?fx.center($('saveCard')):v;
 const p=branch(card);
 main.dataset.flight='';window.hangingCard=true;
 const needTurn=!p.front||p.face<.28||p.x<25||p.x>W-25||p.y<55||p.y>H-120;
 if(needTurn)cameraTo(Math.PI/2-slots[card.slot].a,.075,1,520);
 else if(zoom<.96)cameraTo(yaw,pitch,1,450);
 const img=loadPic(source.image),ratio=ready(img)?clamp(img.naturalWidth/img.naturalHeight,.52,1.65):.85;
 const duration=reduced.matches?0:880;
 return new Promise(resolve=>{
  const complete=()=>{
   if(flight?.complete!==complete)return;
   clearTimeout(flight.fallback);
   flight=null;window.hangingCard=false;delete main.dataset.flight;
   const end=branch(card);
   inspect(card,end);resolve();
  };
  flight={card:source,start,ratio,size:Math.min(r.height*.82,132),at:performance.now(),elapsed:0,duration,complete};
  if(duration){
   fx.shrink(editor,start,165);
   // Finish safely even if the tab is hidden and animation frames are suspended.
   flight.fallback=setTimeout(complete,2300);
  }else{fx.finish(editor);complete()}
 });
}
function paintFlight(){
 const f=flight;if(!f||!f.duration)return;
 const now=performance.now();f.elapsed+=Math.min(105,now-f.at);f.at=now;
 const p=branch(f.card),t=clamp(f.elapsed/f.duration,0,1),a=f.start;
 const path=q=>{const u=ease(q);return [a.x+(p.x-a.x)*u+Math.sin(u*Math.PI)*Math.min(62,W*.12),a.y+(p.y-a.y)*u-Math.sin(u*Math.PI)*Math.min(86,H*.13)]};
 const u=clamp((t-.1)/.67,0,1),[x,y]=path(u);
 ink.save();ink.globalCompositeOperation='lighter';
 for(let i=0;i<19;i++){
  const [tx,ty]=path(Math.max(0,u-i*.017));
  ink.globalAlpha=.72*(1-i/19)*Math.sin(Math.PI*u);
  ink.fillStyle='#ffdb8a';ink.beginPath();ink.arc(tx+Math.sin(i*19)*i*.42,ty+Math.cos(i*7)*i*.42,1.9-i*.07,0,tau);ink.fill();
 }
 const burst=ease((t-.64)/.36);
 for(let i=0;i<14;i++){
  const angle=i*tau/14,r=burst*(i%2?28:43);
  ink.globalAlpha=Math.sin(burst*Math.PI)*.95;ink.fillStyle='#ffe7ac';ink.beginPath();
  ink.arc(p.x+Math.cos(angle)*r,p.y+Math.sin(angle)*r,1.55,0,tau);ink.fill();
 }
 ink.restore();
 const h=f.size+(p.k*14*1.18-f.size)*ease(u),w=h*f.ratio;
 ink.save();ink.globalAlpha=ease(t/.2)*(1-ease((t-.62)/.25));orient(ink,p,x,y,1-ease(u));
 ink.rotate(-.12*Math.sin(Math.PI*u));art(ink,f.card,-w/2,-h/2,w,h,time);ink.restore();
 ornamentLight(ink,x,y,30,ease((t-.45)/.26),f.card.slot,time);
 if(t>=1)f.complete();
}
function paintScene(){
 const factor=Math.min(2,devicePixelRatio||1);if(overlay.width!==Math.round(W*factor)||overlay.height!==Math.round(H*factor)){overlay.width=Math.round(W*factor);overlay.height=Math.round(H*factor)}
 ink.setTransform(factor,0,0,factor,0,0);ink.clearRect(0,0,W,H);front=[];dots=[];
 const cards=allCards(),visibility=ease((zoom-.73)/.27),photo=ease((zoom-1.23)/.45);
 const hint=cards.length>0&&photo<.5&&!picking;
 if($('viewHint').hidden!==hint){$('viewHint').hidden=hint;$('zoomHint').hidden=!hint}
 if(picking||closingPick){
  const elapsed=performance.now()-pickTime;
  const occupied=new Set(cards.filter(c=>c.id!==edit?.id).map(c=>c.slot));
  slots.forEach((s,i)=>{const p=project(s);if(!p.front||occupied.has(i))return;
   const amount=reduced.matches?1:ease((elapsed-Math.hypot(p.x-pickOrigin.x,p.y-pickOrigin.y)*.19)/265);
   const u=closingPick?1-ease((performance.now()-closingPick.at)/210):amount;
   if(!u)return;
   ink.save();ink.globalAlpha=u;
   const r=(i===edit.slot?8:clamp(p.k*3.3,2.6,5))*u;ink.beginPath();ink.arc(p.x,p.y,r,0,tau);ink.fillStyle=i===edit.slot?'#ffdf8e':'#2c2930';ink.fill();ink.strokeStyle='#f9d38b';ink.lineWidth=1.5;ink.stroke();ink.restore();if(picking)dots.push({...p,i})});
  if(closingPick&&performance.now()-closingPick.at>=210)closingPick=null;
 }
 if(visibility>0)for(const {c:card,p} of cards.map(c=>({c,p:project(slots[c.slot])})).filter(item=>item.p.front).sort((a,b)=>a.p.depth-b.p.depth)){
  if(flight?.card.id===card.id)continue;
  const w=p.k*14,h=w*1.18,alpha=visibility*ease((p.face-.02)/.20);
  if(p.x<-w||p.x>W+w||p.y<-h||p.y>H+h)continue;
  const blend=photoBlend(card,photo);
  ornamentLight(ink,p.x,p.y,w,alpha*(1-blend),card.slot,time);
  if(!blend)continue;
  ink.save();ink.globalAlpha=alpha*blend;orient(ink,p,p.x,p.y);
  ink.strokeStyle='#d4b57acc';ink.lineWidth=1;ink.beginPath();ink.moveTo(0,-h*.67);ink.lineTo(0,-h*.48);ink.stroke();
  art(ink,card,-w/2,-h/2,w,h,time+yaw);ink.restore();
  if(alpha*blend>.25)front.push({...p,c:card,w,h});
 }
 paintChoice(cards);paintFlight();
 if(editor.open&&edit)preview($('sample'),edit);
 if(detail.open&&seen)preview($('inspectArt'),seen);
}
window.paintOrnaments=()=>{if(!window.renderingMovie)paintScene()};
function preview(canvas,c){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;g.clearRect(0,0,w,h);
 const img=loadPic(c.image),ratio=ready(img)?clamp(img.naturalWidth/img.naturalHeight,.52,1.65):.85;
 const hh=h*.82,ww=hh*ratio;art(g,c,(w-ww)/2,(h-hh)/2,ww,hh,time+yaw);
}
let tap,hover=null,choice=null,lastChoice=-1;
scene.addEventListener('pointerdown',e=>{hover=null;if(e.button!==0||choice)return;if(tap)tap.moved=true;else tap={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}});
scene.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!e.buttons)hover={x:e.clientX,y:e.clientY}});
scene.addEventListener('pointerleave',()=>{hover=null;scene.style.cursor=''});
scene.addEventListener('pointermove',e=>{if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>7)tap.moved=true});
scene.addEventListener('pointercancel',()=>tap=null);
scene.addEventListener('pointerup',e=>{
 const a=tap;tap=null;if(!a||a.moved||a.id!==e.pointerId)return;
 const box=scene.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
 if(picking){const found=dots.map(p=>({...p,dist:Math.hypot(x-p.x,y-p.y)})).sort((u,v)=>u.dist-v.dist)[0];
  if(found?.dist<=24){edit.slot=found.i;finishPick()}return}
 const hit=[...front].reverse().find(p=>hitsCard(p,x,y));if(hit){haltCamera();inspect(hit.c,hit);return}
 const target=nearbySlot(x,y,allCards());
 if(target)choose(target.i,{x,y,w:16},false);
});
function freeSlot(){
 const used=new Set(allCards().map(c=>c.slot)),free=[];
 slots.forEach((s,i)=>{if(!used.has(i)&&i!==lastChoice)free.push(i)});
 if(!free.length)return lastChoice>=0&&!used.has(lastChoice)?lastChoice:-1;
 return free[Math.floor(Math.random()*free.length)];
}
function nearbySlot(x,y,cards){
 const used=new Set(cards.map(c=>c.slot));
 let best=null,min=Infinity;
 for(let i=0;i<slots.length;i++){
  const p=project(slots[i]);if(!p.front)continue;
  const d=Math.hypot(x-p.x,y-p.y);
  if(used.has(i)){if(d<clamp(p.k*7,10,38))return null;continue}
  if(d<min&&d<clamp(p.k*30,14,92)){best={...p,i};min=d}
 }
 return best;
}
function choose(i,source,random){
 if(choice||flight||fx.top()||picking)return;
 if(i<0){tell('這棵樹的掛點已滿。');return}
 lastChoice=i;hover=null;scene.style.cursor='';haltCamera();
 const ms=reduced.matches?0:random?820:310;
 choice={i,source,at:performance.now(),ms};window.hangingCard=true;main.dataset.flight='';
 $('cardActions').inert=true;
 if(random)cameraTo(Math.PI/2-slots[i].a,.075,1.04,570);
 choice.timer=setTimeout(()=>{
  const p=project(slots[i]);stopChoice();
  if(allCards().some(c=>c.slot===i)){tell('這個位置剛被選走了，請再選一次。');return}
  form(null,{...p,w:22},i);
 },ms);
}
function stopChoice(){
 clearTimeout(choice.timer);choice=null;window.hangingCard=false;delete main.dataset.flight;$('cardActions').inert=false;
}
function paintChoice(cards){
 if(!choice&&(!hover||picking||flight||fx.top()))return;
 if(!choice&&front.some(p=>hitsCard(p,hover.x,hover.y))){scene.style.cursor='pointer';return}
 const p=choice?project(slots[choice.i]):nearbySlot(hover.x,hover.y,cards);
 if(!choice)scene.style.cursor=p?'pointer':'';
 if(!p)return;
 const t=choice?ease((performance.now()-choice.at)/Math.max(1,choice.ms*.76)):1;
 const a=choice?.source||p;
 const path=f=>[a.x+(p.x-a.x)*f,a.y+(p.y-a.y)*f-Math.sin(f*Math.PI)*Math.min(82,Math.abs(a.y-p.y)*.3)];
 const [x,y]=path(t);
 ink.save();
 if(choice){
  for(let j=1;j<14;j++){
   const [tx,ty]=path(Math.max(0,t-j*.016));ink.globalAlpha=(1-j/14)*Math.sin(t*Math.PI);
   ink.fillStyle='#ffe3a2';ink.beginPath();ink.arc(tx,ty,2.5-j*.15,0,tau);ink.fill();
  }
  ink.globalAlpha=1;ornamentLight(ink,x,y,32,1,choice.i,time);
 }
 ink.translate(x,y);const r=choice?5+t*9:10;
 ink.beginPath();ink.arc(0,0,r,0,tau);ink.fillStyle='#102239cd';ink.fill();ink.strokeStyle='#ffe4a2';ink.lineWidth=1.6;ink.stroke();
 ink.beginPath();ink.moveTo(-r*.48,0);ink.lineTo(r*.48,0);ink.moveTo(0,-r*.48);ink.lineTo(0,r*.48);ink.stroke();ink.restore();
}
function branchLabel(){return '第 '+slots[edit.slot].level+' 層 · '+(edit.slot%15+1)+' 號'}
function form(c=null,from=$('createCard'),slot=c?.slot){
 edit=c?{...c}:{id:crypto.randomUUID(),slot,title:'',message:'',effect:'glow',image:'',status:'draft',rev:0,mine:true};
 $('upload').value='';$('cardTitle').value=edit.title;$('greeting').value=edit.message;$('effect').value=edit.effect;
 $('branchLabel').textContent=branchLabel();$('privacy').hidden=!account.member;
 $('draftHint').textContent=account.member?'私人吊飾只有你可見；申請公開後由管理員審核。':'訪客草稿只在這個瀏覽器保存。清除網站資料後會消失。';
 const priv=edit.status==='pending'||edit.status==='approved'?'pending':'private';
 document.querySelector('input[name=scope][value="'+priv+'"]').checked=true;
 $('editorError').textContent='';editorHome=c?fx.center(from):null;show(editor,from,editorHome||$('createCard'));preview($('sample'),edit);
}
$('createCard').onclick=()=>choose(freeSlot(),fx.center($('createCard')),true);
$('pickBranch').onclick=()=>{
 pickOrigin=fx.center($('pickBranch'));picking=true;closingPick=null;pickTime=performance.now();
 fx.shrink(editor,pickOrigin,190);
 $('cardActions').inert=true;
 fx.run($('cardActions'),[{opacity:1,scale:1},{opacity:0,scale:.82}],175).then(ok=>{if(ok&&picking)$('cardActions').hidden=true});
 $('placement').hidden=false;
 fx.expand($('placement'),pickOrigin);auto=false;updateAuto();
};
function finishPick(){
 if(!picking)return;
 const target=branch(edit),from=target.front&&target.x>0&&target.x<W&&target.y>0&&target.y<H?target:fx.center($('placeDone'));
 picking=false;closingPick=reduced.matches?null:{at:performance.now()};
 $('cardActions').hidden=false;$('cardActions').inert=false;
 fx.run($('cardActions'),[{opacity:0,scale:.82},{opacity:1,scale:1}],200);
 fx.run($('placement'),[{opacity:1,scale:1},{opacity:0,scale:.82}],150).then(ok=>{if(ok&&!picking)$('placement').hidden=true});
 $('branchLabel').textContent=branchLabel();
 show(editor,from,editorHome||$('createCard'));
 fx.expand($('branchLabel'),$('pickBranch'),290,260);
}
$('placeDone').onclick=finishPick;
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||e.isComposing)return;
 if(choice){e.preventDefault();stopChoice();haltCamera();return}
 if(!picking&&!fx.top()&&!$('decision').open)return;
 e.preventDefault();
 if(e.repeat)return;
 if($('decision').open)$('decline').click();
 else if(picking)finishPick();
 else closePanel(fx.top());
});
$('effect').onchange=()=>{edit.effect=$('effect').value;fx.pop($('sample'))};
$('privacy').onchange=e=>fx.pop(e.target.parentElement);
async function decodeImage(src){
 const img=new Image();img.src=src;await img.decode();if(img.naturalWidth*img.naturalHeight>48000000)throw Error('照片解析度過大。');return img;
}
async function imported(file){
 if(file.size>24*1024*1024)throw Error('請選擇 24 MB 以下的照片或卡片。');
 let bg,fg,card=null,temp='';
 try{
  if(/\.(3dcard|holocard\.json)$/i.test(file.name)){
   const doc=JSON.parse(await file.text());if(!['holo-card','3d-cards'].includes(doc.format)||doc.version>2||!doc.card?.image)throw Error('不支援這個卡片格式或版本。');
   card=doc.card;const allowed=s=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,/i.test(s);
   if(!allowed(card.image)||(card.fg&&!allowed(card.fg)))throw Error('卡片內的圖片必須是內嵌的 JPG、PNG 或 WebP。');
   bg=await decodeImage(card.image);if(card.fg)fg=await decodeImage(card.fg);
  }else{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('請選擇 JPG、PNG、WebP 或 .3dcard。');
   temp=URL.createObjectURL(file);bg=await decodeImage(temp);
  }
  const scale=Math.min(1,960/Math.max(bg.naturalWidth,bg.naturalHeight)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(bg.naturalWidth*scale));c.height=Math.max(1,Math.round(bg.naturalHeight*scale));
  const g=c.getContext('2d');g.fillStyle='#202b3c';g.fillRect(0,0,c.width,c.height);g.drawImage(bg,0,0,c.width,c.height);if(fg)g.drawImage(fg,0,0,c.width,c.height);
  return {image:c.toDataURL('image/jpeg',.84),card};
 }finally{if(temp)URL.revokeObjectURL(temp)}
}
$('upload').onchange=async()=>{
 const f=$('upload').files[0],target=edit;if(!f)return;fileBusy=true;$('editorError').textContent='正在準備卡面…';$('saveCard').disabled=true;
 try{const {image,card}=await imported(f);if(edit!==target)return;await loadPic(image).decode();if(edit!==target)return;edit.image=image;
  if(editor.open){preview($('sample'),edit);fx.expand($('sample'),$('upload'),370)}
  if(card){$('cardTitle').value=String(card.title||'').slice(0,40);$('greeting').value=String(card.subtitle||'').slice(0,140);
   edit.effect=/rainbow|prism/i.test(card.foil||'')?'rainbow':'glow';$('effect').value=edit.effect}
  $('editorError').textContent=card?'卡面已匯入，前景已合成為靜態照片。':'';
 }catch(e){$('editorError').textContent=e.message}finally{fileBusy=false;$('saveCard').disabled=false}
};
$('saveCard').onclick=async()=>{
 if(saving||fileBusy||!edit)return;saving=true;editor.inert=true;$('saveCard').disabled=true;
 try{
  const c={...edit,title:$('cardTitle').value.trim(),message:$('greeting').value.trim(),effect:$('effect').value};
  if(!c.title&&!c.message&&!c.image)throw Error('請加一張照片或寫一句祝福。');
  if(account.member){
   const body={title:c.title,message:c.message,slot:c.slot,effect:c.effect,rev:c.rev,status:document.querySelector('input[name=scope]:checked').value};
   if(c.image?.startsWith('data:'))body.image=c.image;
   await api('cards/'+c.id,'PUT',body);
   if(local.some(d=>d.id===c.id))await localOp('delete',c.id);
  }else{if(c.status!=='draft')throw Error('登入已失效，請再次登入。');c.status='draft';c.edited=Date.now();await localOp('put',c)}
  previousList='';await refresh();const saved=allCards().find(d=>d.id===c.id);
  if(saved)await hang(saved,c);else{fx.shrink(editor);tell('已儲存，請重新整理吊飾簿。')}
 }catch(e){$('editorError').textContent=e.message}finally{saving=false;editor.inert=false;$('saveCard').disabled=false}
};
async function listCards(){
 const select=$('scopeList');let opt=select.querySelector('[value=review]');
 if(account.admin&&!opt){opt=document.createElement('option');opt.value='review';opt.textContent='審核後台';select.append(opt)}
 if(!account.admin&&opt)opt.remove();
 const scope=select.value||'mine',list=$('list');
 $('account').textContent=account.member?'我的帳號':'登入';
 let data=scope==='public'?shared:[...mine,...local];
 if(scope==='review'){try{reviews=(await api('cards?scope=review')).cards;data=reviews}catch(e){$('listHint').textContent=e.message;return}}
 if(select.value!==scope||fx.top()!==collection)return;
 const key=[scope,account.member,account.admin,online,...data.map(c=>[c.id,c.rev,c.status,c.title,c.message,c.effect,c.slot,c.mine,c.edited])];
 // Draft edits also replace the image, without changing the server revision.
 const fingerprint=JSON.stringify(key);
 if(previousList===fingerprint&&list.children.length)return;
 const oldHeight=collection.offsetHeight;
 previousList=fingerprint;list.replaceChildren();
 $('listHint').textContent=scope==='review'?'審核照片與祝福後再公開。':scope==='public'?online?'所有訪客都能查看通過審核的吊飾。':'離線模式。公共樹需透過已部署的網址開啟。':account.member?'你的帳號作品與此裝置的草稿。':'此裝置的訪客草稿，清除網站資料後會消失。';
 if(!data.length){const p=document.createElement('p');p.textContent=scope==='mine'?'還沒有吊飾。選「掛上祝福」製作第一枚。':'目前沒有作品。';list.append(p)}
 for(const c of data){const b=document.createElement('button'),label=document.createElement('strong'),tag=document.createElement('small');
  b.className='row';label.textContent=c.title||c.message.slice(0,15)||'照片吊飾';tag.textContent=statuses[c.status];b.append(label,tag);b.onclick=()=>inspect(c,fx.center(b),true);list.append(b)}
 [...list.children].slice(0,12).forEach((row,i)=>fx.run(row,[{opacity:0,translate:'0 -10px'},{opacity:1,translate:'0 0'}],235,35*i));
 fx.grow(collection,oldHeight);
}
$('openLibrary').onclick=()=>{show(collection,$('openLibrary'),$('openLibrary'));listCards();refresh().catch(e=>tell(e.message))};
$('scopeList').onchange=listCards;
function inspect(c,source=branch(c),fromBook=false){
 detailRow=fromBook?source:null;
 seen=c;$('detailTitle').textContent=c.title||'聖誕祝福';$('detailMessage').textContent=c.message;
 $('detailState').textContent=statuses[c.status]+(c.note?' · '+c.note:'');$('detailError').textContent='';
 const buttons=$('detailButtons');buttons.replaceChildren();
 if(c.mine){
  button(buttons,'製作 MP4',b=>startMovie(c,b));button(buttons,c.status==='draft'&&account.member?'存到帳號':'編輯',b=>form(c,b));
  if(c.status!=='draft'&&c.status!=='private')button(buttons,'轉為私人',async()=>{await api('cards/'+c.id,'PUT',{title:c.title,message:c.message,slot:c.slot,effect:c.effect,rev:c.rev,status:'private'});await afterChange()});
  button(buttons,'刪除',async b=>{if(await decision(b,'刪除',c)===null)return;if(c.status==='draft')await localOp('delete',c.id);else await api('cards/'+c.id,'DELETE',{rev:c.rev});await afterChange()});
 }
 if(account.admin&&['pending','approved'].includes(c.status)){
  const moderate=status=>async b=>{const note=status==='approved'?'':await decision(b,status==='rejected'?'退回':'下架',c);if(note===null)return;
   await api('review/'+c.id,'POST',{rev:c.rev,status,note});await afterChange()};
  if(c.status==='pending'){button(buttons,'核准公開',moderate('approved'));button(buttons,'退回',moderate('rejected'))}
  else button(buttons,'下架',moderate('removed'));
 }
 button(buttons,'返回吊飾簿',b=>{if(!detailRow)detailRow=fx.center(b);return returnBook()});show(detail,source);preview($('inspectArt'),c);
}
async function afterChange(){previousList='';seen=null;await refresh();await returnBook()}
$('account').onclick=async()=>{
 show($('loginBox'),$('account'));const area=$('googleBtn');area.replaceChildren();$('signout').hidden=!account.member;
 $('loginHint').textContent=account.member?(account.admin?'已登入管理員帳號。':'已登入，可保存私人吊飾或申請公開。'):!online?'單檔模式提供本機草稿與影片匯出。會員功能請從共用樹網址開啟。':!account.clientId?'此站尚未設定 Google 登入。':'登入後可將草稿存到帳號，並申請公開。';
 if(account.member||!online||!account.clientId)return;
 try{
  if(!window.google?.accounts)await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.onload=res;sc.onerror=()=>rej(Error('無法載入 Google 登入。'));document.head.append(sc)});
  google.accounts.id.initialize({client_id:account.clientId,callback:async({credential})=>{
   try{await api('login','POST',{credential});await afterChange();tell('已登入。')}catch(e){$('loginHint').textContent=e.message}
  }});
  google.accounts.id.renderButton(area,{theme:'filled_black',text:'signin_with'});
 }catch(e){$('loginHint').textContent=e.message}
};
$('signout').onclick=async()=>{try{await api('logout','POST',{});seen=null;edit=null;await afterChange()}catch(e){$('loginHint').textContent=e.message}};
function writeLines(g,text,x,y,maxWidth,font,lineHeight){
 g.font=font;g.textAlign='center';g.textBaseline='top';let line='';
 for(const ch of [...text]){if(ch==='\n'||(line&&g.measureText(line+ch).width>maxWidth)){g.fillText(line,x,y);y+=lineHeight;line=''}if(ch!=='\n')line+=ch}if(line)g.fillText(line,x,y);return y+lineHeight;
}
function movieFrame(g,w,h,t,c,startYaw){
 const s=slots[c.slot],end=Math.PI/2-s.a,delta=Math.atan2(Math.sin(end-startYaw),Math.cos(end-startYaw));
 const smooth=n=>{n=clamp(n,0,1);return n*n*(3-2*n)};
 yaw=startYaw+delta*smooth(t/4.5);pitch=.08;time=t;zoom=1;draw(performance.now());
 g.save();g.scale(w/576,h/1024);const bw=576,bh=1024;
 const skyWash=g.createLinearGradient(0,0,0,bh);skyWash.addColorStop(0,'#060b1d');skyWash.addColorStop(.67,'#172e42');skyWash.addColorStop(1,'#0a1224');g.fillStyle=skyWash;g.fillRect(0,0,bw,bh);
 for(const star of sky){g.fillStyle='#d8e5f0';g.globalAlpha=.55;g.fillRect(star.u*bw,star.v*bh,1.5,1.5)}g.globalAlpha=1;
 const focus=smooth((t-3)/3),k=(bw/390)/sceneScale*(1+.22*focus),p=project(s);
 const tx=bw/2-centerX*k-(p.x-centerX)*k*focus*.60,ty=bh*.50-centerY*k-(p.y-centerY)*k*focus*.55;
 g.drawImage(bloom,tx,ty,W*k,H*k);
 for(const node of haloNodes){const r=Number(node.getAttribute('r'))*k,x=tx+Number(node.getAttribute('cx'))*k,y=ty+Number(node.getAttribute('cy'))*k;
  if(r<=0)continue;const grad=g.createRadialGradient(x,y,0,x,y,r);grad.addColorStop(0,'#ffedb9');grad.addColorStop(1,'#ffe6ae00');g.globalAlpha=Number(node.getAttribute('opacity'))*.65;g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r)}g.globalAlpha=1;
 const reveal=smooth((t-4.5)/1.7);g.fillStyle='rgba(6,12,27,'+(.81*reveal)+')';g.fillRect(0,0,bw,bh);
 const img=loadPic(c.image),aspect=ready(img)?clamp(img.naturalWidth/img.naturalHeight,.62,1.55):.83;
 const largeW=Math.min(410,365*aspect),cw=25+(largeW-25)*reveal,ch=cw/aspect;
 const ax=(p.x*k+tx)*(1-reveal)+bw/2*reveal,ay=(p.y*k+ty)*(1-reveal)+bh*.365*reveal;
 if(p.front||reveal){
  const blend=smooth((t-3.35)/1.15);
  ornamentLight(g,ax,ay,cw,smooth((t-1.3)/1.2)*(1-blend),c.slot,t);
  if(blend>0){
   g.save();g.globalAlpha=blend;orient(g,p,ax,ay,reveal);
   art(g,c,-cw/2,-ch/2,cw,ch,t);g.restore();
  }
 }
 if(reveal){g.globalAlpha=reveal;g.fillStyle='#ffe4aa';
  const bottom=writeLines(g,c.title||'星夜聖誕',bw/2,590,510,'28px serif',34);
  g.fillStyle='#fbf1e0';writeLines(g,c.message.replace(/\s+/g,' '),bw/2,bottom+12,505,'20px sans-serif',26)}
 g.globalAlpha=.83;g.fillStyle='#f7ddb0';g.font='italic 21px Georgia';g.textAlign='center';g.fillText('Starlit Noël',bw/2,960);g.restore();
}
async function startMovie(c,trigger){
 if(aborter)return;let img=loadPic(c.image);if(img&&!ready(img))await img.decode();
 if(playURL){$('moviePlayer').pause();URL.revokeObjectURL(playURL);playURL=''}
 const old={yaw,pitch,zoom,auto,time};$('movieResult').hidden=true;$('movieProgress').hidden=false;$('movieProgress').value=0;$('movieText').textContent='正在準備星空與音樂…';show(movieBox,trigger);
 const resumeSong=!carol.paused;carol.pause();
 aborter=new AbortController();window.renderingMovie=true;auto=false;
 try{
  const blob=await NoelMovie.make({song:carol.currentSrc||carol.src,signal:aborter.signal,
   onProgress:p=>{$('movieProgress').value=p;$('movieText').textContent='正在製作 12 秒影片 · '+Math.floor(p*100)+'%'},
   drawFrame:(g,w,h,t)=>movieFrame(g,w,h,t,c,Math.PI/2-slots[c.slot].a-1.25)});
  if(aborter.signal.aborted)return;
  playURL=URL.createObjectURL(blob);movieFile=new File([blob],'Starlit-Noel.mp4',{type:'video/mp4'});
  $('moviePlayer').src=playURL;$('movieLink').href=playURL;$('shareMovie').hidden=!navigator.canShare?.({files:[movieFile]});
  const oldHeight=movieBox.offsetHeight,progress=fx.center($('movieProgress'));
  $('movieText').textContent='影片已完成，包含你的吊飾、祝福和《Jingle Bells》。';$('movieResult').hidden=false;$('movieProgress').hidden=true;
  fx.grow(movieBox,oldHeight);fx.expand($('movieResult'),progress,490);
 }catch(e){if(e.name!=='AbortError')$('movieText').textContent='影片製作失敗：'+e.message}
 finally{window.renderingMovie=false;aborter=null;yaw=old.yaw;pitch=old.pitch;zoom=old.zoom;auto=old.auto;time=old.time;lastTime=performance.now();updateAuto();if(resumeSong&&!movieBox.open)startCarol()}
}
$('stopMovie').onclick=()=>closePanel(movieBox);movieBox.onclose=()=>{$('moviePlayer').pause();startCarol()};
$('shareMovie').onclick=async()=>{try{await navigator.share({files:[movieFile],title:'星夜聖誕'})}catch(e){if(e.name!=='AbortError')tell('可用「下載 MP4」儲存後分享。')}};
refresh().catch(e=>tell(e.message));setInterval(()=>{if(!document.hidden&&!window.renderingMovie&&!saving&&online)refresh().catch(()=>{})},20000);
})();
