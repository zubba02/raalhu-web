// Fills the "Storm" dropdown in the main menu from data/storm/index.js
// (written by run_storm.py). Works from disk too: data is loaded with a <script> tag.
(function () {
  'use strict';
  const drops = document.querySelectorAll('details.nav-drop[data-storm]');
  if (!drops.length) return;
  const R = (window.RAALHU_DATA = window.RAALHU_DATA || {});
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const here = new URLSearchParams(location.hash.slice(1)).get('e');
  const onStorm = /storm\.html$/.test(location.pathname);
  const fill = events => {
    let list = events.filter(e => !/TEST$/.test(e.id));
    if (!list.length) list = events;
    drops.forEach(d => {
      const m = d.querySelector('.nav-menu');
      if (!list.length) { m.innerHTML = '<a href="storm.html">Storm overview<small>No storm run published</small></a>'; return; }
      m.innerHTML = list.map((e, i) => `<a href="storm.html#e=${encodeURIComponent(e.id)}"${onStorm && (here ? here === e.id : i === 0) ? ' aria-current="page"' : ''}>
        <span>${i === 0 ? '<span class="live"></span>' : ''}${esc(e.name)}</span><small>${esc((e.window || []).join(' → '))} MVT</small></a>`).join('');
    });
  };
  const s = document.createElement('script');
  s.src = 'data/storm/index.js?v=' + Date.now();
  s.onload = () => { const v = R['storm/index']; s.remove(); fill((v && v.events) || []); };
  s.onerror = () => { s.remove(); fill([]); };
  document.head.append(s);
  // close when clicking elsewhere or choosing an item (storm.html re-reads the #e= link)
  document.addEventListener('click', e => drops.forEach(d => { if (!d.contains(e.target)) d.open = false; }));
  drops.forEach(d => d.addEventListener('click', e => {
    const a = e.target.closest('.nav-menu a');
    if (!a) return;
    d.open = false;
    if (onStorm && a.getAttribute('href').startsWith('storm.html#')) { location.hash = a.getAttribute('href').split('#')[1]; location.reload(); }
  }));
})();
