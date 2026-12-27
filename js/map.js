// Map animation module: real borders from Natural Earth (public domain, via world-atlas),
// Web Mercator camera (lon, lat, zoom), highlights with flash/fill/flag/raise/pulse,
// routes drawn along great circles, pins, labels, colour grades. Pure canvas, offline.
import { clamp, lerp } from './util.js';

const M = { ready: false, countries: [], byName: new Map(), land110: null, land50: null, borders110: null, borders50: null, coast50: null, flags: new Map() };
export const MAP = M;
const ALIAS = {
  usa: 'United States of America', us: 'United States of America', 'united states': 'United States of America', america: 'United States of America',
  uk: 'United Kingdom', britain: 'United Kingdom', 'great britain': 'United Kingdom', england: 'United Kingdom', russia: 'Russia', ussr: 'Russia',
  'dr congo': 'Dem. Rep. Congo', drc: 'Dem. Rep. Congo', congo: 'Congo', 'south korea': 'South Korea', 'north korea': 'North Korea', uae: 'United Arab Emirates',
  'czech republic': 'Czechia', 'ivory coast': "Côte d'Ivoire", 'bosnia': 'Bosnia and Herz.', 'central african republic': 'Central African Rep.',
  'south sudan': 'S. Sudan', 'dominican republic': 'Dominican Rep.', 'equatorial guinea': 'Eq. Guinea', 'western sahara': 'W. Sahara', 'eswatini': 'eSwatini', swaziland: 'eSwatini',
  burma: 'Myanmar', 'north macedonia': 'Macedonia', 'solomon islands': 'Solomon Is.', 'falkland islands': 'Falkland Is.',
};
const A2_FIX = { Kosovo: 'xk', Somaliland: '', 'N. Cyprus': '' };

export function merc(lon, lat) {
  const phi = clamp(lat, -85, 85) * Math.PI / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2];
}
export function unmerc(x, y) {
  const lon = x * 360 - 180;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
  return [lon, lat];
}

function ringsToPath(geom, topo, path, bbox, polys) {
  const f = window.topojson.feature(topo, geom);
  const g = f.geometry; if (!g) return;
  const polysIn = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const poly of polysIn) {
    let area = 0, cx = 0, cy = 0;
    poly.forEach((ring, ri) => {
      let px = null;
      ring.forEach(([lon, lat], i) => {
        let [x, y] = merc(lon, lat);
        if (px != null) { while (x - px > 0.5) x -= 1; while (px - x > 0.5) x += 1; } // unwrap across the date line
        px = x;
        if (i) path.lineTo(x, y); else path.moveTo(x, y);
        if (ri === 0) { bbox[0] = Math.min(bbox[0], x); bbox[1] = Math.min(bbox[1], y); bbox[2] = Math.max(bbox[2], x); bbox[3] = Math.max(bbox[3], y); }
      });
      path.closePath();
      if (ri === 0) { // area-weighted centroid of the outer ring
        for (let i = 0; i < ring.length - 1; i++) {
          const [x1, y1] = merc(...ring[i]), [x2, y2] = merc(...ring[i + 1]);
          const c = x1 * y2 - x2 * y1; area += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c;
        }
      }
    });
    if (area) polys.push({ a: Math.abs(area / 2), c: [cx / (3 * area), cy / (3 * area)], ring: poly[0] });
  }
}
function meshPath(topo, filter) {
  const m = window.topojson.mesh(topo, topo.objects.countries, filter);
  const p = new Path2D();
  for (const line of m.coordinates) { let px = null; line.forEach(([lon, lat], i) => { let [x, y] = merc(lon, lat); if (px != null) { while (x - px > 0.5) x -= 1; while (px - x > 0.5) x += 1; } px = x; if (i) p.lineTo(x, y); else p.moveTo(x, y); }); }
  return p;
}

