// The film runs once. Navigation and normal scrolling stay available throughout.
(()=>{
 const stage=document.querySelector('#stage'), media=document.querySelector('#flmedia');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const root=document.documentElement;
 const clamp=n=>Math.max(0,Math.min(1,n));
 let url,fetcher,current,key,t=0,frame=0,done=false;
 function show(id,opacity,y){
  const el=document.getElementById(id);
  el.style.opacity=opacity;el.style.transform='translateY('+y+'px)';
  el.inert=opacity<.15;
 }
 function paint(){
  const w=stage.clientWidth,h=stage.clientHeight,portrait=w<=h;
  const aspect=portrait?720/1560:1.6, scale=Math.max(w/h/aspect,h/w*aspect);
  const p=clamp((t-3.7)/5.7),ease=p*p*(3-2*p);
  // Keep the ends of the archipelago clear of the controls.
  const fit=Math.min(scale,portrait?(w/h>aspect?1.075:1.28):(w/h>aspect?1.16:1.10));
  media.style.setProperty('--daylight',clamp((t-6.5)/4));
  current.style.width=Math.min(w,h*aspect)+'px';
  current.style.height=Math.min(h,w/aspect)+'px';
  current.style.transform='scale('+(scale+(fit-scale)*ease)+')';
  media.style.setProperty('--edge',Math.min(1,(scale-fit)*18)*ease);
  const out=clamp((t-2.3)/1.6),enter=clamp((t-8.25)/1.8);
  show('opening',1-out,-out*28);
  show('landing',enter,22*(1-enter));
  stage.classList.toggle('map-view',enter>.4);
 }
 function tick(){
  if(!current.paused&&!current.seeking){t=current.currentTime;paint()}
  if(!current.paused)frame=requestAnimationFrame(tick);
 }
 function choose(){
  const next=(root.dataset.theme==='light'?'day':'night')+(stage.clientWidth<=stage.clientHeight?1:0)+(reduced.matches?'still':'');
  if(key===next){paint();return}
  key=next;cancelAnimationFrame(frame);
  fetcher?.abort();
  if(url){URL.revokeObjectURL(url);url=null}
  // Hold the outgoing frame until the replacement has decoded.
  const previous=current;
  if(previous)previous.pause();
  const base='flow/'+key.replace('still','');
  media.style.backgroundImage='url('+base+'-end.jpg)';
  const v=current=document.createElement('video');
  v.muted=true;v.defaultMuted=true;v.playsInline=true;v.disablePictureInPicture=true;
  v.setAttribute('playsinline','');v.setAttribute('muted','');v.preload='auto';
  const blend=previous&&t>0&&!done&&!reduced.matches;
  if(blend){
   previous.style.gridArea='1 / 1';v.style.gridArea='1 / 1';v.style.opacity=0;
   media.replaceChildren(previous,v);
   const reveal=()=>{
    if(current!==v)return;
    v.style.opacity=1;
    v.animate([{opacity:0},{opacity:1}],{duration:540,easing:'ease-in-out'}).finished.then(()=>previous.remove());
   };
   v.addEventListener('playing',reveal,{once:true});
  }else media.replaceChildren(v);
  if(reduced.matches){t=12;done=true}
  v.poster=base+(t>=7?'-map':'')+'.jpg';paint();
  if(reduced.matches||done)return;
  const fallback=()=>{if(current!==v)return;media.replaceChildren(v);v.style.opacity=1;v.pause();v.removeAttribute('src');v.poster=base+'-map.jpg';v.load();t=12;done=true;paint()};
  v.onended=()=>{if(current===v){done=true;t=12;paint()}};
  v.onerror=fallback;
  v.onplaying=()=>{if(current===v){cancelAnimationFrame(frame);tick()}};
  const start=t;
  v.onloadedmetadata=()=>{if(current===v&&start>0)v.currentTime=Math.min(start,v.duration-.05)};
  function play(source){
  if(current!==v)return;
  v.autoplay=true;v.src=source;
  v.play().catch(err=>{if(current===v&&err.name==='NotAllowedError'){
   const resume=()=>{if(current===v)v.play().catch(fallback)};
   stage.addEventListener('pointerdown',resume,{once:true});
  }});
  }
  // Native streaming for entry, seekable local buffer for a mid-film theme or orientation change.
  if(start>.05 && location.protocol!=='file:'){
   fetcher=new AbortController();
   fetch(base+'.mp4',{signal:fetcher.signal}).then(r=>{if(!r.ok)throw Error('video');return r.blob()}).then(b=>{
    if(current===v){url=URL.createObjectURL(b);play(url)}
   }).catch(e=>{if(e.name!=='AbortError')play(base+'.mp4')});
  }else play(base+'.mp4');
 }
 new ResizeObserver(choose).observe(stage);
 new MutationObserver(choose).observe(root,{attributes:true,attributeFilter:['data-theme']});
 reduced.addEventListener('change',choose);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!done&&!reduced.matches)current.play().catch(()=>{})});
 choose();
})();
