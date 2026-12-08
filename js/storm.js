// Raalhu · Storm tab. Plain script (no modules) so storm.html also works when
// opened straight from disk. Data files are scripts that fill window.RAALHU_DATA,
// written by raalhu-model/storm/run_storm.py.
(function () {
'use strict';

const DATA = 'data/';
const MVT_H = 5;
const REG = (window.RAALHU_DATA = window.RAALHU_DATA || {});
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v, d = 1) => (v == null || !isFinite(v)) ? '–' : (+v).toFixed(d);

// ------------------------------------------------------------------ colour ramps (same as the forecast)
const RAMPS = {
  sea: ['#30123b', '#4145ab', '#4675ed', '#39a2fc', '#1bcfd4', '#24eca6', '#61fc6c', '#a4fc3b', '#d1e834', '#f3c63a', '#fe9b2d', '#f36315', '#d93806', '#b11901', '#7a0403'],
  wind: ['#f7fcfd', '#c5e8e2', '#70c3cb', '#3489bc', '#2b4d94', '#7a3ba0', '#c2307a', '#e8513d', '#f5a53a', '#fff07a'],
  msl: ['#7a0403', '#c42a10', '#f36315', '#f3c63a', '#a4fc3b', '#24eca6', '#39a2fc', '#4145ab', '#30123b'],
};
const LAYERS = {
  hs: { name: 'Wave height', unit: 'm', ramp: 'sea', min: 0, max: 3, gamma: 1, ticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], top: '3+' },
  wind: { name: 'Wind speed', unit: 'm/s', ramp: 'wind', min: 0, max: 45, gamma: 1, ticks: [0, 5, 10, 17, 25, 33, 45] },
  msl: { name: 'Sea-level pressure', unit: 'hPa', ramp: 'msl', min: 975, max: 1015, gamma: 1, ticks: [975, 985, 995, 1005, 1015] },
};
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function rampLUT(name) {
  const st = RAMPS[name].map(hexRgb), out = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const p = (i / 255) * (st.length - 1), k = Math.min(st.length - 2, Math.floor(p)), f = p - k;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = st[k][c] + (st[k + 1][c] - st[k][c]) * f;
  }
  return out;
}
const LUT = Object.fromEntries(Object.keys(RAMPS).map(k => [k, rampLUT(k)]));
const rampCss = n => `linear-gradient(90deg,${RAMPS[n].join(',')})`;
const norm = (L, v) => Math.pow(clamp((v - L.min) / (L.max - L.min), 0, 1), L.gamma);

// chance classes
let CLASSES = [[0.05, 'Low'], [0.25, 'Moderate'], [0.5, 'High'], [1.01, 'Very high']];
const CLASS_VAR = ['--c1', '--c2', '--c3', '--c4'];
const cssVar = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function classOf(p) { for (let i = 0; i < CLASSES.length; i++) if (p < CLASSES[i][0]) return i; return CLASSES.length - 1; }
const classCol = p => cssVar(CLASS_VAR[classOf(p)]);
const pct = p => p == null ? '–' : (p < 0.01 && p > 0 ? '<1' : Math.round(100 * p)) + '%';

// ------------------------------------------------------------------ time
const toDate = s => new Date(s);
const mvt = d => new Date(d.getTime() + MVT_H * 3600e3);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Indexes of the first time step of each Maldives calendar day. */
function dayStarts(times) {
  const out = []; let prev = null;
  times.forEach((t, i) => { const d = mvt(toDate(t)).getUTCDate(); if (d !== prev) out.push(i); prev = d; });
  return out;
}
function tLabel(s, short) {
  const d = mvt(toDate(s));
  const hh = String(d.getUTCHours()).padStart(2, '0') + ':00';
  return short ? `${DAYS[d.getUTCDay()]} ${hh}` : `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · ${hh}`;
}

