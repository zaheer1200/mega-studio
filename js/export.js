// Export: renders every frame with the same engine as the preview, encodes with the device's
// own video encoder (WebCodecs) and writes MP4 (H.264 + AAC) or WebM (VP9 + Opus) with Mediabunny.
// Audio is mixed and levelled to -14 LUFS first. No upload, no server.
import { renderFrame, projectDuration, clearTextCache } from './engine.js';
import { mixProject, wavBlob } from './audio.js';
import { ExportMedia } from './media.js';
import { loadMap, ensureFlags, ensureSatellite, MAP } from './map.js';

let MB;
export const mediabunny = async () => (MB ||= await import(new URL('../lib/mediabunny.min.mjs', import.meta.url).href)
  .catch(() => import('https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs')));

export async function prepareAssets(proj) {
  await document.fonts?.ready;
  const fams = new Set(); for (const tr of proj.tracks) for (const c of tr.clips) { if (c.text?.font) fams.add(c.text.font); if (c.cap?.font) fams.add(c.cap.font); }
  await Promise.all([...fams].map((f) => document.fonts?.load(`700 40px "${f}"`).catch(() => {})));
  clearTextCache();
  if (proj.tracks.some((t) => t.clips.some((c) => c.type === 'map'))) {
    await loadMap();
    for (const tr of proj.tracks) for (const c of tr.clips) if (c.type === 'map') { await ensureFlags(c.map); if (/satellite/.test(c.map.style || '')) await ensureSatellite(); }
  }
}

export async function pickCodecs(w, h, fps) {
  const mb = await mediabunny();
  if (!('VideoEncoder' in window)) return null;
  const v = await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'vp8'], { width: w, height: h, frameRate: fps });
  const a = await mb.getFirstEncodableAudioCodec(['aac', 'opus'], { numberOfChannels: 2, sampleRate: 48000 });
  if (!v) return null;
  const mp4 = v === 'avc' && (a === 'aac' || !a);
  if (mp4) return { container: 'mp4', v, a };
  // without H.264 + AAC, WebM with VP9/VP8 + Opus is the safest file for YouTube
  const v2 = await mb.getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], { width: w, height: h, frameRate: fps });
  const a2 = await mb.getFirstEncodableAudioCodec(['opus'], { numberOfChannels: 2, sampleRate: 48000 });
  if (v2) return { container: 'webm', v: v2, a: a2 };
  return { container: 'mp4', v, a };
}

export async function exportVideo(proj, { onProgress = () => {}, signal, from = 0, to = null, scale = 1, quality = 'high' } = {}) {
  const mb = await mediabunny();
  await prepareAssets(proj);
  const fps = proj.fps || 30; const W = Math.round(proj.w * scale / 2) * 2, H = Math.round(proj.h * scale / 2) * 2;
  const end = to ?? projectDuration(proj);
  const codecs = await pickCodecs(W, H, fps);
  if (!codecs) return exportRealtime(proj, { onProgress, signal, from, to: end });
  onProgress({ stage: 'Mixing sound', p: 0 });
  const audio = await mixProject(proj, { from, to: end });
  const hasAudio = audio && hasSignal(audio);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });
  const format = codecs.container === 'mp4' ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat();
  const target = new mb.BufferTarget();
  const output = new mb.Output({ format, target });
  const bitrate = Math.round(W * H * fps * (quality === 'high' ? 0.12 : 0.07));
  const vsrc = new mb.CanvasSource(canvas, { codec: codecs.v, bitrate, keyFrameInterval: 2, latencyMode: 'quality' });
  output.addVideoTrack(vsrc, { frameRate: fps });
  let asrc = null;
  if (hasAudio && codecs.a) { asrc = new mb.AudioBufferSource({ codec: codecs.a, bitrate: 192000 }); output.addAudioTrack(asrc); }
  await output.start();
  const media = new ExportMedia(mb);
  const shifted = from ? shiftProject(proj, from) : proj;
  await media.load(shifted, fps);
  if (asrc) await asrc.add(audio);
  const frames = Math.max(1, Math.round((end - from) * fps)); const t0 = performance.now();
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) { await output.cancel(); throw new Error('Export stopped'); }
    const t = f / fps;
    await media.prepare(shifted, t);
    renderFrame(ctx, shifted, t, media);
    await vsrc.add(t, 1 / fps);
    if (f % 5 === 0) { const el = (performance.now() - t0) / 1000; onProgress({ stage: 'Rendering', p: f / frames, frame: f, frames, eta: el / Math.max(1, f) * (frames - f) }); await new Promise((r) => setTimeout(r)); }
  }
  onProgress({ stage: 'Finishing file', p: 1 });
  await output.finalize();
  const blob = new Blob([target.buffer], { type: format.mimeType });
  return { blob, ext: format.fileExtension, container: codecs.container, vcodec: codecs.v, acodec: asrc ? codecs.a : 'none', w: W, h: H, fps, dur: end - from };
}
function hasSignal(buf) { const d = buf.getChannelData(0); for (let i = 0; i < d.length; i += 97) if (Math.abs(d[i]) > 1e-4) return true; return false; }
function shiftProject(p, from) { const q = structuredClone(p); for (const t of q.tracks) { t.clips = t.clips.filter((c) => c.start + c.dur > from).map((c) => { if (c.start < from) { const cut = from - c.start; c.in = (c.in || 0) + cut; c.start = 0; c.dur -= cut; } else c.start -= from; return c; }); } return q; }

