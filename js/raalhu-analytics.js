/* Raalhu analytics. Optional, consent-first; no public statistics. */
(() => {
  'use strict';
  const id = 'G-Z1Z2JNB3X3', key = 'raalhu-analytics-consent-v1';
  const disabled = 'ga-disable-' + id;
  const page = location.pathname.replace(/index\.html$/, '');
  const title = /storm\.html$/.test(page) ? 'Raalhu | Storm' : /about\.html$/.test(page) ? 'Raalhu | About' : 'Raalhu | Forecast';
  const pageLocation = location.origin + page;
  let referrer = '';
  try { const r = new URL(document.referrer); referrer = r.origin === location.origin ? r.origin + r.pathname : r.origin + '/'; } catch {}
  let choice = null, loaded = false, sent = false, prompt = null, settings = null;
  try { const v = localStorage.getItem(key); if (v === 'yes' || v === 'no') choice = v; } catch {}
  window[disabled] = choice !== 'yes';
  function gtag(){ (window.dataLayer = window.dataLayer || []).push(arguments); }
  function start(){
    if (choice !== 'yes' || location.protocol === 'file:' || loaded) return;
    loaded = true; window[disabled] = false;
    window.gtag = window.gtag || gtag;
    gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    gtag('js',new Date());
    gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,allow_ad_user_data:false,cookie_prefix:'raalhu',cookie_path:'/raalhu-web/',cookie_domain:location.hostname,page_location:pageLocation,page_title:title,page_referrer:referrer});
    if(!sent){sent=true;gtag('event','page_view',{send_to:id,page_location:pageLocation,page_title:title,page_referrer:referrer});}
    const script = document.createElement('script'); script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+id;script.referrerPolicy='no-referrer';document.head.append(script);
  }
  function save(v){
    choice=v;try{localStorage.setItem(key,v);}catch{}
    window[disabled]=v!=='yes';
    if(v==='yes'){
      if(loaded)gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
      else start();
    }else if(loaded){
      gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
    }
    if(prompt)prompt.hidden=true;
    if(settings)settings.textContent='Analytics preferences';
  }
  window.raalhuTrackLocation = (name,type) => {
    if(choice!=='yes'||!loaded||window[disabled]||!['Island','Atoll'].includes(type)||typeof name!=='string')return;
    const label=name.trim().slice(0,100);if(!label)return;
    gtag('event','storm_location_selected',{send_to:id,location_name:label,location_type:type.toLowerCase(),page_location:pageLocation,page_title:title});
  };
  function mount(){
    const style=document.createElement('style');style.textContent=`
      #raalhu-analytics-prompt[hidden]{display:none!important}
      #raalhu-analytics-prompt{position:fixed;z-index:2500;bottom:max(12px,env(safe-area-inset-bottom));right:12px;left:auto;width:min(370px,calc(100% - 24px));box-sizing:border-box;padding:15px;background:var(--surface,#18272d);color:var(--ink,#ecf3f1);border:1px solid var(--line,#364b51);border-radius:12px;box-shadow:0 6px 30px #0004;font:14px/1.5 'DM Sans',system-ui,sans-serif;}
      #raalhu-analytics-prompt strong{font-size:15px}#raalhu-analytics-prompt p{margin:6px 0 12px;color:var(--ink2,#b2c7c8)}
      #raalhu-analytics-prompt .ra-controls{display:flex;gap:8px;flex-wrap:wrap}#raalhu-analytics-prompt button{flex:1 1 125px;min-height:44px;font:inherit;font-weight:600;border-radius:8px;border:1px solid var(--line,#364b51);background:var(--raise,#23353b);color:var(--ink,#ecf3f1);cursor:pointer;padding:8px 10px}
      #raalhu-analytics-prompt button.ra-allow{background:var(--accent-fill,#8dd5c5);color:var(--accent-ink,#101b20);border-color:transparent}
      #raalhu-analytics-settings{background:none;border:0;padding:0;min-height:32px;font:inherit;color:var(--sea,#8dd5c5);text-decoration:underline;text-underline-offset:3px;cursor:pointer;display:inline-flex;align-items:center;}
      #raalhu-analytics-prompt a{color:var(--sea,#8dd5c5)}#raalhu-analytics-prompt button:focus-visible,#raalhu-analytics-settings:focus-visible{outline:2px solid var(--sea,#8dd5c5);outline-offset:2px}
    `;document.head.append(style);
    prompt=document.createElement('aside');prompt.id='raalhu-analytics-prompt';prompt.setAttribute('aria-label','Optional website analytics');prompt.hidden=choice!==null;
    prompt.innerHTML='<strong>Help improve Raalhu</strong><p>Raalhu uses cookieless <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noopener noreferrer">Cloudflare Web Analytics</a> for traffic and performance statistics. Optional Google Analytics uses cookies to measure visits, devices, approximate locations and selected storm locations. No advertising tracking is enabled. Your choice below applies only to Google Analytics. <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google privacy policy</a>.</p><div class="ra-controls"><button type="button" class="ra-decline">Decline Google Analytics</button><button type="button" class="ra-allow">Allow Google Analytics</button></div>';
    prompt.querySelector('.ra-decline').addEventListener('click',()=>save('no'));prompt.querySelector('.ra-allow').addEventListener('click',()=>save('yes'));document.body.append(prompt);
    const footer=document.querySelector('.footer-nav')||document.querySelector('footer');
    if(footer){settings=document.createElement('button');settings.type='button';settings.id='raalhu-analytics-settings';settings.textContent='Analytics preferences';settings.addEventListener('click',()=>{prompt.hidden=false;prompt.querySelector('button').focus();});footer.append(settings);}
    if(choice==='yes')start();
  }
  addEventListener('storage',e=>{if(e.key!==key)return;choice=e.newValue==='yes'?'yes':e.newValue==='no'?'no':null;window[disabled]=choice!=='yes';if(choice==='yes'){if(loaded)gtag('consent','update',{analytics_storage:'granted'});else start();}else if(loaded)gtag('consent','update',{analytics_storage:'denied'});if(prompt)prompt.hidden=choice!==null;});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