// ------------------------------------------------------------------ data loading
function getData(key) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${DATA}${key}.js?v=${state.tag || 0}`;
    s.onload = () => { const v = REG[key]; delete REG[key]; s.remove(); v === undefined ? reject(new Error(key)) : resolve(v); };
    s.onerror = () => { s.remove(); reject(new Error(key)); };
    document.head.append(s);
  });
}
async function pngPixels(b64) {
  const bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: 'image/png' });
  let bmp;
  try { bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch { bmp = await createImageBitmap(blob); }
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0);
  return { w: bmp.width, h: bmp.height, d: x.getImageData(0, 0, bmp.width, bmp.height).data };
}

/** Decode a frame. Regional frames have two tiles; nest frames only the left one. */
function decode(px, nx, ny, enc, withAtm) {
  const n = nx * ny, W = px.w;
  const f = { hs: new Float32Array(n), tm: new Float32Array(n), wd: new Float32Array(n) };
  if (withAtm) { f.wind = new Float32Array(n); f.wnd = new Float32Array(n); f.msl = new Float32Array(n); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, a = (j * W + i) * 4, r = px.d[a];
    if (r >= enc.land) { f.hs[k] = NaN; f.tm[k] = NaN; f.wd[k] = NaN; }
    else { f.hs[k] = enc.hs_max * (r / 253) ** 2; f.tm[k] = px.d[a + 1] * enc.tm_step; f.wd[k] = px.d[a + 2] / 256 * 360; }
    if (withAtm) {
      const b = (j * W + i + nx) * 4;
      f.wind[k] = px.d[b] * enc.wind_step; f.wnd[k] = px.d[b + 1] / 256 * 360; f.msl[k] = px.d[b + 2] + enc.msl_base;
    }
  }
  return f;
}

// ------------------------------------------------------------------ state
const state = { ev: null, meta: null, islands: [], frames: [], nests: {}, details: {}, t: 0, layer: 'hs',
  chance: 'event', sel: null, playing: false, tag: Date.now() };
let map, overlay, nestOverlays = {}, arrowLayer, islandLayer, polyLayer, trackLayer, eyeMarker, renderer;

// ------------------------------------------------------------------ geometry helpers
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
function sampleGrid(f, b, nx, ny, lon, lat, key = 'hs') {
  // b = [w, s, e, n] cell edges; row 0 = north
  const fx = (lon - b[0]) / (b[2] - b[0]) * nx - 0.5, fy = (b[3] - lat) / (b[3] - b[1]) * ny - 0.5;
  if (fx < -0.5 || fy < -0.5 || fx > nx - 0.5 || fy > ny - 0.5) return null;
  const i = clamp(Math.floor(fx), 0, nx - 2), j = clamp(Math.floor(fy), 0, ny - 2), tx = clamp(fx - i, 0, 1), ty = clamp(fy - j, 0, 1);
  const A = f[key], v = [A[j * nx + i], A[j * nx + i + 1], A[(j + 1) * nx + i], A[(j + 1) * nx + i + 1]];
  const w = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
  let s = 0, ws = 0;
  for (let k = 0; k < 4; k++) if (isFinite(v[k])) { s += v[k] * w[k]; ws += w[k]; }
  return ws > 0.3 ? s / ws : null;
}
function sampleDir(f, b, nx, ny, lon, lat, key) {
  const i = clamp(Math.round((lon - b[0]) / (b[2] - b[0]) * nx - 0.5), 0, nx - 1);
  const j = clamp(Math.round((b[3] - lat) / (b[3] - b[1]) * ny - 0.5), 0, ny - 1);
  const v = f[key][j * nx + i]; return isFinite(v) ? v : null;
}

/** Paint one field onto a canvas reprojected to Web Mercator rows, return a data URL. */
function paint(f, nx, ny, b, layerId) {
  const L = LAYERS[layerId], lut = LUT[L.ramp], key = layerId === 'hs' ? 'hs' : layerId;
  const H = Math.max(ny, 2), c = document.createElement('canvas'); c.width = nx; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(nx, H), m0 = merc(b[3]), m1 = merc(b[1]);
  for (let r = 0; r < H; r++) {
    const m = m0 + (m1 - m0) * (r + 0.5) / H, lat = (Math.atan(Math.exp(m)) - Math.PI / 4) * 360 / Math.PI;
    const j = clamp(Math.round((b[3] - lat) / (b[3] - b[1]) * ny - 0.5), 0, ny - 1);
    for (let i = 0; i < nx; i++) {
      const v = f[key][j * nx + i], o = (r * nx + i) * 4;
      if (!isFinite(v) || (key !== 'hs' && !isFinite(f.hs[j * nx + i]) && layerId !== 'msl' && layerId !== 'wind')) { img.data[o + 3] = 0; continue; }
      const q = Math.round(norm(L, v) * 255);
      img.data[o] = lut[q * 3]; img.data[o + 1] = lut[q * 3 + 1]; img.data[o + 2] = lut[q * 3 + 2]; img.data[o + 3] = 215;
    }
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}
const llb = b => [[b[1], b[0]], [b[3], b[2]]];

// ------------------------------------------------------------------ map
function initMap() {
  renderer = L.canvas({ padding: 0.3 });
  map = L.map('map', { zoomControl: true, preferCanvas: true, worldCopyJump: false, minZoom: 5, maxZoom: 16 });
  const esri = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { attribution: 'Imagery © Esri', maxZoom: 18 });
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors', maxZoom: 19 });
  esri.addTo(map);
  L.control.layers({ 'Satellite': esri, 'Map': osm }, null, { position: 'topleft' }).addTo(map);
  map.createPane('field'); map.getPane('field').style.zIndex = 350;
  map.createPane('nest'); map.getPane('nest').style.zIndex = 360;
  map.createPane('arrows'); map.getPane('arrows').style.zIndex = 380; map.getPane('arrows').style.pointerEvents = 'none';
  trackLayer = L.layerGroup().addTo(map);
  islandLayer = L.layerGroup().addTo(map);
  polyLayer = L.layerGroup();
  arrowLayer = new ArrowLayer().addTo(map);
  map.on('zoomend', () => { syncPolys(); maybeLoadNests(); });
  map.on('moveend', maybeLoadNests);
  map.on('click', e => showPoint(e.latlng));
}

const ArrowLayer = L.Layer.extend({
  onAdd(m) {
    this._c = L.DomUtil.create('canvas', 'leaflet-zoom-hide'); m.getPane('arrows').appendChild(this._c);
    m.on('moveend zoomend resize', this.draw, this); this.draw();
  },
  onRemove(m) { this._c.remove(); m.off('moveend zoomend resize', this.draw, this); },
  draw() {
    const m = this._map; if (!m) return;
    const s = m.getSize(), dpr = window.devicePixelRatio || 1, c = this._c;
    L.DomUtil.setPosition(c, m.containerPointToLayerPoint([0, 0]));
    c.width = s.x * dpr; c.height = s.y * dpr; c.style.width = s.x + 'px'; c.style.height = s.y + 'px';
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, s.x, s.y);
    const fr = state.frames[state.t]; if (!fr) return;
    const M = state.meta, b = M.regional.bounds, nx = M.regional.nx, ny = M.regional.ny;
    const useWind = state.layer !== 'hs', key = useWind ? 'wnd' : 'wd', mag = useWind ? 'wind' : 'hs';
    const step = 46;
    x.lineCap = 'round';
    for (let py = step / 2; py < s.y; py += step) for (let px = step / 2; px < s.x; px += step) {
      const ll = m.containerPointToLatLng([px, py]);
      let d = sampleDir(fr, b, nx, ny, ll.lng, ll.lat, key), v = sampleGrid(fr, b, nx, ny, ll.lng, ll.lat, mag);
      if (d == null || v == null) continue;
      const len = useWind ? clamp(6 + v * 0.55, 7, 22) : clamp(7 + v * 2.2, 8, 22);
      const a = (d + 180) * Math.PI / 180, dx = Math.sin(a) * len / 2, dy = -Math.cos(a) * len / 2;
      for (const [col, w] of [['rgba(0,0,0,.55)', 3.6], ['#fff', 1.6]]) {
        x.strokeStyle = col; x.lineWidth = w; x.beginPath();
        x.moveTo(px - dx, py - dy); x.lineTo(px + dx, py + dy);
        const hx = px + dx, hy = py + dy, ha = 0.5, hl = 5;
        x.moveTo(hx, hy); x.lineTo(hx - hl * Math.sin(a - ha), hy + hl * Math.cos(a - ha));
        x.moveTo(hx, hy); x.lineTo(hx - hl * Math.sin(a + ha), hy + hl * Math.cos(a + ha));
        x.stroke();
      }
    }
  },
});

function drawField() {
  const M = state.meta, fr = state.frames[state.t]; if (!fr) return;
  const url = paint(fr, M.regional.nx, M.regional.ny, M.regional.bounds, state.layer);
  if (!overlay) overlay = L.imageOverlay(url, llb(M.regional.bounds), { pane: 'field', interactive: false }).addTo(map);
  else overlay.setUrl(url);
  for (const [k, n] of Object.entries(M.nests)) {
    const nf = state.nests[k]?.frames?.[state.t];
    const show = state.layer === 'hs' && nf && map.getZoom() >= 8;
    if (!show) { if (nestOverlays[k]) { nestOverlays[k].remove(); delete nestOverlays[k]; } continue; }
    const u = paint(nf, n.nx, n.ny, n.bounds, 'hs');
    if (!nestOverlays[k]) nestOverlays[k] = L.imageOverlay(u, llb(n.bounds), { pane: 'nest', interactive: false }).addTo(map);
    else nestOverlays[k].setUrl(u);
  }
  arrowLayer.draw();
}

async function maybeLoadNests() {
  if (!state.meta || map.getZoom() < 8) { drawField(); return; }
  const v = map.getBounds();
  for (const [k, n] of Object.entries(state.meta.nests)) {
    if (state.nests[k] || !v.intersects(L.latLngBounds(llb(n.bounds)))) continue;
    state.nests[k] = { loading: true, frames: [] };
    loadNest(k).then(drawField);
  }
  drawField();
}
async function loadNest(k) {
  const M = state.meta, n = M.nests[k], out = state.nests[k];
  await Promise.all(n.frames.map(async name => {
    const idx = +name.slice(1);
    try {
      const d = await getData(`storm/${M.id}/nest_${k}_${name}`);
      out.frames[idx] = decode(await pngPixels(d.png), n.nx, n.ny, M.encoding, false);
    } catch { /* missing frame */ }
  }));
  out.loading = false;
  return out;
}

// ------------------------------------------------------------------ islands & tracks
function islandRadius() { const z = map.getZoom(); return clamp(2 + (z - 6) * 1.3, 3, 9); }
function islandChance(isl) { return state.chance === 'event' ? isl.co : (isl.ct[state.t] || 0) / 100; }
function drawIslands() {
  islandLayer.clearLayers();
  const sorted = [...state.islands].sort((a, b) => islandChance(a) - islandChance(b));
  for (const isl of sorted) {
    const p = islandChance(isl), sel = state.sel && state.sel.id === isl.id;
    const rough = isl.mode !== 'nest', col = p < 0.005 ? cssVar('--c0') : classCol(p);
    const mk = L.circleMarker([isl.lat, isl.lon], { renderer, radius: islandRadius() + (sel ? 3 : 0), weight: sel ? 3 : rough ? 2.2 : 1.2,
      color: sel ? '#fff' : rough ? col : '#0b1a1f', fillColor: col, fillOpacity: rough ? 0.25 : 0.95, dashArray: rough ? '2 2' : null });
    mk.bindTooltip(`<b>${esc(isl.name)}</b><br>${pct(p)} chance of overwash${state.chance === 'now' ? ' now' : ''}${rough ? '<br><i>rough estimate (no detailed atoll grid)</i>' : ''}`, { className: 'isl-tip', direction: 'top' });
    mk.on('click', e => { L.DomEvent.stopPropagation(e); selectIsland(isl); });
    islandLayer.addLayer(mk);
  }
  syncPolys();
}
function syncPolys() {
  if (!map) return;
  const z = map.getZoom();
  if (z >= 11 && !map.hasLayer(polyLayer)) {
    polyLayer.clearLayers();
    for (const isl of state.islands) {
      const p = isl.co;
      L.polygon(isl.ring.map(q => [q[1], q[0]]), { renderer, weight: 1, color: '#fff', fillColor: classCol(p), fillOpacity: 0.55 })
        .on('click', e => { L.DomEvent.stopPropagation(e); selectIsland(isl); }).addTo(polyLayer);
    }
    polyLayer.addTo(map);
  } else if (z < 11 && map.hasLayer(polyLayer)) polyLayer.remove();
  islandLayer.eachLayer(l => l.setRadius && l.setRadius(islandRadius() + (l.options.weight === 3 ? 3 : 0)));
}
function drawTracks() {
  trackLayer.clearLayers();
  const M = state.meta;
  for (const [k, b] of Object.entries(M.nests)) {
    L.rectangle(llb(b.bounds), { weight: 1, dashArray: '4 4', color: '#ffffffaa', fill: false, interactive: false }).addTo(trackLayer);
  }
  if (M.official_track) {
    L.polyline(M.official_track.map(p => [p.lat, p.lon]), { color: '#fff', weight: 2, dashArray: '6 6', interactive: false }).addTo(trackLayer);
  }
  for (const m of M.members) {
    const tr = (M.tracks[m] || []).filter(p => p.closed);
    if (tr.length < 2) continue;
    const det = m === 'det';
    L.polyline(tr.map(p => [p.lat, p.lon]), { color: det ? '#ffffff' : '#ffd166', weight: det ? 3 : 1.5,
      opacity: det ? 0.95 : 0.4 + 0.6 * (M.weights[m] || 0), interactive: false }).addTo(trackLayer);
  }
  eyeMarker = L.marker([0, 0], { icon: L.divIcon({ className: 'storm-eye' }), interactive: false, keyboard: false });
  placeEye();
}
function placeEye() {
  const M = state.meta, t = M.times[state.t].slice(0, 16), tr = (M.tracks.det || []);
  const p = tr.find(q => q.time.slice(0, 16) === t);
  if (p && p.closed) { eyeMarker.setLatLng([p.lat, p.lon]); if (!trackLayer.hasLayer(eyeMarker)) eyeMarker.addTo(trackLayer); }
  else if (trackLayer.hasLayer(eyeMarker)) trackLayer.removeLayer(eyeMarker);
}

// ------------------------------------------------------------------ legend & time
function drawLegend() {
  const L_ = LAYERS[state.layer];
  const ticks = L_.ticks.map((t, i) => `<span style="position:absolute;left:${norm(L_, t) * 100}%;transform:translateX(${i === 0 ? '0' : i === L_.ticks.length - 1 ? '-100%' : '-50%'})">${i === L_.ticks.length - 1 && L_.top ? L_.top : t}</span>`).join('');
  const chips = CLASSES.map(([, n], i) => `<span class="chip"><span class="dot" style="background:${cssVar(CLASS_VAR[i])}"></span>${n}</span>`).join('');
  $('#legend').innerHTML = `<b>${L_.name}</b> <span style="color:var(--ink3)">(${L_.unit})</span>
    <div class="bar" style="background:${rampCss(L_.ramp)}"></div><div class="ticks" style="position:relative;height:14px">${ticks}</div>
    <div style="margin-top:6px"><b>Islands:</b> chance of flooding / overwash${state.chance === 'now' ? ' at this time' : ' (whole storm)'}</div>
    <div class="chips">${chips}<span class="chip"><span class="dot" style="background:transparent;border:2px dashed var(--ink3)"></span>rough estimate</span></div>`;
}
function setTime(k) {
  const M = state.meta; if (!M) return;
  state.t = clamp(k, 0, M.times.length - 1);
  $('#slider').value = state.t;
  const d = mvt(toDate(M.times[state.t]));
  $('#nowLbl').innerHTML = `${tLabel(M.times[state.t])} <small>Maldives time (UTC+5)</small>`;
  drawField(); placeEye();
  if (state.chance === 'now') drawIslands();
  updatePanelTime();
}
function dayMarks() {
  const M = state.meta, n = M.times.length; const out = [];
  dayStarts(M.times).forEach(i => { const d = mvt(toDate(M.times[i])); out.push(`<span>${DAYS[d.getUTCDay()]} ${d.getUTCDate()}</span>`); });
  $('#dayMarks').innerHTML = out.join('');
}

// ------------------------------------------------------------------ charts (SVG)
function chart({ times, lines = [], areas = [], bands = [], hband, y0, y1, unit, h = 170, y2 }) {
  const W = 400, H = h, pl = 34, pr = y2 ? 34 : 8, pt = 8, pb = 20, n = times.length;
  const X = i => pl + (W - pl - pr) * i / Math.max(1, n - 1);
  const Y = v => pt + (H - pt - pb) * (1 - (v - y0) / (y1 - y0));
  const Y2 = y2 ? v => pt + (H - pt - pb) * (1 - (v - y2.min) / (y2.max - y2.min)) : null;
  let g = '';
  const step = niceStep((y1 - y0) / 4);
  for (let v = Math.ceil(y0 / step) * step; v <= y1 + 1e-9; v += step) g += `<line class="grid" x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pl - 4}" y="${Y(v) + 3}" text-anchor="end">${+v.toFixed(2)}</text>`;
  if (y2) { const s2 = niceStep((y2.max - y2.min) / 4); for (let v = Math.ceil(y2.min / s2) * s2; v <= y2.max; v += s2) g += `<text x="${W - pr + 4}" y="${Y2(v) + 3}">${+v.toFixed(1)}</text>`; }
  dayStarts(times).forEach(i => { if (!i) return; const d = mvt(toDate(times[i])); g += `<line class="grid" x1="${X(i)}" x2="${X(i)}" y1="${pt}" y2="${H - pb}"/><text x="${X(i) + 2}" y="${H - 6}">${DAYS[d.getUTCDay()]} ${d.getUTCDate()}</text>`; });
  if (hband) g += `<rect x="${pl}" width="${W - pl - pr}" y="${Y(hband[1])}" height="${Y(hband[0]) - Y(hband[1])}" fill="url(#hatch)" opacity=".9"/><text x="${W - pr - 4}" y="${Y(hband[1]) + 11}" text-anchor="end" style="fill:var(--ink2)">island crest ${hband[0]}–${hband[1]} m</text>`;
  for (const b of bands) g += `<path d="${b.lo.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join('')}${b.hi.map((v, i) => `L${X(n - 1 - i)},${Y(b.hi[n - 1 - i])}`).join('')}Z" fill="${b.color}" opacity="${b.op || 0.25}"/>`;
  for (const a of areas) g += `<path d="${a.lo.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join('')}${a.hi.map((v, i) => `L${X(n - 1 - i)},${Y(a.hi[n - 1 - i])}`).join('')}Z" fill="${a.color}" opacity=".75"/>`;
  for (const l of lines) {
    const yy = l.axis2 ? Y2 : Y;
    g += `<path d="${l.y.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${yy(v == null || !isFinite(v) ? (l.axis2 ? y2.min : y0) : v)}`).join('')}" fill="none" stroke="${l.color}" stroke-width="${l.w || 1.8}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ''}/>`;
  }
  g += `<line class="cursor" x1="${X(state.t)}" x2="${X(state.t)}" y1="${pt}" y2="${H - pb}" stroke="var(--ink)" stroke-width="1" opacity=".7"/>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" data-pl="${pl}" data-pr="${pr}" data-n="${n}"><defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--raise)"/><line x1="0" y1="0" x2="0" y2="6" stroke="var(--line)" stroke-width="3"/></pattern></defs>${g}</svg>`;
}
function niceStep(s) { const p = Math.pow(10, Math.floor(Math.log10(s || 1))), f = s / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function wireCharts(root) {
  root.querySelectorAll('svg.chart').forEach(svg => svg.addEventListener('click', e => {
    const r = svg.getBoundingClientRect(), pl = +svg.dataset.pl, pr = +svg.dataset.pr, n = +svg.dataset.n;
    const x = (e.clientX - r.left) / r.width * 400;
    setTime(Math.round((x - pl) / (400 - pl - pr) * (n - 1)));
  }));
}
function updatePanelTime() {
  const root = $('#panel');
  root.querySelectorAll('svg.chart').forEach(svg => {
    const pl = +svg.dataset.pl, pr = +svg.dataset.pr, n = +svg.dataset.n, x = pl + (400 - pl - pr) * state.t / Math.max(1, n - 1);
    const c = svg.querySelector('.cursor'); if (c) { c.setAttribute('x1', x); c.setAttribute('x2', x); }
  });
  root.querySelectorAll('tr[data-t]').forEach(tr => tr.classList.toggle('cur', +tr.dataset.t === state.t));
  const nowBox = root.querySelector('#nowBox'); if (nowBox && state.sel?.render) nowBox.innerHTML = state.sel.render();
}

// ------------------------------------------------------------------ panel: overview
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function overview() {
  state.sel = null; drawIslands(); history.replaceState(null, '', location.pathname + `#e=${state.meta.id}`);
  const M = state.meta, isl = state.islands;
  const counts = CLASSES.map(() => 0); isl.forEach(i => counts[classOf(i.co)]++);
  const nRough = isl.filter(i => i.mode !== 'nest').length;
  const top = [...isl].sort((a, b) => b.co - a.co).slice(0, 25);
  const nEns = M.ensemble_size, runs = M.members.length;
  const row = i => `<li data-id="${i.id}" tabindex="0" role="button" aria-label="${esc(i.name)}: ${pct(i.co)} modelled overwash chance"><span class="dot" style="background:${classCol(i.co)}"></span>
      <span class="nm">${esc(i.name)}<small>${i.mode !== 'nest' ? 'Rough · ' : ''}${esc(M.atolls[i.atoll]?.name || 'Outside atoll boxes')} · ${fmt(i.hs)} m waves</small></span><span class="pc">${pct(i.co)}</span></li>`;
  $('#panel').innerHTML = `
    <h2>Storm overview</h2>
    <p class="muted">Modelled flooding / overwash chance · whole storm</p>
    <div class="counts">${CLASSES.map(([, n], i) => `<div><b style="color:${cssVar(CLASS_VAR[i])}">${counts[i]}</b><span>${n}</span></div>`).join('')}</div>
    ${nRough ? `<p class="coverage-note">${nRough} rough estimates (hollow circles on map).</p>` : ''}
    <h3>Highest overwash chance</h3>
    <ul class="list">${top.slice(0,5).map(row).join('')}</ul>
    ${top.length>5 ? `<details class="storm-detail"><summary>View ${top.length-5} more islands</summary><ul class="list">${top.slice(5).map(row).join('')}</ul></details>` : ''}
    <details class="storm-detail"><summary>Model information</summary>
    <p class="muted">${esc(M.window[0])} → ${esc(M.window[1])} (Maldives time) · forecast cycle ${esc(M.cycle.slice(0, 13).replace('T', ' '))}Z</p>
    <p class="muted">${isl.length-nRough} islands from detailed atoll grids; ${nRough} rough estimates.</p>
    <div class="note">Waves from SWAN: a ${M.regional.dx.toFixed(2)}° grid over the region, with detailed atoll grids (dashed boxes) where the storm is strongest.
      ${runs} model runs${nEns ? ` stand for a ${nEns}-member ensemble` : ''}; the chance combines the spread of the storm's track and strength with the uncertain height of each island (taken as ${M.surge.crest[0]}–${M.surge.crest[1]} m above mean sea level).</div></details>
    ${howItWorks()}`;
  $('#panel').querySelectorAll('li[data-id]').forEach(li => {
    li.onclick = () => { const i = state.islands.find(q => q.id === li.dataset.id); if(i) selectIsland(i, true); };
    li.onkeydown = e => { if(e.key === 'Enter' || e.key === ' ') {e.preventDefault();li.click();} };
  });
}
function howItWorks() {
  return `<details class="how"><summary>How the chance is worked out</summary>
    <p>For every island the coast is split into ${8} zones (N, NE, …). For each zone the model reads the waves at the edge of the reef in front of it and adds up the water level:</p>
    <ul><li><b>Tide</b> from tide tables.</li><li><b>Low pressure</b>: the sea rises about 1 cm for every hPa the pressure drops.</li>
    <li><b>Wind set-up</b>: wind piling water against lagoon shores.</li><li><b>Wave set-up</b>: breaking waves raising the water on the reef flat.</li></ul>
    <p>That is the <b>still water level</b>. Adding the run-up of the waves that cross the reef gives the <b>overwash level</b>. The chance is how likely that level is to reach the top of the island's beach ridge.</p>
    <p>This is a screening tool for where to look first. It does not model water flowing over or through an island.</p></details>`;
}

