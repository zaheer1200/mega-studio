// The render engine. One function, renderFrame(), draws any moment of a project onto a canvas.
// The Studio preview and the exporter both use it, so what you see is what you export.
// Layers (clips on tracks), keyframes with easing, in/out animations and transitions,
// text animation presets, shapes, map animations, captions, effects and adjustment layers.
import { clamp, lerp, uid, hexToRgb } from './util.js';
import { drawMap, MAP } from './map.js';

export const EASE = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c = 1.70158, c3 = c + 1; return 1 + c3 * (t - 1) ** 3 + c * (t - 1) ** 2; },
  elastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  bounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
  hold: (t) => (t < 1 ? 0 : 1),
};
export const EASE_NAMES = Object.keys(EASE);
export const ANIMS = ['none', 'fade', 'pop', 'zoomIn', 'zoomOut', 'slideL', 'slideR', 'slideU', 'slideD', 'wipeL', 'wipeR', 'wipeU', 'wipeD', 'blur', 'spin', 'whipL', 'whipR', 'flash', 'drop'];
export const TEXT_PRESETS = ['none', 'typewriter', 'words', 'karaoke', 'counter', 'highlight', 'glitch', 'wave', 'shake'];
export const SHAPES = ['rect', 'roundrect', 'circle', 'ring', 'triangle', 'star', 'line', 'arrow', 'bar', 'timer', 'callout'];
export const FONTS = ['Inter', 'Oswald', 'Bebas Neue', 'Anton', 'Montserrat', 'Noto Nastaliq Urdu', 'Georgia', 'Arial', 'Impact'];
export const GRADES = { none: null, warm: ['#ff9a3c', 0.12, 'soft-light'], cold: ['#3c8cff', 0.16, 'soft-light'], sepia: ['#a2784a', 0.35, 'color'], red: ['#d0182a', 0.22, 'soft-light'], dark: ['#000000', 0.35, 'multiply'], teal: ['#00a0a0', 0.14, 'overlay'], bw: ['#808080', 1, 'saturation'] };

// ---------- model ----------
export const FORMATS = {
  long: { w: 1920, h: 1080, label: 'Long video 16:9 (1920x1080)' },
  short: { w: 1080, h: 1920, label: 'Short / Reel 9:16 (1080x1920)' },
  square: { w: 1080, h: 1080, label: 'Square 1:1 (1080x1080)' },
  thumb: { w: 1280, h: 720, label: 'Thumbnail (1280x720)' },
  long720: { w: 1280, h: 720, label: 'Long video 720p (1280x720)' },
  short720: { w: 720, h: 1280, label: 'Short 720p (720x1280)' },
};
export function newProject(p = {}) {
  const f = FORMATS[p.format || 'short'];
  return Object.assign({
    id: uid('p_'), name: 'Untitled', format: p.format || 'short', w: f.w, h: f.h, fps: 30, bg: '#000000', kind: 'video',
    tracks: [
      { id: uid('t_'), name: 'Background', kind: 'visual', clips: [] },
      { id: uid('t_'), name: 'Media', kind: 'visual', clips: [] },
      { id: uid('t_'), name: 'Graphics', kind: 'visual', clips: [] },
      { id: uid('t_'), name: 'Text', kind: 'visual', clips: [] },
      { id: uid('t_'), name: 'Captions', kind: 'visual', clips: [] },
      { id: uid('t_'), name: 'Voice', kind: 'audio', clips: [] },
      { id: uid('t_'), name: 'Sound effects', kind: 'audio', clips: [] },
    ],
    markers: [], created: Date.now(),
  }, p, { w: p.w || f.w, h: p.h || f.h });
}
const BASE = { x: 0, y: 0, scale: 1, rot: 0, opacity: 1 };
export function newClip(type, proj, o = {}) {
  const W = proj.w, H = proj.h, m = Math.min(W, H);
  const c = { id: uid('c_'), type, start: 0, dur: 3, name: type, props: { ...BASE, x: W / 2, y: H / 2 }, kf: {}, anim: { in: { type: 'none', dur: 0.4, ease: 'out' }, out: { type: 'none', dur: 0.4, ease: 'in' } }, fx: {} };
  if (type === 'text') Object.assign(c, { name: 'Text', text: { value: 'Your text', font: 'Oswald', weight: 700, size: Math.round(m * 0.09), color: '#ffffff', accent: '#ffcc00', stroke: '#000000', strokeW: 0, shadow: 0.5, bg: '', bgPad: 0.35, radius: 0.2, align: 'center', maxW: 0.86, lineH: 1.1, upper: false, preset: 'none', from: 0, to: 100, speed: 1 }, anim: { in: { type: 'pop', dur: 0.35, ease: 'back' }, out: { type: 'fade', dur: 0.25, ease: 'in' } } });
  if (type === 'shape') Object.assign(c, { name: 'Shape', shape: { kind: 'roundrect', fill: '#e8251a', stroke: '', strokeW: 6, radius: 0.18 }, props: { ...c.props, w: m * 0.5, h: m * 0.18, draw: 1, value: 1 } });
  if (type === 'solid') Object.assign(c, { name: 'Background', fill: { a: '#0e1116', b: '#1c2430', grad: 'radial', angle: 90 } });
  if (type === 'map') Object.assign(c, { name: 'Map', map: { style: 'satellite', hl: [], routes: [], pins: [], labels: [], dim: false, tilt: 0 }, props: { ...c.props, lon: 20, lat: 30, zoom: 1.2 } });
  if (type === 'captions') Object.assign(c, { name: 'Captions', cap: { items: [], style: 'yellow', font: 'Montserrat', size: Math.round(m * 0.065), color: '#ffffff', hi: '#ffd400', y: 0.72, maxWords: 4, upper: true }, props: { ...c.props } });
  if (type === 'video' || type === 'image') Object.assign(c, { fit: 'cover', in: 0, gain: 0, mute: false, radius: 0, border: '', fx: {} });
  if (type === 'adjust') Object.assign(c, { name: 'Adjustment', fx: { grade: 'none', vignette: 0.4 } });
  if (['voice', 'sfx', 'audio'].includes(type)) Object.assign(c, { in: 0, gain: 0, fadeIn: 0.02, fadeOut: 0.05, text: '' });
  return deepMerge(c, o);
}
function deepMerge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') deepMerge(a[k], b[k]); else a[k] = b[k]; } return a; }
export const isVisual = (c) => !['voice', 'sfx', 'audio'].includes(c.type);
export function projectDuration(p) { let d = 0; for (const t of p.tracks) for (const c of t.clips) d = Math.max(d, c.start + c.dur); return Math.max(d, p.kind === 'thumb' ? 1 : 0.5); }

