/* Standalone MP4 writer. Video and the original AAC music are muxed locally. */
window.NoelMovie=(()=>{
 const bytes=(...n)=>Uint8Array.from(n),ascii=s=>bytes(...[...s].map(c=>c.charCodeAt(0)));
 const u16=n=>bytes(n>>8,n),u32=n=>bytes(n>>>24,n>>>16,n>>>8,n),zero=n=>new Uint8Array(n);
 function join(parts){const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));let p=0;for(const b of parts){out.set(b,p);p+=b.length}return out}
 const box=(name,...parts)=>join([u32(8+parts.reduce((n,a)=>n+a.length,0)),ascii(name),...parts]);
 const full=(name,flags,...parts)=>box(name,u32(flags),...parts);
 const matrix=join([u32(65536),u32(0),u32(0),u32(0),u32(65536),u32(0),u32(0),u32(0),u32(0x40000000)]);
 const rate=1000;
 function parseAudio(data,seconds){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength),n=i=>view.getUint32(i);
  function child(parent,name){
   for(let i=parent[0];i+8<=parent[1];){const len=n(i);if(len<8||i+len>parent[1])break;
    if(String.fromCharCode(...data.subarray(i+4,i+8))===name)return [i+8,i+len];i+=len}
   throw Error('配樂缺少 '+name);
  }
  const mdia=child(child(child([0,data.length],'moov'),'trak'),'mdia');
  const mdhd=child(mdia,'mdhd')[0],scale=n(mdhd+(data[mdhd]===1?20:12)),st=child(child(mdia,'minf'),'stbl');
  const desc=child(st,'stsd'),entry=data.slice(desc[0]+8,desc[1]),sz=child(st,'stsz')[0],sc=child(st,'stsc')[0],co=child(st,'stco')[0],tt=child(st,'stts')[0];
  const count=n(sz+8),fixed=n(sz+4),chunks=n(co+4),times=[];
  for(let i=0;i<n(tt+4);i++){const repeat=n(tt+8+8*i),delta=n(tt+12+8*i);for(let j=0;j<repeat;j++)times.push(delta)}
  let index=0,rule=0,total=0;const samples=[],deltas=[];
  for(let c=1;c<=chunks&&index<count&&total<scale*seconds;c++){
   while(rule+1<n(sc+4)&&n(sc+8+12*(rule+1))<=c)rule++;
   const num=n(sc+12+12*rule);let offset=n(co+8+4*(c-1));
   for(let j=0;j<num&&index<count&&total<scale*seconds;j++,index++){
    const size=fixed||n(sz+12+4*index);samples.push(data.subarray(offset,offset+size));
    const dur=Math.min(times[index],seconds*scale-total);deltas.push(dur);total+=dur;offset+=size;
   }
  }
  return {entry,scale,samples,deltas};
 }
 function track(id,kind,w,h,scale,samples,deltas,entry,offset,keys){
  const duration=deltas.reduce((a,b)=>a+b,0),audio=kind==='soun';
  const head=full('tkhd',7,zero(8),u32(id),zero(4),u32(Math.round(duration*rate/scale)),zero(12),u16(audio?256:0),zero(2),matrix,u32(w*65536),u32(h*65536));
  const mdhd=full('mdhd',0,zero(8),u32(scale),u32(duration),u16(0x55c4),zero(2));
  const handler=full('hdlr',0,zero(4),ascii(kind),zero(12),ascii(audio?'Music\0':'Starlit Noel\0'));
  const runs=[];for(const d of deltas){const last=runs.at(-1);if(last&&last[1]===d)last[0]++;else runs.push([1,d])}
  const stbl=box('stbl',full('stsd',0,u32(1),entry),full('stts',0,u32(runs.length),...runs.flatMap(pair=>pair.map(u32))),
   full('stsc',0,u32(1),u32(1),u32(samples.length),u32(1)),full('stsz',0,u32(0),u32(samples.length),...samples.map(b=>u32(b.length))),
   full('stco',0,u32(1),u32(offset)),...(keys?[full('stss',0,u32(keys.length),...keys.map(u32))]:[]));
  return box('trak',head,box('mdia',mdhd,handler,box('minf',audio?full('smhd',0,zero(4)):full('vmhd',1,zero(8)),box('dinf',full('dref',0,u32(1),full('url ',1))),stbl)));
 }
 function mux(w,h,fps,encoded,config,keys,audio){
  const ftyp=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'));
  const size=encoded.reduce((a,b)=>a+b.length,0),asize=audio.samples.reduce((a,b)=>a+b.length,0),offset=ftyp.length+8;
  const mvhd=full('mvhd',0,zero(8),u32(rate),u32(Math.round(rate*encoded.length/fps)),u32(65536),u16(256),zero(10),matrix,zero(24),u32(3));
  const avc=box('avc1',zero(6),u16(1),zero(16),u16(w),u16(h),u32(72*65536),u32(72*65536),zero(4),u16(1),zero(32),u16(24),u16(65535),box('avcC',config));
  return new Blob([ftyp,u32(size+asize+8),ascii('mdat'),...encoded,...audio.samples,box('moov',mvhd,
   track(1,'vide',w,h,fps,encoded,encoded.map(()=>1),avc,offset,keys),
   track(2,'soun',0,0,audio.scale,audio.samples,audio.deltas,audio.entry,offset+size))],{type:'video/mp4'});
 }
 // Baseline AVC I_PCM fallback for browsers without a local VideoEncoder.
 class Bits{
  constructor(){this.a=[];this.byte=0;this.bits=0}
  bit(v){this.byte=this.byte*2+(v&1);if(++this.bits===8){this.a.push(this.byte);this.byte=this.bits=0}}
  uint(v,n){for(let i=n-1;i>=0;i--)this.bit(v>>i)}
  ue(v){const n=Math.floor(Math.log2(v+1));for(let i=0;i<n;i++)this.bit(0);this.uint(v+1,n+1)}
  align(){while(this.bits)this.bit(0)}
  finish(){this.bit(1);this.align();return this.a}
 }
 function nal(header,raw){const out=new Uint8Array(raw.length*2+1);out[0]=header;let n=1,z=0;for(const v of raw){if(z===2&&v<=3){out[n++]=3;z=0}out[n++]=v;z=v===0?z+1:0}return out.slice(0,n)}
 function pcmEncoder(w,h){
  const s=new Bits();s.uint(66,8);s.uint(0xc0,8);s.uint(31,8);s.ue(0);s.ue(0);s.ue(2);s.ue(0);s.bit(0);s.ue(w/16-1);s.ue(h/16-1);s.bit(1);s.bit(1);s.bit(0);s.bit(0);
  const p=new Bits();p.ue(0);p.ue(0);p.bit(0);p.bit(0);p.ue(0);p.ue(0);p.ue(0);p.bit(0);p.uint(0,2);p.ue(0);p.ue(0);p.ue(0);p.bit(1);p.bit(0);p.bit(0);
  const SPS=nal(0x67,s.finish()),PPS=nal(0x68,p.finish());
  const config=join([bytes(1,66,0xc0,31,255,225),u16(SPS.length),SPS,bytes(1),u16(PPS.length),PPS]);
  return {config,encode(data,index){
   const hdr=new Bits();hdr.ue(0);hdr.ue(2);hdr.ue(0);hdr.uint(0,4);hdr.ue(index%2);hdr.bit(0);hdr.bit(0);hdr.ue(0);hdr.ue(1);
   hdr.ue(25);hdr.align();
   const raw=new Uint8Array(hdr.a.length+w*h*1.5+(w*h/256)*2+2);
   raw.set(hdr.a);let o=hdr.a.length;
   for(let by=0;by<h;by+=16)for(let bx=0;bx<w;bx+=16){
    if(bx||by){raw[o++]=0x0d;raw[o++]=0} // ue(25) followed by pcm_alignment_zero_bit
    const start=o;o+=384;
    for(let y=0;y<16;y+=2)for(let x=0;x<16;x+=2){
     let R=0,G=0,B=0;
     for(let yy=0;yy<2;yy++)for(let xx=0;xx<2;xx++){const k=((by+y+yy)*w+bx+x+xx)*4,r=data[k],g=data[k+1],b=data[k+2];
      raw[start+(y+yy)*16+x+xx]=16+((66*r+129*g+25*b+128)>>8);R+=r;G+=g;B+=b}
     const c=start+256+y/2*8+x/2;
     raw[c]=128+((-38*R-74*G+112*B+512)>>10);raw[c+64]=128+((112*R-94*G-18*B+512)>>10);
    }
   }
   raw[o++]=128;const slice=nal(0x65,raw.subarray(0,o));return join([u32(slice.length),slice]);
  }};
 }
 async function make({drawFrame,song,onProgress,signal},forcePortable=false){
  const duration=12,conf={codec:'avc1.42001f',width:576,height:1024,framerate:24,bitrate:2800000,latencyMode:'realtime',avc:{format:'avc'}};
  let native=!forcePortable&&typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined'&&await VideoEncoder.isConfigSupported(conf).then(x=>x.supported).catch(()=>false);
  const w=native?conf.width:288,h=native?conf.height:512,fps=native?24:12,canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:!native});
  const audio=parseAudio(new Uint8Array(await (await fetch(song)).arrayBuffer()),duration);
  const samples=[],keys=[];let encoder,config,error;
  const portable=native?null:pcmEncoder(w,h);
  if(native){encoder=new VideoEncoder({output(chunk,meta){const out=new Uint8Array(chunk.byteLength);chunk.copyTo(out);samples.push(out);if(chunk.type==='key')keys.push(samples.length);if(meta?.decoderConfig?.description)config=new Uint8Array(meta.decoderConfig.description)},error(e){error=e}})}
  try{
   if(native)encoder.configure(conf);else config=portable.config;
   for(let i=0;i<duration*fps;i++){
    if(signal.aborted)throw new DOMException('已取消','AbortError');
    await drawFrame(ctx,w,h,i/fps);
    if(native){const vf=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
     try{encoder.encode(vf,{keyFrame:i%fps===0})}finally{vf.close()}
     if(encoder.encodeQueueSize>4)await encoder.flush();if(error)throw error;
    }else{samples.push(portable.encode(ctx.getImageData(0,0,w,h).data,i));keys.push(i+1)}
    if(i%3===0){onProgress(i/(duration*fps),native);await new Promise(r=>setTimeout(r,0))}
   }
   if(native)await encoder.flush();if(error)throw error;
   if(!config||samples.length!==duration*fps)throw Error('編碼未完成');
   return mux(w,h,fps,samples,config,keys,audio);
  }catch(e){if(native&&!signal.aborted)return make({drawFrame,song,onProgress,signal},true);throw e}
  finally{if(encoder&&encoder.state!=='closed')encoder.close()}
 }
 return {make};
})();