// ------------------------------------------------------------------ panel: island
async function selectIsland(isl, fly) {
  state.sel = { id: isl.id, isl }; drawIslands();
  history.replaceState(null, '', location.pathname + `#e=${state.meta.id}&i=${isl.id}`);
  if (fly) map.flyTo([isl.lat, isl.lon], Math.max(map.getZoom(), 11), { duration: 0.8 });
  const key = isl.atoll || 'other';
  $('#panel').innerHTML = `<button class="back">← All islands</button><h2>${esc(isl.name)}</h2><p class="muted">Loading…</p>`;
  $('#panel .back').onclick = overview;
  if (!state.details[key]) {
    try { state.details[key] = await getData(`storm/${state.meta.id}/detail_${key}`); } catch { state.details[key] = {}; }
  }
  if (state.sel?.id !== isl.id) return;
  const d = state.details[key][isl.id];
  if (!d) { $('#panel').innerHTML += '<p>No detail for this island.</p>'; return; }
  renderIsland(isl, d);
}
function meter(lbl, p) {
  const c = classCol(p);
  return `<div class="meter"><div class="lbl">${lbl}</div><div class="val">${pct(p)}</div><div class="cls" style="color:${c}">${CLASSES[classOf(p)][1]}</div><div class="track"><i style="width:${Math.max(2, p * 100)}%;background:${c}"></i></div></div>`;
}
function rose(sectors) {
  const R = 70, cx = 85, cy = 85, n = sectors.length; let g = '';
  sectors.forEach((s, k) => {
    const a0 = (s.bearing - 180 / n) * Math.PI / 180, a1 = (s.bearing + 180 / n) * Math.PI / 180, r0 = 20;
    const P = (a, r) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
    g += `<path d="M${P(a0, r0)} L${P(a0, R)} A${R},${R} 0 0 1 ${P(a1, R)} L${P(a1, r0)} A${r0},${r0} 0 0 0 ${P(a0, r0)}Z" fill="${classCol(s.chance)}" stroke="var(--surface)" stroke-width="2" ${s.side === 'lagoon' ? 'fill-opacity=".75"' : ''}><title>${s.sector} (${s.side}): ${pct(s.chance)}, waves ${fmt(s.hs_peak)} m</title></path>`;
    const am = s.bearing * Math.PI / 180;
    g += `<text x="${cx + (R + 9) * Math.sin(am)}" y="${cy - (R + 9) * Math.cos(am) + 3}" text-anchor="middle">${s.sector}</text>`;
    if (s.side === 'lagoon') g += `<text x="${cx + 45 * Math.sin(am)}" y="${cy - 45 * Math.cos(am) + 3}" text-anchor="middle" style="fill:#000;font-weight:700">L</text>`;
  });
  g += `<circle cx="${cx}" cy="${cy}" r="9" fill="var(--sea)"/>`;
  return `<svg viewBox="0 0 170 170" width="170" height="170">${g}</svg>`;
}
function renderIsland(isl, d) {
  const M = state.meta, s = d.series, T = M.times;
  const priorOpen = new Set(Array.from($('#panel').querySelectorAll('details[data-detail][open]'), el => el.dataset.detail));
  const detail = (key, title) => `<details class="storm-detail" data-detail="${key}"${priorOpen.has(key) ? ' open' : ''}><summary>${title}</summary>`;
  const peakOwl = Math.max(...s.owl), ymax = Math.max(M.surge.crest[1] + 0.3, Math.max(...s.owl_hi) + 0.2);
  const ymin = Math.min(0, ...s.tide) - 0.1;
  const c1 = s.tide.map((v, i) => v + s.ib[i]), c2 = c1.map((v, i) => v + s.wset[i]), c3 = c2.map((v, i) => v + s.vset[i]);
  const hsMax = Math.max(1, ...s.hs_ocean, ...s.hs_lagoon) * 1.1, wMax = Math.max(10, ...s.wind) * 1.1;
  const worst = [...d.sectors].sort((a, b) => b.chance - a.chance)[0];
  const lag = d.sectors.some(z => z.side === 'lagoon');
  state.sel.render = () => {
    const k = state.t;
    return `<div class="facts"><div class="fact"><b>${fmt(s.hs_ocean[k])} m</b><span>waves, ocean side</span></div>
      <div class="fact"><b>${fmt(s.wind[k], 0)} m/s</b><span>wind from ${fmt(s.wdir[k], 0)}°</span></div>
      <div class="fact"><b>${fmt(s.owl[k], 2)} m</b><span>overwash level (${s.worst_zone[k]})</span></div></div>`;
  };
  $('#panel').innerHTML = `
    <button class="back">← All islands</button>
    <h2>${esc(isl.name)}<span class="badge">${isl.mode === 'nest' ? 'atoll model' : 'regional only'}</span></h2>
    <p class="muted">${esc(M.atolls[isl.atoll]?.name || '')} · Whole storm</p>
    ${isl.mode !== 'nest' ? '<p class="coverage-note">Regional grid only — rough estimate.</p>' : ''}
    <div class="meters">${meter('Wave overwash chance', isl.co)}${meter('Still-water flooding chance', isl.cf)}</div>
    <p class="peak-note"><b>Peak:</b> ${tLabel(isl.pt)} · ${worst.sector} (${worst.side})<br>Overwash ${fmt(peakOwl, 2)} m · crest ${d.crest[0]}–${d.crest[1]} m</p>
    <h3>At the selected time</h3><div id="nowBox">${state.sel.render()}</div>
    ${detail('sea','Waves &amp; wind')}
    <div class="keys"><span><i style="background:#3fa4ff"></i>Waves, ocean side (m)</span>${lag ? '<span><i style="background:#8dd5c5"></i>Waves, lagoon side (m)</span>' : ''}<span><i style="background:#f5a53a"></i>Wind (m/s, right axis)</span></div>
    ${chart({ times: T, y0: 0, y1: hsMax, y2: { min: 0, max: wMax }, lines: [
      { y: s.hs_ocean, color: '#3fa4ff', w: 2.2 }, ...(lag ? [{ y: s.hs_lagoon, color: '#8dd5c5', w: 2 }] : []),
      { y: s.wind, color: '#f5a53a', axis2: true, dash: '4 3' }] })}
    </details>
    ${detail('water','Water levels')}<p class="muted">Worst zone · metres above mean sea level</p>
    <div class="keys"><span><i style="background:#4675ed"></i>Tide (highest in each 3 h)</span><span><i style="background:#9a4fb5"></i>Low pressure</span><span><i style="background:#24b3a0"></i>Wind set-up</span><span><i style="background:#f3c63a"></i>Wave set-up</span><span><i style="background:#d42a2a"></i>Overwash level (band = model spread)</span></div>
    ${chart({ times: T, y0: ymin, y1: ymax, h: 200, hband: d.crest,
      areas: [{ lo: s.tide.map(() => 0), hi: s.tide, color: '#4675ed' }, { lo: s.tide, hi: c1, color: '#9a4fb5' }, { lo: c1, hi: c2, color: '#24b3a0' }, { lo: c2, hi: c3, color: '#f3c63a' }],
      bands: [{ lo: s.owl_lo, hi: s.owl_hi, color: '#d42a2a', op: 0.18 }],
      lines: [{ y: s.swl, color: 'var(--ink)', w: 1.2 }, { y: s.owl, color: '#d42a2a', w: 2.2 }] })}
    </details>
    ${detail('coast','Coast zones')}
    <div class="rosewrap">${rose(d.sectors)}<div class="zl">Colour = chance of overwash for that side of the island over the whole storm. <b>L</b> = lagoon side.<br>
      ${d.sectors.map(z => `${z.sector}: ${pct(z.chance)} · ${fmt(z.hs_peak)} m waves${z.reef_width_m ? ` · reef ${z.reef_width_m} m` : ''}`).join('<br>')}</div></div>
    </details>
    ${detail('table','3-hourly values')}
    <div class="tblwrap"><table class="tbl"><thead><tr><th>Time (MVT)</th><th>Waves</th><th>Wind</th><th>Tide</th><th>Still</th><th>Overwash</th><th>Chance</th></tr></thead><tbody>
    ${T.map((t, i) => `<tr data-t="${i}"><td>${tLabel(t, true)}</td><td>${fmt(s.hs_ocean[i])}</td><td>${fmt(s.wind[i], 0)}</td><td>${fmt(s.tide[i], 2)}</td><td>${fmt(s.swl[i], 2)}</td><td>${fmt(s.owl[i], 2)}</td><td style="color:${classCol(s.chance_over[i])}">${pct(s.chance_over[i])}</td></tr>`).join('')}
    </tbody></table></div></details>
    ${isl.mode !== 'nest' ? '<div class="note">This island is outside the detailed atoll grids for this storm, so its waves come from the coarser regional grid. Treat the numbers as rough.</div>' : ''}
    ${detail('source','Location information')}<p class="muted">${d.area_km2 ? `Area: ${(+d.area_km2).toFixed(2)} km² · ` : ''}Tide: ${esc(d.tide_station)}</p></details>
    ${howItWorks()}`;
  $('#panel .back').onclick = overview;
  $('#panel').querySelectorAll('tr[data-t]').forEach(tr => tr.onclick = () => setTime(+tr.dataset.t));
  wireCharts($('#panel'));
  updatePanelTime();
}