// ---------- keyframes ----------
export function propAt(clip, name, lt) {
  const k = clip.kf?.[name];
  if (!k || !k.length) return clip.props?.[name];
  if (lt <= k[0].t) return k[0].v;
  const last = k[k.length - 1]; if (lt >= last.t) return last.v;
  for (let i = 0; i < k.length - 1; i++) {
    const a = k[i], b = k[i + 1];
    if (lt >= a.t && lt <= b.t) { const e = EASE[b.e || 'inOut'] || EASE.inOut; return lerp(a.v, b.v, e((lt - a.t) / Math.max(1e-6, b.t - a.t))); }
  }
  return last.v;
}
export function setKey(clip, name, lt, v, e = 'inOut') {
  clip.kf ||= {}; const k = (clip.kf[name] ||= []);
  const i = k.findIndex((x) => Math.abs(x.t - lt) < 1 / 60);
  if (i >= 0) k[i].v = v; else { k.push({ t: +lt.toFixed(3), v, e }); k.sort((a, b) => a.t - b.t); }
}
export function hasKeyAt(clip, name, lt) { return (clip.kf?.[name] || []).some((x) => Math.abs(x.t - lt) < 1 / 60); }
export function removeKey(clip, name, lt) { if (!clip.kf?.[name]) return; clip.kf[name] = clip.kf[name].filter((x) => Math.abs(x.t - lt) >= 1 / 60); if (!clip.kf[name].length) delete clip.kf[name]; }
function resolve(clip, lt) { const o = {}; for (const k in clip.props) o[k] = propAt(clip, k, lt); for (const k in clip.kf || {}) if (!(k in o)) o[k] = propAt(clip, k, lt); return o; }

