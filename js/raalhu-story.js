/* Shared decorative experience. No forecast calculations or map rendering are changed. */
(()=>{'use strict';
const $=id=>document.getElementById(id), reduced=matchMedia('(prefers-reduced-motion: reduce)');
const hero=document.querySelector('.ocean-hero');
if(hero){
 const stars=hero.querySelector('.sky-stars');if(stars){let seed=317;const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647);for(let i=0;i<62;i++){const el=document.createElementNS('http://www.w3.org/2000/svg','circle');el.setAttribute('cx',String(10+rnd()*980));el.setAttribute('cy',String(6+rnd()*265));el.setAttribute('r',String(.45+rnd()*1.0));el.setAttribute('opacity',String(.25+rnd()*.65));if(i%5===0){el.classList.add('twinkle');el.style.animationDelay=`-${rnd()*6}s`;}stars.append(el);}}
 const btn=hero.querySelector('.ocean-sound');
 let audio=null,enabled=false,visible=true,revision=0;
 function label(on){enabled=on;if(!btn)return;btn.setAttribute('aria-pressed',String(on));const t=on?'Turn ocean sound off':'Turn ocean sound on';btn.setAttribute('aria-label',t);btn.title=t;const span=btn.querySelector('span');if(span)span.textContent=on?'Ocean sound on':'Ocean sound off';btn.querySelector('svg').innerHTML=on?'<path d="M3 9h4l5-4v14l-5-4H3zM16 9q4 3 0 6m3-9q7 6 0 12"/>':'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>';}
 function createAudio(){const a=new Audio();a.loop=true;a.preload='none';a.setAttribute('playsinline','');a.src='audio/ocean-surf.mp3?v=11';a.volume=.78;a.addEventListener('error',()=>{revision++;label(false);btn.title='Ocean sound could not load. Tap to retry.';audio=null;});return a;}
 function play(){const seq=++revision;let result;try{audio=audio||createAudio();result=audio.play();}catch(e){label(false);return;}Promise.resolve(result).then(()=>{if(seq!==revision)return;if(!enabled||document.hidden||!visible)audio?.pause();}).catch(()=>{if(seq===revision){label(false);btn.title='Tap to retry ocean sound';}});}
 function stop(){revision++;audio?.pause();}
 if(btn){btn.addEventListener('click',()=>{if(enabled){label(false);stop();}else{label(true);play();}});}
 function visibility(){if(!enabled)return;if(document.hidden||!visible)stop();else play();}
 document.addEventListener('visibilitychange',visibility);
 if('IntersectionObserver'in window)new IntersectionObserver(([entry])=>{const next=entry.isIntersecting;hero.classList.toggle('sky-paused',!next);if(next!==visible){visible=next;visibility();}},{threshold:0}).observe(hero);
 addEventListener('pagehide',()=>{stop();label(false);});
}
const dive=document.querySelector('.ocean-descent');if(dive){let pending=false;function update(){pending=false;const r=dive.getBoundingClientRect(),p=reduced.matches?0:Math.max(0,Math.min(1,(innerHeight-r.top)/(innerHeight+r.height)));dive.style.setProperty('--dive-progress',p.toFixed(3));}function queue(){if(!pending){pending=true;requestAnimationFrame(update);}}addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue,{passive:true});reduced.addEventListener?.('change',queue);queue();}
if(document.body.classList.contains('about-page')){const root=document.documentElement,b=$('themeBtn');function theme(){const dark=root.dataset.theme==='dark';b.setAttribute('aria-pressed',String(dark));b.setAttribute('title',dark?'Switch to day mode':'Switch to night mode');b.querySelector('svg').innerHTML=dark?'<circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4m7.2 7.2L13 13M3 13l1.4-1.4m7.2-7.2L13 3"/>':'<path d="M8 1.5a6.5 6.5 0 1 0 6.5 6.5A5 5 0 0 1 8 1.5Z"/>'; }b?.addEventListener('click',()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('raalhu-theme',root.dataset.theme);}catch{}theme();});if(b)theme();}
const api=window.__raalhu,loading=$('brandLoading'),msg=$('mapMsg');if(!api||!loading||!msg)return;
// Only visible while initial model metadata is pending, and never covers an error.
let timedOut=false;const loader=()=>{loading.hidden=timedOut||!!api.state.meta||!msg.hidden;};loader();const loadTimer=setInterval(()=>{loader();if(loading.hidden)clearInterval(loadTimer);},180);setTimeout(()=>{timedOut=true;loader();clearInterval(loadTimer);},20000);new MutationObserver(loader).observe(msg,{attributes:true,attributeFilter:['hidden']});
})();