// ------------------------------------------------------------------ panel: open sea point
function showPoint(ll) {
  const M = state.meta; if (!M) return;
  const b = M.regional.bounds, nx = M.regional.nx, ny = M.regional.ny;
  if (ll.lng < b[0] || ll.lng > b[2] || ll.lat < b[1] || ll.lat > b[3]) return;
  let src = 'regional grid', nestKey = null;
  for (const [k, n] of Object.entries(M.nests)) {
    const q = n.bounds; if (ll.lng > q[0] && ll.lng < q[2] && ll.lat > q[1] && ll.lat < q[3] && state.nests[k]?.frames?.length) { nestKey = k; src = `${n.name} atoll grid`; }
  }
  const hs = [], tm = [], wd = [], wind = [], wnd = [], msl = [];
  M.times.forEach((t, i) => {
    const f = state.frames[i];
    let h = null, p = null, d = null;
    if (nestKey) { const n = M.nests[nestKey], nf = state.nests[nestKey].frames[i]; if (nf) { h = sampleGrid(nf, n.bounds, n.nx, n.ny, ll.lng, ll.lat, 'hs'); p = sampleGrid(nf, n.bounds, n.nx, n.ny, ll.lng, ll.lat, 'tm'); d = sampleDir(nf, n.bounds, n.nx, n.ny, ll.lng, ll.lat, 'wd'); } }
    if (h == null && f) { h = sampleGrid(f, b, nx, ny, ll.lng, ll.lat, 'hs'); p = sampleGrid(f, b, nx, ny, ll.lng, ll.lat, 'tm'); d = sampleDir(f, b, nx, ny, ll.lng, ll.lat, 'wd'); }
    hs.push(h); tm.push(p); wd.push(d);
    wind.push(f ? sampleGrid(f, b, nx, ny, ll.lng, ll.lat, 'wind') : null);
    wnd.push(f ? sampleDir(f, b, nx, ny, ll.lng, ll.lat, 'wnd') : null);
    msl.push(f ? sampleGrid(f, b, nx, ny, ll.lng, ll.lat, 'msl') : null);
  });
  if (hs.every(v => v == null)) return;
  state.sel = { id: null };
  drawIslands();
  if (state.pin) state.pin.remove();
  state.pin = L.circleMarker(ll, { radius: 6, color: '#fff', weight: 2, fillColor: '#111', fillOpacity: 1 }).addTo(map);
  const hsMax = Math.max(1, ...hs.filter(isFinite)) * 1.1, wMax = Math.max(10, ...wind.filter(isFinite)) * 1.1;
  state.sel.render = () => {
    const k = state.t;
    return `<div class="facts"><div class="fact"><b>${fmt(hs[k])} m</b><span>wave height</span></div><div class="fact"><b>${fmt(tm[k])} s</b><span>mean period, from ${fmt(wd[k], 0)}°</span></div>
      <div class="fact"><b>${fmt(wind[k], 0)} m/s</b><span>wind from ${fmt(wnd[k], 0)}° · ${fmt(msl[k], 0)} hPa</span></div></div>`;
  };
  $('#panel').innerHTML = `<button class="back">← All islands</button>
    <h2>Sea state at ${ll.lat.toFixed(3)}°, ${ll.lng.toFixed(3)}°</h2><p class="muted">From the ${esc(src)} (most likely storm track).</p>
    <h3>At the selected time</h3><div id="nowBox">${state.sel.render()}</div>
    <details class="storm-detail"><summary>Waves &amp; wind</summary>
    <div class="keys"><span><i style="background:#3fa4ff"></i>Wave height (m)</span><span><i style="background:#f5a53a"></i>Wind (m/s, right axis)</span></div>
    ${chart({ times: M.times, y0: 0, y1: hsMax, y2: { min: 0, max: wMax }, lines: [{ y: hs, color: '#3fa4ff', w: 2.2 }, { y: wind, color: '#f5a53a', axis2: true, dash: '4 3' }] })}
    </details><details class="storm-detail"><summary>Pressure (hPa)</summary>
    ${chart({ times: M.times, y0: Math.floor(Math.min(...msl.filter(isFinite)) - 2), y1: Math.ceil(Math.max(...msl.filter(isFinite)) + 1), h: 120, lines: [{ y: msl, color: '#9a4fb5', w: 2 }] })}
    </details><details class="storm-detail"><summary>3-hourly values</summary><div class="tblwrap"><table class="tbl"><thead><tr><th>Time (MVT)</th><th>Waves</th><th>Period</th><th>From</th><th>Wind</th><th>hPa</th></tr></thead><tbody>
    ${M.times.map((t, i) => `<tr data-t="${i}"><td>${tLabel(t, true)}</td><td>${fmt(hs[i])}</td><td>${fmt(tm[i])}</td><td>${fmt(wd[i], 0)}°</td><td>${fmt(wind[i], 0)}</td><td>${fmt(msl[i], 0)}</td></tr>`).join('')}</tbody></table></div></details>`;
  $('#panel .back').onclick = () => { state.pin?.remove(); overview(); };
  $('#panel').querySelectorAll('tr[data-t]').forEach(tr => tr.onclick = () => setTime(+tr.dataset.t));
  wireCharts($('#panel'));
  updatePanelTime();
}

