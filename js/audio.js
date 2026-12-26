// Sound: code-made sound effects (no samples, no licence terms, no music), audio decoding,
// the timeline mixer with loudness levelling (-14 LUFS), WAV encoding, microphone
// recording, the free neural voice (Kokoro, Apache 2.0, runs on the device) and
// the browser's own voice for quick read-backs.
import { blobGet, blobSet } from './db.js';
import { uid, clamp } from './util.js';

const SR = 48000;
let ac;
export const getAC = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SR }));

// ---------- sound effects made in code ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }
const env = (i, n, a, r) => { const t = i / SR; return Math.min(1, t / Math.max(a, 1e-4)) * Math.exp(-t / Math.max(r, 1e-4)); };
function osc(n, fFn, envFn, amp = 1) { const o = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { ph += 2 * Math.PI * fFn(i / SR) / SR; o[i] = Math.sin(ph) * envFn(i) * amp; } return o; }
function noiseLP(n, kFn, envFn, seed = 3, amp = 1) { const r = rng(seed); const o = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { acc += kFn(i / n) * (r() - acc); o[i] = acc * envFn(i) * amp; } return o; }
function mixInto(a, b, off = 0, g = 1) { for (let i = 0; i < b.length && i + off < a.length; i++) a[i + off] += b[i] * g; return a; }
function norm(a, peak = 0.9) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); if (m) for (let i = 0; i < a.length; i++) a[i] *= peak / m; return a; }
const N = (s) => Math.round(s * SR);
const whoosh = (d = 0.7, up = true, seed = 5) => norm(noiseLP(N(d), (p) => 0.02 + 0.3 * (up ? p : 1 - p), (i) => Math.sin(Math.PI * i / N(d)) ** 2, seed));

