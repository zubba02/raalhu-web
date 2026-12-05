/* Optional visual enhancements. No changes to decoding, forecast values or map layers. */
(() => {
'use strict';
const $=id=>document.getElementById(id), api=window.__raalhu;
if(!api||!$('terrainCanvas'))return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const stage=$('map').parentElement, canvas=$('terrainCanvas'), ctx=canvas.getContext('2d');
const terrain=$('terrainView'), status=$('terrainStatus'), tilt=$('terrainTilt');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let active=false, visible=true, frame=0, last=0, yaw=-.28, pitch=48, zoom=1, grid=null, bitmap=null, mesh=null, projected=null, cameraDirty=true, lastField=null;
const buffer=document.createElement('canvas'), bc=buffer.getContext('2d');
function notice(msg){if(status.textContent!==msg)status.textContent=msg;if(status.hidden!==!msg)status.hidden=!msg;}
function mode(on){
  active=on;stage.classList.toggle('terrain-active',on);terrain.hidden=!on;
  $('view2d').setAttribute('aria-pressed',String(!on));$('view3d').setAttribute('aria-pressed',String(on));
  $('map').inert=on;
  if(on){$('layerPicker').open=false;$('optPop').hidden=true;$('optBtn').setAttribute('aria-expanded','false');cameraDirty=true;resize();start();}
  else{cancelAnimationFrame(frame);frame=0;api.map()?.resize();}
}
$('view2d').onclick=()=>mode(false);$('view3d').onclick=()=>mode(true);
function resize(){if(!active)return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;const scale=Math.min(devicePixelRatio||1,1.5,1100/r.width);const w=Math.round(r.width*scale),h=Math.round(r.height*scale);if(canvas.width!==w||canvas.height!==h){canvas.width=buffer.width=w;canvas.height=buffer.height=h;cameraDirty=true;}start();}
new ResizeObserver(resize).observe(canvas);
if('IntersectionObserver'in window)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)start();}).observe(terrain);
function start(){if(active&&visible&&!document.hidden&&!frame)frame=requestAnimationFrame(loop);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else start();});
function setCamera(dy=0,dp=0,dz=1){yaw+=dy;pitch=clamp(pitch+dp,20,75);zoom=clamp(zoom*dz,.65,3);tilt.value=pitch;cameraDirty=true;start();}
$('terrainLeft').onclick=()=>setCamera(-.22);$('terrainRight').onclick=()=>setCamera(.22);$('terrainIn').onclick=()=>setCamera(0,0,1.25);$('terrainOut').onclick=()=>setCamera(0,0,.8);
$('terrainReset').onclick=()=>{yaw=-.28;pitch=48;zoom=1;setCamera();};tilt.oninput=()=>{pitch=+tilt.value;setCamera();};
const pointers=new Map();let pinch=0;
canvas.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);}});
canvas.addEventListener('pointermove',e=>{const old=pointers.get(e.pointerId);if(!old)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch>0)setCamera(0,0,d/pinch);pinch=d;}else setCamera((e.clientX-old[0])*.009,(e.clientY-old[1])*.22);});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{pointers.delete(e.pointerId);pinch=0;});
canvas.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();setCamera(0,0,Math.exp(-e.deltaY*.004));},{passive:false});
canvas.addEventListener('keydown',e=>{const args={ArrowLeft:[-.15],ArrowRight:[.15],ArrowUp:[0,4],ArrowDown:[0,-4],'+':[0,0,1.2],'=':[0,0,1.2],'-':[0,0,.83]}[e.key];if(args){e.preventDefault();e.stopPropagation();setCamera(...args);}else if(e.key===' ')e.stopPropagation();});
terrain.addEventListener('keydown',e=>{if(e.target!==canvas&&['ArrowLeft','ArrowRight',' ','+','=','-'].includes(e.key))e.stopPropagation();});
// Read exactly the published depth encoding used by the existing forecast engine.
function build(g,bmp){
 const max=64, nx=Math.max(3,Math.round(max*Math.min(1,g.nx/g.ny))),ny=Math.max(3,Math.round(max*Math.min(1,g.ny/g.nx)));
 const c=document.createElement('canvas');c.width=nx;c.height=ny;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;x.drawImage(bmp,0,0,nx,ny);const p=x.getImageData(0,0,nx,ny).data;
 const verts=[],faces=[],aspect=g.nx/g.ny,sx=Math.min(1,aspect),sy=Math.min(1,1/aspect);let wet=0;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=(j*nx+i)*4,d=p[k+2]===0?(p[k]*256+p[k+1])/10:null;const u=(i+.5)/nx,v=(j+.5)/ny;if(d!==null)wet++;verts.push({u,v,x:(u-.5)*sx,y:(v-.5)*sy,d,z:d===null?0:-Math.min(.38,Math.log1p(d)/Math.log(501)*.38)});}
 if(!wet)return null;
 for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+1,c=a+nx,d=c+1;for(const ids of [[a,b,d],[a,d,c]])if(ids.every(k=>verts[k].d!==null))faces.push(ids);}
 return {verts,faces,nx,ny,sx,sy};
}
function color(d,shade){const stops=[[0,[169,221,195]],[5,[82,187,176]],[25,[37,134,151]],[100,[27,78,120]],[500,[19,38,80]]];let i=1;while(i<stops.length-1&&d>stops[i][0])i++;const [a,A]=stops[i-1],[b,B]=stops[i],f=clamp((d-a)/(b-a),0,1);return `rgb(${A.map((v,k)=>Math.round(clamp((v+(B[k]-v)*f)*shade,0,255))).join(',')})`;}
function project(x,y,z){const a=Math.cos(yaw),b=Math.sin(yaw),r=x*a-y*b,q=x*b+y*a,t=pitch*Math.PI/180,scale=Math.min(canvas.width,canvas.height)*.83*zoom;return [canvas.width/2+r*scale,canvas.height*.47+(q*Math.sin(t)-z*Math.cos(t))*scale,q*Math.cos(t)+z*Math.sin(t)];}
function paintTerrain(){
 const w=canvas.width,h=canvas.height;bc.clearRect(0,0,w,h);const grad=bc.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#102e42');grad.addColorStop(1,'#071a2a');bc.fillStyle=grad;bc.fillRect(0,0,w,h);
 if(!mesh)return;projected=mesh.verts.map(v=>project(v.x,v.y,v.z));
 const faces=mesh.faces.map(ids=>({ids,depth:ids.reduce((s,k)=>s+projected[k][2],0)/3})).sort((a,b)=>a.depth-b.depth);
 for(const {ids} of faces){const a=mesh.verts[ids[0]],b=mesh.verts[ids[1]],c=mesh.verts[ids[2]],d=(a.d+b.d+c.d)/3,shade=clamp(1+(a.z-b.z)*12+(a.z-c.z)*5,.72,1.22);bc.fillStyle=color(d,shade);bc.strokeStyle=bc.fillStyle;bc.lineWidth=.65;bc.beginPath();ids.forEach((k,i)=>{const p=projected[k];i?bc.lineTo(p[0],p[1]):bc.moveTo(p[0],p[1]);});bc.closePath();bc.fill();bc.stroke();}
 // Outline only the modeled rectangular extent (not a fabricated coastline).
 bc.strokeStyle='#9bdbce55';bc.lineWidth=1;bc.setLineDash([4,5]);bc.beginPath();[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5],[-.5,-.5]].forEach(([u,v],i)=>{const p=project(u*mesh.sx,v*mesh.sy,0);i?bc.lineTo(p[0],p[1]):bc.moveTo(p[0],p[1]);});bc.stroke();bc.setLineDash([]);
 cameraDirty=false;
}
function fieldAt(f,u,v){const i=Math.floor(u*f.fw),j=Math.floor(v*f.fh);if(i<0||j<0||i>=f.fw||j>=f.fh)return null;const k=j*f.fw+i;return Number.isFinite(f.hs[k])?f.dir[k]:null;}
let seeds=[];
function particles(f,now){
 if(!f)return;if(lastField!==f){lastField=f;seeds=[];for(let j=1;j<15;j++)for(let i=1;i<15;i++){const u=(i+.23*(j%3))/15,v=(j+.15*(i%3))/15,dir=fieldAt(f,u,v);if(dir!==null)seeds.push({u,v,dir,phase:(i*17+j*13)%19/19});}}
 ctx.strokeStyle='#e1ffedaa';ctx.lineWidth=Math.max(1,canvas.width/750);ctx.lineCap='round';
 for(const s of seeds){const a=s.dir*Math.PI/180,dx=-Math.sin(a),dy=Math.cos(a),phase=reduced.matches?.5:(now*.00022+s.phase)%1,dist=(phase-.5)*.055,u=s.u+dx*dist/mesh.sx,v=s.v+dy*dist/mesh.sy,u2=u+dx*.014/mesh.sx,v2=v+dy*.014/mesh.sy;if(fieldAt(f,u,v)===null||fieldAt(f,u2,v2)===null)continue;const p=project((u-.5)*mesh.sx,(v-.5)*mesh.sy,.006),q=project((u2-.5)*mesh.sx,(v2-.5)*mesh.sy,.006);ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();}
}
function loop(now){frame=0;if(!active||!visible||document.hidden)return;frame=requestAnimationFrame(loop);if(now-last<65&&!cameraDirty)return;last=now;
 const g=api.state.grid,bmp=api.depthBitmap?.(),map=api.map();
 if(g!==grid||bmp!==bitmap){grid=g;bitmap=bmp;mesh=null;lastField=null;cameraDirty=true;if(g?.has_depth&&bmp){try{mesh=build(g,bmp);}catch(e){console.warn('3D depth unavailable',e);}}}
 if(!mesh){if(cameraDirty){paintTerrain();ctx.drawImage(buffer,0,0);cameraDirty=false;}notice(g?'3D depth is not available for this atoll. Switch to 2D Chart.':'Waiting for the model data. Switch to 2D Chart to check forecast availability.');return;}
 notice('');if(cameraDirty)paintTerrain();ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(buffer,0,0);
 const f=map?.fields?.get(Math.round(api.state.t));particles(f,now);
}
// Exact readings remain exact; use short visual transitions rather than invented in-between numbers.
const pane=$('pane');let previous=null,previousAtoll=null;
new MutationObserver(()=>{const current=api.state.atoll;if(current&&previousAtoll&&current!==previousAtoll&&!reduced.matches&&!active)$('map').animate([{opacity:.72},{opacity:1}],{duration:320,easing:'ease-out'});previousAtoll=current;}).observe($('atollSel'),{childList:true});
new MutationObserver(()=>{for(const n of pane.querySelectorAll('.empty'))n.classList.toggle('reading-pending',n.textContent.startsWith('Reading the forecast'));}).observe(pane,{childList:true,subtree:true});
function animatePane(){const s=api.state, big=pane.querySelector('.big'), rose=pane.querySelector('.rose'), cur=pane.querySelector('.chart .cur');
 const key=s.atoll+'|'+s.date+'|'+s.units+'|'+s.sel?.x+'|'+s.sel?.y+'|'+s.tab;
 const curr={key,number:big?.textContent,dir:pane.querySelector('.dirline span')?.textContent,cur:cur?.getAttribute('x1'),facts:[...pane.querySelectorAll('.facts dd')].map(n=>n.textContent)};
 if(!reduced.matches&&previous?.key===key){if(big&&previous.number!==undefined&&curr.number!==previous.number)big.animate([{opacity:.66,transform:'translateY(2px)'},{opacity:1,transform:'none'}],{duration:170,easing:'ease-out'});
  pane.querySelectorAll('.facts dd').forEach((n,i)=>{if(previous.facts[i]!==undefined&&n.textContent!==previous.facts[i])n.animate([{opacity:.65},{opacity:1}],{duration:170});});
  const a=parseFloat(previous.dir),b=parseFloat(curr.dir);if(rose&&Number.isFinite(a)&&Number.isFinite(b)&&a!==b){const diff=((a-b+540)%360)-180;rose.querySelectorAll('.arrow').forEach(n=>n.animate([{transform:`rotate(${diff}deg)`},{transform:'rotate(0deg)'}],{duration:170,easing:'ease-out'}));rose.querySelectorAll('.arrow').forEach(n=>{n.style.transformOrigin='46px 46px';});}
  const d=Number(previous.cur)-Number(curr.cur);if(cur&&previous.cur!=null&&Math.abs(d)>0&&Math.abs(d)<80){cur.animate([{transform:`translateX(${d}px)`},{transform:'none'}],{duration:130,easing:'ease-out'});}
 }
 previous=curr;
}
new MutationObserver(animatePane).observe(pane,{childList:true,subtree:true});
const ripple=document.createElement('div');ripple.className='selection-ripple';ripple.hidden=true;ripple.setAttribute('aria-hidden','true');$('map').append(ripple);
let oldSel=null, pulse=0, pulseFrame=0;
function selection(){if(pulseFrame)cancelAnimationFrame(pulseFrame);pulseFrame=0;const s=api.state.sel,map=api.map();if(s!==oldSel){oldSel=s;if(s&&!active&&!reduced.matches){pulse=performance.now();ripple.hidden=false;}}if(!s||active||reduced.matches||performance.now()-pulse>820){ripple.hidden=true;return;}if(!map)return;const [x,y]=map.toScreen(s.x,s.y),t=clamp((performance.now()-pulse)/820,0,1);ripple.style.left=x+'px';ripple.style.top=y+'px';ripple.style.opacity=String(1-t);ripple.style.transform=`translate(-50%,-50%) scale(${1+t*1.4})`;pulseFrame=requestAnimationFrame(selection);}
new MutationObserver(selection).observe(pane,{childList:true,subtree:true});
// The original map uses its real clock and existing interpolation during playback.
// Prevent keyboard shortcuts from hijacking the new view buttons.
$('view2d').parentElement.addEventListener('keydown',e=>{if([' ','ArrowLeft','ArrowRight','+','=','-'].includes(e.key))e.stopPropagation();});
})();