// ------------------------------------------------------------------ event loading
async function loadEvent(id) {
  $('#loading').hidden = false; $('#loading').textContent = 'Loading storm data…';
  const M = await getData(`storm/${id}/meta`);
  state.meta = M; state.frames = []; state.nests = {}; state.details = {};
  CLASSES = M.surge.classes || CLASSES;
  $('#testBanner').hidden = !M.mock;
  $('#tideBanner').hidden = !M.surge.tide_fallback;
  $('#evName').textContent = M.name;
  $('#evSub').textContent = `${M.window[0]} → ${M.window[1]} Maldives time · updated ${M.generated.slice(0, 16).replace('T', ' ')} UTC`;
  state.islands = await getData(`storm/${id}/islands`);
  let done = 0;
  await Promise.all(M.frames.map(async name => {
    const k = +name.slice(1);
    try {
      const d = await getData(`storm/${id}/reg_${name}`);
      state.frames[k] = decode(await pngPixels(d.png), M.regional.nx, M.regional.ny, M.encoding, true);
    } catch (e) { console.warn('frame', name, e); }
    $('#loading').textContent = `Loading storm data… ${++done}/${M.frames.length}`;
  }));
  $('#slider').max = M.times.length - 1;
  dayMarks();
  if (overlay) { overlay.remove(); overlay = null; }
  Object.values(nestOverlays).forEach(o => o.remove()); nestOverlays = {};
  map.fitBounds(llb(M.regional.bounds), { padding: [10, 10] });
  map.setZoom(Math.max(map.getZoom(), 6));
  drawTracks(); drawLegend(); drawIslands();
  // start at the time of the highest chance anywhere
  let best = 0, bestP = -1;
  M.times.forEach((t, i) => { const s = state.islands.reduce((a, q) => a + (q.ct[i] || 0), 0); if (s > bestP) { bestP = s; best = i; } });
  setTime(best);
  $('#loading').hidden = true;
  const h = new URLSearchParams(location.hash.slice(1));
  const isl = h.get('i') && state.islands.find(q => q.id === h.get('i'));
  if (isl) selectIsland(isl, true); else overview();
}

