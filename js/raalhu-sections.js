/* Raalhu: passage-planner shortcuts and the "Checked against wave buoys" section.
   Only reads the page; the forecast map code (raalhu.js) is not changed by this file. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const DATA = 'data/';
  const MVT = 5 * 3600e3;                       // Maldives time = UTC + 5 h

  // ------------------------------------------------------------ passage planner
  function mapReady() { const r = window.__raalhu; return !!(r && r.state && r.state.grid && r.state.meta); }
  function openPlanner(scroll = true) {
    const go = () => {
      const b = $('.tabs button[data-tab="route"]');
      if (b && b.getAttribute('aria-selected') !== 'true') b.click();
      const p = $('#insightsPicker'); if (p) p.open = false;
      const panel = $('#panel'); if (panel && panel.dataset.sheet === 'peek') panel.dataset.sheet = 'half';
      if (scroll) ($('#app') || $('#forecast')).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (mapReady()) return go();
    let n = 0; const t = setInterval(() => { if (mapReady() || ++n > 80) { clearInterval(t); go(); } }, 250);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open-planner]');
    if (!a) return;
    e.preventDefault(); openPlanner();
    history.replaceState(null, '', '#planner');
  });
  if (location.hash === '#planner') openPlanner();
  // hide the map shortcut while the planner is open
  const tabs = $('.tabs'), fab = $('.planner-fab');
  if (tabs && fab) {
    const sync = () => { fab.hidden = !!tabs.querySelector('[data-tab="route"][aria-selected="true"]'); };
    new MutationObserver(sync).observe(tabs, { subtree: true, attributes: true, attributeFilter: ['aria-selected'] }); sync();
  }

  // ------------------------------------------------------------ buoy check
  function load(key) {
    return new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = `${DATA}${key}.js?v=${Date.now()}`;
      s.onload = () => { const R = window.RAALHU_DATA || {}, v = R[key]; delete R[key]; s.remove(); v ? ok(v) : bad(); };
      s.onerror = () => { s.remove(); bad(); };
      document.head.append(s);
    });
  }
  const T = s => Date.parse(s.length === 17 ? s.replace('Z', ':00Z') : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDay = t => new Date(t + MVT).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fmtRun = r => `${fmtDay(T(r.t0))} ${new Date(T(r.t0) + MVT).toISOString().slice(11, 16)}`;
  const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(2);

  function verdict(s) {
    if (!s || !s.n) return 'No buoy measurements yet for this run.';
    const b = Math.abs(s.bias);
    const how = b < 0.1 ? 'within 10 cm on average' : b < 0.25 ? `${b < 0.15 ? 'slightly ' : ''}${s.bias > 0 ? 'higher' : 'lower'} than measured, by ${Math.round(b * 100)} cm on average`
      : `${s.bias > 0 ? 'higher' : 'lower'} than measured, by ${Math.round(b * 100)} cm on average`;
    return `Forecast wave height was ${how} (${s.n} matched times).`;
  }

  function chart(b, run) {
    const W = 760, H = 250, L = 44, R = 14, TP = 14, B = 34;
    const obs = b.obs.map(o => [T(o[0]), o[1]]);
    const runs = b.runs.map(r => ({ ...r, pts: r.hs.map(p => [T(p[0]), p[1]]) }));
    const sel = runs.find(r => r.t0 === run) || runs.at(-1);
    const all = [...obs.map(o => o[0]), ...(sel ? sel.pts.map(p => p[0]) : [])];
    if (!all.length) return '<p class="buoy-empty">No data yet.</p>';
    let t0 = Math.min(...all), t1 = Math.max(...all);
    const day = 864e5; t0 = Math.floor((t0 + MVT) / day) * day - MVT; t1 = Math.ceil((t1 + MVT) / day) * day - MVT;
    const vals = [...obs.map(o => o[1]), ...runs.flatMap(r => r.pts.filter(p => p[0] >= t0 && p[0] <= t1).map(p => p[1]))];
    const top = Math.max(0.5, Math.ceil(Math.max(...vals) * 4 + 0.5) / 4);
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => TP + (1 - v / top) * (H - TP - B);
    let g = '';
    // grid: days and heights
    for (let t = t0; t <= t1 + 1; t += day) {
      g += `<line class="gx" x1="${X(t)}" x2="${X(t)}" y1="${TP}" y2="${H - B}"/>`;
      if (t < t1) g += `<text class="ax" x="${X(t + day / 2)}" y="${H - B + 20}" text-anchor="middle">${fmtDay(t)}</text>`;
    }
    const step = top > 2 ? 0.5 : 0.25;
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="gy" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(v % 1 ? 2 : 0)}</text>`;
    g += `<text class="ax unit" x="${L - 7}" y="${TP - 3}" text-anchor="end">m</text>`;
    // time of the last measurement
    if (obs.length) { const tl = obs.at(-1)[0]; if (tl < t1) g += `<rect class="future" x="${X(tl)}" y="${TP}" width="${X(t1) - X(tl)}" height="${H - TP - B}"/><text class="ax small" x="${X(tl) + 5}" y="${TP + 12}">no measurements yet</text>`; }
    // earlier runs, faint; selected run, bold
    const path = pts => pts.filter(p => p[0] >= t0 && p[0] <= t1).map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    for (const r of runs) if (r !== sel) g += `<path class="run old" d="${path(r.pts)}"/>`;
    for (const o of obs) g += `<circle class="obs" cx="${X(o[0]).toFixed(1)}" cy="${Y(o[1]).toFixed(1)}" r="2.3"/>`;
    if (sel) {
      g += `<path class="run sel" d="${path(sel.pts)}"/>`;
      for (const p of sel.pts) if (p[0] >= t0 && p[0] <= t1) g += `<circle class="runpt" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3"><title>${esc(fmtDay(p[0]))} ${new Date(p[0] + MVT).toISOString().slice(11, 16)}: ${p[1].toFixed(2)} m forecast</title></circle>`;
    }
    return `<svg class="buoy-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wave height measured at the buoy and forecast">${g}</svg>`;
  }

  function card(b) {
    const el = document.createElement('article'); el.className = 'buoy-card';
    let run = (b.runs.filter(r => r.stats && r.stats.n).at(-1) || b.runs.at(-1) || {}).t0;
    const draw = () => {
      const r = b.runs.find(x => x.t0 === run), s = r && r.stats;
      el.innerHTML = `
        <header class="buoy-card-head">
          <div><h3>${esc(b.name)}</h3><p class="buoy-sub">Spotter buoy ${esc(b.id)} · ${b.lat.toFixed(3)}°N ${b.lon.toFixed(3)}°E</p></div>
          ${s && s.n ? `<dl class="buoy-stats"><div><dt>Average error</dt><dd>${sign(s.bias)} m</dd></div><div><dt>Typical error</dt><dd>${s.rmse.toFixed(2)} m</dd></div><div><dt>Matches</dt><dd>${s.n}</dd></div></dl>` : ''}
        </header>
        <div class="buoy-runs" role="group" aria-label="Forecast run">${b.runs.map(x => `<button type="button" data-run="${x.t0}" aria-pressed="${x.t0 === run}">${fmtRun(x)}<small>${esc(x.map_name)} · ${x.dx} m</small></button>`).join('')}</div>
        ${chart(b, run)}
        <div class="buoy-key"><span class="k-obs">Buoy measurement</span><span class="k-sel">Selected forecast</span><span class="k-old">Other forecasts</span></div>
        <p class="buoy-verdict">${esc(verdict(s))}</p>`;
      el.querySelectorAll('[data-run]').forEach(x => x.onclick = () => { run = x.dataset.run; draw(); });
    };
    draw();
    return el;
  }

  const grid = $('#buoyGrid');
  if (grid) load('buoys').then(d => {
    grid.innerHTML = '';
    for (const b of d.buoys || []) if (b.runs && b.runs.length) grid.append(card(b));
    const u = $('#buoyUpdated'); if (u && d.updated) u.textContent = `Updated ${fmtDay(T(d.updated))} ${new Date(T(d.updated) + MVT).toISOString().slice(11, 16)} Maldives time. Times on the charts are Maldives time.`;
    if (!grid.children.length) grid.innerHTML = '<p class="buoy-empty">No buoy comparison published yet.</p>';
  }).catch(() => { grid.innerHTML = '<p class="buoy-empty">The buoy comparison could not be loaded.</p>'; });
})();
