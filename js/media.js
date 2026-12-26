// Media sources for the preview (video elements kept in sync with the playhead) and for the
// exporter (frame-accurate decoding with WebCodecs through Mediabunny).
import { blobGet } from './db.js';

const imgCache = new Map();
async function bitmapFor(blobId) {
  if (imgCache.has(blobId)) return imgCache.get(blobId);
  const p = (async () => { const b = await blobGet(blobId); if (!b) return null; try { return await createImageBitmap(b); } catch { const im = new Image(); im.src = URL.createObjectURL(b); await im.decode().catch(() => {}); return im; } })();
  imgCache.set(blobId, p); return p;
}
export function forgetMedia(blobId) { imgCache.delete(blobId); }

export class PreviewMedia {
  constructor() { this.vids = new Map(); this.imgs = new Map(); this.urls = new Map(); }
  async load(proj) {
    for (const tr of proj.tracks) for (const c of tr.clips) {
      if (c.type === 'image' && c.blobId && !this.imgs.has(c.blobId)) this.imgs.set(c.blobId, await bitmapFor(c.blobId));
      if (c.type === 'video' && c.blobId && !this.vids.has(c.id)) {
        let url = this.urls.get(c.blobId);
        if (!url) { const b = await blobGet(c.blobId); if (!b) continue; url = URL.createObjectURL(b); this.urls.set(c.blobId, url); }
        const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url; v.crossOrigin = 'anonymous';
        this.vids.set(c.id, v);
      }
    }
  }
  sync(proj, t, playing) {
    for (const tr of proj.tracks) for (const c of tr.clips) {
      if (c.type !== 'video') continue; const v = this.vids.get(c.id); if (!v) continue;
      const active = t >= c.start && t < c.start + c.dur;
      if (!active) { if (!v.paused) v.pause(); continue; }
      const want = (c.in || 0) + (t - c.start) * (c.rate || 1);
      if (playing) { v.playbackRate = c.rate || 1; if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want; if (v.paused) v.play().catch(() => {}); }
      else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.02) v.currentTime = want; }
    }
  }
  pauseAll() { for (const v of this.vids.values()) v.pause(); }
  get(clip) {
    if (clip.type === 'image') { const b = this.imgs.get(clip.blobId); return b && !(b instanceof Promise) ? b : null; }
    const v = this.vids.get(clip.id); return v && v.readyState >= 2 ? v : null;
  }
}

// Export: one decoder per video clip, fed with the exact timestamps the exporter will ask for.
export class ExportMedia {
  constructor(mb) { this.mb = mb; this.imgs = new Map(); this.frames = new Map(); this.iters = new Map(); }
  async load(proj, fps) {
    const { Input, BlobSource, ALL_FORMATS, CanvasSink } = this.mb;
    const total = Math.ceil(projDur(proj) * fps);
    for (const tr of proj.tracks) for (const c of tr.clips) {
      if (c.type === 'image' && c.blobId) this.imgs.set(c.blobId, await bitmapFor(c.blobId));
      if (c.type === 'video' && c.blobId) {
        const blob = await blobGet(c.blobId); if (!blob) continue;
        const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
        const vt = await input.getPrimaryVideoTrack(); if (!vt) continue;
        const sink = new CanvasSink(vt, { poolSize: 3 });
        const ts = []; for (let f = 0; f < total; f++) { const t = f / fps; if (t >= c.start && t < c.start + c.dur) ts.push((c.in || 0) + (t - c.start) * (c.rate || 1)); }
        this.iters.set(c.id, sink.canvasesAtTimestamps(ts)[Symbol.asyncIterator]());
      }
    }
  }
  async prepare(proj, t) {
    for (const tr of proj.tracks) for (const c of tr.clips) {
      if (c.type !== 'video' || t < c.start || t >= c.start + c.dur) continue;
      const it = this.iters.get(c.id); if (!it) continue;
      const r = await it.next(); if (!r.done && r.value) this.frames.set(c.id, r.value.canvas);
    }
  }
  get(clip) { if (clip.type === 'image') return this.imgs.get(clip.blobId) || null; return this.frames.get(clip.id) || null; }
}
function projDur(p) { let d = 0; for (const t of p.tracks) for (const c of t.clips) d = Math.max(d, c.start + c.dur); return d; }