export const SFX = {
  whoosh: { label: 'Whoosh', make: () => whoosh(0.7, true) },
  whooshDown: { label: 'Whoosh down', make: () => whoosh(0.8, false, 9) },
  swipe: { label: 'Swipe', make: () => whoosh(0.28, true, 11) },
  pop: { label: 'Pop', make: () => norm(osc(N(0.12), (t) => 900 * Math.exp(-t * 18) + 300, (i) => env(i, 0, 0.002, 0.035))) },
  bubble: { label: 'Bubble', make: () => norm(osc(N(0.18), (t) => 300 + 1400 * t * 6, (i) => env(i, 0, 0.003, 0.05))) },
  click: { label: 'Click', make: () => { const r = rng(2); const a = new Float32Array(N(0.03)); for (let i = 0; i < a.length; i++) a[i] = r() * env(i, 0, 0.0003, 0.003); return norm(a); } },
  tick: { label: 'Tick', make: () => { const r = rng(4); const n = N(0.05); const a = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { const x = r() * env(i, 0, 0.0005, 0.006); acc += 0.2 * (x - acc); a[i] = x - acc; } return norm(a, 0.7); } },
  ticks: { label: 'Rolling ticks', make: () => { const a = new Float32Array(N(1.2)); const t = SFX.tick.make(); for (let k = 0; k < 14; k++) mixInto(a, t, N(k * 0.06 * (1 + k / 20))); return norm(a, 0.7); } },
  thud: { label: 'Thud', make: () => norm(mixInto(osc(N(0.5), (t) => 120 * Math.exp(-t * 6) + 45, (i) => env(i, 0, 0.003, 0.16)), noiseLP(N(0.5), () => 0.05, (i) => env(i, 0, 0.001, 0.04), 8, 0.8))) },
  impact: { label: 'Impact', make: () => norm(mixInto(osc(N(1.2), (t) => 70 * Math.exp(-t * 3) + 32, (i) => env(i, 0, 0.002, 0.45), 1.2), noiseLP(N(1.2), () => 0.08, (i) => env(i, 0, 0.001, 0.12), 6))) },
  boom: { label: 'Deep boom', make: () => norm(mixInto(osc(N(2), (t) => 55 * Math.exp(-t * 1.5) + 28, (i) => env(i, 0, 0.004, 0.8)), noiseLP(N(2), () => 0.02, (i) => env(i, 0, 0.002, 0.5), 12, 0.7))) },
  ping: { label: 'Ping', make: () => norm(mixInto(osc(N(0.6), () => 1320, (i) => env(i, 0, 0.002, 0.18), 0.6), osc(N(0.6), () => 1980, (i) => env(i, 0, 0.002, 0.14), 0.25))) },
  ding: { label: 'Ding', make: () => norm(mixInto(osc(N(1.2), () => 880, (i) => env(i, 0, 0.002, 0.45)), osc(N(1.2), () => 1760, (i) => env(i, 0, 0.002, 0.25), 0.3))) },
  notify: { label: 'Notification', make: () => { const a = new Float32Array(N(0.45)); mixInto(a, osc(N(0.2), () => 988, (i) => env(i, 0, 0.002, 0.08))); mixInto(a, osc(N(0.25), () => 1319, (i) => env(i, 0, 0.002, 0.1)), N(0.12)); return norm(a); } },
  riser: { label: 'Riser', make: () => { const d = 1.5; return norm(mixInto(osc(N(d), (t) => 200 + 900 * (t / d) ** 2, (i) => (i / N(d)) * 0.5), whoosh(d, true, 13), 0, 0.6)); } },
  flutter: { label: 'Flag flutter', make: () => { const d = 2; const r = rng(21); const n = N(d); const a = new Float32Array(n); let acc = 0; for (let i = 0; i < n; i++) { const t = i / SR; acc += 0.12 * (r() - acc); a[i] = acc * (0.5 + 0.5 * Math.sin(2 * Math.PI * 7 * t + 2 * Math.sin(2 * Math.PI * 1.3 * t))) * Math.sin(Math.PI * t / d); } return norm(a); } },
  glitch: { label: 'Glitch', make: () => { const r = rng(31); const n = N(0.35); const a = new Float32Array(n); for (let i = 0; i < n; i++) { const b = Math.floor(i / 600); a[i] = (rng(b)() > 0.3 ? Math.sign(Math.sin(i * (0.05 + (b % 5) * 0.03))) : r()) * 0.6 * env(i, 0, 0.001, 0.2); } return norm(a, 0.6); } },
  typewriter: { label: 'Typewriter', make: () => { const a = new Float32Array(N(1)); const c = SFX.click.make(); for (let k = 0; k < 9; k++) mixInto(a, c, N(k * 0.1 + (k % 3) * 0.015)); return norm(a, 0.7); } },
  shutter: { label: 'Camera shutter', make: () => { const a = new Float32Array(N(0.25)); const c = SFX.click.make(); mixInto(a, c, 0); mixInto(a, c, N(0.09), 0.8); mixInto(a, noiseLP(N(0.12), () => 0.4, (i) => env(i, 0, 0.001, 0.03), 41), N(0.01), 0.5); return norm(a); } },
  rumble: { label: 'Rumble', make: () => norm(noiseLP(N(2.5), () => 0.008, (i) => Math.sin(Math.PI * i / N(2.5)), 51)) },
  soft: { label: 'Soft transition', make: () => norm(noiseLP(N(0.9), (p) => 0.01 + 0.04 * Math.sin(Math.PI * p), (i) => Math.sin(Math.PI * i / N(0.9)) ** 3, 61), 0.5) },
};
const sfxCache = new Map();
export function sfxBuffer(name) {
  if (sfxCache.has(name)) return sfxCache.get(name);
  const data = (SFX[name] || SFX.pop).make();
  const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(data, 0);
  sfxCache.set(name, b); return b;
}
export async function previewSfx(name) { const a = getAC(); await a.resume(); const s = a.createBufferSource(); s.buffer = sfxBuffer(name); s.connect(a.destination); s.start(); }

// ---------- decoding ----------
const decCache = new Map();
export async function bufferFor(clip) {
  if (clip.type === 'sfx' && clip.sfx) return sfxBuffer(clip.sfx);
  if (!clip.blobId) return null;
  if (decCache.has(clip.blobId)) return decCache.get(clip.blobId);
  const p = (async () => {
    const blob = await blobGet(clip.blobId); if (!blob) return null;
    try { return await getAC().decodeAudioData(await blob.arrayBuffer()); } catch { return null; }
  })();
  decCache.set(clip.blobId, p); return p;
}
export function forgetBuffer(id) { decCache.delete(id); }
export async function durationOf(blob) { try { return (await getAC().decodeAudioData(await blob.arrayBuffer())).duration; } catch { return 0; } }
export async function peaks(clip, n = 200) {
  const b = await bufferFor(clip); if (!b) return null;
  const d = b.getChannelData(0); const start = Math.floor((clip.in || 0) * b.sampleRate); const len = Math.floor(clip.dur * b.sampleRate);
  const step = Math.max(1, Math.floor(len / n)); const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = start + i * step; j < start + (i + 1) * step && j < d.length; j += 8) m = Math.max(m, Math.abs(d[j])); out[i] = m; }
  return out;
}