// topojson-client ships in lib/; if this copy runs without it, load the same library from a public CDN.
// It loads only when a map is first drawn, so screens without maps start faster.
const addScript = (src) => new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
async function ensureTopo(base = '') {
  if (window.topojson) return;
  try { await addScript(base + 'lib/topojson-client.min.js'); if (window.topojson) return; } catch { /* not shipped here: use the CDN copy */ }
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/dist/topojson-client.min.js'; sc.onload = res; sc.onerror = () => rej(new Error('Map library could not load')); document.head.appendChild(sc); });
}
// Satellite look: NASA Blue Marble (public domain), reprojected to Web Mercator by the build script.
const SAT = { lo: null, hi: null };
function satImage(hi) {
  const k = hi ? 'hi' : 'lo';
  if (!SAT[k]) { const im = new Image(); im.decoding = 'async'; im.src = (M.base || '') + (hi ? 'data/earth-satellite-mercator.jpg' : 'data/earth-satellite-mercator-2k.jpg'); SAT[k] = im; }
  const im = SAT[k]; return im.complete && im.naturalWidth ? im : (k === 'hi' ? satImage(false) : null);
}
export async function ensureSatellite() { for (const hi of [false, true]) { satImage(hi); const im = SAT[hi ? 'hi' : 'lo']; if (!im.complete) await new Promise((r) => { im.onload = im.onerror = r; }); } }
let loading;
export function loadMap(base = '') {
  if (loading) return loading;
  loading = (async () => {
    await ensureTopo(base);
    const getJSON = async (u, cdn) => { try { const r = await fetch(base + u); if (r.ok) return await r.json(); } catch { /* not shipped here */ } if (!cdn) throw new Error('Map data missing: ' + u); return (await import(cdn)).default; };
    const [t110, t50, meta] = await Promise.all([
      getJSON('data/countries-110m.json', 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json/+esm'),
      getJSON('data/countries-50m.json', 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json/+esm'),
      getJSON('data/countries.json'),
    ]);
    const metaBy = new Map(meta.map((m) => [m.name, m]));
    const land110 = new Path2D(), land50 = new Path2D();
    const g110 = new Map(t110.objects.countries.geometries.map((g) => [g.properties.name, g]));
    for (const g of t50.objects.countries.geometries) {
      const name = g.properties.name;
      const p50 = new Path2D(), p110 = new Path2D(); const bbox = [1, 1, 0, 0]; const polys = [];
      ringsToPath(g, t50, p50, bbox, polys);
      const g1 = g110.get(name); if (g1) ringsToPath(g1, t110, p110, [1, 1, 0, 0], []); else p110.addPath(p50);
      if (bbox[0] > bbox[2]) continue;
      polys.sort((a, b) => b.a - a.a);
      const main = polys[0];
      // bbox of the main landmass only (so France fits France, not French Guiana too)
      const mb = [1, 1, 0, 0]; if (main) for (const [lon, lat] of main.ring) { const [x, y] = merc(lon, lat); mb[0] = Math.min(mb[0], x); mb[1] = Math.min(mb[1], y); mb[2] = Math.max(mb[2], x); mb[3] = Math.max(mb[3], y); }
      const a2 = (A2_FIX[name] ?? metaBy.get(name)?.a2 ?? '').toLowerCase();
      const c = { name, a2, p50, p110, bbox, mbox: main ? mb : bbox, center: main ? main.c : [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2] };
      M.countries.push(c); M.byName.set(name.toLowerCase(), c);
      land50.addPath(p50); land110.addPath(p110);
    }
    M.countries.sort((a, b) => a.name.localeCompare(b.name));
    M.land50 = land50; M.land110 = land110;
    M.borders50 = meshPath(t50, (a, b) => a !== b); M.borders110 = meshPath(t110, (a, b) => a !== b);
    M.coast50 = meshPath(t50, (a, b) => a === b);
    M.base = base; M.ready = true;
    return M;
  })();
  return loading;
}

export function findCountry(name) {
  if (!name) return null;
  const k = String(name).trim().toLowerCase();
  return M.byName.get(k) || M.byName.get((ALIAS[k] || '').toLowerCase()) || M.countries.find((c) => c.name.toLowerCase().startsWith(k)) || null;
}
export const countryNames = () => M.countries.map((c) => c.name);

// Camera that fits a country (or list of countries) on a W x H frame.
export function fitCamera(names, W, H, margin = 0.18) {
  const list = (Array.isArray(names) ? names : [names]).map(findCountry).filter(Boolean);
  if (!list.length) return null;
  const b = [1, 1, 0, 0];
  for (const c of list) { const m = list.length === 1 ? c.mbox : c.mbox; b[0] = Math.min(b[0], m[0]); b[1] = Math.min(b[1], m[1]); b[2] = Math.max(b[2], m[2]); b[3] = Math.max(b[3], m[3]); }
  const bw = Math.max(1e-4, b[2] - b[0]), bh = Math.max(1e-4, b[3] - b[1]);
  const S = Math.min(W * (1 - margin * 2) / bw, H * (1 - margin * 2) / bh);
  const zoom = clamp(Math.log2(S / W) + 1, 0.6, 9);
  const [lon, lat] = unmerc((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  return { lon: +lon.toFixed(3), lat: +lat.toFixed(3), zoom: +zoom.toFixed(3) };
}

export function flagImage(a2) {
  if (!a2) return null;
  let f = M.flags.get(a2);
  if (!f) { f = new Image(); f.decoding = 'async'; f.src = (M.base || '') + 'flags/' + a2 + '.svg'; M.flags.set(a2, f); }
  return f.complete && f.naturalWidth ? f : null;
}
export async function ensureFlags(spec) {
  const list = [];
  for (const h of spec?.hl || []) if (h.fill === 'flag') { const c = findCountry(h.name); if (c?.a2) { flagImage(c.a2); list.push(M.flags.get(c.a2)); } }
  await Promise.all(list.map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
}

function routePoints(r) {
  const pt = (v) => Array.isArray(v) ? v : (() => { const c = findCountry(v); return c ? unmerc(...c.center) : [0, 0]; })();
  const [lo1, la1] = pt(r.from), [lo2, la2] = pt(r.to);
  // great circle interpolation
  const toR = Math.PI / 180, f1 = la1 * toR, l1 = lo1 * toR, f2 = la2 * toR, l2 = lo2 * toR;
  const d = 2 * Math.asin(Math.sqrt(Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin((l2 - l1) / 2) ** 2));
  const out = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    if (d < 1e-6) { out.push(merc(lo1, la1)); continue; }
    const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
    const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
    const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
    const z = A * Math.sin(f1) + B * Math.sin(f2);
    out.push(merc(Math.atan2(y, x) / toR, Math.atan2(z, Math.sqrt(x * x + y * y)) / toR));
  }
  for (let i = 1; i < out.length; i++) if (Math.abs(out[i][0] - out[i - 1][0]) > 0.5) out[i][0] += out[i][0] < out[i - 1][0] ? 1 : -1; // keep continuous
  return out;
}

export const MAP_STYLES = {
  night: { ocean: '#0b1220', land: '#24324a', border: '#4b5f80', coast: '#5f7799', label: '#ffffff', hl: '#ffcc00' },
  paper: { ocean: '#cfe3ec', land: '#f2ead8', border: '#a89f8b', coast: '#8b8475', label: '#1b1b1b', hl: '#d7263d' },
  satellite: { ocean: '#0a2a4a', land: 'transparent', border: 'rgba(255,255,255,.55)', coast: 'rgba(255,255,255,.35)', label: '#ffffff', hl: '#ffcc00', image: true },
  'satellite dark': { ocean: '#0a2a4a', land: 'transparent', border: 'rgba(255,255,255,.45)', coast: 'rgba(255,255,255,.25)', label: '#ffffff', hl: '#ffcc00', image: true, shade: 0.45 },
  forest: { ocean: '#062a3c', land: '#2c4a2a', border: '#8aa07a', coast: '#9fb7a0', label: '#ffffff', hl: '#ff5a36' },
  mono: { ocean: '#111111', land: '#333333', border: '#666666', coast: '#888888', label: '#ffffff', hl: '#e8251a' },
  ice: { ocean: '#e9f1f7', land: '#ffffff', border: '#9fb3c8', coast: '#7c93ab', label: '#0d1b2a', hl: '#1f6feb' },
};
const easeOut = (t) => 1 - (1 - t) ** 3;

// Draw a map clip. cam = {lon,lat,zoom}; spec = clip.map; lt = seconds since clip start.
export function drawMap(ctx, W, H, cam, spec, lt) {
  const st = Object.assign({}, MAP_STYLES[spec.style || 'night'], spec.colors || {});
  ctx.save();
  ctx.fillStyle = st.ocean; ctx.fillRect(-W / 2, -H / 2, W, H);
  if (!M.ready) { ctx.fillStyle = st.label; ctx.font = `${Math.round(H / 24)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Loading map…', 0, 0); ctx.restore(); return; }
  const S = W * 2 ** ((cam.zoom ?? 1) - 1);
  const [cx, cy] = merc(cam.lon ?? 0, cam.lat ?? 20);
  const hi = S > W * 2.2;
  const base = ctx.getTransform();
  const toWorld = () => { ctx.setTransform(base); ctx.transform(S, 0, 0, S, -cx * S, -cy * S); };
  const lw = (px) => px / S;
  const tilt = spec.tilt || 0;
  if (tilt) { ctx.transform(1, 0, 0, Math.cos(tilt * Math.PI / 180), 0, 0); }
  const base2 = ctx.getTransform();
  const W2 = () => { ctx.setTransform(base2); ctx.transform(S, 0, 0, S, -cx * S, -cy * S); };
  W2();
  // repeat the world sideways so panning across the date line works
  const wraps = [0]; if (S < W * 3) wraps.push(-1, 1);
  const hl = (spec.hl || []).filter((h) => (h.at ?? 0) <= lt);
  const dimOthers = spec.dim && hl.length;
  for (const k of wraps) {
    ctx.save(); ctx.translate(k, 0);
    if (st.image) {
      const im = satImage(S > W * 1.6); const y0 = merc(0, 85.05)[1], y1 = merc(0, -85.05)[1];
      if (im) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, 0, y0, 1, y1 - y0); }
      const dk = (st.shade || 0) + (dimOthers ? 0.35 : 0);
      if (dk) { ctx.fillStyle = `rgba(0,10,25,${dk})`; ctx.fillRect(0, y0, 1, y1 - y0); }
    } else { ctx.fillStyle = dimOthers ? shade(st.land, -0.35) : st.land; ctx.fill(hi ? M.land50 : M.land110); }
    ctx.restore();
  }
  // highlights
  for (const h of hl) {
    const c = findCountry(h.name); if (!c) continue;
    const p = clamp((lt - (h.at ?? 0)) / 0.45, 0, 1); const pe = easeOut(p);
    const path = hi ? c.p50 : c.p110;
    const color = h.fill && h.fill !== 'flag' ? h.fill : st.hl;
    if (h.out != null && lt > h.out) continue;
    const raise = h.raise ? lw(10) * pe : 0;
    if (h.raise) { ctx.save(); ctx.translate(lw(6) * pe, lw(10) * pe); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill(path); ctx.restore(); }
    ctx.save(); ctx.translate(0, -raise);
    if (h.fill === 'flag' && c.a2 && flagImage(c.a2)) {
      const im = flagImage(c.a2); const [x0, y0, x1, y1] = c.mbox; const bw = x1 - x0, bh = y1 - y0;
      ctx.save(); ctx.clip(path); ctx.globalAlpha = pe;
      // too wide for the screen? use a colour (flag turns into stripes)
      if (bw * S > W * 1.6) { ctx.fillStyle = color; ctx.fill(path); } else {
        const r = Math.max(bw / 4, bh / 3); ctx.drawImage(im, (x0 + x1) / 2 - r * 2, (y0 + y1) / 2 - r * 1.5, r * 4, r * 3);
      }
      ctx.restore();
    } else { ctx.globalAlpha = pe * (st.image ? 0.72 : 1); ctx.fillStyle = color; ctx.fill(path); }
    ctx.globalAlpha = 1;
    // white flash right after the reveal
    const fl = lt - (h.at ?? 0);
    if (fl >= 0 && fl < 0.25) { ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - fl / 0.25)})`; ctx.fill(path); }
    if (h.pulse) { const a = 0.5 + 0.5 * Math.sin(lt * 5); ctx.strokeStyle = color; ctx.globalAlpha = 0.35 + 0.5 * a; ctx.lineWidth = lw(3 + 4 * a); ctx.stroke(path); ctx.globalAlpha = 1; }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = lw(h.raise ? 2.2 : 1.4); ctx.stroke(path);
    ctx.restore();
  }
  for (const k of wraps) {
    ctx.save(); ctx.translate(k, 0);
    ctx.strokeStyle = st.border; ctx.lineWidth = lw(spec.borderW ?? 0.9); ctx.lineJoin = 'round'; ctx.stroke(hi ? M.borders50 : M.borders110);
    if (spec.coast !== false) { ctx.strokeStyle = st.coast; ctx.lineWidth = lw(0.7); ctx.stroke(M.coast50); }
    ctx.restore();
  }
  // routes
  for (const r of spec.routes || []) {
    const t0 = r.at ?? 0; if (lt < t0) continue;
    const prog = easeOut(clamp((lt - t0) / (r.dur || 1.5), 0, 1));
    const pts = routePoints(r); const n = Math.max(2, Math.ceil(pts.length * prog));
    ctx.beginPath(); pts.slice(0, n).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = r.color || st.hl; ctx.lineWidth = lw(r.w || 5); ctx.lineCap = 'round';
    if (r.dashed) ctx.setLineDash([lw(14), lw(10)]);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 6; ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0;
    if (r.arrow !== false && n >= 2) {
      const [x1, y1] = pts[n - 2], [x2, y2] = pts[n - 1]; const a = Math.atan2(y2 - y1, x2 - x1); const s = lw(18);
      ctx.save(); ctx.translate(x2, y2); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(s * 0.4, 0); ctx.lineTo(-s, -s * 0.6); ctx.lineTo(-s, s * 0.6); ctx.closePath(); ctx.fillStyle = r.color || st.hl; ctx.fill(); ctx.restore();
    }
  }
  // screen-space overlays: pins and labels
  ctx.setTransform(base2);
  const toScreen = ([x, y]) => [(x - cx) * S, (y - cy) * S];
  for (const p of spec.pins || []) {
    const t0 = p.at ?? 0; if (lt < t0) continue;
    const [sx, sy] = toScreen(merc(p.lon, p.lat)); const k = easeOut(clamp((lt - t0) / 0.3, 0, 1));
    const R = H / 90;
    ctx.beginPath(); ctx.arc(sx, sy, R * 2.6 * ((lt - t0) % 1.4) / 1.4 + R, 0, 7); ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - ((lt - t0) % 1.4) / 1.4)})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, R * k, 0, 7); ctx.fillStyle = p.color || st.hl; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = R / 3; ctx.stroke();
    if (p.label) label(ctx, p.label, sx, sy - R * 2.2, H, st, k, 'bottom', W);
  }
  const showLabels = [...(spec.labels || []).filter((l) => (l.at ?? 0) <= lt).map((l) => l.name), ...hl.filter((h) => h.label).map((h) => h.name)];
  for (const name of new Set(showLabels)) {
    const c = findCountry(name); if (!c) continue;
    const at = Math.max(...[...(spec.labels || []), ...hl].filter((x) => x.name === name).map((x) => x.at ?? 0));
    const [sx, sy] = toScreen(c.center); label(ctx, name, sx, sy, H, st, easeOut(clamp((lt - at) / 0.3, 0, 1)), 'middle', W);
  }
  ctx.restore();
}
// Dark labels get a light edge, light labels a dark one, so names read on any map style.
function label(ctx, text, x, y, H, st, k, base = 'middle', W = 0) {
  let fs = Math.round(H / 26);
  ctx.save(); ctx.globalAlpha = k; ctx.font = `700 ${fs}px Oswald, Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = base;
  if (W) { // long names shrink to fit, and stay inside the frame
    const w = ctx.measureText(text.toUpperCase()).width; if (w > W * 0.9) { fs = Math.floor(fs * W * 0.9 / w); ctx.font = `700 ${fs}px Oswald, Inter, sans-serif`; }
    const half = Math.min(W * 0.45, ctx.measureText(text.toUpperCase()).width / 2); x = clamp(x, -W / 2 + half + W * 0.03, W / 2 - half - W * 0.03);
  }
  ctx.lineWidth = fs / 5; ctx.strokeStyle = /^#[0-3]/.test(st.label) ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round'; ctx.strokeText(text.toUpperCase(), x, y);
  ctx.fillStyle = st.label; ctx.fillText(text.toUpperCase(), x, y); ctx.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); const f = (v) => clamp(Math.round(v + (amt < 0 ? v * amt : (255 - v) * amt)), 0, 255);
  return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
}
export { lerp };
