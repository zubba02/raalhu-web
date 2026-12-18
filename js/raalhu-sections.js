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
  const loc = t => new Date(t + MVT);
  const dayName = t => loc(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const wkDay = t => loc(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hhmm = t => loc(t).toISOString().slice(11, 16);
  const sign = v => (v > 0.005 ? '+' : v < -0.005 ? '−' : '±') + Math.abs(v).toFixed(2);
  const H = 3600e3, DAY = 24 * H;
  const quality = s => !s.n ? '#8a9aa3' : s.rmse < 0.15 ? '#2fa36b' : s.rmse < 0.3 ? '#e3a92c' : '#d9534f';

  /** each forecast run is judged on its own day: from its start to the next run (at most 24 h) */
  function segments(b) {
    const obs = b.obs.map(o => [T(o[0]), o[1]]);
    const runs = [...b.runs].sort((a, c) => T(a.t0) - T(c.t0));
    return runs.map((r, k) => {
      const t0 = T(r.t0), next = runs[k + 1] ? T(runs[k + 1].t0) : Infinity, end = Math.min(t0 + DAY, next);
      const all = r.hs.map(p => [T(p[0]), p[1]]);
      const pts = all.filter(p => p[0] >= t0 && p[0] <= end);
      const ahead = k === runs.length - 1 ? all.filter(p => p[0] >= end) : [];
      const d = [];
      for (const [t, v] of pts) {
        const near = obs.filter(o => Math.abs(o[0] - t) <= 1800e3);
        if (near.length) d.push(v - near.reduce((a, o) => a + o[1], 0) / near.length);
      }
      const n = d.length, bias = n ? d.reduce((a, x) => a + x, 0) / n : null, rmse = n ? Math.sqrt(d.reduce((a, x) => a + x * x, 0) / n) : null;
      return { run: r, t0, end, pts, ahead, stats: { n, bias, rmse } };
    });
  }

  function verdict(s) {
    if (!s.n) return 'No buoy readings yet for this day. The comparison fills in as the buoy reports.';
    const b = Math.abs(s.bias), cm = Math.round(b * 100);
    const avg = cm < 5 ? '<b>spot on</b> on average' : cm < 10 ? `<b>within 10 cm</b> on average` : `<b>${cm} cm ${s.bias > 0 ? 'too high' : 'too low'}</b> on average`;
    const typ = Math.round(s.rmse * 100);
    return `The forecast was ${avg}; a typical single reading was off by about <b>${typ} cm</b>.`;
  }

  function plot(b, segs, sel) {
    const W = 860, Hh = 300, L = 40, R = 12, TP = 30, B = 32;
    const obs = b.obs.map(o => [T(o[0]), o[1]]);
    const times = [...obs.map(o => o[0]), ...segs.flatMap(s => [...s.pts, ...s.ahead].map(p => p[0]))];
    if (!times.length) return '';
    const t0 = Math.floor((Math.min(...times) + MVT) / DAY) * DAY - MVT, t1 = Math.ceil((Math.max(...times) + MVT) / DAY) * DAY - MVT;
    const vals = [...obs.map(o => o[1]), ...segs.flatMap(s => [...s.pts, ...s.ahead].map(p => p[1]))];
    const top = Math.max(0.5, Math.ceil(Math.max(...vals) * 4 + 0.4) / 4);
    const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => TP + (1 - v / top) * (Hh - TP - B);
    const line = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
    let g = '';
    segs.forEach((s, k) => {
      g += `<rect class="band${k === sel ? ' on' : ''}" x="${X(s.t0).toFixed(1)}" y="${TP - 22}" width="${(X(s.end === Infinity ? t1 : s.end) - X(s.t0)).toFixed(1)}" height="${Hh - B - TP + 22}" rx="6"/>`;
      g += `<text class="ax lab" x="${(X(s.t0) + 6).toFixed(1)}" y="${TP - 8}">${esc(dayName(s.t0))}</text>`;
    });
    const step = top > 2 ? 0.5 : 0.25;
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="gy" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(v % 1 ? 2 : 0)}</text>`;
    g += `<text class="ax" x="${L - 8}" y="${TP - 8}" text-anchor="end">m</text>`;
    for (let t = t0; t < t1; t += DAY) g += `<text class="ax" x="${X(t + DAY / 2).toFixed(1)}" y="${Hh - 10}" text-anchor="middle">${esc(wkDay(t))}</text>`;
    const now = Date.now(); if (now > t0 && now < t1) g += `<line class="nowline" x1="${X(now)}" x2="${X(now)}" y1="${TP - 22}" y2="${Hh - B}"/>`;
    for (const o of obs) g += `<circle class="obs" cx="${X(o[0]).toFixed(1)}" cy="${Y(o[1]).toFixed(1)}" r="2.2"/>`;
    segs.forEach((s, k) => { if (k !== sel && s.pts.length) g += `<path class="seg" d="${line(s.pts)}"/>`; });
    const last = segs.at(-1); if (last && last.ahead.length > 1) g += `<path class="ahead" d="${line(last.ahead)}"/>`;
    const S = segs[sel];
    if (S && S.pts.length) {
      g += `<path class="seg on" d="${line(S.pts)}"/>`;
      for (const p of S.pts) g += `<circle class="pt" cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3.4"><title>${esc(wkDay(p[0]))} ${hhmm(p[0])}: forecast ${p[1].toFixed(2)} m</title></circle>`;
    }
    return `<svg class="rx-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Wave height measured by the buoy and the forecast for each day">${g}</svg>`;
  }

  function card(b) {
    const segs = segments(b);
    let sel = segs.map(s => s.stats.n > 0).lastIndexOf(true); if (sel < 0) sel = segs.length - 1;
    const el = document.createElement('article'); el.className = 'rx-buoy';
    const draw = () => {
      const S = segs[sel], st = S.stats, r = S.run;
      el.innerHTML = `
        <div class="rx-side">
          <div><h3>${esc(b.name)}</h3><p class="rx-id">Spotter ${esc(b.id)} · ${b.lat.toFixed(3)}°N ${b.lon.toFixed(3)}°E</p></div>
          ${b.note ? `<p class="rx-note"><b>About this site.</b> ${esc(b.note)}</p>` : ''}
          <dl class="rx-big">
            <div><dt>Average error</dt><dd>${st.n ? sign(st.bias) : '–'}<small>${st.n ? ' m' : ''}</small></dd></div>
            <div><dt>Typical error</dt><dd>${st.n ? st.rmse.toFixed(2) : '–'}<small>${st.n ? ' m' : ''}</small></dd></div>
          </dl>
          <p class="rx-verdict">${verdict(st)}</p>
          <p class="rx-meta">Forecast made ${esc(wkDay(S.t0))}, ${hhmm(S.t0)} · ${esc(r.map_name)} grid, ${r.dx} m · ${st.n} buoy reading${st.n === 1 ? '' : 's'} matched</p>
        </div>
        <div>
          <div class="rx-days" role="group" aria-label="Forecast day">${segs.map((s, k) => `<button type="button" class="rx-day" data-k="${k}" aria-pressed="${k === sel}" style="--q:${quality(s.stats)}"><b>${esc(wkDay(s.t0))}</b><span>${s.stats.n ? `avg ${sign(s.stats.bias)} · typ ${s.stats.rmse.toFixed(2)} m` : "waiting for buoy"}</span></button>`).join('')}</div>
          <div class="rx-plot">${plot(b, segs, sel)}</div>
          <div class="rx-key"><span class="k1">Buoy measurement</span><span class="k2">Forecast for the chosen day</span><span class="k3">Latest forecast, ahead</span><span class="k4">Chosen day</span></div>
        </div>`;
      el.querySelectorAll('.rx-day').forEach(x => x.onclick = () => { sel = +x.dataset.k; draw(); });
    };
    draw();
    return { el, latest: segs[segs.map(s => s.stats.n > 0).lastIndexOf(true)] };
  }

  const list = $('#buoyGrid');
  if (list) load('buoys').then(d => {
    list.innerHTML = '';
    let first = null;
    for (const b of d.buoys || []) if (b.runs && b.runs.length) { const c = card(b); list.append(c.el); if (!first && c.latest) first = { b, s: c.latest }; }
    if (!list.children.length) list.innerHTML = '<p class="rx-empty">No buoy comparison published yet.</p>';
    const u = $('#buoyUpdated'); if (u && d.updated) u.textContent = `Updated ${wkDay(T(d.updated))}, ${hhmm(T(d.updated))} Maldives time. All times are Maldives time. Spotter buoy data: Sofar Ocean.`;
    const st = $('#rxStat');
    if (st && first) { st.querySelector('strong').textContent = `±${first.s.stats.rmse.toFixed(2)} m`; st.querySelector('em').textContent = `typical error at ${first.b.name}, forecast for ${dayName(first.s.t0)}`; }
    else if (st) st.hidden = true;
  }).catch(() => { list.innerHTML = '<p class="rx-empty">The buoy comparison could not be loaded.</p>'; const st = $('#rxStat'); if (st) st.hidden = true; });
})();