// ---------- mixer ----------
const dbToGain = (db) => 10 ** ((db || 0) / 20);
export function audioClips(proj) {
  const out = [];
  for (const tr of proj.tracks) {
    if (tr.muted) continue;
    for (const c of tr.clips) {
      if (['voice', 'sfx', 'audio'].includes(c.type) || (c.type === 'video' && !c.mute)) out.push(c);
    }
  }
  return out;
}
export async function mixProject(proj, { from = 0, to = null, normalize = true, target = -14, peak = -1.5 } = {}) {
  let end = 0; for (const tr of proj.tracks) for (const c of tr.clips) end = Math.max(end, c.start + c.dur);
  to = to ?? end; const dur = Math.max(0.1, to - from);
  const oc = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  for (const c of audioClips(proj)) {
    if (c.start + c.dur <= from || c.start >= to) continue;
    const buf = await bufferFor(c); if (!buf) continue;
    const src = oc.createBufferSource(); src.buffer = buf;
    if (c.rate && c.rate !== 1) src.playbackRate.value = c.rate;
    const g = oc.createGain(); const gain = dbToGain(c.gain);
    const when = c.start - from; const offs = (c.in || 0) + Math.max(0, -when); const st = Math.max(0, when);
    const playDur = Math.min(c.dur - Math.max(0, -when), buf.duration - offs);
    if (playDur <= 0) continue;
    g.gain.setValueAtTime(c.fadeIn ? 0 : gain, st);
    if (c.fadeIn) g.gain.linearRampToValueAtTime(gain, st + c.fadeIn);
    if (c.fadeOut) { g.gain.setValueAtTime(gain, Math.max(st, st + playDur - c.fadeOut)); g.gain.linearRampToValueAtTime(0, st + playDur); }
    let node = src;
    if (c.pan) { const p = oc.createStereoPanner(); p.pan.value = clamp(c.pan, -1, 1); node.connect(p); node = p; }
    node.connect(g); g.connect(oc.destination);
    src.start(st, offs, playDur);
  }
  const out = await oc.startRendering();
  if (normalize) levelLoudness(out, target, peak);
  return out;
}
// Integrated loudness (ITU-R BS.1770 style: K-weighting, 400 ms blocks, gating).
export function loudness(buf) {
  const sr = buf.sampleRate; const chans = []; for (let c = 0; c < buf.numberOfChannels; c++) chans.push(kWeight(buf.getChannelData(c), sr));
  const blk = Math.floor(0.4 * sr), hop = Math.floor(0.1 * sr); const z = [];
  for (let s = 0; s + blk <= chans[0].length; s += hop) { let sum = 0; for (const ch of chans) { let m = 0; for (let i = s; i < s + blk; i++) m += ch[i] * ch[i]; sum += m / blk; } z.push(sum); }
  const L = (v) => -0.691 + 10 * Math.log10(v || 1e-12);
  let g = z.filter((v) => L(v) > -70); if (!g.length) return -70;
  const rel = L(g.reduce((a, b) => a + b, 0) / g.length) - 10; g = g.filter((v) => L(v) > rel);
  return L(g.reduce((a, b) => a + b, 0) / g.length);
}
function biquad(x, b0, b1, b2, a1, a2) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
function kWeight(x, sr) {
  // high shelf +4 dB at ~1.5 kHz, then high pass at ~38 Hz (coefficients from BS.1770, recomputed for sr)
  let K = Math.tan(Math.PI * 1681.97 / sr), Vh = 10 ** (3.99984 / 20), Vb = Vh ** 0.4996667, Q = 0.7071752;
  let a0 = 1 + K / Q + K * K;
  const s = biquad(x, (Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
  K = Math.tan(Math.PI * 38.1355 / sr); Q = 0.5003270; a0 = 1 + K / Q + K * K;
  return biquad(s, 1, -2, 1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0);
}
export function levelLoudness(buf, target = -14, peakDb = -1.5) {
  const L = loudness(buf); if (L <= -69) return { before: L, gain: 0 };
  let gain = dbToGain(target - L);
  let pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) pk = Math.max(pk, Math.abs(v));
  const ceil = dbToGain(peakDb - 0.8); // headroom for the lossy encoder's overshoot
  // soft limiter: compress only the peaks above the ceiling so loudness can reach the target
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) { let v = d[i] * gain; const a = Math.abs(v); if (a > ceil * 0.8) { const k = ceil * 0.8; v = Math.sign(v) * (k + (ceil - k) * Math.tanh((a - k) / (ceil - k))); } d[i] = v; }
  }
  return { before: L, gain: 20 * Math.log10(gain), peakBefore: pk };
}

