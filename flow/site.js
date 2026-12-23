(()=>{
'use strict';
const root=document.documentElement, q=s=>document.querySelector(s), nav=q('#flowNav'), btn=q('#themeBtn'), menu=q('#flmenu'), tools=q('#flowLinks details');
function theme(){
 const light=root.dataset.theme==='light';
 btn.title=light?'Switch to night mode':'Switch to day mode';
 btn.setAttribute('aria-label',btn.title); 
 q('meta[name="theme-color"]')?.setAttribute('content',light?'#f4f8fd':'#050d1c');
}
theme();
new MutationObserver(theme).observe(root,{attributes:true,attributeFilter:['data-theme']});
btn.addEventListener('click',()=>{
 if(typeof btn.onclick==='function')return;
 root.dataset.theme=root.dataset.theme==='light'?'dark':'light';
 try{localStorage.setItem('raalhu-theme',root.dataset.theme)}catch{}
});
function sync(){try{let mode=localStorage.getItem('raalhu-theme');if(['light','dark'].includes(mode)&&mode!==root.dataset.theme)btn.click()}catch{}}
addEventListener('pageshow',sync);addEventListener('storage',sync);
function expand(open){menu.setAttribute('aria-label',open?'Close menu':'Menu');menu.setAttribute('aria-expanded',open);nav.classList.toggle('expanded',open);menu.textContent=open?'Close':'Menu';if(!open)tools.open=false}
menu.onclick=()=>expand(!nav.classList.contains('expanded'));
document.addEventListener('click',e=>{if(!nav.contains(e.target)||e.target.closest('#flowLinks a'))expand(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(tools.open){tools.open=false;tools.firstElementChild.focus()}else if(nav.classList.contains('expanded')){expand(false);menu.focus()}}});
nav.addEventListener('focusout',e=>{if(e.relatedTarget&&!nav.contains(e.relatedTarget))expand(false)});
function scroll(){nav.classList.toggle('scrolled',scrollY>24)}
addEventListener('scroll',scroll,{passive:true});scroll();
if(q('#directory')||q('#eventState')){
 const data=(key,done)=>{const tag=document.createElement('script');tag.src='data/'+key+'.js?t='+Date.now();tag.onload=()=>done(window.RAALHU_DATA?.[key]);tag.onerror=()=>done(null);document.head.append(tag)};
 const mvt=d=>new Intl.DateTimeFormat('en-GB',{timeZone:'Indian/Maldives',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(d)+' MVT';
 if(q('#directory'))data('index',idx=>{const date=Date.parse(idx?.updated);q('#indexTime').textContent=Number.isFinite(date)?'Index updated '+mvt(date):'Update time unavailable'});
 data('storm/index',idx=>{
 const now=Date.now(), events=(idx?.events||[]).map(e=>{
 const [start,end]=(e.window||[]).map(s=>Date.parse(s.replace(' ','T')+'+05:00')),age=now-Date.parse(e.generated);
 const state=/test|synthetic/i.test(e.id+' '+e.name)||e.test?'Test data':end<now?'Archive':start<=now&&now<=end&&age>=0&&age<86400000?'Current model run':'Status unavailable';
 return {...e,state}
 });
 const current=events.find(e=>e.state==='Current model run');
 if(q('#directory')){
 const a=q('#warning');
 if(current){a.hidden=false;a.textContent=current.name+' · Experimental run · '+mvt(Date.parse(current.generated))+' →';a.href='storm.html#e='+encodeURIComponent(current.id)}
 else if(!idx)q('#indexTime').append(' · Storm status unavailable');
 }else{
 const select=q('#evSel'),status=q('#eventState');
 const update=()=>{
 const selected=events.find(e=>e.id===(select.value||new URLSearchParams(location.hash.slice(1)).get('e')))||events[0];
 const label=(selected?.state||'Current storm status unavailable')+(selected?.state==='Archive'?' · Historical event, not a current forecast':'');
 if(label!==status.textContent)status.textContent=label;
 for(const opt of select.options){const item=events.find(e=>e.id===opt.value);if(item&&opt.text!==item.state+' · '+item.name)opt.text=item.state+' · '+item.name}
 };
 update();select.addEventListener('change',update);new MutationObserver(update).observe(select,{childList:true});addEventListener('hashchange',update);
 }
 });
}
if(q('#buoys')){
 function tab(){
 const id=location.hash==='#satellite'?'satellite':'buoys';
 for(const el of ['buoys','satellite']){q('#'+el).hidden=el!==id;q('.flquick [href="#'+el+'"]').setAttribute('aria-current',el===id?'page':'false')}
 window.dispatchEvent(new Event('resize'));
 }
 tab();addEventListener('hashchange',tab);
}
if(q('.island-page')){
 const mark=()=>{for(const a of document.querySelectorAll('a[href^="https://zubba02.github.io/"]')){a.classList.add('flout');a.title='External research tool · '+a.hostname}};
 mark();new MutationObserver(mark).observe(document.body,{childList:true,subtree:true});
}
})();
// Keep the consent choice available without covering the map or the opening film.
document.addEventListener('DOMContentLoaded',()=>{
 const prompt=document.getElementById('raalhu-analytics-prompt');
 if(prompt)document.getElementById('flfoot').before(prompt);
});
if(document.body.classList.contains('fl-forecast')){
 for(const link of document.querySelectorAll('a[href="forecast.html#planner"]'))link.dataset.openPlanner='';
 const msg=document.getElementById('mapMsg');
 function retry(){
  if(msg&&!msg.hidden&&msg.querySelector('h2')&&!msg.querySelector('button')){
   const button=document.createElement('button');button.textContent='Retry';button.onclick=()=>location.reload();msg.append(button);
  }
 }
 if(msg){new MutationObserver(retry).observe(msg,{childList:true});retry()}
}

(()=>{
 const nav=document.querySelector('#flowNav'), tools=nav.querySelector('details');
 tools.addEventListener('toggle',()=>nav.classList.toggle('tools-open',tools.open));
 const close=()=>{tools.open=false;if(nav.classList.contains('expanded'))document.querySelector('#flmenu').click()};
 document.addEventListener('pointerdown',e=>{if(!nav.contains(e.target))close()});
 addEventListener('pageshow',close);
 matchMedia('(max-width:850px)').addEventListener('change',close);
 const toc=document.querySelector('.about-toc'), toggle=document.getElementById('sectionsToggle');
 if(toggle){
  const links=[...toc.querySelectorAll('a')];
  function open(v){toggle.setAttribute('aria-expanded',v);toc.classList.toggle('revealed',v)}
  toggle.onclick=()=>open(!toc.classList.contains('revealed'));
  links.forEach(a=>a.addEventListener('click',()=>open(false)));
  function active(){
   const item=links.filter(a=>document.querySelector(a.hash)?.getBoundingClientRect().top<=155).sort((a,b)=>document.querySelector(b.hash).getBoundingClientRect().top-document.querySelector(a.hash).getBoundingClientRect().top)[0];
   for(const a of links)a.toggleAttribute('data-active',a===item);
  }
  active();addEventListener('scroll',active,{passive:true});
 }
 if(document.body.classList.contains('fl-checks')){
  const tabs=document.querySelector('.flquick');
  function align(){if(['#satellite','#buoys'].includes(location.hash))requestAnimationFrame(()=>tabs.scrollIntoView({block:'start',behavior:'instant'}))}
  addEventListener('hashchange',align);align();
 }
})();
const islandIntro=document.querySelector('.fl-atholhu .hero-copy');
if(islandIntro)new ResizeObserver(()=>islandIntro.closest('.hero').style.setProperty('--viewer-top',(islandIntro.offsetTop+islandIntro.offsetHeight)+'px')).observe(islandIntro);

// Animate the existing theme handlers, including the map renderer's redraw.
(()=>{
 const btn=document.getElementById('themeBtn'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
 let dispatching=false,changing=false;
 btn.addEventListener('click',event=>{
  if(dispatching||reduce.matches)return;
  if(!document.startViewTransition)return;
  event.stopImmediatePropagation();event.preventDefault();
  if(changing)return;
  changing=true;
  const vt=document.startViewTransition(()=>{
   dispatching=true;
   try{btn.click()}finally{dispatching=false}
  });
  vt.finished.finally(()=>changing=false);
 },true);
 const flash=document.getElementById('stormLight');
 if(!flash)return;
 const sky=document.createElement('div');
 sky.id='stormSky';sky.setAttribute('aria-hidden','true');document.body.append(sky);
 let enabled=true,timer;
 try{enabled=localStorage.getItem('raalhu-lightning')!=='off'}catch{}
 function strike(){
  if(!enabled||reduce.matches||document.hidden)return;
  // One gradual light pulse. No rapidly repeated strokes or sound.
  const x=10+Math.random()*80;
  sky.style.setProperty('--strike',x+'%');
  let path='',px=180,py=0;
  for(let k=0;k<29;k++){
   const dx=(Math.random()-.44)*32;
   path+='M'+px+' '+py+'l'+dx+' 12 ';px+=dx;py+=12;
   if(k%6===3)path+='M'+px+' '+py+'l-19 17 5 8 -35 24';
  }
  sky.innerHTML='<svg viewBox="0 0 420 400" preserveAspectRatio="none"><path d="'+path+'" fill="none" stroke="#e1edff" stroke-width="1.6"/></svg>';
  sky.animate([{opacity:0},{opacity:1,offset:.24},{opacity:0}],{duration:960,easing:'ease-out'});
  timer=setTimeout(strike,9500+Math.random()*10500);
 }
 function schedule(){
  clearTimeout(timer);
  const on=enabled&&!reduce.matches;
  flash.disabled=reduce.matches;flash.setAttribute('aria-pressed',on);
  flash.querySelector('span').textContent=reduce.matches?'Lightning off · Reduced motion':on?'Lightning on':'Lightning off';
  if(on&&!document.hidden)timer=setTimeout(strike,5000);
  else sky.getAnimations().forEach(a=>a.cancel());
 }
 flash.onclick=()=>{enabled=!enabled;try{localStorage.setItem('raalhu-lightning',enabled?'on':'off')}catch{}schedule()};
 reduce.addEventListener('change',schedule);document.addEventListener('visibilitychange',schedule);schedule();
})();
