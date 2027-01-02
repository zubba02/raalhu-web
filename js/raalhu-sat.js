/* Raalhu: "Seen from space" — the forecast against satellite altimeters (data/sat.js, written by
   tools/sat_check.py). Only reads the page; the forecast map code is not changed by this file. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const root = $('#satCard');
  if (!root) return;
  const MVT = 5 * 3600e3, DAY = 864e5;
  const T = s => Date.parse(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const loc = t => new Date(t + MVT);
  const wk = t => loc(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dm = t => loc(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hhmm = t => loc(t).toISOString().slice(11, 16);
  const sign = v => (v > 0.005 ? '+' : v < -0.005 ? '−' : '±') + Math.abs(v).toFixed(2);
  const q = r => r == null ? '#8a9aa3' : r < 0.2 ? '#2fa36b' : r < 0.35 ? '#e3a92c' : '#d9534f';

  function load(key, tag) {
    return new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = `data/${key}.js?v=${tag || Date.now()}`;
      s.onload = () => { const R = window.RAALHU_DATA || {}, v = R[key]; delete R[key]; s.remove(); v ? ok(v) : bad(); };
      s.onerror = () => { s.remove(); bad(); };
      document.head.append(s);
    });
  }
  function stats(segs) {
    if (!segs.length) return { n: 0 };
    const d = segs.map(s => s[3] - s[2]), n = d.length, bias = d.reduce((a, x) => a + x, 0) / n;
    return { n, bias, rmse: Math.sqrt(d.reduce((a, x) => a + x * x, 0) / n) };
  }
  function verdict(o, km) {
    if (!o.n) return 'No satellite passes over open sea yet. The check fills in as the satellites pass.';
    const cm = Math.round(Math.abs(o.bias) * 100), typ = Math.round(o.rmse * 100);
    const avg = cm < 5 ? '<b>spot on</b> on average' : cm < 10 ? '<b>within 10 cm</b> on average' : `<b>${cm} cm ${o.bias > 0 ? 'too high' : 'too low'}</b> on average`;
    return `Over open sea the forecast was ${avg}; a typical stretch of track (about ${km || 20} km) was off by about <b>${typ} cm</b>.`;
  }

  // ---------------------------------------------------------------- drawings
  function weekBars(weeks) {
    const W = 252, H = 92, L = 4, B = 18, n = weeks.length;
    if (!n) return '';
    const top = Math.max(0.3, ...weeks.map(w => w.rmse || 0)) * 1.15, bw = Math.min(30, (W - L) / n - 6);
    let g = '';
    weeks.forEach((w, k) => {
      const x = L + k * ((W - L) / n) + 3, h = w.n ? (w.rmse / top) * (H - B - 14) : 0;
      g += `<rect x="${x.toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${q(w.rmse)}"><title>Week of ${esc(w.week)}: ${w.n ? `typical error ${w.rmse.toFixed(2)} m, average ${sign(w.bias)} m, ${w.passes} passes` : 'no open-sea passes'}</title></rect>`;
      if (w.n) g += `<text class="ax" x="${(x + bw / 2).toFixed(1)}" y="${(H - B - h - 4).toFixed(1)}" text-anchor="middle">${w.rmse.toFixed(2)}</text>`;
      g += `<text class="ax" x="${(x + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle">${esc(dm(Date.parse(w.week + 'T00:00:00Z') - MVT))}</text>`;
    });
    return `<svg class="rx-chart sx-weeks" viewBox="0 0 ${W} ${H}" role="img" aria-label="Typical open-sea error per week">${g}</svg>`;
  }

  function locator(d, coast, P, sel) {
    const b = d.bounds, H = 400, W = Math.round(H * (b[2] - b[0]) / (b[3] - b[1]) * 1.002) + 2;
    const X = lo => 1 + (lo - b[0]) / (b[2] - b[0]) * (W - 2), Y = la => (1 - (la - b[1]) / (b[3] - b[1])) * H;
    let g = '';
    if (coast) {
      let p = '';
      for (const r of coast.rings) {
        if (r.length < 4) continue;
        let last = null, s = '';
        for (const [lo, la] of r) { const x = X(lo), y = Y(la); if (last && Math.abs(x - last[0]) + Math.abs(y - last[1]) < 0.6) continue; s += (s ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1); last = [x, y]; }
        if (s) p += s + 'Z';
      }
      g += `<path class="sx-land" d="${p}"/>`;
    }
    P.forEach((p, k) => {
      const pts = p.segs.map(s => `${X(s[1]).toFixed(1)},${Y(s[0]).toFixed(1)}`).join(' ');
      g += `<polyline class="sx-trk${k === sel ? ' on' : ''}" data-k="${k}" points="${pts}"><title>${esc(p.name)}, ${esc(wk(T(p.t)))} ${hhmm(T(p.t))}</title></polyline>`;
    });
    return `<svg class="rx-chart sx-loc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Satellite tracks over the Maldives">${g}</svg>`;
  }

  function profile(d, places, p) {
    const W = 760, H = 400, L = 40, R = 12, TP = 22, B = 88, b = d.bounds;
    const segs = [...p.segs].sort((a, c) => a[0] - c[0]);
    const top = Math.max(1, Math.ceil(Math.max(...segs.flatMap(s => [s[2], s[3], s[5] == null ? 0 : s[5]])) * 2 + 0.3) / 2);
    const X = la => L + (la - b[1]) / (b[3] - b[1]) * (W - L - R), Y = v => TP + (1 - v / top) * (H - TP - B);
    let g = '';
    const step = top > 3 ? 1 : 0.5;
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="gy" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v.toFixed(v % 1 ? 1 : 0)}</text>`;
    g += `<text class="ax" x="${L - 8}" y="${TP - 8}" text-anchor="end">m</text>`;
    // atolls along the bottom, south (left) to north (right)
    const main = places.filter(x => !/^(Makunudhoo|Kaashidhoo|Goidhoo|Thoddoo|Fahala)$/.test(x.name)).sort((a, c) => a.lat - c.lat);
    main.forEach((x, k) => {
      const px = X(x.lat), y0 = H - B + 10, row = k % 4;
      g += `<line class="sx-tick" x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${H - B}" y2="${y0 + row * 15 - 9}"/><text class="ax sx-pl" x="${px.toFixed(1)}" y="${y0 + row * 15 + 3}" text-anchor="middle">${esc(x.name.replace(/^North /, 'N. ').replace(/^South /, 'S. '))}</text>`;
    });
    g += `<text class="ax" x="${L}" y="${H - 6}">← south</text><text class="ax" x="${W - R}" y="${H - 6}" text-anchor="end">north →</text>`;
    // pieces near reefs: light band
    for (const s of segs) if (!s[4]) g += `<rect class="sx-reef" x="${(X(s[0]) - 3).toFixed(1)}" y="${TP}" width="6" height="${H - TP - B}"/>`;
    const gs = segs.filter(s => s[5] != null);
    if (gs.length > 1) g += `<path class="sx-gfs" d="${gs.map((s, i) => `${i ? 'L' : 'M'}${X(s[0]).toFixed(1)},${Y(s[5]).toFixed(1)}`).join('')}"/>`;
    const line = segs.map((s, i) => `${i ? 'L' : 'M'}${X(s[0]).toFixed(1)},${Y(s[3]).toFixed(1)}`).join('');
    g += `<path class="seg on" d="${line}"/>`;
    for (const s of segs) {
      g += `<circle class="sx-obs${s[4] ? '' : ' near'}" cx="${X(s[0]).toFixed(1)}" cy="${Y(s[2]).toFixed(1)}" r="4.2"><title>${s[0].toFixed(2)}°N: satellite ${s[2].toFixed(2)} m, forecast ${s[3].toFixed(2)} m${s[5] != null ? `, GFS-Wave ${s[5].toFixed(2)} m` : ''}${s[4] ? '' : ' (near reefs)'}</title></circle>`;
      g += `<circle class="pt" cx="${X(s[0]).toFixed(1)}" cy="${Y(s[3]).toFixed(1)}" r="2.6"/>`;
    }
    return `<svg class="rx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wave height along the satellite track and the forecast">${g}</svg>`;
  }

  function scatter(P) {
    const W = 300, H = 300, L = 38, B = 34, TP = 12, R = 12;
    const pts = P.flatMap(p => p.segs.filter(s => s[4]).map(s => [s[2], s[3]]));
    if (!pts.length) return '';
    const top = Math.max(1, Math.ceil(Math.max(...pts.flat()) * 2) / 2);
    const X = v => L + v / top * (W - L - R), Y = v => TP + (1 - v / top) * (H - TP - B);
    let g = `<polygon class="sx-band" points="${X(0)},${Y(0.25)} ${X(top - 0.25)},${Y(top)} ${X(top)},${Y(top)} ${X(top)},${Y(top - 0.25)} ${X(0.25)},${Y(0)} ${X(0)},${Y(0)}"/>`;
    const step = top > 3 ? 1 : 0.5;
    for (let v = 0; v <= top + 1e-9; v += step) {
      g += `<line class="gy" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`;
      g += `<text class="ax" x="${X(v).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${v}</text>`;
    }
    g += `<line class="sx-one" x1="${X(0)}" y1="${Y(0)}" x2="${X(top)}" y2="${Y(top)}"/>`;
    for (const [o, f] of pts) g += `<circle class="sx-dot" cx="${X(o).toFixed(1)}" cy="${Y(f).toFixed(1)}" r="2.6"/>`;
    g += `<text class="ax" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">satellite (m)</text><text class="ax" transform="translate(11 ${(TP + H - B) / 2}) rotate(-90)" text-anchor="middle">forecast (m)</text>`;
    return `<svg class="rx-chart sx-scatter" viewBox="0 0 ${W} ${H}" role="img" aria-label="Forecast against satellite, every open-sea stretch">${g}</svg>`;
  }

  /** Raalhu and NOAA GFS-Wave on the same open-sea stretches */
  function gfsTable(G, note) {
    if (!G || !G.gfswave || !G.gfswave.n) return '';
    const row = (lab, x) => `<tr><td>${lab}</td><td>${x.n ? sign(x.bias) : '–'}</td><td>${x.n ? x.rmse.toFixed(2) : '–'}</td></tr>`;
    const days = (G.by_lead || []).filter(x => x.gfswave && x.gfswave.n);
    const T3 = G.same3 && G.same3.n >= 10 ? G.same3 : null;          // map, GFS-Wave and the regional run on the same stretches
    return `<p class="sx-cap" style="margin-top:16px">${T3 ? `The map, GFS-Wave and Raalhu's regional run on the same ${T3.n} stretches` : `Raalhu and GFS-Wave on the same ${G.gfswave.n} stretches`}</p>
      <table><thead><tr><th></th><th>Average</th><th>Typical</th></tr></thead><tbody>${T3 ? row('Raalhu map', T3.raalhu) + row('GFS-Wave', T3.gfswave) + row('Regional run', T3.regional) : row('Raalhu', G.raalhu) + row('GFS-Wave', G.gfswave)}
      ${days.length > 1 ? days.map(x => row(`${x.lead === 'day 1' ? 'First' : 'Second'} 24 h: Raalhu`, x.raalhu) + row(`${x.lead === 'day 1' ? 'First' : 'Second'} 24 h: GFS-Wave`, x.gfswave)).join('') : ''}</tbody></table>
      <p class="sx-note">${esc(note || 'GFS-Wave: NOAA\'s global WAVEWATCH III run that supplies the waves at the edge of every atoll grid')}.${T3 ? ' Regional run: Raalhu\'s own 0.1° run of the whole Maldives, kept for calibration.' : ''}</p>`;
  }

  // ---------------------------------------------------------------- page
  Promise.all([load('sat'), load('maldives/grid', 'g').catch(() => null)]).then(([d, grid]) => {
    const S = d.summary || {}, o = S.open || { n: 0 };
    d.bounds = (grid && grid.bounds) || [72.45, -0.85, 73.95, 7.3];
    const places = (grid && grid.places) || [];
    const P = [...(d.passes || [])].sort((a, c) => T(c.t) - T(a.t));          // newest first
    if (!P.length) { root.innerHTML = '<p class="rx-empty">No satellite passes compared yet.</p>'; return; }
    let sel = 0, coast = null;
    const weeks = (S.by_week || []).slice(-8);
    const draw = () => {
      const p = P[sel], st = stats(p.segs.filter(s => s[4])), sa = stats(p.segs);
      root.innerHTML = `
        <div class="rx-side">
          <div><h3>Open sea</h3><p class="rx-id">${S.first ? `${esc(dm(T(S.first)))} – ${esc(dm(T(S.last)))}` : ''} · ${S.passes} passes · ${o.n} stretches of ${d.seg_km} km</p></div>
          <dl class="rx-big">
            <div><dt>Average error</dt><dd>${o.n ? sign(o.bias) : '–'}<small>${o.n ? ' m' : ''}</small></dd></div>
            <div><dt>Typical error</dt><dd>${o.n ? o.rmse.toFixed(2) : '–'}<small>${o.n ? ' m' : ''}</small></dd></div>
          </dl>
          <p class="rx-verdict">${verdict(o, d.seg_km)}</p>
          ${weeks.length ? `<div class="sx-wk"><p class="sx-cap">Typical error, week by week</p>${weekBars(weeks)}</div>` : ''}
          <p class="rx-note"><b>Near reefs and islands</b> the satellite's view also takes in land and reef flats, so stretches within ${d.open_km || 15} km of them (shaded in the chart) are shown but not counted. There the forecast was ${S.near && S.near.n ? `${sign(S.near.bias)} m on average, typically ${S.near.rmse.toFixed(2)} m off` : 'not yet compared'}.</p>
        </div>
        <div class="sx-main">
          <div class="sx-passes" role="group" aria-label="Satellite pass">${P.slice(0, 14).map((x, k) => { const s = stats(x.segs.filter(z => z[4])); return `<button type="button" class="rx-day" data-k="${k}" aria-pressed="${k === sel}" style="--q:${q(s.n ? s.rmse : null)}"><b>${esc(x.name)}</b><span>${esc(wk(T(x.t)))} ${hhmm(T(x.t))}${s.n ? ` · typ ${s.rmse.toFixed(2)} m` : ''}</span></button>`; }).join('')}</div>
          <div class="sx-row">
            <div class="sx-locwrap">${locator(d, coast, P.slice(0, 14), sel)}</div>
            <div class="sx-prof">
              <p class="sx-cap">${esc(p.name)} passed over at ${hhmm(T(p.t))} on ${esc(wk(T(p.t)))} (Maldives time). Forecast from the run of ${esc(p.run)}, ${Math.round(p.lead_h)} h ahead. ${st.n ? `Open sea: average ${sign(st.bias)} m, typical ${st.rmse.toFixed(2)} m.` : sa.n ? 'Only near reefs on this pass.' : ''}</p>
              ${profile(d, places, p)}
              <div class="rx-key"><span class="sk1">Satellite, open sea</span><span class="sk2">Satellite, near reefs</span><span class="k2">Forecast at the same place and time</span>${p.segs.some(z => z[5] != null) ? '<span class="sk3">GFS-Wave (NOAA), offshore input</span>' : ''}</div>
            </div>
          </div>
          <div class="sx-row2">
            <div><p class="sx-cap">Every open-sea stretch (about 20 km), last ${Math.round((T(S.last) - T(S.first)) / DAY) + 1} days. On the diagonal the forecast equals the satellite; the shaded band is ±25 cm.</p>${scatter(P)}</div>
            <div class="sx-table"><p class="sx-cap">By satellite (open sea)</p><table><thead><tr><th>Satellite</th><th>Passes</th><th>Average</th><th>Typical</th></tr></thead><tbody>${(S.by_sat || []).filter(x => x.passes).map(x => `<tr><td>${esc(x.name)}</td><td>${x.passes}</td><td>${x.n ? sign(x.bias) : '–'}</td><td>${x.n ? x.rmse.toFixed(2) : '–'}</td></tr>`).join('')}</tbody></table>
            ${(S.by_lead || []).some(x => x.n) ? `<p class="sx-cap" style="margin-top:16px">By forecast day</p><table><tbody>${S.by_lead.map(x => `<tr><td>${x.lead === 'day 1' ? 'First 24 h' : 'Second 24 h'}</td><td>${x.n ? `${sign(x.bias)} m` : '–'}</td><td>${x.n ? `typ ${x.rmse.toFixed(2)} m` : ''}</td></tr>`).join('')}</tbody></table>` : ''}
            ${gfsTable(S.gfs, d.gfs_note)}</div>
          </div>
        </div>`;
      root.querySelectorAll('.rx-day').forEach(b => b.onclick = () => { sel = +b.dataset.k; draw(); });
      root.querySelectorAll('.sx-trk').forEach(t => t.onclick = () => { sel = +t.dataset.k; draw(); });
    };
    draw();
    const u = $('#satUpdated');
    if (u) u.textContent = `Updated ${wk(T(d.updated))}, ${hhmm(T(d.updated))} Maldives time. Satellite wave heights: ${d.source || 'Copernicus Marine Service'}.`;
    // coastline for the little map: the same file the forecast map uses (usually already in the browser cache)
    const tag = (window.__raalhu && window.__raalhu.state && window.__raalhu.state.index && window.__raalhu.state.index.coast) || 'c1';
    load('coast', tag).then(c => { coast = c; draw(); }).catch(() => {});
  }).catch(() => { root.innerHTML = '<p class="rx-empty">The satellite check could not be loaded.</p>'; });
})();