// ---------- WAV ----------
export function wavBlob(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate; const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, clamp(data[c][i], -1, 1) * 32767, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}
export function floatToWav(f32, sr) { const b = new AudioBuffer({ length: f32.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(f32, 0); return wavBlob(b); }
export async function storeAudio(blob) { const id = uid('a_'); await blobSet(id, blob); return id; }

// ---------- microphone ----------
let rec;
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const chunks = []; const mr = new MediaRecorder(stream);
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); r(new Blob(chunks, { type: mr.mimeType })); }));
  mr.start(); rec = { mr, done, t0: performance.now() }; return rec;
}
export async function stopRecording() { if (!rec) return null; rec.mr.stop(); const b = await rec.done; rec = null; return b; }
export const isRecording = () => !!rec;

// ---------- neural voice (Kokoro) ----------
export const KOKORO_VOICES = { am_michael: 'Michael (US male)', am_adam: 'Adam (US male)', am_fenrir: 'Fenrir (US male)', am_puck: 'Puck (US male)', bm_george: 'George (UK male)', bm_lewis: 'Lewis (UK male)', af_heart: 'Heart (US female)', af_bella: 'Bella (US female)', af_nicole: 'Nicole (US female)', af_sarah: 'Sarah (US female)', bf_emma: 'Emma (UK female)', bf_isabella: 'Isabella (UK female)' };
let tts;
export async function loadVoice(onProgress, dtype = 'q8') {
  if (tts) return tts;
  const { KokoroTTS } = await import(new URL('../lib/kokoro.web.js', import.meta.url).href).catch(() => import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js'));
  // wasm + q8 is about 90 MB, downloaded once from Hugging Face and then kept by the browser.
  tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype, device: 'wasm', progress_callback: (p) => onProgress?.(p) });
  return tts;
}
export const voiceLoaded = () => !!tts;
// Lines that start with "A:" or "B:" are two speakers (the two-friends format): A uses the brand's voice, B a second voice.
export { SPEAKER, spokenText } from './util.js';
import { SPEAKER } from './util.js';
export const secondVoice = (voice) => ({ am_adam: 'am_michael', af_heart: 'af_bella', bm_lewis: 'bm_george', bf_emma: 'bf_isabella' })[voice] || (/^af/.test(voice) ? 'af_heart' : /^bf/.test(voice) ? 'bf_emma' : /^bm/.test(voice) ? 'bm_lewis' : 'am_adam');
export async function speakToWav(text, voice = 'am_michael', speed = 1, onProgress, voice2 = secondVoice(voice)) {
  const t = await loadVoice(onProgress);
  // Each speaker line keeps its own voice; inside a line, generate sentence by sentence (long text in one go loses quality).
  const lines = String(text).replace(/\*/g, '').replace(/\s*\[check\]/gi, '').split('\n').map((l) => { const m = SPEAKER.exec(l); return { who: m ? m[1].toUpperCase() : '', text: l.replace(SPEAKER, '') }; }).filter((l) => l.text.trim());
  const bufs = []; let sr = 24000; const starts = [];
  for (const { who, text: line } of lines) {
    starts.push(bufs.reduce((n, b) => n + b.length, 0));
    const parts = line.match(/[^.!?]+[.!?]*\s*/g) || [line];
    for (const s of parts) { if (!s.trim()) continue; const a = await t.generate(s.trim(), { voice: who === 'B' ? voice2 : voice, speed }); sr = a.sampling_rate; bufs.push(a.audio, new Float32Array(Math.round(sr * 0.12))); }
    if (who) bufs.push(new Float32Array(Math.round(sr * 0.15)));
  }
  const len = bufs.reduce((n, b) => n + b.length, 0); const all = new Float32Array(len); let o = 0; for (const b of bufs) { all.set(b, o); o += b.length; }
  // Where each line starts, in seconds, so two friends can be shown exactly while they talk.
  const wav = floatToWav(all, sr); wav.marks = starts.map((n) => +(n / sr).toFixed(3)); return wav;
}

// ---------- browser voice for read-backs (not recorded into videos) ----------
export function readAloud(text, rate = 1) {
  if (!('speechSynthesis' in window)) return false;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(String(text).replace(/\*/g, '')); u.rate = rate; speechSynthesis.speak(u); return true;
}
export const stopReading = () => window.speechSynthesis?.cancel();
