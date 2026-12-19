/* Raalhu storm location search. UI only; consumes the existing model and Leaflet instance. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const aliases = {
    ihavandhippolhu:'Haa Alifu HA', thiladhunmathi:'Haa Alifu Haa Dhaalu HA HDh',
    miladhunmadulu:'Shaviyani Noonu Sh N', maalhosmadulu_n:'Raa R', maalhosmadulu_s:'Baa B',
    faadhippolhu:'Lhaviyani Lh', north_male:'North Male Kaafu K', south_male:'South Male Kaafu K',
    ari:'Alif Alif Alif Dhaalu AA ADh', felidhoo:'Vaavu V', mulaku:'Meemu M',
    nilandhe_n:'Faafu F', nilandhe_s:'Dhaalu Dh', kolhumadulu:'Thaa Th',
    laamu:'Laamu L Hadhdhunmathi', huvadhu:'Gaafu Alifu Gaafu Dhaalu GA GDh',
    fuvahmulah:'Gnaviyani Gn Fuvahmulah', addu:'Seenu S Addu'
  };
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const compact = s => norm(s).replace(/ /g,'');
  const validBox = b => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[0]<b[2] && b[1]<b[3];
  const atollName = (meta,key) => meta.atolls?.[key]?.name || 'Regional model';
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let installed = false;
  window.installRaalhuStormSearch = function(engine) {
    if(installed) return;
    const input=el('stormLocationSearch'), results=el('stormLocationResults'), reset=el('stormLocationReset'), status=el('stormLocationStatus'), root=el('stormLocationControl'), loading=el('loading'), panel=el('panel');
    if(!input||!results||!reset||!status||!root||!loading||!panel) return;
    installed=true;
    let catalog=[], items=[], active=-1, ready=false, metaRef=null, islandsRef=null, chosen=null, outline=null, lastSel=null;
    function announce(s){if(status.textContent!==s)status.textContent=s;}
    function close(){results.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
    function removeOutline(){if(outline){outline.remove();outline=null;}}
    function markIsland(isl){removeOutline();if(!isl||!engine.map()||!Array.isArray(isl.ring)||isl.ring.length<3)return;
      const ring=isl.ring.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])).map(p=>[p[1],p[0]]);
      if(ring.length<3)return;
      outline=L.polygon(ring,{color:'#ffffff',weight:3,opacity:1,fill:false,interactive:false,keyboard:false,className:'storm-search-outline'}).addTo(engine.map());
    }
    function build(meta,islands){
      const atolls=Object.entries(meta.atolls||{}).filter(([,a])=>validBox(a.box)).map(([key,a])=>({type:key.startsWith('x_')?'Model area':'Atoll',key,name:a.name,alias:aliases[key]||'',box:a.box,subtitle:key.startsWith('x_')?'Additional model area':'Atoll · '+(aliases[key]||a.name)}));
      const points=islands.filter(i=>Number.isFinite(i.lat)&&Number.isFinite(i.lon)&&i.name).map(i=>({type:'Island',key:i.id,name:i.name,alias:'',area:atollName(meta,i.atoll),areaAlias:aliases[i.atoll]||'',subtitle:atollName(meta,i.atoll)+(i.mode!=='nest'?' · Regional estimate':''),island:i}));
      catalog=[...atolls,...points];
      for(const p of catalog){p.n=norm(p.name);p.a=norm(p.alias);p.areaN=norm((p.area||'')+' '+(p.areaAlias||''));}
    }
    function score(p,q){
      const wantsAtoll=q.split(' ').includes('atoll');
      if(wantsAtoll&&p.type==='Island')return Infinity;
      q=q.split(' ').filter(w=>w!=='atoll').join(' ');if(!q)return p.type==='Atoll'?0:Infinity;
      const words=q.split(' ').filter(Boolean), name=p.n, alias=p.a, primary=name+' '+alias;
      if(name===q||compact(name)===compact(q))return 0;
      if(alias.split(' ').includes(q)&&p.type==='Atoll')return 1;
      if(name.startsWith(q))return 2;
      if(alias.includes(q)&&p.type==='Atoll')return 3;
      if(name.includes(q)||compact(name).includes(compact(q)))return 4;
      if(words.every(w=>primary.includes(w)))return 5;
      if(words.every(w=>(primary+' '+p.areaN).includes(w)))return 6;
      return Infinity;
    }
    function setActive(i){active=i;[...results.querySelectorAll('[role=option]')].forEach((b,j)=>b.setAttribute('aria-selected',String(j===i)));const b=results.querySelector('[aria-selected=true]');if(b){input.setAttribute('aria-activedescendant',b.id);b.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');}
    function render(){if(!ready)return;const q=norm(input.value), ranked=q?catalog.map(p=>({p,s:score(p,q)})).filter(o=>Number.isFinite(o.s)).sort((a,b)=>a.s-b.s||a.p.name.localeCompare(b.p.name)) : catalog.filter(p=>p.type==='Atoll').map(p=>({p,s:0}));
      items=ranked.slice(0,12).map(o=>o.p);results.replaceChildren();active=-1;input.removeAttribute('aria-activedescendant');
      if(!items.length){const n=document.createElement('div');n.className='storm-search-empty';n.textContent='No matching location in this storm model.';results.append(n);}
      items.forEach((p,i)=>{const b=document.createElement('div');b.className='storm-search-option';b.id='storm-location-option-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');const wrap=document.createElement('span');wrap.className='storm-search-option-text';const name=document.createElement('strong');name.textContent=p.name;const sub=document.createElement('small');sub.textContent=p.subtitle;wrap.append(name,sub);const kind=document.createElement('span');kind.className='storm-search-kind';kind.textContent=p.type;b.append(wrap,kind);b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')e.preventDefault();});b.addEventListener('click',()=>choose(p));results.append(b);});
      if(ranked.length>items.length){const n=document.createElement('div');n.className='storm-search-empty';n.textContent=`Showing ${items.length} of ${ranked.length} matches. Type to narrow your search.`;results.append(n);}
      results.hidden=false;input.setAttribute('aria-expanded','true');
    }
    function fit(bounds,maxZoom){const map=engine.map();if(!map)return;map.stop();const opt={padding:[30,30],maxZoom,duration:.8};if(reduceMotion())map.fitBounds(bounds,{...opt,animate:false});else map.flyToBounds(bounds,opt);}
    function choose(p){if(!ready||!p)return;close();chosen=p;input.value=p.name;if(matchMedia('(pointer: coarse)').matches)input.blur();const map=engine.map();if(!map)return;
      window.raalhuTrackLocation?.(p.name,p.type);
      if(p.type==='Island'){
        const isl=p.island, ring=Array.isArray(isl.ring)?isl.ring.filter(q=>Array.isArray(q)&&Number.isFinite(q[0])&&Number.isFinite(q[1])).map(q=>[q[1],q[0]]):[];
        if(ring.length>=3)fit(L.latLngBounds(ring),14);else{map.stop();const opt={duration:.8,animate:!reduceMotion()};if(reduceMotion())map.setView([isl.lat,isl.lon],13,opt);else map.flyTo([isl.lat,isl.lon],13,opt);}
        Promise.resolve(engine.selectIsland(isl)).catch(()=>announce('Island selected; details could not be loaded.'));
        markIsland(isl);announce(`${isl.name} · ${p.area}${isl.mode!=='nest'?' · Regional estimate':''}`);
      }else{engine.overview();removeOutline();const b=p.box;fit(L.latLngBounds([[b[1],b[0]],[b[3],b[2]]]),12);announce(`${p.name} · Select an island on the map for its insights.`);}
    }
    function resetView(){if(!ready)return;const m=engine.state.meta;chosen=null;input.value='';close();engine.overview();removeOutline();const b=m.regional.bounds;if(validBox(b))fit(L.latLngBounds([[b[1],b[0]],[b[3],b[2]]]),16);announce('Full storm map · Search for an island or atoll.');}
    function refresh(){const state=engine.state,m=state.meta, is=state.islands;const ok=!!(loading.hidden&&m&&Array.isArray(is)&&engine.map());if(!ok){if(ready||metaRef!==m){chosen=null;input.value='';close();removeOutline();}ready=false;input.disabled=true;reset.disabled=true;announce('Location search is available when storm data loads.');return;}
      ready=true;input.disabled=false;reset.disabled=false;if(m!==metaRef||is!==islandsRef){metaRef=m;islandsRef=is;chosen=null;input.value='';close();removeOutline();build(m,is);announce(`${is.length} island records · Search by name or atoll.`);lastSel=null;}
      syncSelection();
    }
    function syncSelection(){if(!ready)return;const isl=engine.state.sel?.isl||null;if(isl===lastSel)return;lastSel=isl;if(isl){markIsland(isl);if(!root.contains(document.activeElement)||results.hidden){input.value=isl.name;chosen=catalog.find(p=>p.type==='Island'&&p.key===isl.id)||null;}announce(`${isl.name} · ${atollName(engine.state.meta,isl.atoll)}${isl.mode!=='nest'?' · Regional estimate':''}`);}else{removeOutline();if(chosen?.type==='Island'){chosen=null;input.value='';announce('Select an island or search another location.');}}}
    input.addEventListener('focus',render);input.addEventListener('input',render);input.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();return;}if(e.key==='Tab'){close();return;}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(results.hidden)render();if(items.length)setActive(active<0?(e.key==='ArrowDown'?0:items.length-1):(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);}else if(e.key==='Enter'&&!results.hidden){e.preventDefault();if(active>=0)choose(items[active]);else if(items.length===1)choose(items[0]);else if(items.length)setActive(0);}});
    reset.addEventListener('click',resetView);document.addEventListener('pointerdown',e=>{if(!root.contains(e.target))close();});document.addEventListener('focusin',e=>{if(!root.contains(e.target))close();});
    new MutationObserver(refresh).observe(loading,{attributes:true,attributeFilter:['hidden']});new MutationObserver(syncSelection).observe(panel,{childList:true,subtree:true});
    refresh();
  };
})();
