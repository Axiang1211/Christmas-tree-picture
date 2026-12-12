// All positions are in viewport CSS pixels, including projected canvas ornaments.
const NoelMotion=(()=>{
 const byId=id=>document.getElementById(id),origins=new WeakMap(),active=new WeakMap();
 const soft='cubic-bezier(.2,.76,.24,1)',takeoff='cubic-bezier(.52,.03,.76,.44)';
 let current=null;
 function center(el){
  if(!el)return {x:innerWidth/2,y:innerHeight/2,w:24};
  if(!el.getBoundingClientRect)return el;
  const r=el.getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};
 }
 function run(el,frames,ms=300,delay=0,easing=soft){
  active.get(el)?.cancel();
  if(reduced.matches||!el.animate)return Promise.resolve(true);
  const a=el.animate(frames,{duration:ms,delay,easing,fill:'backwards'});
  active.set(el,a);
  return a.finished.then(()=>true,()=>false);
 }
 function expand(el,source,ms=360,delay=0){
  active.get(el)?.cancel();
  const from=center(source),to=center(el),s=clamp(from.w/Math.max(1,to.w),.07,.46);
  const dx=from.x-to.x,dy=from.y-to.y;
  return run(el,[
   {transform:'translate('+dx+'px,'+dy+'px) scale('+s+')',opacity:0},
   {opacity:1,offset:.58},
   {transform:'translate(0,0) scale(1)',opacity:1}
  ],ms,delay);
 }
 function finish(d){
  active.get(d)?.cancel();d.close();d.removeAttribute('data-exit');
  if(current===d)current=null;
 }
 function shrink(d,destination,ms=230){
  if(!d?.open)return Promise.resolve();
  const start=getComputedStyle(d),transform=start.transform,opacity=start.opacity;
  active.get(d)?.cancel();
  const a=center(d),b=center(destination||origins.get(d));
  d.dataset.exit='';
  const end='translate('+(b.x-a.x)+'px,'+(b.y-a.y)+'px) scale('+clamp(b.w/a.w,.06,.42)+')';
  return run(d,[{transform,opacity},{transform:end,opacity:0}],ms,0,takeoff).then(ok=>{if(ok&&d.hasAttribute('data-exit'))finish(d)});
 }
 function open(d,source,home){
  if(current===d&&d.open&&!d.hasAttribute('data-exit'))return;
  const old=current,from=center(source||old||byId('openLibrary'));
  if(d.open)finish(d);
  if(old&&old!==d&&old.open&&!old.hasAttribute('data-exit'))shrink(old,from,175);
  origins.set(d,home||from);current=d;d.showModal();d.scrollTop=0;
  expand(d,from,old?335:390,old?72:0);
 }
 function grow(el,oldHeight){
  if(reduced.matches||!el.animate||!oldHeight||active.get(el)?.playState==='running')return;
  const height=el.offsetHeight;
  if(Math.abs(height-oldHeight)<2)return;
  el.animate([{height:oldHeight+'px',overflow:'hidden'},{height:height+'px',overflow:'hidden'}],{duration:300,easing:soft});
 }
 function pop(el){
  if(el)run(el,[{transform:'scale(.93)',opacity:.6},{transform:'scale(1.025)',offset:.65,opacity:1},{transform:'scale(1)'}],275);
 }
 function ripple(e){
  if(reduced.matches)return;
  const b=e.target.closest('button,a#movieLink');
  if(!b||b.disabled)return;
  const r=b.getBoundingClientRect(),wave=document.createElement('i');
  wave.className='touchLight';wave.setAttribute('aria-hidden','true');
  wave.style.left=(e.detail?e.clientX-r.left:r.width/2)+'px';
  wave.style.top=(e.detail?e.clientY-r.top:r.height/2)+'px';
  wave.style.width=wave.style.height=Math.max(r.width,r.height)*2+'px';
  b.append(wave);run(wave,[{transform:'scale(.02)',opacity:.41},{transform:'scale(1)',opacity:0}],470).then(()=>wave.remove());
 }
 document.addEventListener('click',ripple,true);
 byId('reset').addEventListener('click',()=>run(byId('reset').querySelector('svg'),[{transform:'rotate(-290deg)'},{transform:'rotate(0)'}],550));
 byId('sound').addEventListener('click',()=>run(byId('sound').querySelector('svg'),[{transform:'rotate(0)'},{transform:'rotate(-18deg) scale(1.16)'},{transform:'rotate(10deg)'},{transform:'rotate(0)'}],440));
 byId('auto').addEventListener('click',()=>pop(byId('auto').querySelector('svg')));
 for(const el of document.querySelectorAll('.notice,#loginHint,#listHint,#branchLabel,#googleBtn')){
  new MutationObserver(()=>{if(el.offsetWidth&&el.textContent)run(el,[{opacity:0,translate:'0 -5px'},{opacity:1,translate:'0 0'}],190)}).observe(el,{childList:true});
 }
 return {center,run,expand,shrink,open,pop,finish,grow,top:()=>current,origin:d=>origins.get(d)};
})();
