
'use strict';

const svgNS='http://www.w3.org/2000/svg', scene=document.getElementById('scene');
function element(tag,attrs,parent){
 const el=document.createElementNS(svgNS,tag);
 for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
 parent.appendChild(el);return el;
}
const tau=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let seed=241225;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}

const canvas=document.getElementById('tree');
const positions=[],colors=[],radii=[],phases=[];
const glows=[];
function point(x,y,z,r,col,phase=0){
 positions.push(x,y,z);colors.push(...col);radii.push(r);phases.push(phase);
}
function mix(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t)}
function polar(angle,y,r,size,color,phase=0){
 point(Math.cos(angle)*r,y,Math.sin(angle)*r,size,color,phase);
}
const treeY=u=>-156+317*u;
const envelope=u=>151*Math.pow(Math.max(0,1-u),.82);
// Sample each overlapping bough as a continuous, corrugated shell.
const tiers=13;
function bough(tier,t,a){
 const u=(tier+t)/tiers;
 const count=27-Math.floor(tier*1.25);
 const lobe=.5+.5*Math.cos(count*a+t*1.48+tier*2.17);
 const scallop=lobe*lobe;
 const y=treeY(u)-(1-t)*(3+6*scallop)*(1-.62*u);
 const r=envelope(u)*(1-.16*t+.043*scallop*(1-.56*t));
 return {y,r,lobe};
}
for(let layer=0;layer<tiers;layer++){
 const rows=37;
 for(let row=0;row<rows;row++){
  const mid=(layer+(row+.5)/rows)/tiers;
  const count=Math.max(8,Math.round(tau*envelope(mid)/.92));
  for(let j=0;j<count;j++){
   const a=tau*(j+(row%2)*.5+(random()-.5)*.52)/count;
   const t=(row+.5+(random()-.5)*.58)/rows;
   const p=bough(layer,t,a),r=p.r+(random()-.5)*1.65;
   const keyLight=.55+.45*Math.cos(a-1.9);
   const shade=clamp(.18+.35*p.lobe+.24*(1-t)+.24*keyLight+(random()-.5)*.35,0,1);
   const green=mix([.027,.14,.17],[.29,.71,.55],shade*shade);
   polar(a,p.y+(random()-.5)*.75,r,.78+random()*.19,green);
  }
 }
 // Beads across the underside close the silhouette at high viewing angles.
 const edge=envelope(layer/tiers);
 const count=Math.ceil(edge*edge*(layer===0?1.25:.225));
 for(let j=0;j<count;j++){
  const a=j*2.3999632,frac=layer===0?Math.sqrt((j+.5)/count):Math.sqrt(.65+.35*(j+.5)/count);
  const p=bough(layer,0,a);
  polar(a,p.y+1.1,p.r*frac,.82,mix([.025,.13,.14],[.10,.30,.25],random()));
 }
}
// The garland follows the bough envelope, including the stepped outer fringe.
const gold=[.99,.78,.38],ivory=[1,.95,.75];
for(let i=0;i<12400;i++){
 const u=.014+.975*i/12399,a=u*tau*4.65+.35;
 const y=treeY(u)+1.7*Math.sin(a*4),r=envelope(u)*1.057;
 const offset=(random()-.5)*2.1;
 polar(a,y+offset,r+random()*1.6,.51+random()*.3,mix(gold,ivory,random()),i%15===0?.3:0);
 if(i%131===0){const x=Math.cos(a)*r,z=Math.sin(a)*r;glows.push([x,y,z,3.1,i*.37]);polar(a,y,r+1,1.1,ivory,.3)}
}
const jewels=[[[.37,.045,.11],[1,.55,.57]],[[.43,.23,.06],[1,.87,.56]],[[.16,.10,.34],[.80,.69,1]]];
for(let row=0;row<7;row++){
 const count=10-row;
 for(let j=0;j<count;j++){
  const u=.046+row*.127+.018*random(),a=tau*(j/count+row*.097),r=envelope(u)*1.045+4;
  const x=Math.cos(a)*r,z=Math.sin(a)*r,y=treeY(u),size=(7.1+random()*2.2)*(1-.27*u);
  const palette=jewels[(row+j)%3],n=Math.round(20.0*size*size);
  for(let b=0;b<n;b++){
   const ny=1-2*(b+.5)/n,angle=b*2.3999632,h=Math.sqrt(1-ny*ny),nx=h*Math.cos(angle),nz=h*Math.sin(angle);
   const lit=clamp(.51+.44*ny-.25*nx+.22*nz,0,1);
   const pearl=Math.abs(ny+.16)<.065;
   point(x+size*nx,y+size*ny,z+size*nz,.53+random()*.12,pearl?mix(gold,ivory,lit):mix(...palette,lit*lit));
  }
  for(let b=0;b<36;b++){const ang=tau*(b%9)/9;point(x+1.6*Math.cos(ang),y+size+.6*Math.floor(b/9),z+1.6*Math.sin(ang),.63,gold)}
 }
}
// Sample the triangular facets of both faces of the three-dimensional star.
const crownY=185;
const tips=Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,r=i%2?13:30;return [r*Math.cos(a),r*Math.sin(a)]});
for(let face of [-1,1])for(let i=0;i<10;i++){
 const [x,y]=tips[i],[xx,yy]=tips[(i+1)%10];
 for(let row=1;row<=66;row++){
  const t=row/66,n=Math.max(1,Math.ceil(t*Math.hypot(xx-x,yy-y)/.62));
  for(let j=0;j<=n;j++){
   const f=(j+random()*.19)/(n+.19),v=t*(x+(xx-x)*f),w=t*(y+(yy-y)*f);
   const tone=(i%2?.23:.64)+random()*.26;
   point(v,crownY+w,face*(1-t)*9,.56+random()*.13,mix([.89,.55,.18],ivory,tone));
  }
 }
}
glows.push([0,crownY,0,20,1],[0,3,0,23,0]);
for(let i=0;i<110;i++){const a=i*2.39996,r=127+random()*46;polar(a,-175+random()*3,r,.52+random()*.5,mix(gold,ivory,random()))}
const xyz=new Float32Array(positions),rgb=new Float32Array(colors),radius=new Float32Array(radii),twinkle=new Float32Array(phases);
const particleCount=radius.length;
positions.length=colors.length=radii.length=phases.length=0;
// Larger projected particles separate slightly as the camera moves closer.
function detailRadius(){const t=clamp((zoom-1)/4,0,1);return 1.19-.52*t*t*(3-2*t)}
const stars=document.getElementById('firmament');
const sky=Array.from({length:310},()=>{
 const u=random(),v=random(),s=random(),c=element('circle',{r:.45+s*s*1.1,fill:s>.8?'#ffe3ae':'#d2e4ff',opacity:.26+s*.5},stars);
 return {u,v,c};
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const pointers=new Map();
let yaw=.12,pitch=.075,zoom=1,auto=!reduced.matches,lastTime=0,time=0,W=1,H=1;
let centerX=0,centerY=0,sceneScale=1;
function resize(){
 W=scene.clientWidth;H=scene.clientHeight;scene.setAttribute('viewBox','0 0 '+W+' '+H);
 const upper=H<480?7:W<690?79:23,lower=H<480?50:89;
 sceneScale=Math.min(W/398,Math.max(1,H-upper-lower)/456);
 centerX=W/2;centerY=upper+(H-upper-lower)/2+sceneScale*5;
 density=software?Math.min(1,820/Math.max(W,H)):Math.min(devicePixelRatio||1,2);const pw=Math.max(1,Math.round(W*density)),ph=Math.max(1,Math.round(H*density));if(pw!==paintWidth||ph!==paintHeight){surface.width=pw;surface.height=ph;paintWidth=pw;paintHeight=ph}atmosphere.setAttribute("viewBox","0 0 "+W+" "+H);
 for(const s of sky){s.c.setAttribute('cx',s.u*W);s.c.setAttribute('cy',s.v*H)}
}

// Give each emitter a stable luminous intensity and radius, shared by both renderers.
const emission=new Float32Array(particleCount);
for(let i=0;i<particleCount;i++){
 const j=i*3,n=random(),g=rgb[j+1],r=rgb[j],b=rgb[j+2];
 const foliage=g>r*1.2&&g>b;
 const bright=n>.982;
 emission[i]=foliage?(bright?.56:n>.78?.195:.071):(bright?.44:.192);
 radius[i]*=foliage?(bright?1.95:1.30):(bright?2.10:1.55);
 if(foliage){
  const a=clamp((g-.15)*2,0,1);
  rgb[j]=.045+.34*a+.28*bright;rgb[j+1]=.43+.49*a+.07*bright;rgb[j+2]=.32+.41*a+.13*bright;
 }else{
  rgb[j]=Math.min(1,.09+1.10*r);rgb[j+1]=Math.min(1,.04+1.04*g);rgb[j+2]=Math.min(1,.035+1.08*b);
 }
}
let density=1,paintWidth=0,paintHeight=0,surface=canvas;
function gpuPainter(){
 const gl=surface.getContext('webgl',{alpha:true,antialias:false,depth:false,preserveDrawingBuffer:true,premultipliedAlpha:true});
 if(!gl)return null;
 const vertex=`
  attribute vec3 p,c;attribute float r,w,e;
  uniform vec4 rot;uniform vec2 screen,center;uniform float scale,detail,dpr,clock;
  varying vec3 ink;varying float energy;
  void main(){
   float x=p.x*rot.x-p.z*rot.y,d=p.x*rot.y+p.z*rot.x;
   float y=p.y*rot.z-d*rot.w,z=d*rot.z+p.y*rot.w,k=1./(1.-z*.001);
   vec2 pos=center+vec2(x,-y)*scale*k;
   gl_Position=vec4(pos.x/screen.x*2.-1.,1.-pos.y/screen.y*2.,0.,1.);
   gl_PointSize=max(2.,2.*r*scale*k*dpr*detail);
   float front=.65+.35*clamp(d/max(12.,length(p.xz)),-1.,1.);
   energy=e*front*(1.-w*(.5+.5*sin(clock*1.7+p.x)));
   ink=c;
  }`;
 const fragment=`
  precision mediump float;varying vec3 ink;varying float energy;
  void main(){
   vec2 uv=(gl_PointCoord-.5)*2.;float d2=dot(uv,uv);
   float haze=max(0.,exp(-3.6*d2)-.027324);
   float light=energy*(.64*haze+.36*exp(-12.*d2))*max(0.,1.-d2);
   gl_FragColor=vec4(ink*light,light);
  }`;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
 const program=gl.createProgram();
 gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 for(const [key,array,n] of [['p',xyz,3],['c',rgb,3],['r',radius,1],['w',twinkle,1],['e',emission,1]]){
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);
  const location=gl.getAttribLocation(program,key);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,n,gl.FLOAT,false,0,0);
 }
 const uniform={};for(const key of ['rot','screen','center','scale','detail','dpr','clock'])uniform[key]=gl.getUniformLocation(program,key);
 gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_COLOR,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 return function(cy,sy,cp,sp){
  gl.viewport(0,0,surface.width,surface.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform4f(uniform.rot,cy,sy,cp,sp);gl.uniform2f(uniform.screen,W,H);gl.uniform2f(uniform.center,centerX,centerY);
  gl.uniform1f(uniform.scale,sceneScale*zoom);gl.uniform1f(uniform.detail,detailRadius());gl.uniform1f(uniform.dpr,density);gl.uniform1f(uniform.clock,time);
  gl.drawArrays(gl.POINTS,0,particleCount);
 };
}
// Gaussian lookup and screen blending also work without graphics acceleration.
function cpuPainter(){
 software=true;const ctx=surface.getContext('2d');
 const kernel=Float32Array.from({length:256},(_,i)=>{
  const q=i/255;
  return (.64*Math.max(0,Math.exp(-3.6*q)-.027324)+.36*Math.exp(-12*q))*(1-q);
 });
 let frame;
 return function(cy,sy,cp,sp){
  const w=surface.width,h=surface.height;
  if(!frame||frame.width!==w||frame.height!==h)frame=ctx.createImageData(w,h);
  const pixels=frame.data;pixels.fill(0);
  const scale=sceneScale*zoom*density,detail=detailRadius();
  for(let i=0;i<particleCount;i++){
   const j=i*3,x=xyz[j],y=xyz[j+1],z=xyz[j+2],d=x*sy+z*cy,k=scale/(1-(d*cp+y*sp)*.001);
   const px=centerX*density+(x*cy-z*sy)*k,py=centerY*density-(y*cp-d*sp)*k,rad=Math.max(1,radius[i]*k*detail);
   if(px+rad<0||px-rad>w||py+rad<0||py-rad>h)continue;
   const x0=Math.max(0,Math.floor(px-rad)),x1=Math.min(w-1,Math.ceil(px+rad));
   const y0=Math.max(0,Math.floor(py-rad)),y1=Math.min(h-1,Math.ceil(py+rad)),inv=255/(rad*rad);
   const front=.65+.35*clamp(d/Math.max(12,Math.hypot(x,z)),-1,1);
   const pulse=twinkle[i]?1-twinkle[i]*(.5+.5*Math.sin(time*1.7+x)):1;
   const energy=emission[i]*front*pulse;
   for(let yy=y0;yy<=y1;yy++){
    const dy=yy+.5-py,rowDistance=dy*dy;
    for(let xx=x0;xx<=x1;xx++){
     const dx=xx+.5-px,bin=Math.floor((dx*dx+rowDistance)*inv);
     if(bin>=255)continue;
     const light=energy*kernel[bin],p=(yy*w+xx)*4;
     for(let ch=0;ch<3;ch++)pixels[p+ch]+=(255-pixels[p+ch])*rgb[j+ch]*light;
     pixels[p+3]+=(255-pixels[p+3])*light;
    }
   }
  }
  // ImageData accepts straight alpha, whereas the accumulation is premultiplied.
  for(let p=0;p<pixels.length;p+=4){
   const a=pixels[p+3];if(!a||a===255)continue;
   for(let ch=0;ch<3;ch++)pixels[p+ch]=pixels[p+ch]*255/a;
  }
  ctx.putImageData(frame,0,0);
 };
}
function fallback(){
 const next=surface.cloneNode(false);surface.replaceWith(next);surface=next;return cpuPainter();
}
let paint,software=false;
try{paint=gpuPainter()||cpuPainter()}catch{paint=fallback()}
surface.addEventListener('webglcontextlost',e=>{e.preventDefault();paint=fallback();paintWidth=0;resize()});
const bloom=document.getElementById('bloom'),bloomCtx=bloom.getContext('2d');
const mist=document.createElement('canvas'),mistCtx=mist.getContext('2d');
const atmosphere=document.getElementById('atmosphere');
const haloNodes=glows.map(()=>element('circle',{fill:'url(#aureole)'},atmosphere));
function paintHalos(cy,sy,cp,sp){
 for(let i=0;i<glows.length;i++){
  const [x,y,z,r,phase]=glows[i],d=x*sy+z*cy,dz=d*cp+y*sp,k=sceneScale*zoom/(1-dz*.001),node=haloNodes[i];
  const core=i===glows.length-1,top=i===glows.length-2;
  const pulse=reduced.matches?.7:.5+.5*Math.sin(time*1.8+phase);
  node.setAttribute('cx',centerX+(x*cy-z*sy)*k);node.setAttribute('cy',centerY-(y*cp-d*sp)*k);
  node.setAttribute('r',(core?.55+.48*pulse:1)*r*k);
  node.setAttribute('opacity',(core?.58:top?.45:Math.max(0,d/Math.max(1,Math.hypot(x,z)))*.75)*(.48+.52*pulse));
 }
}
let camera=null,spin=auto?1:0,zoomGoal=1;
function cameraTo(angle,tilt,size,duration=310){
 zoomGoal=clamp(size,.42,8);
 const delta=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw));
 camera={start:performance.now(),duration,from:yaw,delta,tilt:pitch,dy:tilt-pitch,z:zoom};
 if(reduced.matches){yaw+=delta;pitch=tilt;magnify(zoomGoal);camera=null}
}
function haltCamera(){camera=null;zoomGoal=zoom}
function moveCamera(now,dt){
 const hold=!!document.querySelector('dialog[open]')||window.hangingCard;
 const target=auto&&!pointers.size&&!hold?1:0;
 spin=reduced.matches||hold?target:spin+(target-spin)*(1-Math.exp(-dt*12));
 if(camera){
  const m=camera,f=clamp((now-m.start)/m.duration,0,1),u=1-(1-f)**3;
  yaw=m.from+m.delta*u;pitch=m.tilt+m.dy*u;magnify(m.z+(zoomGoal-m.z)*u);
  if(f===1)camera=null;
 }else yaw+=dt*.093*spin;
}
function draw(now){
 const dt=lastTime?Math.min(.08,(now-lastTime)/1000):0;lastTime=now;time+=dt;
 if(!window.renderingMovie)moveCamera(now,dt);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 paint(cy,sy,cp,sp);
 const bw=Math.max(1,Math.round(W/3)),bh=Math.max(1,Math.round(H/3));
 if(mist.width!==bw||mist.height!==bh){mist.width=bw;mist.height=bh}
 const outW=surface.width,outH=surface.height;
 if(bloom.width!==outW||bloom.height!==outH){bloom.width=outW;bloom.height=outH}
 mistCtx.globalCompositeOperation='copy';mistCtx.drawImage(surface,0,0,bw,bh);
 bloomCtx.globalCompositeOperation='copy';bloomCtx.drawImage(surface,0,0,outW,outH);
 bloomCtx.save();bloomCtx.globalCompositeOperation='screen';bloomCtx.globalAlpha=.19;
 bloomCtx.filter='blur(2px)';bloomCtx.drawImage(mist,0,0,outW,outH);bloomCtx.restore();
 paintHalos(cy,sy,cp,sp); window.paintOrnaments?.();
}
function frame(now){if(!window.renderingMovie && now-lastTime>=1000/(software?20:32))draw(now);requestAnimationFrame(frame)}
const minus=document.getElementById('minus'),plus=document.getElementById('plus'),autoBtn=document.getElementById('auto');
function updateAuto(){autoBtn.setAttribute('aria-pressed',String(auto));autoBtn.innerHTML='<svg viewBox="0 0 20 20" aria-hidden="true">'+(auto?'<path d="M7 4v12m6-12v12"/>':'<path d="m6 3 10 7-10 7Z"/>')+'</svg><span>'+(auto?'暫停旋轉':'自動旋轉')+'</span>'}
function magnify(v){zoom=clamp(v,.42,8);minus.disabled=zoom<=.42;plus.disabled=zoom>=8}
function orbit(x,y){haltCamera();yaw+=x;pitch=clamp(pitch+y,-1.48,1.48)}
function resetView(){cameraTo(.12,.075,1,630);auto=!reduced.matches;updateAuto()}
function zoomBy(k,duration=270){cameraTo(yaw,pitch,zoomGoal*k,duration)}
minus.onclick=()=>zoomBy(1/1.2);plus.onclick=()=>zoomBy(1.2);document.getElementById('reset').onclick=resetView;
autoBtn.onclick=()=>{auto=!auto;updateAuto()};
scene.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1),-240,240)*.0017),175)},{passive:false});
scene.onpointerdown=e=>{if(e.button!==0)return;haltCamera();scene.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])};
function gap(){const [a,b]=pointers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
scene.onpointermove=e=>{const p=pointers.get(e.pointerId);if(!p)return;const d=pointers.size===2?gap():0;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===1)orbit((p[0]-e.clientX)*.008,(e.clientY-p[1])*.007);else if(pointers.size===2&&d>1)magnify(zoom*gap()/d)};
scene.onpointerup=scene.onpointercancel=scene.onlostpointercapture=e=>{if(pointers.delete(e.pointerId))zoomGoal=zoom};
scene.onkeydown=e=>{switch(e.key){case 'ArrowLeft':case 'ArrowRight':case 'ArrowUp':case 'ArrowDown':{
 const x=e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0,y=e.key==='ArrowUp'?.1:e.key==='ArrowDown'?-.1:0;
 cameraTo((camera?camera.from+camera.delta:yaw)+x,clamp((camera?camera.tilt+camera.dy:pitch)+y,-1.48,1.48),zoomGoal,190);break}
 case '+':case '=':zoomBy(1.15);break;case '-':zoomBy(1/1.15);break;case 'Home':resetView();break;default:return}e.preventDefault()};
// The embedded carol plays offline. Browsers with an autoplay gate retry on interaction.
const carol=document.getElementById('carol'),sound=document.getElementById('sound');
let quiet=false;
function startCarol(){
 if(quiet||!carol.paused||document.getElementById('movieBox')?.open)return;
 const attempt=carol.play();
 if(attempt)attempt.catch(()=>{});
}
sound.onclick=()=>{
 quiet=!quiet;carol.muted=quiet;
 sound.setAttribute('aria-pressed',String(!quiet));
 sound.setAttribute('aria-label',quiet?'開啟音樂':'關閉音樂');
 sound.title=quiet?'開啟音樂':'關閉音樂';
 if(!quiet)startCarol();
};
for(const event of ['pointerdown','pointerup','keydown','wheel','touchend','click']){
 window.addEventListener(event,e=>{if(!sound.contains(e.target))startCarol()},{capture:true,passive:true});
}
carol.volume=.6;startCarol();
window.addEventListener('resize',resize);resize();updateAuto();draw(performance.now());requestAnimationFrame(frame);
