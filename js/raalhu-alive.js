/* Forecast motion only. No alternative map renderer. */
(() => {
'use strict';
const $=id=>document.getElementById(id),api=window.__raalhu;
if(!api||!$('pane')||!$('map'))return;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Exact readings remain exact; use short visual transitions rather than invented in-between numbers.
const pane=$('pane');let previous=null,previousAtoll=null;
new MutationObserver(()=>{const current=api.state.atoll;if(current&&previousAtoll&&current!==previousAtoll&&!reduced.matches)$('map').animate([{opacity:.72},{opacity:1}],{duration:320,easing:'ease-out'});previousAtoll=current;}).observe($('atollSel'),{childList:true});
new MutationObserver(()=>{for(const n of pane.querySelectorAll('.empty'))n.classList.toggle('reading-pending',n.textContent.startsWith('Reading the forecast'));}).observe(pane,{childList:true,subtree:true});
function animatePane(){const s=api.state, big=pane.querySelector('.big'), rose=pane.querySelector('.rose'), cur=(document.getElementById('dailyPanel')||pane).querySelector('.chart .cur');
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
function selection(){if(pulseFrame)cancelAnimationFrame(pulseFrame);pulseFrame=0;const s=api.state.sel,map=api.map();if(s!==oldSel){oldSel=s;if(s&&!reduced.matches){pulse=performance.now();ripple.hidden=false;}}if(!s||reduced.matches||performance.now()-pulse>820){ripple.hidden=true;return;}if(!map)return;const [x,y]=map.toScreen(s.x,s.y),t=clamp((performance.now()-pulse)/820,0,1);ripple.style.left=x+'px';ripple.style.top=y+'px';ripple.style.opacity=String(1-t);ripple.style.transform=`translate(-50%,-50%) scale(${1+t*1.4})`;pulseFrame=requestAnimationFrame(selection);}
new MutationObserver(selection).observe(pane,{childList:true,subtree:true});
// The original map uses its real clock and existing interpolation during playback.
})();