// Fallback for browsers without WebCodecs: record the canvas in real time.
async function exportRealtime(proj, { onProgress, signal, from, to }) {
  const { PreviewMedia } = await import('./media.js');
  const fps = proj.fps || 30; const canvas = document.createElement('canvas'); canvas.width = proj.w; canvas.height = proj.h; const ctx = canvas.getContext('2d');
  const audio = await mixProject(proj, { from, to });
  const ac = new AudioContext({ sampleRate: 48000 }); const dest = ac.createMediaStreamDestination(); const src = ac.createBufferSource(); src.buffer = audio; src.connect(dest);
  const stream = new MediaStream([...canvas.captureStream(fps).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mime = ['video/mp4;codecs=avc1,mp4a', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }); const chunks = []; rec.ondataavailable = (e) => chunks.push(e.data);
  const media = new PreviewMedia(); await media.load(proj);
  const done = new Promise((r) => (rec.onstop = r)); rec.start(250); src.start(); const start = performance.now();
  await new Promise((res) => {
    const step = () => {
      const t = from + (performance.now() - start) / 1000;
      if (t >= to || signal?.aborted) return res();
      media.sync(proj, t, true); renderFrame(ctx, proj, t, media); onProgress({ stage: 'Recording in real time', p: (t - from) / (to - from) });
      requestAnimationFrame(step);
    }; step();
  });
  rec.stop(); media.pauseAll(); await done; ac.close();
  const type = mime.split(';')[0];
  return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? '.mp4' : '.webm', container: type.includes('mp4') ? 'mp4' : 'webm', vcodec: 'recorder', acodec: 'recorder', w: proj.w, h: proj.h, fps, dur: to - from };
}

export async function exportStill(proj, t = 0, { type = 'image/jpeg', maxBytes = 2 * 1024 * 1024, w = proj.w, h = proj.h } = {}) {
  await prepareAssets(proj);
  const mb = await mediabunny(); const media = new ExportMedia(mb); await media.load(proj, proj.fps || 30);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d');
  // render a few frames so text animations settle when t > 0
  await media.prepare(proj, t); renderFrame(ctx, proj, t, media);
  for (let q = 0.92; q >= 0.5; q -= 0.08) { const b = await new Promise((r) => c.toBlob(r, type, q)); if (b.size <= maxBytes || type === 'image/png') return b; }
  return new Promise((r) => c.toBlob(r, type, 0.5));
}
export async function exportAudio(proj) { return wavBlob(await mixProject(proj)); }

export function srt(items) {
  const ts = (s) => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, se = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(se).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  return items.map((it, i) => `${i + 1}\n${ts(it.t0)} --> ${ts(it.t1)}\n${it.text}\n`).join('\n');
}
export function captionItemsOf(proj) {
  const cap = proj.tracks.flatMap((t) => t.clips).find((c) => c.type === 'captions'); if (cap?.cap.items.length) return cap.cap.items;
  return proj.tracks.flatMap((t) => t.clips).filter((c) => c.type === 'voice' && c.text).map((c) => ({ t0: c.start, t1: c.start + c.dur, text: c.text }));
}
export { MAP };