// ---------- in/out animations ----------
function animState(clip, lt, W, H) {
  const s = { alpha: 1, dx: 0, dy: 0, sc: 1, rot: 0, blur: 0, wipe: null, flash: 0 };
  const apply = (a, p, entering) => {
    if (!a || a.type === 'none') return;
    const q = 1 - p; // 0 = fully shown, 1 = fully hidden
    switch (a.type) {
      case 'fade': s.alpha *= p; break;
      case 'pop': s.sc *= lerp(0.4, 1, p); s.alpha *= clamp(p * 2, 0, 1); break;
      case 'zoomIn': s.sc *= lerp(entering ? 1.6 : 0.6, 1, p); s.alpha *= p; break;
      case 'zoomOut': s.sc *= lerp(entering ? 0.6 : 1.6, 1, p); s.alpha *= p; break;
      case 'slideL': s.dx += q * W * (entering ? 0.6 : -0.6); s.alpha *= clamp(p * 1.5, 0, 1); break;
      case 'slideR': s.dx -= q * W * (entering ? 0.6 : -0.6); s.alpha *= clamp(p * 1.5, 0, 1); break;
      case 'slideU': s.dy += q * H * (entering ? 0.5 : -0.5); s.alpha *= clamp(p * 1.5, 0, 1); break;
      case 'slideD': s.dy -= q * H * (entering ? 0.5 : -0.5); s.alpha *= clamp(p * 1.5, 0, 1); break;
      case 'drop': s.dy -= q * H * 0.25; s.alpha *= p; break;
      case 'blur': s.blur += q * 30; s.alpha *= p; break;
      case 'spin': s.rot += q * Math.PI * (entering ? -1 : 1); s.sc *= lerp(0.3, 1, p); s.alpha *= p; break;
      case 'whipL': case 'whipR': { const d = a.type === 'whipL' ? 1 : -1; s.dx += q * W * 1.1 * d * (entering ? 1 : -1); s.blur += q * 40; break; }
      case 'wipeL': case 'wipeR': case 'wipeU': case 'wipeD': s.wipe = { dir: a.type.slice(4), p }; break;
      case 'flash': s.flash = Math.max(s.flash, q); break;
    }
  };
  const ai = clip.anim?.in, ao = clip.anim?.out;
  if (ai && ai.type !== 'none' && lt < ai.dur) apply(ai, (EASE[ai.ease] || EASE.out)(clamp(lt / ai.dur, 0, 1)), true);
  const rem = clip.dur - lt;
  if (ao && ao.type !== 'none' && rem < ao.dur) apply(ao, (EASE[ao.ease] || EASE.in)(clamp(rem / ao.dur, 0, 1)), false);
  return s;
}

