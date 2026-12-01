(() => {
'use strict';
const $ = id => document.getElementById(id);
let SEGMENT = 20, REVEAL = SEGMENT*.30; const FADE = .8, FPS = 24, MAX_CACHED = 4;
const images = [], cache = new Map();
const isVideo=item=>item&&item.kind==='video';
const clipDuration=item=>isVideo(item)?item.duration:SEGMENT;
const clipStart=i=>images.slice(0,i).reduce((a,item)=>a+clipDuration(item),0);
function locateTime(t){
 let start=0;
 for(let i=0;i<images.length;i++){
  const d=clipDuration(images[i]);
  if(t<start+d||i===images.length-1)return {idx:i,local:clamp(t-start,0,Math.max(0,d-.0001)),start};
  start+=d;
 }
 return {idx:-1,local:0,start:0};
}
let activeVideo=null,previewPending=false,previewDirty=false;
let nextId = 1, previewTime = 0, playing = false, playStart = 0, rafId = 0, renderSerial = 0;
let trackFile = null, trackURL = null, exportURL = null, exporting = false, cancelRequested = false, exportVerified = false;
const preview = $('preview'), pctx = preview.getContext('2d',{alpha:false});
const audioPreview = document.createElement('audio');
audioPreview.loop = false; audioPreview.preload = 'metadata'; let audioPending=false;
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const duration = () => images.reduce((n,item)=>n+clipDuration(item),0);
const format = s => {s=Math.max(0,Math.floor(s||0));return Math.floor(s/3600)?Math.floor(s/3600)+':'+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const status = (msg,cls='') => {const el=$('status');el.textContent=msg;el.className='status '+cls;};
const progress = p => $('progressBar').style.width=(clamp(p,0,1)*100).toFixed(1)+'%';
function updateStats(){
 $('perImage').textContent=SEGMENT+' s';$('revealInfo').textContent=revealOn()?REVEAL+' seconds':'Off';$('holdInfo').textContent=revealOn()?(SEGMENT-REVEAL)+' seconds':SEGMENT+' seconds';
 $('count').textContent=images.length.toLocaleString(); $('duration').textContent=format(duration());$('totalInfo').textContent=format(duration());
 $('seek').max=String(duration()); $('seek').disabled=!images.length||exporting; $('play').disabled=!images.length||exporting;
 $('export').disabled=!images.length||exporting;$('clearAll').disabled=!images.length||exporting;
 $('zoomCurrent').disabled=!images.length;
 $('time').textContent=format(previewTime)+' / '+format(duration());
 $('sceneTag').textContent=images.length?((isVideo(images[locateTime(previewTime).idx])?'Video ':'Image ')+(locateTime(previewTime).idx+1)+' of '+images.length):'No media';
 const n=images.length, warning=$('largeWarning');
 if(n>=40){warning.classList.remove('hidden');warning.textContent='Large project: '+n+' media items create a '+format(duration())+' film. Video frame decoding can take time; keep the tab open and use small resolution if needed.';}
 else warning.classList.add('hidden');
}
function setEditingEnabled(enabled){
 ['addBtn','files','trackBtn','track','quality','orientation','fitMode','removeTrack','sceneDuration','revealToggle','audioStart','audioOffset','audioVolume','audioLoop','startAtPlayhead'].forEach(id=>$(id).disabled=!enabled);
 $('gallery').querySelectorAll('button').forEach(b=>b.disabled=!enabled);
 updateStats();
}
function clearResult(){
 if(exportURL){URL.revokeObjectURL(exportURL);exportURL=null;}exportVerified=false;
 $('player').pause();$('player').removeAttribute('src');$('player').removeAttribute('poster');$('player').load();
 $('download').removeAttribute('href');$('result').classList.add('hidden');progress(0);
}
function stopPreview(){
 playing=false;cancelAnimationFrame(rafId);$('play').textContent='▶ Preview';audioPreview.pause();if(activeVideo){activeVideo.pause();activeVideo=null;}
}
const audioConfig=()=>({start:Math.max(0,Number($('audioStart').value)||0),offset:Math.max(0,Number($('audioOffset').value)||0),volume:clamp(Number($('audioVolume').value)/100,0,1),loop:$('audioLoop').checked});
const revealOn=()=>$('revealToggle').value!=='off';
function audioPosition(t,length,config=audioConfig()){
 if(!length||t<config.start||config.offset>=length)return null;
 const raw=t-config.start+config.offset;
 if(!config.loop&&raw>=length)return null;
 return raw%length;
}
function audioGain(t,length,config=audioConfig(),total=duration()){
 const pos=audioPosition(t,length,config);if(pos===null)return 0;
 const end=config.loop?total:Math.min(total,config.start+length-config.offset);
 return config.volume*clamp(Math.min((t-config.start)/.45,(end-t)/.7,1),0,1);
}
function syncAudio(){
 if(!trackURL||!Number.isFinite(audioPreview.duration)||!audioPreview.duration)return;
 const config=audioConfig(),t=audioPosition(previewTime,audioPreview.duration,config);
 if(t===null||!playing){audioPreview.pause();return;}
 if(Math.abs(audioPreview.currentTime-t)>.22||audioPreview.ended)try{audioPreview.currentTime=t;}catch(_){}
 audioPreview.volume=audioGain(previewTime,audioPreview.duration,config);
 if(audioPreview.paused&&!audioPending){audioPending=true;audioPreview.play().catch(()=>{}).finally(()=>{audioPending=false;if(!playing)audioPreview.pause();});}
}
function updateAudioSettings(){
 const config=audioConfig();$('volumeText').textContent=Math.round(config.volume*100)+'%';
 $('audioTiming').textContent='Film '+config.start.toFixed(1)+' s · track '+config.offset.toFixed(1)+' s';
 if(Number.isFinite(audioPreview.duration)&&config.offset>=audioPreview.duration)$('audioTiming').textContent+=' · track offset is beyond its duration';
}
$('sceneDuration').onchange=()=>{stopPreview();SEGMENT=Number($('sceneDuration').value);REVEAL=SEGMENT*.30;clearResult();renderGallery();updatePreview(0);};
$('revealToggle').onchange=()=>{stopPreview();clearResult();updatePreview(0);};
for(const id of ['audioStart','audioOffset','audioVolume','audioLoop'])$(id).oninput=()=>{clearResult();updateAudioSettings();syncAudio();};
$('startAtPlayhead').onclick=()=>{$('audioStart').value=previewTime.toFixed(1);clearResult();updateAudioSettings();syncAudio();};
audioPreview.addEventListener('loadedmetadata',()=>{if(trackFile&&Number.isFinite(audioPreview.duration)){$('audioOffset').max=Math.max(0,audioPreview.duration-.01);$('trackName').textContent=trackFile.name+' · '+format(audioPreview.duration);updateAudioSettings();}});
function updatePreview(t){
 previewTime=clamp(t,0,duration());$('seek').value=String(previewTime);updateStats();
 if(!images.length){drawEmpty();return;}
 if(previewPending){previewDirty=true;return;}
 previewPending=true;
 (async()=>{
  const at=previewTime,{idx,local}=locateTime(at);
  const current=await prepareClip(idx,local,false);
  const prev=idx>0&&local<FADE?await prepareClip(idx-1,clipDuration(images[idx-1])-.05,true):null;
  refreshPreviewSize();drawFrame(pctx,at,preview.width,preview.height,current,prev);
 })().catch(e=>status('Cannot decode preview media: '+e.message,'error')).finally(()=>{
  previewPending=false;
  if(previewDirty){previewDirty=false;updatePreview(previewTime);}
 });
}
function drawEmpty(){
 const w=preview.width,h=preview.height;
 const g=pctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#1d3651');g.addColorStop(.6,'#0b182a');g.addColorStop(1,'#121b28');
 pctx.fillStyle=g;pctx.fillRect(0,0,w,h);pctx.fillStyle='#e5bf85';pctx.textAlign='center';pctx.font='italic 31px Georgia';pctx.fillText('A living canvas',w/2,h*.49);
 pctx.font='16px system-ui';pctx.fillStyle='#b0c0cf';pctx.fillText('Add artworks to begin',w/2,h*.54);
}
function cover(ctx,img,w,h){
 const iw=img.videoWidth||img.naturalWidth||img.width,ih=img.videoHeight||img.naturalHeight||img.height;
 const s=Math.max(w/iw,h/ih),dw=iw*s,dh=ih*s;
 ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
}
// Output geometry. Fit is deliberately the default: no pixel of the artwork is cut off.
function getOutputSize(){
 const mode=$('orientation').value,first=images[0];
 const nativeRatio=first&&first.width&&first.height?first.width/first.height:9/16;
 const ratio=mode==='landscape'?16/9:mode==='portrait'?9/16:mode==='square'?1:nativeRatio;
 const longEdge=Math.round(Number($('quality').value)*16/9);
 const even=v=>Math.max(2,Math.round(v/2)*2);
 const width=ratio>=1?even(longEdge):even(longEdge*ratio);
 const height=ratio>=1?even(longEdge/ratio):even(longEdge);
 return {width,height};
}
function imageRect(img,w,h,mode=$('fitMode').value){
 const iw=img.videoWidth||img.naturalWidth||img.width,ih=img.videoHeight||img.naturalHeight||img.height;
 if(!(iw>0&&ih>0)||mode==='cover')return {x:0,y:0,width:w,height:h};
 const scale=Math.min(w/iw,h/ih);
 const width=iw*scale,height=ih*scale;
 return {x:(w-width)/2,y:(h-height)/2,width,height};
}
function refreshPreviewSize(){
 const {width,height}=getOutputSize();
 const scale=Math.min(540/width,700/height,1);
 const even=n=>Math.max(2,Math.round(n/2)*2);
 const pw=even(width*scale),ph=even(height*scale);
 if(preview.width!==pw||preview.height!==ph){preview.width=pw;preview.height=ph;}
 const frame=$('previewFrame');
 frame.style.aspectRatio=width+' / '+height;
 frame.style.maxWidth=width>=height?'540px':'310px';
 $('outputDimensions').textContent='MP4: '+width+' × '+height+' · '+($('fitMode').value==='contain'?'complete artwork':'cropped to fill')+( $('orientation').value==='auto'?' · aspect from first image':'' );
}
for(const id of ['orientation','fitMode','quality'])$(id).addEventListener('change',()=>{
 stopPreview();clearResult();refreshPreviewSize();updatePreview(previewTime);
});
const ease = x => {x=clamp(x,0,1);return x*x*(3-2*x);};
const mix=(a,b,t)=>a+(b-a)*t;
const makeCanvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const plans=new WeakMap();
function paintingPlan(img,index,w,h){
 let map=plans.get(img);if(!map){map=new Map();plans.set(img,map);}
 const key=w+'x'+h;if(map.has(key))return map.get(key);
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
 const fit=$('fitMode').value==='cover';
 const sampleScale=Math.min(250/(fit?w:iw),360/(fit?h:ih));
 const aw=Math.max(2,Math.round((fit?w:iw)*sampleScale)),ah=Math.max(2,Math.round((fit?h:ih)*sampleScale));
 const analysis=makeCanvas(aw,ah),ac=analysis.getContext('2d',{willReadFrequently:true});
 ac.fillStyle='#eee5d3';ac.fillRect(0,0,aw,ah);cover(ac,img,aw,ah);
 const pix=ac.getImageData(0,0,aw,ah).data,lum=new Float32Array(aw*ah);
 let r=0,g=0,b=0;
 for(let i=0;i<lum.length;i++){r+=pix[i*4];g+=pix[i*4+1];b+=pix[i*4+2];lum[i]=.2126*pix[i*4]+.7152*pix[i*4+1]+.0722*pix[i*4+2];}
 const ground='rgb('+[r,g,b].map(v=>Math.round(mix(v/lum.length,242,.78))).join(',')+')';
 let seed=(images[index].id*2654435761)>>>0;
 const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
 const L=(x,y)=>lum[clamp(y,0,ah-1)*aw+clamp(x,0,aw-1)];
 function texture(x,y){
  x=Math.round(x);y=Math.round(y);let xx=0,yy=0,xy=0,mean=0,n=0;
  for(let dy=-5;dy<=5;dy+=2)for(let dx=-5;dx<=5;dx+=2){
   const gx=L(x+dx+1,y+dy)-L(x+dx-1,y+dy),gy=L(x+dx,y+dy+1)-L(x+dx,y+dy-1);
   xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;mean+=L(x+dx,y+dy);n++;
  }
  const energy=Math.sqrt((xx+yy)/n),coherence=Math.hypot(xx-yy,2*xy)/(xx+yy+1);
  return {angle:.5*Math.atan2(2*xy,xx-yy)+Math.PI/2,detail:clamp(energy/44,0,1),coherence,light:mean/n/255};
 }
 const regions=[],blooms=[],strokes=[];
 const factor=clamp(Math.sqrt((w/h)/(9/16)),.4,4);
 const grid=(cols,rows)=>[Math.max(2,Math.round(cols*factor)),Math.max(2,Math.round(rows/factor))];
 const [rc,rr]=grid(3,5);
 for(let y=0;y<rr;y++)for(let x=0;x<rc;x++){
  const px=(x+.5)/rc,py=(y+.5)/rr,t=texture(px*aw,py*ah);
  regions.push({x:px,y:py,order:.12*py+.34*t.detail+.15*rnd()});
 }
 const orderAt=(x,y)=>{const a=regions.reduce((a,b)=>Math.hypot(a.x-x,a.y-y)<Math.hypot(b.x-x,b.y-y)?a:b);return a.order;};
 const [bcols,brows]=grid(5,8);
 for(let y=0;y<brows;y++)for(let x=0;x<bcols;x++){
  const px=(x+.3+.4*rnd())/bcols,py=(y+.3+.4*rnd())/brows;
  blooms.push({x:px,y:py,r:(.16+.1*rnd())/factor,start:.02+orderAt(px,py)*.62,dur:.30+.16*rnd()});
 }
 // Two layers: broad tonal masses, then smaller marks along measured image texture.
 for(let pass=0;pass<2;pass++){
  const [cols,rows]=grid(pass?19:10,pass?34:18);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   const px=(x+.15+.7*rnd())/cols,py=(y+.15+.7*rnd())/rows,t=texture(px*aw,py*ah);
   const detail=t.detail,angle=t.coherence>.16?t.angle+(rnd()-.5)*.38:(rnd()-.5)*1.8;
   const radius=(pass?.038:.088)/factor*(1-.32*detail)*(.83+.38*rnd());
   const width=radius*(pass?.48:.58)*(.8+.45*rnd());
   const start=pass?.38+orderAt(px,py)*.55+detail*.14+rnd()*.12:.10+orderAt(px,py)*.68+detail*.09+rnd()*.08;
   const edge=Array.from({length:9},()=>.72+.35*rnd());
   strokes.push({x:px,y:py,rx:radius,ry:width,angle,start:Math.min(start,.83),dur:pass?.12+.08*rnd():.20+.12*rnd(),edge,alpha:pass?.94:.84});
  }
 }
 strokes.sort((a,b)=>a.start-b.start);
 const mw=Math.min(360,w),mh=Math.round(mw*h/w);
 const source=makeCanvas(w,h),sc=source.getContext('2d');sc.fillStyle=ground;sc.fillRect(0,0,w,h);cover(sc,img,w,h);
 const blur=makeCanvas(mw,mh),bc=blur.getContext('2d');bc.fillStyle=ground;bc.fillRect(0,0,mw,mh);bc.filter='blur('+Math.round(mw*.035)+'px)';bc.drawImage(source,-mw*.025,-mh*.025,mw*1.05,mh*1.05);bc.filter='none';
 const p={ground,source,blur,mw,mh,blooms,strokes,mask:makeCanvas(mw,mh),settled:makeCanvas(mw,mh),bloomMask:makeCanvas(mw,mh),layer:makeCanvas(w,h),scene:makeCanvas(w,h),last:-1,done:new Set()};
 map.set(key,p);if(map.size>2)map.delete(map.keys().next().value);return p;
}
function stamp(c,s,p,mw,mh){
 const a=ease(p);if(a<=0)return;
 c.save();c.translate(s.x*mw,s.y*mh);c.rotate(s.angle);
 const rx=s.rx*mw,ry=s.ry*mw,edge=s.edge;
 // Grow the brush mark from its leading edge, with an uneven bristle contour.
 c.translate(-rx*(1-a),0);c.scale(Math.max(.03,a),.55+.45*a);
 c.globalAlpha=s.alpha*ease(p*1.8);
 c.fillStyle='#fff';c.beginPath();
 for(let j=0;j<9;j++){const x=-rx+j*rx/4,y=-ry*edge[j]*Math.sin(Math.PI*(j+.2)/8.4)**.35;j?c.lineTo(x,y):c.moveTo(x,y);}
 for(let j=8;j>=0;j--){const x=-rx+j*rx/4,y=ry*edge[8-j]*Math.sin(Math.PI*(j+.2)/8.4)**.35;c.lineTo(x,y);}
 c.closePath();c.fill();
 // Fine tapered bristle ridges follow the same direction.
 c.globalAlpha*=.52;c.lineWidth=Math.max(.6,ry*.12);c.lineCap='round';c.strokeStyle='#fff';
 for(let j=0;j<3;j++){const yy=(j-1)*ry*.56;c.beginPath();c.moveTo(-rx*.88,yy);c.quadraticCurveTo(0,yy+ry*.12,rx*(.85+edge[j]*.13),yy*.8);c.stroke();}
 c.restore();
}
function maskedLayer(ctx,p,src,mask,alpha=1){
 const c=p.layer.getContext('2d');c.clearRect(0,0,p.layer.width,p.layer.height);c.globalCompositeOperation='source-over';c.drawImage(src,0,0,p.layer.width,p.layer.height);c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0,p.layer.width,p.layer.height);c.globalCompositeOperation='source-over';ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(p.layer,0,0);ctx.restore();
}
function drawVideoScene(ctx,video,w,h){
 const rect=imageRect(video,w,h);
 ctx.save();ctx.globalAlpha=1;
 ctx.fillStyle='#27374a';ctx.fillRect(0,0,w,h);
 if($('fitMode').value==='contain'&&(rect.width<w-1||rect.height<h-1)){
  ctx.save();ctx.filter='blur('+Math.max(12,Math.round(Math.min(w,h)*.07))+'px) brightness(.6)';
  cover(ctx,video,w,h);ctx.restore();
 }
 if($('fitMode').value==='cover')cover(ctx,video,w,h);
 else ctx.drawImage(video,rect.x,rect.y,rect.width,rect.height);
 ctx.restore();
}
function drawScene(ctx,img,index,local,w,h){
 if(img?.tagName==='VIDEO'){drawVideoScene(ctx,img,w,h);return;}
 const rect=imageRect(img,w,h);
 const iw=Math.max(2,Math.round(rect.width)),ih=Math.max(2,Math.round(rect.height));
 const p=paintingPlan(img,index,iw,ih),c=p.scene.getContext('2d'),reveal=revealOn(),q=reveal?clamp(local/REVEAL,0,1):1,{mw,mh}=p;
 c.globalAlpha=1;c.fillStyle=p.ground;c.fillRect(0,0,w,h);
 if(reveal&&q<1){
  c.globalAlpha=.20+.47*ease(q/.7);c.drawImage(p.blur,0,0,w,h);c.globalAlpha=1;
  const bc=p.bloomMask.getContext('2d');bc.clearRect(0,0,mw,mh);
  for(const b of p.blooms){const t=ease((q-b.start)/b.dur);if(t<=0)continue;
   const x=b.x*mw,y=b.y*mh,r=b.r*mw*(.15+.85*t),grad=bc.createRadialGradient(x,y,0,x,y,r);
   grad.addColorStop(0,'rgba(255,255,255,'+(.94*t)+')');grad.addColorStop(.42,'rgba(255,255,255,'+(.75*t)+')');grad.addColorStop(1,'rgba(255,255,255,0)');bc.fillStyle=grad;bc.fillRect(x-r,y-r,2*r,2*r);
  }
  maskedLayer(c,p,p.blur,p.bloomMask,.88);
  const mc=p.mask.getContext('2d'),dc=p.settled.getContext('2d');
  if(q<p.last){dc.clearRect(0,0,mw,mh);p.done.clear();}
  mc.clearRect(0,0,mw,mh);
  for(let i=0;i<p.strokes.length;i++){const s=p.strokes[i];if(s.start>=q)break;const t=(q-s.start)/s.dur;if(t>=1&&!p.done.has(i)){stamp(dc,s,1,mw,mh);p.done.add(i);}}
  mc.drawImage(p.settled,0,0);
  for(let i=0;i<p.strokes.length;i++){const s=p.strokes[i];if(s.start>=q)break;if(!p.done.has(i))stamp(mc,s,(q-s.start)/s.dur,mw,mh);}
  p.last=q;maskedLayer(c,p,p.source,p.mask);
  // The final fine details settle continuously, with no sudden jump.
  c.globalAlpha=ease((q-.78)/.22);c.drawImage(p.source,0,0);c.globalAlpha=1;
 }else{
  c.drawImage(p.source,0,0);
  // A restrained, source-derived shimmer: no particles or added shapes.
  const hold=reveal?(local-REVEAL):local,amount=.07*ease(Math.max(0,hold)/.65);
  c.globalAlpha=amount*(.5+.5*Math.sin(hold*1.8));
  c.drawImage(p.source,Math.sin(hold*1.5)*w*.0015,Math.cos(hold*1.2)*h*.0008,w,h);c.globalAlpha=1;
 }
 ctx.save();
 ctx.fillStyle=p.ground;ctx.fillRect(0,0,w,h);
 ctx.drawImage(p.scene,rect.x,rect.y,rect.width,rect.height);
 ctx.restore();
}
function drawFrame(ctx,t,w,h,current,previous){
 const {idx,local}=locateTime(t);
 ctx.save();ctx.globalAlpha=1;
 if(previous&&idx>0&&local<FADE){
  drawScene(ctx,previous,idx-1,clipDuration(images[idx-1]),w,h);
  const a=clamp(local/FADE,0,1);ctx.globalAlpha=a*a*(3-2*a);
  drawScene(ctx,current,idx,local,w,h);
 }else drawScene(ctx,current,idx,local,w,h);
 ctx.restore();
}
async function getImage(index){
 const item=images[index];if(!item)throw Error('Missing media '+(index+1));
 if(isVideo(item))return item.element;
 const id=item.id;
 if(cache.has(id)){const value=cache.get(id);cache.delete(id);cache.set(id,value);return value;}
 const promise=new Promise((resolve,reject)=>{
  const img=new Image();img.decoding='async';
  img.onload=()=>{item.width=img.naturalWidth;item.height=img.naturalHeight;resolve(img);};img.onerror=()=>reject(Error('Cannot read '+item.name));img.src=item.url;
 });
 cache.set(id,promise);
 if(cache.size>MAX_CACHED)cache.delete(cache.keys().next().value);
 try{return await promise;}catch(e){cache.delete(id);throw e;}
}
function waitForMedia(el,event,timeout=15000){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>done(Error('Video '+event+' timed out')),timeout);
  const good=()=>done(),bad=()=>done(Error('Unsupported video codec or damaged file'));
  function done(err){clearTimeout(timer);el.removeEventListener(event,good);el.removeEventListener('error',bad);err?reject(err):resolve();}
  el.addEventListener(event,good,{once:true});el.addEventListener('error',bad,{once:true});
 });
}
async function prepareClip(index,local,forExport=false){
 const item=images[index],media=await getImage(index);
 if(!isVideo(item)){if(activeVideo&&!forExport){activeVideo.pause();activeVideo=null;}return media;}
 const target=clamp(local,0,Math.max(0,item.duration-.05));
 const diff=Math.abs(media.currentTime-target);
 if(forExport||!playing){
  media.pause();
  if(diff>.018){
   const done=waitForMedia(media,'seeked',20000);media.currentTime=target;await done;
  }
  if(media.readyState<2)await waitForMedia(media,'loadeddata',20000);
 }else{
  if(activeVideo!==media){
   if(activeVideo)activeVideo.pause();activeVideo=media;
   if(diff>.14){const done=waitForMedia(media,'seeked',20000);media.currentTime=target;await done;}
   await media.play().catch(()=>{});
  }else if(diff>.3){media.currentTime=target;}
  if(media.readyState<2)await waitForMedia(media,'loadeddata',20000);
 }
 return media;
}
function makeTile(item,index){
 const tile=document.createElement('div');tile.className='tile';
 const photo=document.createElement('div');photo.className='photo';
 const img=document.createElement(isVideo(item)?'video':'img');img.src=item.url;
 if(isVideo(item)){img.muted=true;img.playsInline=true;img.preload='metadata';}
 else{img.alt='Artwork '+(index+1);img.loading='lazy';img.decoding='async';}
 const num=document.createElement('span');num.className='num';num.textContent='#'+(index+1);
 const zoom=document.createElement('button');zoom.className='zoom';zoom.textContent='🔍 Zoom';zoom.title='Magnify this image';zoom.onclick=()=>openMagnifier(index);
 photo.append(img,num,zoom);
 const type=document.createElement('span');type.className='media-kind';
 type.textContent=(isVideo(item)?'VIDEO · '+item.duration.toFixed(1)+'s':'IMAGE · '+SEGMENT+'s');
 photo.append(type);
 const name=document.createElement('span');name.className='name';name.title=item.name;name.textContent=item.name;
 const controls=document.createElement('div');controls.className='controls';
 const up=document.createElement('button');up.textContent='↑';up.title='Move earlier';up.disabled=index===0;up.onclick=()=>move(index,-1);
 const down=document.createElement('button');down.textContent='↓';down.title='Move later';down.disabled=index===images.length-1;down.onclick=()=>move(index,1);
 const del=document.createElement('button');del.textContent='✕';del.title='Remove artwork';del.onclick=()=>removeImage(index);
 controls.append(up,down,del);tile.append(photo,name,controls);return tile;
}
function renderGallery(){
 const gallery=$('gallery');gallery.replaceChildren();
 if(!images.length){const empty=document.createElement('div');empty.className='empty';empty.style.gridColumn='1/-1';empty.textContent='Your uploaded images will appear here.';gallery.append(empty);return;}
 const frag=document.createDocumentFragment();images.forEach((im,i)=>frag.append(makeTile(im,i)));gallery.append(frag);
}
function move(index,delta){
 const other=index+delta;if(other<0||other>=images.length)return;
 [images[index],images[other]]=[images[other],images[index]];
 stopPreview();previewTime=0;clearResult();renderGallery();updatePreview(0);
}
function removeImage(index){
 const item=images[index];if(!item)return;
 stopPreview();images.splice(index,1);if(item.element){item.element.pause();item.element.removeAttribute('src');item.element.load();}URL.revokeObjectURL(item.url);cache.delete(item.id);
 previewTime=0;clearResult();renderGallery();updatePreview(0);status('Removed media item. Duration: '+format(duration())+'.');
}
async function addFiles(fileList){
 if(exporting)return;
 const files=Array.from(fileList).filter(f=>f.type.startsWith('image/')||f.type.startsWith('video/')||/\.(mp4|webm|mov|m4v)$/i.test(f.name));
 if(!files.length){status('Choose image/video files: JPG, PNG, MP4, WebM.','error');return;}
 stopPreview();clearResult();let added=0;const failed=[];
 for(const f of files){
  const url=URL.createObjectURL(f),kind=f.type.startsWith('image/')?'image':'video';
  const item={id:nextId++,kind,name:f.name,file:f,url,width:0,height:0,duration:0};
  if(kind==='video'){
   const v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;v.src=url;v.load();
   try{
    await waitForMedia(v,'loadedmetadata',18000);
    if(!(v.duration>0&&Number.isFinite(v.duration))||!v.videoWidth||!v.videoHeight)throw Error('bad video metadata');
    item.duration=v.duration;item.width=v.videoWidth;item.height=v.videoHeight;item.element=v;
   }catch(e){URL.revokeObjectURL(url);failed.push(f.name+': '+e.message);continue;}
  }else{
   try{const img=new Image();img.src=url;await img.decode();item.width=img.naturalWidth;item.height=img.naturalHeight;}
   catch(e){URL.revokeObjectURL(url);failed.push(f.name+': unsupported image');continue;}
  }
  images.push(item);added++;
 }
 renderGallery();updatePreview(0);
 status((added?'Added '+added+' file(s) · '+format(duration())+' total. ':'')+(failed.length?'Not imported: '+failed.join('; '):''),failed.length?'review':'success');
}
$('addBtn').onclick=()=>$('files').click();
$('files').onchange=e=>{addFiles(e.target.files);e.target.value='';};
const drop=$('drop');
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag');});
drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');addFiles(e.dataTransfer.files);});
$('clearAll').onclick=()=>{
 if(!confirm('Remove all '+images.length+' media items from this project?'))return;
 stopPreview();for(const item of images){if(item.element){item.element.pause();item.element.removeAttribute('src');item.element.load();}URL.revokeObjectURL(item.url);}images.length=0;cache.clear();
 clearResult();previewTime=0;renderGallery();updatePreview(0);status('All artworks removed.');
};
$('trackBtn').onclick=()=>$('track').click();
$('track').onchange=e=>{
 const f=e.target.files&&e.target.files[0];if(!f)return;
 stopPreview();if(trackURL)URL.revokeObjectURL(trackURL);
 trackFile=f;trackURL=URL.createObjectURL(f);audioPreview.src=trackURL;audioPreview.load();
 $('audioSettings').classList.remove('hidden');$('audioOffset').value='0';updateAudioSettings();$('trackName').textContent=f.name;$('removeTrack').classList.remove('hidden');clearResult();status('Soundtrack selected. Local AAC encoding is available with compatible H.264 export.');e.target.value='';
};
$('removeTrack').onclick=()=>{
 stopPreview();if(trackURL)URL.revokeObjectURL(trackURL);trackURL=null;trackFile=null;
 audioPreview.removeAttribute('src');audioPreview.load();$('audioSettings').classList.add('hidden');$('trackName').textContent='No track selected. The export will be silent.';$('removeTrack').classList.add('hidden');clearResult();
};
$('play').onclick=async()=>{
 if(playing){stopPreview();return;}
 if(!images.length)return;
 if(previewTime>=duration()-.03)updatePreview(0);
 playing=true;playStart=performance.now()-previewTime*1000;$('play').textContent='❚❚ Pause';
 if(trackURL)syncAudio();
 const loop=now=>{
  if(!playing)return;
  const t=(now-playStart)/1000;
  if(t>=duration()){stopPreview();updatePreview(duration()-.0001);return;}
  updatePreview(t);if(trackURL)syncAudio();rafId=requestAnimationFrame(loop);
 };
 rafId=requestAnimationFrame(loop);
};
$('seek').oninput=e=>{
 const wasPlaying=playing;stopPreview();updatePreview(Number(e.target.value));
 if(wasPlaying)$('play').click();
};
// Magnifier: image list navigation, zoom slider/wheel/double-click, drag-to-pan.
let magnifierIndex=0,zoom=1,panX=0,panY=0,dragging=false,lastX=0,lastY=0;
function applyZoom(){
 for(const id of ['modalImage','modalVideo'])$(id).style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')';
 $('zoomSlider').value=String(zoom);$('zoomText').textContent=Math.round(zoom*100)+'%';
}
function setZoom(value){zoom=clamp(value,1,8);if(zoom===1){panX=0;panY=0;}applyZoom();}
function openMagnifier(index){
 if(!images.length)return;
 magnifierIndex=clamp(index,0,images.length-1);
 $('modalVideo').pause();
 const item=images[magnifierIndex];
 if(isVideo(item)){
  $('modalImage').classList.add('hidden');$('modalVideo').classList.remove('hidden');
  $('modalVideo').src=item.url;$('modalVideo').load();
 }else{
  $('modalVideo').classList.add('hidden');$('modalImage').classList.remove('hidden');
  $('modalImage').src=item.url;
 }
 $('modalTitle').textContent=(magnifierIndex+1)+' / '+images.length+' · '+images[magnifierIndex].name;
 $('modal').classList.remove('hidden');document.body.style.overflow='hidden';setZoom(1);
 $('modalPrev').disabled=magnifierIndex===0;$('modalNext').disabled=magnifierIndex===images.length-1;
}
function closeMagnifier(){$('modalVideo').pause();$('modal').classList.add('hidden');document.body.style.overflow='';}
function stepMagnifier(n){openMagnifier(magnifierIndex+n);}
$('modalClose').onclick=closeMagnifier;$('modalPrev').onclick=()=>stepMagnifier(-1);$('modalNext').onclick=()=>stepMagnifier(1);
$('modalFit').onclick=()=>setZoom(1);$('minus').onclick=()=>setZoom(zoom/1.25);$('plus').onclick=()=>setZoom(zoom*1.25);
$('zoomSlider').oninput=e=>setZoom(Number(e.target.value));
$('modalStage').addEventListener('wheel',e=>{e.preventDefault();setZoom(zoom*(e.deltaY<0?1.12:1/1.12));},{passive:false});
$('modalStage').addEventListener('dblclick',e=>{e.preventDefault();setZoom(zoom>1?1:2.5);});
$('modalStage').addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;$('modalStage').setPointerCapture(e.pointerId);$('modalStage').classList.add('grabbing');});
$('modalStage').addEventListener('pointermove',e=>{if(!dragging||zoom<=1)return;panX+=e.clientX-lastX;panY+=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;applyZoom();});
for(const event of ['pointerup','pointercancel'])$('modalStage').addEventListener(event,()=>{dragging=false;$('modalStage').classList.remove('grabbing');});
document.addEventListener('keydown',e=>{
 if($('modal').classList.contains('hidden'))return;
 if(e.key==='Escape')closeMagnifier();if(e.key==='ArrowRight')stepMagnifier(1);if(e.key==='ArrowLeft')stepMagnifier(-1);
 if(e.key==='+'||e.key==='=')setZoom(zoom*1.25);if(e.key==='-')setZoom(zoom/1.25);
});
$('zoomCurrent').onclick=()=>openMagnifier(locateTime(previewTime).idx);
// MP4 encoding and verification.
const encoderSupport = async (width,height) => {
 if(typeof VideoEncoder==='undefined')return false;
 try{const r=await VideoEncoder.isConfigSupported({codec:'avc1.420028',width,height,framerate:FPS,bitrate:Math.round(width*height*FPS*.13),latencyMode:'realtime',avc:{format:'avc'}});return !!r.supported;}catch(_){return false;}
};
const aacSupport = async () => {
 if(typeof AudioEncoder==='undefined')return false;
 try{const r=await AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:160000});return !!r.supported;}catch(_){return false;}
};
async function decodeTrack(){
 if(!trackFile)return null;
 const ctx=new (window.AudioContext||window.webkitAudioContext)({sampleRate:48000});
 try{return await ctx.decodeAudioData(await trackFile.arrayBuffer());}finally{await ctx.close();}
}
function pcmGenerator(buffer,totalSeconds){
 const rate=48000,total=Math.round(totalSeconds*rate),length=buffer.length,srcRate=buffer.sampleRate,config=audioConfig();
 const srcL=buffer.getChannelData(0),srcR=buffer.getChannelData(Math.min(1,buffer.numberOfChannels-1));
 return {total,fill(start,n){
  const data=new Float32Array(n*2);
  for(let j=0;j<n;j++){
   const sec=(start+j)/rate,pos=audioPosition(sec,length/srcRate,config);
   if(pos===null)continue;
   const f=pos*srcRate,idx=Math.min(length-1,Math.floor(f)),idx2=config.loop?(idx+1)%length:Math.min(length-1,idx+1),frac=f-Math.floor(f),gain=audioGain(sec,length/srcRate,config,totalSeconds);
   data[j]=(srcL[idx]*(1-frac)+srcL[idx2]*frac)*gain;
   data[n+j]=(srcR[idx]*(1-frac)+srcR[idx2]*frac)*gain;
  }return data;
 }};
}
async function encodeAAC(muxer,buffer,totalSeconds){
 const rate=48000,pcm=pcmGenerator(buffer,totalSeconds),total=pcm.total;
 if(!window.FieldNoteAAC && await aacSupport()){
  let error=null;
  const enc=new AudioEncoder({output:(chunk,meta)=>muxer.addAudioChunk(chunk,meta),error:e=>{error=e;}});
  enc.configure({codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:2,bitrate:160000});
  try{for(let start=0;start<total;start+=1024){
   if(cancelRequested)throw Error('Export cancelled');if(error)throw error;
   const n=Math.min(1024,total-start),data=pcm.fill(start,n);
   const chunk=new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(start*1e6/rate),data});
   enc.encode(chunk);chunk.close();if(enc.encodeQueueSize>25)await enc.flush();
   if(start%(1024*80)===0){progress(.82+.12*start/total);status('Encoding AAC soundtrack · '+Math.round(start/total*100)+'%');await sleep(0);}
  }await enc.flush();if(error)throw error;}finally{if(enc.state!=='closed')enc.close();}
 }else{
  const B=window.FieldNoteAAC;if(!B)throw Error('AAC software encoder unavailable');
  B.registerAacEncoder();
  let first=null,packets=0;
  const target=new B.BufferTarget(),output=new B.Output({format:new B.Mp4OutputFormat(),target});
  const source=new B.AudioSampleSource({codec:'aac',bitrate:160000,onEncodedPacket:(packet,meta)=>{
   if(first===null)first=packet.timestamp;
   muxer.addAudioChunkRaw(packet.data,'key',Math.max(0,Math.round((packet.timestamp-first)*1e6)),Math.round(packet.duration*1e6),meta);packets++;
  }});
  output.addAudioTrack(source);await output.start();
  try{
   for(let start=0;start<total;start+=8192){
    if(cancelRequested)throw Error('Export cancelled');
    const n=Math.min(8192,total-start),data=pcm.fill(start,n);
    const sample=new B.AudioSample({format:'f32-planar',sampleRate:rate,numberOfChannels:2,timestamp:start/rate,data});
    try{await source.add(sample);}finally{sample.close();}
    if(start%(8192*8)===0){progress(.82+.12*start/total);status('Encoding AAC soundtrack locally · '+Math.round(start/total*100)+'%');await sleep(0);}
   }
   source.close();await output.finalize();if(!packets)throw Error('No AAC packets produced');
  }catch(e){try{await output.cancel();}catch(_){}throw e;}
 }
}
// v20.1: prefer Chrome's software H.264 encoder; some Windows hardware encoders reject canvas frames ("Unexpected frame format").
async function pickVideoConfig(width,height,bitrate){
 const base={codec:'avc1.420028',width,height,framerate:FPS,bitrate,latencyMode:'realtime',avc:{format:'avc'}};
 for(const hw of ['prefer-software','no-preference']){
  const c={...base,hardwareAcceleration:hw};
  try{const r=await VideoEncoder.isConfigSupported(c);if(r&&r.supported)return c;}catch(_){}
 }
 return base;
}
async function webCodecsMP4(width,height,hasAudio){
 const {Muxer,ArrayBufferTarget}=window.MP4Tools;
 const total=duration(),totalFrames=Math.ceil(total*FPS);
 const target=new ArrayBufferTarget();
 const muxer=new Muxer({target,video:{codec:'avc',width,height,frameRate:FPS},...(hasAudio?{audio:{codec:'aac',sampleRate:48000,numberOfChannels:2}}:{}),fastStart:'in-memory'});
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
 let error=null;
 const bitrate=Math.round(width*height*FPS*.15);
 const encoder=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{error=e;}});
 encoder.configure(await pickVideoConfig(width,height,bitrate));
 try{
  for(let frame=0;frame<totalFrames;frame++){
   if(cancelRequested)throw Error('Export cancelled');
   if(error)throw error;
   const t=frame/FPS,{idx,local}=locateTime(t);
   const current=await prepareClip(idx,local,true);
   const prev=idx>0&&local<FADE?await prepareClip(idx-1,clipDuration(images[idx-1])-.05,true):null;
   drawFrame(ctx,t,width,height,current,prev);
   const vf=new VideoFrame(ctx.getImageData(0,0,width,height).data,{format:'RGBX',codedWidth:width,codedHeight:height,timestamp:Math.round(frame*1e6/FPS),duration:Math.round(1e6/FPS)});
   encoder.encode(vf,{keyFrame:frame%(FPS*2)===0});vf.close();
   if(encoder.encodeQueueSize>8)await encoder.flush();
   if(frame%12===0){progress(.8*frame/totalFrames);status('Rendering media · item '+(idx+1)+' / '+images.length+' · '+Math.round(frame/totalFrames*100)+'%');await sleep(0);}
  }
  await encoder.flush();if(error)throw error;
 }finally{if(encoder.state!=='closed')encoder.close();}
 if(hasAudio){status('Preparing soundtrack…');const decoded=await decodeTrack();if(!decoded)throw Error('Soundtrack missing');await encodeAAC(muxer,decoded,total);}
 if(cancelRequested)throw Error('Export cancelled');
 status('Finalizing compatible MP4…');progress(.96);muxer.finalize();
 return new Blob([target.buffer],{type:'video/mp4'});
}
async function mediaRecorderMP4(width,height){
 if(typeof MediaRecorder==='undefined'||!HTMLCanvasElement.prototype.captureStream)throw Error('This browser cannot export MP4. Open the HTML file in current Chrome or Edge.');
 const mime=['video/mp4;codecs=avc1.42E01E','video/mp4;codecs=avc1.420028','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
 if(!mime)throw Error('This browser does not provide H.264 MP4 recording. Try Chrome or Edge on a desktop.');
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false}),stream=canvas.captureStream(0),track=stream.getVideoTracks()[0];
 const parts=[],recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.round(width*height*FPS*.15)});
 let recError=null;
 recorder.ondataavailable=e=>{if(e.data&&e.data.size)parts.push(e.data);};
 recorder.onerror=e=>{recError=e.error||Error('MediaRecorder failed');};
 const stopped=new Promise((resolve,reject)=>{recorder.onstop=resolve;});
 recorder.start(1000);
 const start=performance.now(),totalFrames=duration()*FPS;
 try{
  for(let frame=0;frame<totalFrames;frame++){
   if(cancelRequested)throw Error('Export cancelled');
   if(recError)throw recError;
   const t=frame/FPS,{idx,local}=locateTime(t);
   const current=await prepareClip(idx,local,true);
   const prev=idx>0&&local<FADE?await prepareClip(idx-1,clipDuration(images[idx-1])-.05,true):null;
   drawFrame(ctx,t,width,height,current,prev);
   track.requestFrame();
   if(frame%12===0){progress(.85*frame/totalFrames);status('Real-time MP4 recording · '+format(t)+' / '+format(duration())+' (keep this tab visible)');}
   await sleep(Math.max(0,start+(frame+1)*1000/FPS-performance.now()));
  }
  await sleep(80);recorder.stop();await stopped;
  if(recError)throw recError;
  return new Blob(parts,{type:'video/mp4'});
 }finally{
  if(recorder.state!=='inactive'){recorder.stop();await stopped.catch(()=>{});}
  stream.getTracks().forEach(t=>t.stop());
 }
}
function once(el,name,timeout=15000){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(Error('Timed out waiting for '+name)),timeout);
  const onEvent=()=>finish(),onError=()=>finish(Error('Video could not be decoded'));
  function finish(err){clearTimeout(timer);el.removeEventListener(name,onEvent);el.removeEventListener('error',onError);err?reject(err):resolve();}
  el.addEventListener(name,onEvent,{once:true});el.addEventListener('error',onError,{once:true});
 });
}
// Compare the MP4 against the exact painterly frame the editor rendered,
// not a raw source photo with a potentially different underpainting or alpha treatment.
function compareRenderedFrame(video,img,index,t){
 const scale=192/Math.max(video.videoWidth,video.videoHeight);
 const w=Math.max(48,Math.round(video.videoWidth*scale)),h=Math.max(48,Math.round(video.videoHeight*scale));
 const actual=makeCanvas(w,h),expected=makeCanvas(w,h);
 const ac=actual.getContext('2d',{willReadFrequently:true});
 const ec=expected.getContext('2d',{willReadFrequently:true,alpha:false});
 ac.drawImage(video,0,0,w,h);
 drawFrame(ec,t,w,h,img,null);
 const ap=ac.getImageData(0,0,w,h).data,bp=ec.getImageData(0,0,w,h).data;
 let total=0,inside=0,n=0;
 const rect=imageRect(img,w,h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),err=Math.abs(ap[i]-bp[i])+Math.abs(ap[i+1]-bp[i+1])+Math.abs(ap[i+2]-bp[i+2]);
  total+=err;
  if(x>=rect.x&&x<rect.x+rect.width&&y>=rect.y&&y<rect.y+rect.height){inside+=err;n++;}
 }
 return {score:Math.max(total/(3*w*h),inside/(3*Math.max(1,n))),whole:total/(3*w*h),artwork:inside/(3*Math.max(1,n))};
}
// Some browsers dispatch seeked before decoded pixels are ready to draw.
// Wait briefly for a video frame callback and retry mismatches at nearby hold times.
async function seekDecodedFrame(video,time){
 const t=clamp(time,0,Math.max(0,video.duration-.1));
 if(Math.abs(video.currentTime-t)>.0005){
  const seek=once(video,'seeked',25000);video.currentTime=t;await seek;
 }
 if(video.readyState<2)await once(video,'loadeddata',25000);
 if(typeof video.requestVideoFrameCallback==='function'){
  await Promise.race([
   new Promise(resolve=>{
    const id=video.requestVideoFrameCallback(()=>resolve());
    setTimeout(()=>{try{video.cancelVideoFrameCallback(id);}catch(_){}resolve();},260);
   }),
   sleep(300)
  ]);
 }else await sleep(60);
}
async function verifyMP4(blob){
 const url=URL.createObjectURL(blob),video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.preload='auto';
 const issues=[];let poster=null,decoded=0;
 try{
  const metadata=once(video,'loadedmetadata',30000);
  video.src=url;video.load();await metadata;
  if(!video.videoWidth||!video.videoHeight)throw Error('MP4 has no decodable video dimensions.');
  const {width,height}=getOutputSize();
  if(video.videoWidth!==width||video.videoHeight!==height)throw Error('MP4 has incorrect dimensions ('+video.videoWidth+'×'+video.videoHeight+' instead of '+width+'×'+height+').');
  if(!Number.isFinite(video.duration)||Math.abs(video.duration-duration())>Math.max(.65,duration()*.025))throw Error('MP4 duration differs from the expected '+format(duration())+'.');
  const total=images.length;
  for(let i=0;i<total;i++){
   if(cancelRequested)throw Error('Export cancelled');
   const span=clipDuration(images[i]),base=clipStart(i);
   const mid=base+(isVideo(images[i])?Math.min(Math.max(.11,span*.5),Math.max(.11,span-.12)):(revealOn()?REVEAL+Math.min(1,(SEGMENT-REVEAL)*.25):Math.min(1,SEGMENT*.25)));
   const img=await getImage(i);
   let best=Infinity;
   for(const shift of [0,.35,.7]){
    const t=Math.min(base+span-.07,mid+shift);
    if(isVideo(images[i]))await prepareClip(i,t-base,true);
    await seekDecodedFrame(video,t);
    const result=compareRenderedFrame(video,img,i,t);
    if(Number.isFinite(result.score))best=Math.min(best,result.score);
    if(best<=42)break;
   }
   if(best>42){
    issues.push({image:i+1,score:Number.isFinite(best)?Number(best.toFixed(1)):null});
   }else decoded++;
   if(i===0){
    const t=Math.min(base+span-.07,mid);
    await seekDecodedFrame(video,t);
    const c=makeCanvas(Math.max(2,Math.round(video.videoWidth*384/Math.max(video.videoWidth,video.videoHeight))),Math.max(2,Math.round(video.videoHeight*384/Math.max(video.videoWidth,video.videoHeight))));
    c.getContext('2d').drawImage(video,0,0,c.width,c.height);
    poster=c.toDataURL('image/jpeg',.82);
   }
   progress(.96+.04*(i+1)/total);
   if(i%5===0||i===total-1){status('MP4 check · media '+(i+1)+' / '+total+(best>42?' · needs review':' · matched'));await sleep(0);}
  }
  return {url,poster,width:video.videoWidth,height:video.videoHeight,seconds:video.duration,issues,decoded};
 }catch(e){
  // If metadata is valid but this browser cannot decode or check a sample,
  // preserve valid encoded output for the user to inspect, never call it verified.
  if(video.videoWidth>0&&video.videoHeight>0&&Number.isFinite(video.duration)&&video.duration>0
     &&!cancelRequested){
   return {url,poster,width:video.videoWidth,height:video.videoHeight,seconds:video.duration,issues:[{error:e.message||String(e)}],decoded};
  }
  URL.revokeObjectURL(url);throw e;
 }finally{video.pause();video.removeAttribute('src');video.load();}
}
async function startExport(){
 if(exporting||!images.length)return;
 stopPreview();clearResult();exporting=true;cancelRequested=false;setEditingEnabled(false);
 $('cancel').classList.remove('hidden');$('export').disabled=true;
 await getImage(0);const {width,height}=getOutputSize();
 let audioIncluded=false,blob=null;
 try{
  const canWebCodecs=await encoderSupport(width,height);
  const canAAC=trackFile&&canWebCodecs&&(!!window.FieldNoteAAC||await aacSupport());
  if(trackFile&&!canAAC){
   if(!confirm('This browser cannot encode AAC audio in the selected export mode. Continue with a VIDEO-ONLY MP4? Choose Cancel to keep your soundtrack and try current Chrome/Edge on a desktop.'))throw Error('Export cancelled to preserve your soundtrack choice.');
  }
  audioIncluded=!!canAAC;
  status('Preparing '+images.length+' images · '+format(duration())+' video · '+width+'×'+height+'…');
  blob=canWebCodecs?await webCodecsMP4(width,height,audioIncluded):await mediaRecorderMP4(width,height);
  if(!blob.size||blob.size<1000)throw Error('MP4 recording was empty.');
  if(cancelRequested)throw Error('Export cancelled');
  status('Checking decoded MP4 against the selected images and video clips…');
  const verified=await verifyMP4(blob);
  exportURL=verified.url;
  $('player').src=exportURL;if(verified.poster)$('player').poster=verified.poster;
  $('download').href=exportURL;$('download').download='Field_Note_'+images.length+'_Mixed_Media_'+Math.round(duration())+'s.mp4';
  exportVerified=verified.issues.length===0;
  $('resultHeading').textContent=exportVerified?'Verified MP4 film':'MP4 ready · review video before use';
  const review=verified.issues.map(e=>e.error||('Image '+e.image+' difference '+e.score)).join('; ');
  $('resultNote').textContent=(exportVerified?('All '+images.length+' media items verified.'):('Verification needs review: '+review+'.'))+' '+format(Math.round(verified.seconds))+' · '+verified.width+'×'+verified.height+' · '+(audioIncluded?'AAC soundtrack included':'Video-only MP4; original video audio muted')+' · '+(blob.size/1048576).toFixed(1)+' MB. Preview and download refer to the same MP4.';
  $('result').classList.remove('hidden');
  status(exportVerified?('Export verified: all '+images.length+' media items match the MP4.'):('MP4 created, but image check was inconclusive ('+review+'). Watch the preview before using the download.'),exportVerified?'success':'review');progress(1);
 }catch(e){progress(0);status(e.message||String(e),'error');}
 finally{exporting=false;cancelRequested=false;$('cancel').classList.add('hidden');setEditingEnabled(true);updateStats();}
}
$('export').onclick=startExport;
$('cancel').onclick=()=>{cancelRequested=true;status('Cancelling after the current frame…');};
window.addEventListener('beforeunload',()=>{stopPreview();images.forEach(i=>{if(i.element){i.element.pause();i.element.removeAttribute('src');}URL.revokeObjectURL(i.url);});if(trackURL)URL.revokeObjectURL(trackURL);if(exportURL)URL.revokeObjectURL(exportURL);});
refreshPreviewSize();drawEmpty();updateStats();window.__fieldNoteQA={get clips(){return images.map(i=>({type:i.kind,duration:clipDuration(i),width:i.width,height:i.height}));},get videoCount(){return images.filter(isVideo).length;},get imageCount(){return images.length;},get duration(){return duration();},get exporting(){return exporting;},get verified(){return exportVerified;},get hasResult(){return !$('result').classList.contains('hidden');},renderAt:t=>updatePreview(t),get dimensions(){return getOutputSize();},rectFor:(i,w,h)=>imageRect(images[i]||{width:w,height:h},w,h)};
})();
