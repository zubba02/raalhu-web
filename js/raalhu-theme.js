/* Shared theme controls for the homepage and About. Model state is never touched. */
(()=>{'use strict';
 const root=document.documentElement,button=document.getElementById('themeBtn');
 if(!button)return;
 const key='raalhu-theme',valid=v=>v==='light'||v==='dark';
 const meta=document.querySelector('meta[name="theme-color"]');let timer;
 const icon='<svg class="theme-icon" viewBox="0 0 16 16" aria-hidden="true"><g class="theme-moon"><path d="M8 1.5a6.5 6.5 0 1 0 6.5 6.5A5 5 0 0 1 8 1.5Z"/></g><g class="theme-sun"><circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4m7.2 7.2L13 13M3 13l1.4-1.4m7.2-7.2L13 3"/></g></svg>';
 function sync(){const dark=root.dataset.theme!=='light';if(!button.querySelector('.theme-moon')||!button.querySelector('.theme-sun'))button.innerHTML=icon;const action=dark?'Switch to day mode':'Switch to night mode';button.setAttribute('aria-pressed',String(dark));button.setAttribute('aria-label',action);button.title=action;meta?.setAttribute('content',dark?'#101b20':'#f5f6f2');}
 function set(mode,save){if(!valid(mode))return;root.classList.add('theme-changing');root.dataset.theme=mode;if(save)try{localStorage.setItem(key,mode);}catch{}sync();clearTimeout(timer);timer=setTimeout(()=>root.classList.remove('theme-changing'),500);}
 // Capture prevents the two legacy page-specific handlers from also toggling.
 button.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();set(root.dataset.theme==='light'?'dark':'light',true);},true);
 addEventListener('storage',e=>{if(e.key===key&&valid(e.newValue))set(e.newValue,false);});
 addEventListener('pageshow',()=>{try{const saved=localStorage.getItem(key);if(valid(saved)&&saved!==root.dataset.theme)set(saved,false);}catch{}sync();});
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});sync();
})();