// ---------- text layout ----------
const measureCache = new Map();
export const clearTextCache = () => measureCache.clear();
try { document.fonts?.addEventListener('loadingdone', () => measureCache.clear()); } catch {}
function fontStr(t, size) { return `${t.italic ? 'italic ' : ''}${t.weight || 700} ${Math.round(size)}px "${t.font || 'Inter'}", Inter, sans-serif`; }
export function layoutText(ctx, raw, t, size, maxW) {
  const key = raw + '|' + fontStr(t, size) + '|' + Math.round(maxW) + '|' + (t.letter || 0);
  const hit = measureCache.get(key); if (hit) return hit;
  ctx.save(); ctx.font = fontStr(t, size);
  const space = ctx.measureText(' ').width;
  const lines = [];
  for (const para of String(raw).split('\n')) {
    let line = [], w = 0;
    for (const word0 of para.split(/\s+/).filter(Boolean)) {
      const em = /^\*.*\*[.,!?:;]*$/.test(word0); const word = word0.replace(/\*/g, '');
      const ww = ctx.measureText(word).width + (t.letter || 0) * word.length;
      if (line.length && w + space + ww > maxW) { lines.push({ words: line, w }); line = []; w = 0; }
      line.push({ word, w: ww, em }); w += (line.length > 1 ? space : 0) + ww;
    }
    lines.push({ words: line, w });
  }
  const res = { lines, space, lineH: size * (t.lineH || 1.1), maxLine: Math.max(0, ...lines.map((l) => l.w)) };
  ctx.restore();
  if (measureCache.size > 4000) measureCache.clear();
  measureCache.set(key, res); return res;
}
function seeded(n) { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
function roundRect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawText(ctx, clip, P, lt, W, H) {
  const t = clip.text; const size = (P.size ?? t.size);
  let raw = t.value || '';
  if (t.upper) raw = raw.toUpperCase();
  const dur = clip.dur; const animDur = Math.max(0.2, Math.min(dur * 0.8, (t.speed || 1) * Math.max(0.6, raw.length * 0.045)));
  const p = clamp(lt / animDur, 0, 1);
  if (t.preset === 'counter') {
    const v = lerp(+t.from || 0, +t.to || 0, EASE.out(p));
    const dec = t.dec ?? (String(t.to).includes('.') ? (String(t.to).split('.')[1] || '').length : 0);
    const num = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    // {n} may have become {N} when the text is set in capitals.
    raw = /\{n\}/i.test(raw) ? raw.replace(/\{n\}/i, num) : num;
  }
  const L = layoutText(ctx, raw, t, size, W * (P.maxW ?? t.maxW ?? 0.86));
  const totalH = L.lines.length * L.lineH;
  ctx.font = fontStr(t, size); ctx.textBaseline = 'middle';
  let chars = Infinity; if (t.preset === 'typewriter') chars = Math.floor(raw.replace(/\s+/g, ' ').length * p);
  const allWords = L.lines.flatMap((l) => l.words); const nW = allWords.length;
  // background box
  if (t.bg) {
    const pad = size * (t.bgPad ?? 0.35); let bw = L.maxLine + pad * 2, bh = totalH + pad * 1.2;
    let grow = 1; if (t.preset === 'highlight') grow = EASE.out(clamp(lt / 0.45, 0, 1));
    ctx.fillStyle = t.bg; const x0 = t.align === 'left' ? -pad : t.align === 'right' ? -bw + pad : -bw / 2;
    roundRect(ctx, x0, -bh / 2, bw * grow, bh, size * (t.radius ?? 0.2)); ctx.fill();
  }
  let ci = 0, wi = 0;
  const karaokeIdx = t.preset === 'karaoke' ? Math.floor(clamp(lt / Math.max(0.1, dur - 0.2), 0, 0.999) * nW) : -1;
  const wordsDur = Math.min(dur * 0.85, nW * 0.22 * (t.speed || 1));
  const rtl = /[\u0590-\u08FF]/.test(raw); // Urdu, Arabic, Hebrew: words run right to left
  ctx.direction = rtl ? 'rtl' : 'ltr';
  L.lines.forEach((line, li) => {
    const y = -totalH / 2 + L.lineH * (li + 0.5);
    let x = t.align === 'left' ? 0 : t.align === 'right' ? -line.w : -line.w / 2;
    for (const w of rtl ? [...line.words].reverse() : line.words) {
      let word = w.word; let a = 1, sc = 1, dy = 0, dx = 0;
      if (t.preset === 'typewriter') { const left = chars - ci; if (left <= 0) word = ''; else if (left < word.length) word = word.slice(0, left); ci += w.word.length + 1; }
      if (t.preset === 'words') { const wt = (wi / Math.max(1, nW)) * wordsDur; const q = clamp((lt - wt) / 0.18, 0, 1); a = q; sc = lerp(0.5, 1, EASE.back(q)); }
      if (t.preset === 'wave') dy = Math.sin(lt * 6 + wi * 0.7) * size * 0.08;
      if (t.preset === 'shake') { dx = (seeded(Math.floor(lt * 30) + wi) - 0.5) * size * 0.06; dy = (seeded(Math.floor(lt * 30) + wi + 99) - 0.5) * size * 0.06; }
      const color = (w.em || wi === karaokeIdx) ? (t.accent || '#ffcc00') : t.color;
      if (word) {
        ctx.save(); ctx.translate(x + w.w / 2 + dx, y + dy); if (sc !== 1) ctx.scale(sc, sc); ctx.globalAlpha *= a;
        ctx.textAlign = 'center';
        if (t.letter) ctx.letterSpacing = t.letter + 'px';
        if (t.shadow) { ctx.shadowColor = `rgba(0,0,0,${0.6 * t.shadow})`; ctx.shadowBlur = size * 0.18 * t.shadow; ctx.shadowOffsetY = size * 0.05 * t.shadow; }
        if (t.preset === 'glitch' && (lt < 0.35 || seeded(Math.floor(lt * 15)) > 0.93)) {
          const o = size * 0.06; ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = 'rgba(255,0,60,.8)'; ctx.fillText(word, -o, 0); ctx.fillStyle = 'rgba(0,220,255,.8)'; ctx.fillText(word, o, 0); ctx.globalCompositeOperation = 'source-over';
        }
        if (t.strokeW) { ctx.lineJoin = 'round'; ctx.lineWidth = t.strokeW; ctx.strokeStyle = t.stroke || '#000'; ctx.strokeText(word, 0, 0); ctx.shadowColor = 'transparent'; }
        ctx.fillStyle = color; ctx.fillText(word, 0, 0);
        ctx.restore();
      }
      x += w.w + L.space; wi++;
    }
  });
  return { w: L.maxLine + size, h: totalH + size * 0.5 };
}

// ---------- shapes ----------
function star(ctx, r1, r2, n = 5) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1; const a = -Math.PI / 2 + i * Math.PI / n; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); }
function drawShape(ctx, clip, P, lt) {
  const s = clip.shape; const w = P.w, h = P.h; const draw = clamp(P.draw ?? 1, 0, 1);
  ctx.fillStyle = s.fill || 'transparent'; ctx.strokeStyle = s.stroke || s.fill || '#fff'; ctx.lineWidth = s.strokeW || 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const fillStroke = () => { if (s.fill) ctx.fill(); if (s.stroke) ctx.stroke(); };
  switch (s.kind) {
    case 'rect': ctx.beginPath(); ctx.rect(-w / 2, -h / 2, w * draw, h); fillStroke(); break;
    case 'roundrect': roundRect(ctx, -w / 2, -h / 2, w * draw, h, Math.min(w, h) * (s.radius ?? 0.18)); fillStroke(); break;
    case 'circle': ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * draw); if (draw < 1) { ctx.strokeStyle = s.stroke || s.fill; ctx.stroke(); } else fillStroke(); break;
    case 'ring': ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * draw); ctx.strokeStyle = s.stroke || s.fill || '#fff'; ctx.stroke(); break;
    case 'triangle': ctx.beginPath(); ctx.moveTo(0, -h / 2); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath(); fillStroke(); break;
    case 'star': star(ctx, Math.min(w, h) / 2, Math.min(w, h) / 4.6); fillStroke(); break;
    case 'line': ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2 + w * draw, 0); ctx.strokeStyle = s.stroke || s.fill || '#fff'; ctx.stroke(); break;
    case 'arrow': {
      const x2 = -w / 2 + w * draw; ctx.strokeStyle = s.stroke || s.fill || '#fff'; ctx.lineWidth = s.strokeW || Math.max(4, h * 0.18);
      ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(x2 - ctx.lineWidth, 0); ctx.stroke();
      const a = h * 0.5; ctx.beginPath(); ctx.moveTo(x2, 0); ctx.lineTo(x2 - a * 1.2, -a); ctx.lineTo(x2 - a * 1.2, a); ctx.closePath(); ctx.fillStyle = s.stroke || s.fill || '#fff'; ctx.fill(); break;
    }
    case 'bar': { const v = clamp(P.value ?? 1, 0, 1); roundRect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = s.stroke || 'rgba(255,255,255,.2)'; ctx.fill(); roundRect(ctx, -w / 2, -h / 2, Math.max(h, w * v * draw), h, h / 2); ctx.fillStyle = s.fill || '#fff'; ctx.fill(); break; }
    case 'timer': { // countdown ring that empties over the clip, number of seconds left in the middle
      const r = Math.min(w, h) / 2; const left = Math.max(0, clip.dur - lt); const f = left / clip.dur;
      ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.strokeStyle = s.stroke || 'rgba(255,255,255,.25)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.strokeStyle = s.fill || '#fff'; ctx.stroke();
      ctx.fillStyle = s.fill || '#fff'; ctx.font = `800 ${Math.round(r * 0.9)}px Montserrat, Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(Math.ceil(left)), 0, r * 0.04); break;
    }
    case 'callout': { roundRect(ctx, -w / 2, -h / 2, w * draw, h, h * 0.2); fillStroke(); ctx.beginPath(); ctx.moveTo(-w * 0.2, h / 2); ctx.lineTo(-w * 0.3, h / 2 + h * 0.35); ctx.lineTo(-w * 0.05, h / 2); ctx.closePath(); ctx.fill(); break; }
  }
  return { w, h };
}

// ---------- media ----------
function drawMedia(ctx, clip, src, W, H) {
  const sw = src.videoWidth || src.naturalWidth || src.width || W, sh = src.videoHeight || src.naturalHeight || src.height || H;
  let w = W, h = H; const r = sw / sh, R = W / H;
  if (clip.fit === 'cover') { if (r > R) { h = H; w = H * r; } else { w = W; h = W / r; } }
  else if (clip.fit === 'contain') { if (r > R) { w = W; h = W / r; } else { h = H; w = H * r; } }
  else { w = sw; h = sh; }
  ctx.save();
  if (clip.radius) { roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * clip.radius); ctx.clip(); }
  try { ctx.drawImage(src, -w / 2, -h / 2, w, h); } catch { /* frame not ready */ }
  ctx.restore();
  if (clip.border) { ctx.lineWidth = Math.max(4, W / 200); ctx.strokeStyle = clip.border; roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(w, h) * (clip.radius || 0)); ctx.stroke(); }
  return { w, h };
}
function fill(ctx, f, W, H) {
  if (!f || f.grad === 'none') { ctx.fillStyle = f?.a || '#000'; ctx.fillRect(-W / 2, -H / 2, W, H); return; }
  let g;
  if (f.grad === 'radial') { g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(W, H) / 2); }
  else { const a = (f.angle ?? 90) * Math.PI / 180; const dx = Math.cos(a) * W / 2, dy = Math.sin(a) * H / 2; g = ctx.createLinearGradient(-dx, -dy, dx, dy); }
  g.addColorStop(0, f.a); g.addColorStop(1, f.b || f.a); ctx.fillStyle = g; ctx.fillRect(-W / 2, -H / 2, W, H);
}

// ---------- captions ----------
export function captionAt(cap, t) { return cap.items.find((i) => t >= i.t0 && t < i.t1); }
function drawCaptions(ctx, clip, t, W, H) {
  const cap = clip.cap; const it = captionAt(cap, t); if (!it) return;
  const st = { font: cap.font, weight: 800, lineH: 1.15, color: cap.color };
  const size = cap.size; const text = cap.upper ? it.text.toUpperCase() : it.text;
  const L = layoutText(ctx, text, st, size, W * 0.84);
  const words = L.lines.flatMap((l) => l.words); const n = words.length;
  const cur = Math.floor(clamp((t - it.t0) / Math.max(0.05, it.t1 - it.t0), 0, 0.999) * n);
  const pop = EASE.back(clamp((t - it.t0) / 0.15, 0, 1));
  ctx.save(); ctx.translate(0, (cap.y - 0.5) * H); ctx.scale(lerp(0.85, 1, pop), lerp(0.85, 1, pop));
  ctx.font = fontStr(st, size); ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const totalH = L.lines.length * L.lineH;
  if (cap.style === 'box') { const pad = size * 0.35; ctx.fillStyle = 'rgba(0,0,0,.72)'; roundRect(ctx, -L.maxLine / 2 - pad, -totalH / 2 - pad * 0.4, L.maxLine + pad * 2, totalH + pad * 0.8, size * 0.25); ctx.fill(); }
  let wi = 0;
  L.lines.forEach((line, li) => {
    const y = -totalH / 2 + L.lineH * (li + 0.5); let x = -line.w / 2;
    for (const w of line.words) {
      const active = wi === cur && cap.style !== 'minimal';
      ctx.save(); ctx.translate(x + w.w / 2, y);
      if (active && cap.style === 'yellow') ctx.scale(1.08, 1.08);
      if (cap.style === 'pill' && active) { ctx.fillStyle = it.hi || cap.hi; roundRect(ctx, -w.w / 2 - size * 0.12, -size * 0.6, w.w + size * 0.24, size * 1.15, size * 0.2); ctx.fill(); }
      if (cap.style !== 'box') { ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#000'; ctx.strokeText(w.word, 0, 0); }
      ctx.fillStyle = active && cap.style !== 'pill' ? it.hi || cap.hi : cap.color; ctx.fillText(w.word, 0, 0);
      ctx.restore(); x += w.w + L.space; wi++;
    }
  });
  ctx.restore();
}
// Split a voice line into caption chunks with times spread by word length.
export function makeCaptionItems(text, t0, t1, maxWords = 4) {
  const ws = String(text || '').replace(/\*/g, '').split(/\s+/).filter(Boolean); if (!ws.length) return [];
  const weight = (w) => 0.3 + w.replace(/[^\p{L}\p{N}]/gu, '').length;
  const total = ws.reduce((s, w) => s + weight(w), 0); const out = []; let acc = 0;
  for (let i = 0; i < ws.length; i += maxWords) {
    let chunk = ws.slice(i, i + maxWords);
    // break after punctuation so chunks read naturally
    const stop = chunk.findIndex((w, k) => k < chunk.length - 1 && /[.,!?;:]$/.test(w)); if (stop >= 0) chunk = chunk.slice(0, stop + 1);
    const wsum = chunk.reduce((s, w) => s + weight(w), 0);
    out.push({ t0: t0 + (t1 - t0) * acc / total, t1: t0 + (t1 - t0) * (acc + wsum) / total, text: chunk.join(' ') });
    acc += wsum; i -= maxWords - chunk.length;
  }
  return out;
}

// ---------- effects ----------
function filterStr(fx = {}, extraBlur = 0) {
  const f = [];
  if (fx.bright != null && fx.bright !== 1) f.push(`brightness(${fx.bright})`);
  if (fx.contrast != null && fx.contrast !== 1) f.push(`contrast(${fx.contrast})`);
  if (fx.sat != null && fx.sat !== 1) f.push(`saturate(${fx.sat})`);
  if (fx.hue) f.push(`hue-rotate(${fx.hue}deg)`);
  if (fx.gray) f.push(`grayscale(${fx.gray})`);
  if (fx.sepia) f.push(`sepia(${fx.sepia})`);
  if (fx.invert) f.push(`invert(${fx.invert})`);
  const b = (fx.blur || 0) + extraBlur; if (b > 0.2) f.push(`blur(${b.toFixed(1)}px)`);
  return f.join(' ') || 'none';
}
function vignette(ctx, W, H, amt) {
  if (!amt) return; const g = ctx.createRadialGradient(0, 0, Math.min(W, H) * 0.25, 0, 0, Math.hypot(W, H) / 2);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${clamp(amt, 0, 1)})`); ctx.fillStyle = g; ctx.fillRect(-W / 2, -H / 2, W, H);
}
function grade(ctx, W, H, name) {
  const g = GRADES[name]; if (!g) return;
  ctx.save(); ctx.globalCompositeOperation = g[2]; ctx.globalAlpha = g[1]; ctx.fillStyle = g[0]; ctx.fillRect(-W / 2, -H / 2, W, H); ctx.restore();
}
let tmp;
function adjust(ctx, clip, P, lt, W, H) {
  const fx = clip.fx || {};
  tmp ||= document.createElement('canvas');
  if (tmp.width !== W || tmp.height !== H) { tmp.width = W; tmp.height = H; }
  const tc = tmp.getContext('2d'); tc.setTransform(1, 0, 0, 1, 0, 0); tc.clearRect(0, 0, W, H); tc.drawImage(ctx.canvas, 0, 0, W, H);
  ctx.save(); ctx.setTransform(ctx.canvas.width / W, 0, 0, ctx.canvas.height / H, 0, 0);
  const sh = fx.shake ? fx.shake * Math.min(W, H) * 0.01 : 0; const sx = sh ? (seeded(Math.floor(lt * 30)) - 0.5) * sh : 0, sy = sh ? (seeded(Math.floor(lt * 30) + 7) - 0.5) * sh : 0;
  const z = P.scale ?? 1;
  ctx.globalAlpha = P.opacity ?? 1; ctx.filter = filterStr(fx);
  ctx.translate(W / 2 + sx, H / 2 + sy); ctx.scale(z, z); ctx.drawImage(tmp, -W / 2, -H / 2);
  ctx.filter = 'none'; grade(ctx, W, H, fx.grade); vignette(ctx, W, H, fx.vignette);
  if (fx.letterbox) { const b = H * fx.letterbox * 0.5; ctx.fillStyle = '#000'; ctx.fillRect(-W / 2, -H / 2, W, b); ctx.fillRect(-W / 2, H / 2 - b, W, b); }
  if (fx.grain) { ctx.globalAlpha = fx.grain * 0.25; for (let i = 0; i < 400; i++) { const r = seeded(i + Math.floor(lt * 24) * 400); ctx.fillStyle = r > 0.5 ? '#fff' : '#000'; ctx.fillRect(-W / 2 + seeded(i * 3 + lt) * W, -H / 2 + seeded(i * 7 + lt) * H, 2, 2); } }
  ctx.restore();
}