async function start() {
  initMap();
  // controls
  $('#layerSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    state.layer = b.dataset.layer; $('#layerSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    drawLegend(); drawField(); });
  $('#chanceSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    state.chance = b.dataset.chance; $('#chanceSeg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    drawLegend(); drawIslands(); });
  $('#slider').addEventListener('input', e => setTime(+e.target.value));
  $('#prevBtn').onclick = () => setTime(state.t - 1);
  $('#nextBtn').onclick = () => setTime(state.t + 1);
  $('#playBtn').onclick = () => {
    state.playing = !state.playing;
    $('#playBtn').innerHTML = state.playing ? '<svg viewBox="0 0 16 16"><path d="M5 3v10M11 3v10"/></svg>' : '<svg viewBox="0 0 16 16"><path d="M5 3v10l8-5z"/></svg>';
    const tick = () => { if (!state.playing) return; setTime(state.t + 1 > state.meta.times.length - 1 ? 0 : state.t + 1); setTimeout(tick, 700); };
    tick();
  };
  document.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    if (e.key === 'ArrowRight') setTime(state.t + 1); if (e.key === 'ArrowLeft') setTime(state.t - 1); });
  $('#themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t; try { localStorage.setItem('raalhu-theme', t); } catch { }
    drawLegend(); drawIslands(); if (state.sel?.isl) { const d = state.details[state.sel.isl.atoll || 'other']?.[state.sel.id]; if(d) renderIsland(state.sel.isl, d); }
  };
  let idx;
  try { idx = await getData('storm/index'); }
  catch { $('#loading').textContent = 'No storm run has been published yet.'; $('#evSub').textContent = 'No storm run yet.'; $('#panel').innerHTML = '<h2>No storm data</h2><p class="muted">Run raalhu-model/storm/run_storm.py to publish one.</p>'; return; }
  const evs = idx.events || [];
  if (!evs.length) { $('#loading').textContent = 'No storm run has been published yet.'; return; }
  const want = new URLSearchParams(location.hash.slice(1)).get('e');
  const first = evs.find(e => e.id === want) || evs.find(e => !/TEST$/.test(e.id)) || evs[0];
  if (evs.length > 1) {
    const sel = $('#evSel'); sel.hidden = false;
    sel.innerHTML = evs.map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
    sel.value = first.id; sel.onchange = () => loadEvent(sel.value);
  }
  try { await loadEvent(first.id); }
  catch (e) { console.error(e); $('#loading').textContent = 'Could not load the storm data.'; }
}

/* Raalhu location search bridge v1 */
function startWithLocationSearch() {
  if (typeof window.installRaalhuStormSearch === 'function') {
    window.installRaalhuStormSearch({state, map: () => map, selectIsland: isl => selectIsland(isl, false), overview});
  }
  start();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWithLocationSearch); else startWithLocationSearch();
})();
