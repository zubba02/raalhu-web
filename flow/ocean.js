(()=>{
 const by=id=>document.getElementById(id),stage=by('stage'),media=by('flmedia'),reduced=matchMedia('(prefers-reduced-motion: reduce)'),root=document.documentElement;
 let controller,blob,video,src,frame,progress=0,lead=0,drifting=false;
 const clamp=x=>Math.min(1,Math.max(0,x));
 function seek(){
  if(!video||!Number.isFinite(video.duration)||video.seeking)return;
  if(drifting)return;
  const target=Math.round(lead*24+(287-lead*24)*progress)/24;
  if(Math.abs(video.currentTime-target)>.019)video.currentTime=target;
 }
 function render(){
  frame=0;
  const width=stage.clientWidth,height=stage.clientHeight,ratio=width/height,portrait=ratio<=1;
  const key=(root.dataset.theme==='light'?'day':'night')+(portrait?1:0);
  progress=reduced.matches?0:clamp(-by('journey').getBoundingClientRect().top/Math.max(1,by('journey').offsetHeight-height)*1.10);
  if(drifting && (progress>0 || src!==key)){
   drifting=false;video.pause();lead=Math.min(1.95,video.currentTime);
  }
  if(src!==key){
   src=key;
   const v=document.createElement('video');
   v.muted=true;v.playsInline=true;v.preload='auto';v.disablePictureInPicture=true;
   v.poster='flow/'+key+'.jpg';
   // A brief swell, then the visitor controls the entire camera lift.
   v.oncanplay=()=>{
    v.oncanplay=null;
    if(video!==v||lead||progress||reduced.matches)return;
    drifting=true;
    const tick=()=>{
     if(!drifting||video!==v)return;
     if(v.currentTime>=1.92){v.pause();lead=1.92;drifting=false;seek()}
     else requestAnimationFrame(tick);
    };
    v.play().then(tick).catch(()=>{if(video===v){drifting=false;seek()}});
   };
   v.onloadedmetadata=v.onseeked=()=>{if(video===v)seek()};
   media.style.backgroundImage='url(flow/'+key+'-end.jpg)';
   controller?.abort();
   if(blob)URL.revokeObjectURL(blob);
   controller=new AbortController();
   if(!reduced.matches){
    const url='flow/'+key+'.mp4';
    // Blob URLs support frame seeks even when the host ignores byte ranges.
    if(location.protocol==='file:')v.src=url;
    else fetch(url,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('media');return r.blob()}).then(file=>{
     if(video===v){blob=URL.createObjectURL(file);v.src=blob}
    }).catch(e=>{if(e.name!=='AbortError'&&video===v)v.src=url});
   }
   v.onerror=()=>{if(video===v){v.dataset.failed='true';queue()}};
   if(video){video.onloadedmetadata=video.onseeked=null;video.removeAttribute('src');video.load()}
   media.replaceChildren(v);video=v;
  }
  if(video.dataset.failed||video.readyState<2){
   const poster='flow/'+key+(progress>.55?'-map':'')+'.jpg';
   if(video.getAttribute('poster')!==poster)video.poster=poster;
  }
  const p=clamp((progress-.29)/.5),ease=p*p*(3-2*p);
  const aspect=portrait?720/1560:1.6;
  video.style.width=Math.min(width,height*aspect)+'px';video.style.height=Math.min(height,width/aspect)+'px';const scale=Math.max(ratio/aspect,aspect/ratio,1);
  video.style.transform='scale('+(scale+(Math.min(scale,portrait?1.05:1.09)-scale)*ease)+')';
  media.style.setProperty('--edge',Math.min(1,(scale-1)*6)*ease);
  function fade(id,a,dy){const el=by(id);el.style.opacity=a;el.style.transform='translateY('+dy+'px)';el.inert=a<.12}
  fade('opening',clamp(1-(progress-.09)*4.5),-progress*80);
  fade('skipflow',clamp(1-progress*5),0);
  fade('landing',clamp((progress-.68)*5),18*clamp(1-(progress-.68)*5));
  stage.classList.toggle('tall',portrait);
  seek();
 }
 const queue=()=>{if(!frame)frame=requestAnimationFrame(render)};
 addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);
 reduced.addEventListener('change',()=>{src=null;queue()});
 new MutationObserver(queue).observe(root,{attributes:true,attributeFilter:['data-theme']});
 render();
})();