// ---------- frame ----------
// media.get(clip) returns an image/video/canvas ready to draw for this frame (or null).
export function renderFrame(ctx, proj, t, media, opts = {}) {
  const W = proj.w, H = proj.h; const sx = ctx.canvas.width / W, sy = ctx.canvas.height / H;
  ctx.setTransform(sx, 0, 0, sy, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
  ctx.fillStyle = proj.bg || '#000'; ctx.fillRect(0, 0, W, H);
  for (const track of proj.tracks) {
    if (track.kind !== 'visual' || track.hidden) continue;
    for (const clip of track.clips) {
      if (t < clip.start || t >= clip.start + clip.dur) continue;
      const lt = t - clip.start;
      if (clip.type === 'adjust') { adjust(ctx, clip, resolve(clip, lt), lt, W, H); continue; }
      drawClip(ctx, proj, clip, t, lt, media, W, H, sx, sy);
    }
  }
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  if (opts.safe) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.setLineDash([8, 8]); ctx.lineWidth = 2; ctx.strokeRect(W * 0.05, H * 0.05, W * 0.9, H * 0.9); if (H > W) { ctx.strokeStyle = 'rgba(255,80,80,.45)'; ctx.strokeRect(W * 0.04, H * 0.12, W * 0.78, H * 0.68); } ctx.setLineDash([]); }
  if (opts.selected) outline(ctx, proj, opts.selected, t, W, H);
}
function drawClip(ctx, proj, clip, t, lt, media, W, H, sx, sy) {
  const P = resolve(clip, lt); const A = animState(clip, lt, W, H);
  const alpha = clamp((P.opacity ?? 1) * A.alpha, 0, 1); if (alpha <= 0.001) return;
  ctx.save();
  ctx.setTransform(sx, 0, 0, sy, 0, 0);
  ctx.globalAlpha = alpha;
  if (clip.fx?.blend && clip.fx.blend !== 'normal') ctx.globalCompositeOperation = clip.fx.blend;
  const fs = filterStr(clip.fx, A.blur); if (fs !== 'none') ctx.filter = fs;
  ctx.translate((P.x ?? W / 2) + A.dx, (P.y ?? H / 2) + A.dy);
  const rot = ((P.rot || 0) * Math.PI / 180) + A.rot; if (rot) ctx.rotate(rot);
  const sc = (P.scale ?? 1) * A.sc; if (sc !== 1) ctx.scale(sc, sc);
  if (A.wipe) {
    const { dir, p } = A.wipe; const bw = W * 1.2, bh = H * 1.2; ctx.beginPath();
    if (dir === 'L') ctx.rect(-bw / 2, -bh / 2, bw * p, bh); else if (dir === 'R') ctx.rect(bw / 2 - bw * p, -bh / 2, bw * p, bh);
    else if (dir === 'U') ctx.rect(-bw / 2, bh / 2 - bh * p, bw, bh * p); else ctx.rect(-bw / 2, -bh / 2, bw, bh * p);
    ctx.clip();
  }
  if (clip.mask && clip.mask !== 'none') { ctx.beginPath(); const mw = (P.mw ?? 0.6) * W, mh = (P.mh ?? 0.6) * H; if (clip.mask === 'circle') ctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, 7); else roundRect(ctx, -mw / 2, -mh / 2, mw, mh, clip.mask === 'roundrect' ? Math.min(mw, mh) * 0.12 : 0); ctx.clip(); }
  let box = { w: W, h: H };
  switch (clip.type) {
    case 'solid': fill(ctx, clip.fill, W, H); break;
    case 'video': case 'image': { const src = media?.get(clip, t); if (src) box = drawMedia(ctx, clip, src, W, H); break; }
    case 'text': box = drawText(ctx, clip, P, lt, W, H); break;
    case 'shape': box = drawShape(ctx, clip, P, lt); break;
    case 'map': drawMap(ctx, W, H, { lon: P.lon, lat: P.lat, zoom: P.zoom }, clip.map, lt); break;
    case 'captions': ctx.translate(-(P.x ?? W / 2) + W / 2, -(P.y ?? H / 2) + H / 2); drawCaptions(ctx, clip, t, W, H); break;
  }
  ctx.filter = 'none';
  if (clip.fx?.vignette && (clip.type === 'video' || clip.type === 'image' || clip.type === 'map' || clip.type === 'solid')) vignette(ctx, box.w, box.h, clip.fx.vignette);
  if (clip.fx?.grade && clip.fx.grade !== 'none') grade(ctx, box.w, box.h, clip.fx.grade);
  if (A.flash) { ctx.globalAlpha = A.flash; ctx.fillStyle = '#fff'; ctx.fillRect(-box.w / 2, -box.h / 2, box.w, box.h); }
  ctx.restore();
  clip._box = box;
}
function outline(ctx, proj, clip, t, W, H) {
  if (!clip || t < clip.start || t >= clip.start + clip.dur || !isVisual(clip)) return;
  const lt = t - clip.start; const P = resolve(clip, lt); const b = clip._box || { w: W, h: H };
  ctx.save(); ctx.translate(P.x ?? W / 2, P.y ?? H / 2); ctx.rotate((P.rot || 0) * Math.PI / 180); ctx.scale(P.scale ?? 1, P.scale ?? 1);
  ctx.strokeStyle = '#3ea6ff'; ctx.lineWidth = 3 / (P.scale || 1); ctx.setLineDash([10, 6]); ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
}
export function hitTest(proj, t, x, y) {
  // top-most visual clip whose box contains (x,y)
  const tracks = proj.tracks.filter((tr) => tr.kind === 'visual' && !tr.hidden && !tr.locked).reverse();
  for (const tr of tracks) for (const c of [...tr.clips].reverse()) {
    if (t < c.start || t >= c.start + c.dur || ['solid', 'map', 'captions', 'adjust'].includes(c.type)) continue;
    const P = resolve(c, t - c.start); const b = c._box || { w: 100, h: 100 }; const s = P.scale ?? 1;
    const a = -(P.rot || 0) * Math.PI / 180; const dx = x - (P.x ?? 0), dy = y - (P.y ?? 0);
    const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / s, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / s;
    if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return c;
  }
  return null;
}
export { resolve as resolveProps, MAP, hexToRgb };
