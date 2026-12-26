// The Studio: a layered timeline editor (tracks, clips, trims, splits, snapping), keyframes on any
// property, animation presets, effects, map animation tools, captions, voice and sound effects,
// live preview on a canvas you can drag on, and export to a video file.
import { $, $$, esc, uid, clamp, fmtTime, toast, modal, pickFile, download, debounce, confirmBox, fmtBytes } from '../util.js';
import { S, save, remove, byId, channelOf } from '../store.js';
import { blobSet, blobGet } from '../db.js';
import { renderFrame, newProject, newClip, projectDuration, propAt, setKey, hasKeyAt, removeKey, hitTest, isVisual, FORMATS, ANIMS, EASE_NAMES, TEXT_PRESETS, SHAPES, FONTS, GRADES, makeCaptionItems, resolveProps } from '../engine.js';
import { PreviewMedia, forgetMedia } from '../media.js';
import { SFX, previewSfx, mixProject, getAC, peaks, durationOf, startRecording, stopRecording, isRecording, speakToWav, KOKORO_VOICES, forgetBuffer, sfxBuffer } from '../audio.js';
import { loadMap, countryNames, fitCamera, findCountry, MAP_STYLES } from '../map.js';
import { exportVideo, exportStill, srt, captionItemsOf } from '../export.js';
import { go } from '../app.js';

let st = null; // studio state
export function destroy() { if (!st) return; stop(); st.media.pauseAll(); removeEventListener('keydown', st.onKey); st.ro?.disconnect(); st = null; }

export async function render(main, arg) {
  main.className = 'full';
  let proj = arg ? byId('projects', arg) : null;
  if (!proj) return pickProject(main);
  st = { proj, sel: null, t: 0, playing: false, zoom: proj.format === 'long' ? 40 : 90, snap: true, hist: [], fut: [], media: new PreviewMedia(), ver: 0, mix: null, mixVer: -1, safe: true };
  main.innerHTML = `
  <div class="studio">
    <div class="st-top">
      <button class="sm ghost" id="back" title="All projects">◀</button>
      <input id="pname" value="${esc(proj.name)}" style="width:min(260px,40vw);padding:5px 8px">
      <span class="pill">${proj.w}×${proj.h} · ${proj.fps} fps</span>
      <button class="sm" id="undo" title="Undo (Ctrl+Z)">↶</button><button class="sm" id="redo" title="Redo (Ctrl+Y)">↷</button>
      <select id="add" style="width:auto"><option value="">＋ Add…</option>
        <option value="file">Video, image or audio file</option><option value="recording">A recording from Record</option><option value="text">Text</option><option value="title">Title preset</option><option value="lower">Lower third</option>
        <option value="counter">Number counter</option><option value="shape">Shape</option><option value="arrow">Arrow (draws on)</option><option value="timer">Countdown timer</option>
        <option value="map">Map</option><option value="solid">Background colour</option><option value="captions">Captions from voice</option>
        <option value="adjust">Adjustment layer (look)</option><option value="sfx">Sound effect</option><option value="record">Record my voice</option><option value="tts">Neural voice from text</option></select>
      <span class="sp"></span>
      <label class="row dim" style="font-size:13px;gap:4px"><input type="checkbox" id="safe" checked> Safe zones</label>
      ${proj.w > proj.h && proj.kind !== 'thumb' ? '<button class="sm" id="vcut" title="Make a 9:16 teaser for Reels, TikTok and Shorts">Vertical cut</button>' : ''}${proj.cutOf ? '<span class="pill">Teaser</span>' : ''}
      ${proj.kind === 'thumb' ? '<button class="pri sm" id="still">Save thumbnail</button>' : '<button class="sm" id="stillB">Save frame</button><button class="pri sm" id="exp">Export video</button>'}
    </div>
    <div class="st-view"><canvas id="cv"></canvas></div>
    <div class="st-insp" id="insp"></div>
    <div class="st-tl">
      <div class="tl-bar">
        <button class="sm" id="home" title="Start">⏮</button><button class="sm" id="pb" title="Play (Space)">▶</button><button class="sm" id="fb" title="Back one frame">‹</button><button class="sm" id="ff" title="Forward one frame">›</button>
        <span class="time" id="time">0:00.0</span>
        <button class="sm" id="split" title="Split at playhead (S)">Split</button><button class="sm" id="dup" title="Duplicate (D)">Duplicate</button><button class="sm danger" id="del" title="Delete">Delete</button>
        <button class="sm" id="snap">Snap: on</button><button class="sm" id="addTrack">+ Track</button><button class="sm" id="marker" title="Add marker (M)">◆ Marker</button>
        <span class="sp"></span><input type="range" id="zoom" min="8" max="300" value="${st.zoom}" style="width:110px" title="Zoom">
      </div>
      <div class="tl" id="tl"><div class="tl-inner" id="tli"></div></div>
    </div>
  </div>`;
  const cv = $('#cv'); st.cv = cv; st.ctx = cv.getContext('2d');
  sizeCanvas(); st.ro = new ResizeObserver(sizeCanvas); st.ro.observe($('.st-view'));
  await st.media.load(proj);
  if (proj.tracks.some((t) => t.clips.some((c) => c.type === 'map'))) loadMap().then(draw).catch(() => {});
  bindTop(); bindCanvas(); bindTimeline();
  st.onKey = onKey; addEventListener('keydown', st.onKey);
  drawTL(); inspector(); draw();
  document.fonts?.ready.then(draw);
}

// ---------- project picker ----------
function pickProject(main) {
  main.className = '';
  const list = [...S.projects].filter((p) => p.kind !== 'thumb').sort((a, b) => (b.updated || 0) - (a.updated || 0));
  main.innerHTML = `<div class="view-head"><div><h1>Studio</h1><p class="dim">Edit like Premiere and After Effects: layers, keyframes, maps, captions, voice and sound effects. Export straight to a video file.</p></div><span class="sp"></span>
    <select id="fmt" style="width:auto">${Object.entries(FORMATS).filter(([k]) => k !== 'thumb').map(([k, f]) => `<option value="${k}">${f.label}</option>`).join('')}</select><button class="pri" id="new">New project</button></div>
    ${list.length ? `<div class="grid">${list.map((p) => `<div class="card"><h3 style="margin-top:0">${esc(p.name)}</h3><p class="dim">${p.w}×${p.h} · ${fmtTime(projectDuration(p))} · ${esc(byId('channels', p.channelId)?.name || 'No channel')}</p><div class="row"><button class="pri sm" data-open="${p.id}">Open</button><button class="sm" data-copy="${p.id}">Copy</button><button class="sm danger" data-del="${p.id}">Delete</button></div></div>`).join('')}</div>` : '<div class="empty">No projects yet. Start a new one, or build one from a script in the Writer.</div>'}`;
  $('#new').onclick = async () => { const p = newProject({ format: $('#fmt').value, name: 'New video', channelId: S.channels[0]?.id }); p.tracks[0].clips.push(newClip('solid', p, { dur: 5 })); await save('projects', p); go('studio', p.id); };
  main.onclick = async (e) => {
    const o = e.target.dataset;
    if (o.open) go('studio', o.open);
    if (o.copy) { const p = structuredClone(byId('projects', o.copy)); p.id = uid('p_'); p.name += ' (copy)'; await save('projects', p); pickProject(main); }
    if (o.del && await confirmBox('Delete project?', 'The project and its timeline are removed from this device. Media files stay for other projects.', 'Delete', true)) { await remove('projects', o.del); pickProject(main); }
  };
}

// ---------- helpers ----------
const proj = () => st.proj;
const allClips = () => proj().tracks.flatMap((t) => t.clips);
const selClip = () => allClips().find((c) => c.id === st.sel) || null;
const trackOf = (c) => proj().tracks.find((t) => t.clips.includes(c));
const fps = () => proj().fps || 30;
const autosave = debounce(() => st && save('projects', proj()), 700);
function commit(redraw = true) { st.hist.push(JSON.stringify(proj().tracks)); if (st.hist.length > 80) st.hist.shift(); st.fut = []; st.ver++; autosave(); if (redraw) { drawTL(); inspector(); draw(); } }
function before() { st.pending = JSON.stringify(proj().tracks); }
function changed() { if (st.pending) { st.hist.push(st.pending); st.pending = null; if (st.hist.length > 80) st.hist.shift(); st.fut = []; } st.ver++; autosave(); }
function undo() { if (!st.hist.length) return; st.fut.push(JSON.stringify(proj().tracks)); proj().tracks = JSON.parse(st.hist.pop()); st.ver++; autosave(); drawTL(); inspector(); draw(); }
function redo() { if (!st.fut.length) return; st.hist.push(JSON.stringify(proj().tracks)); proj().tracks = JSON.parse(st.fut.pop()); st.ver++; autosave(); drawTL(); inspector(); draw(); }
function sizeCanvas() {
  if (!st) return; const box = $('.st-view'); const W = proj().w, H = proj().h;
  const s = Math.min((box.clientWidth - 20) / W, (box.clientHeight - 20) / H, 1); const k = Math.min(1, 1100 / Math.max(W, H)) * (devicePixelRatio > 1 ? 1.5 : 1);
  st.cv.width = Math.round(W * Math.min(1, k)); st.cv.height = Math.round(H * Math.min(1, k));
  st.cv.style.width = Math.max(50, W * s) + 'px'; st.cv.style.height = Math.max(50, H * s) + 'px'; draw();
}
let raf;
function draw() { if (!st || raf) return; raf = requestAnimationFrame(() => { raf = null; if (!st) return; st.media.sync(proj(), st.t, st.playing); renderFrame(st.ctx, proj(), st.t, st.media, { selected: st.playing ? null : selClip(), safe: st.safe && !st.playing }); updateTime(); }); }
function updateTime() { $('#time').textContent = `${fmtTime(st.t, true)} / ${fmtTime(projectDuration(proj()))}`; const ph = $('#ph'); if (ph) ph.style.left = 96 + st.t * st.zoom + 'px'; }
function seek(t) { st.t = clamp(t, 0, Math.max(projectDuration(proj()), 0)); draw(); if (!st.playing) inspectorValues(); }

// ---------- playback ----------
async function play() {
  if (st.playing) return stop();
  const dur = projectDuration(proj()); if (st.t >= dur - 0.05) st.t = 0;
  st.playing = true; $('#pb').textContent = '⏸';
  const ac = getAC(); await ac.resume();
  if (st.mixVer !== st.ver) { $('#time').textContent = 'Preparing sound…'; st.mix = await mixProject(proj(), { normalize: true }); st.mixVer = st.ver; if (!st?.playing) return; }
  const src = ac.createBufferSource(); src.buffer = st.mix; src.connect(ac.destination);
  const off = st.t; const t0 = ac.currentTime + 0.05; src.start(t0, Math.min(off, st.mix.duration)); st.src = src;
  const loop = () => {
    if (!st?.playing) return;
    st.t = off + Math.max(0, ac.currentTime - t0);
    if (st.t >= dur) { stop(); st.t = dur; draw(); return; }
    st.media.sync(proj(), st.t, true); renderFrame(st.ctx, proj(), st.t, st.media); updateTime(); followPlayhead();
    st.loop = requestAnimationFrame(loop);
  };
  loop();
}
function stop() { if (!st) return; st.playing = false; $('#pb') && ($('#pb').textContent = '▶'); cancelAnimationFrame(st.loop); try { st.src?.stop(); } catch { /* already stopped */ } st.src = null; st.media.pauseAll(); draw(); inspectorValues(); }
function followPlayhead() { const tl = $('#tl'); const x = 96 + st.t * st.zoom; if (x > tl.scrollLeft + tl.clientWidth - 40) tl.scrollLeft = x - 120; }

// ---------- top bar ----------
function bindTop() {
  $('#back').onclick = () => go('studio');
  $('#pname').onchange = (e) => { proj().name = e.target.value; autosave(); };
  $('#undo').onclick = undo; $('#redo').onclick = redo;
  $('#safe').onchange = (e) => { st.safe = e.target.checked; draw(); };
  $('#add').onchange = async (e) => { const v = e.target.value; e.target.value = ''; if (v) await addThing(v); };
  $('#exp') && ($('#exp').onclick = exportDialog);
  $('#stillB') && ($('#stillB').onclick = async () => { const b = await exportStill(proj(), st.t, { maxBytes: 2e6 }); download(b, `${slug(proj().name)}-frame.jpg`); });
  $('#still') && ($('#still').onclick = saveThumb);
  $('#vcut') && ($('#vcut').onclick = async () => {
    const r = await modal({ title: 'Vertical cut', body: '<p class="dim">Makes a 9:16 project from part of this video, for Reels, TikTok and Shorts. Text and graphics are re-laid for the tall frame; maps and media fill it.</p><div class="g2"><label class="fld">From (seconds)<input id="vf" type="number" value="0" min="0"></label><label class="fld">To (seconds)<input id="vt" type="number" value="45" min="1"></label></div>', actions: [{ label: 'Cancel', value: null }, { label: 'Make it', primary: true, value: (w) => [+$('#vf', w).value, +$('#vt', w).value] }] });
    if (!r || !(r[1] > r[0])) return; const p2 = await verticalCut(proj(), r[0], Math.min(r[1], projectDuration(proj())), byId('videos', proj().videoId)); go('studio', p2.id);
  });
  $('#pb').onclick = play; $('#home').onclick = () => seek(0);
  $('#fb').onclick = () => seek(st.t - 1 / fps()); $('#ff').onclick = () => seek(st.t + 1 / fps());
  $('#split').onclick = split; $('#dup').onclick = duplicate; $('#del').onclick = delSel;
  $('#snap').onclick = (e) => { st.snap = !st.snap; e.target.textContent = 'Snap: ' + (st.snap ? 'on' : 'off'); };
  $('#addTrack').onclick = async () => { const kind = await modal({ title: 'Add a track', body: '<p>Picture tracks hold video, images, text, shapes and maps. Sound tracks hold voice and effects.</p>', actions: [{ label: 'Cancel', value: null }, { label: 'Sound track', value: 'audio' }, { label: 'Picture track', value: 'visual', primary: true }] }); if (!kind) return; before(); const tr = { id: uid('t_'), name: kind === 'audio' ? 'Sound' : 'Layer', kind, clips: [] }; if (kind === 'visual') { const i = proj().tracks.findIndex((t) => t.kind === 'audio'); proj().tracks.splice(i < 0 ? proj().tracks.length : i, 0, tr); } else proj().tracks.push(tr); changed(); drawTL(); };
  $('#marker').onclick = () => { proj().markers ||= []; proj().markers.push({ t: st.t, label: '' }); commit(); };
  $('#zoom').oninput = (e) => { st.zoom = +e.target.value; drawTL(); };
}
const slug = (s) => String(s || 'video').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'video';
function trackFor(type) {
  const p = proj(); const want = { text: 'Text', shape: 'Graphics', map: 'Media', video: 'Media', image: 'Media', solid: 'Background', captions: 'Captions', voice: 'Voice', sfx: 'Sound effects', audio: 'Sound effects', adjust: 'Graphics' }[type];
  const kind = isVisual({ type }) ? 'visual' : 'audio';
  return p.tracks.find((t) => t.name === want && t.kind === kind) || p.tracks.filter((t) => t.kind === kind).pop() || (p.tracks.push({ id: uid('t_'), name: want || 'Layer', kind, clips: [] }), p.tracks[p.tracks.length - 1]);
}
function place(clip, track = trackFor(clip.type)) { clip.start = clip.start ?? st.t; track.clips.push(clip); track.clips.sort((a, b) => a.start - b.start); st.sel = clip.id; }
async function addThing(v) {
  const p = proj(); const W = p.w, H = p.h, m = Math.min(W, H);
  before();
  const at = { start: st.t };
  if (v === 'file') { const files = await pickFile('video/*,image/*,audio/*', true); if (!files?.length) return; for (const f of files) await importFile(f); }
  if (v === 'recording') {
    const all = S.videos.flatMap((x) => (x.recordings || []).map((r) => ({ ...r, title: x.title })));
    if (!all.length) { toast('No recordings yet. Use Record, then Save with this video.'); return; }
    const pick = await modal({ title: 'Add a recording', body: all.map((r, i) => `<div class="lrow"><div class="sp"><b>${esc(r.title || 'Recording')}</b><small>${r.kind === 'mic' ? 'Voice' : r.kind === 'screen' ? 'Screen' : 'Camera'} · ${new Date(r.at).toLocaleString()}</small></div><button class="sm pri" data-r="${i}">Add</button></div>`).join(''), actions: [{ label: 'Cancel', value: null }], onOpen: (w, close) => { w.onclick = (e) => { if (e.target.dataset.r != null) close(all[+e.target.dataset.r]); }; } });
    if (!pick) return; const b = await blobGet(pick.id); if (b) await importFile(new File([b], 'recording' + (/mp4/.test(b.type) ? '.mp4' : '.webm'), { type: b.type || 'video/webm' }));
  }
  if (v === 'text') place(newClip('text', p, at));
  if (v === 'title') place(newClip('text', p, { ...at, dur: 3, text: { value: 'BIG *TITLE*', font: 'Anton', size: Math.round(m * 0.14), preset: 'words', upper: true, shadow: 1 }, anim: { in: { type: 'zoomOut', dur: 0.5, ease: 'out' } } }));
  if (v === 'lower') { place(newClip('shape', p, { ...at, dur: 4, shape: { kind: 'roundrect', fill: '#e8251a', radius: 0.12 }, props: { x: W * 0.3, y: H * 0.82, w: W * 0.46, h: m * 0.11 }, anim: { in: { type: 'wipeL', dur: 0.4 }, out: { type: 'wipeR', dur: 0.3 } } })); place(newClip('text', p, { ...at, dur: 4, text: { value: 'Name or place', size: Math.round(m * 0.05), align: 'left' }, props: { x: W * 0.1, y: H * 0.82 }, anim: { in: { type: 'slideR', dur: 0.4 } } })); }
  if (v === 'counter') place(newClip('text', p, { ...at, dur: 3, text: { value: '{n}', preset: 'counter', from: 0, to: 1991, size: Math.round(m * 0.16), font: 'Oswald' } }));
  if (v === 'shape') place(newClip('shape', p, at));
  if (v === 'arrow') { const c = newClip('shape', p, { ...at, shape: { kind: 'arrow', fill: '#ffcc00', stroke: '#ffcc00' }, props: { w: m * 0.4, h: m * 0.06, draw: 0 } }); c.kf.draw = [{ t: 0, v: 0 }, { t: 0.6, v: 1, e: 'out' }]; place(c); }
  if (v === 'timer') place(newClip('shape', p, { ...at, start: 0, dur: 60, name: '60-second timer', shape: { kind: 'timer', fill: '#ffffff', stroke: 'rgba(255,255,255,.25)' }, props: { x: W - m * 0.12, y: m * 0.12, w: m * 0.14, h: m * 0.14 } }));
  if (v === 'map') { await loadMap(); const c = newClip('map', p, { ...at, dur: 6 }); const cam = fitCamera('Pakistan', W, H) || {}; Object.assign(c.props, cam); place(c); }
  if (v === 'solid') place(newClip('solid', p, { ...at, start: 0, dur: Math.max(5, projectDuration(p)) }));
  if (v === 'adjust') place(newClip('adjust', p, { ...at, dur: 3 }));
  if (v === 'captions') { const c = newClip('captions', p, { start: 0, dur: projectDuration(p) }); c.cap.items = captionsFromVoice(); place(c); if (!c.cap.items.length) toast('Captions need voice clips with text. Add voice first, then press Rebuild in the captions panel.'); }
  if (v === 'sfx') { const name = await sfxPicker(); if (!name) return; place(newClip('sfx', p, { ...at, dur: +(sfxBuffer(name).duration.toFixed(2)), sfx: name, name: SFX[name].label, gain: -8 })); }
  if (v === 'record') return recordVoice();
  if (v === 'tts') { const txt = await modal({ title: 'Neural voice from text', body: '<label class="fld">What should the voice say?<textarea id="tx" rows="5"></textarea></label>', actions: [{ label: 'Cancel', value: null }, { label: 'Make voice', primary: true, value: (w) => $('#tx', w).value }] }); if (!txt) return; const c = newClip('voice', p, { ...at, dur: 2, text: txt, name: 'Voice' }); place(c); changed(); drawTL(); await ttsInto(c); return; }
  changed(); drawTL(); inspector(); draw();
}
async function importFile(f) {
  const p = proj(); const id = uid('m_'); await blobSet(id, f);
  if (f.type.startsWith('image/')) { place(newClip('image', p, { start: st.t, dur: 4, blobId: id, name: f.name, kf: { scale: [{ t: 0, v: 1 }, { t: 4, v: 1.08, e: 'linear' }] } })); }
  else if (f.type.startsWith('video/')) {
    const d = await new Promise((r) => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => r(v.duration || 5); v.onerror = () => r(5); v.src = URL.createObjectURL(f); });
    place(newClip('video', p, { start: st.t, dur: +d.toFixed(2), blobId: id, name: f.name, srcDur: d }));
  } else if (f.type.startsWith('audio/')) { const d = await durationOf(f); place(newClip('audio', p, { start: st.t, dur: +d.toFixed(2), blobId: id, name: f.name, srcDur: d })); }
  await st.media.load(p);
}
async function sfxPicker() {
  return modal({ title: 'Sound effects (made in code, free to use, no music)', wide: true, body: `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${Object.entries(SFX).map(([k, s]) => `<div class="card" style="padding:8px"><b>${esc(s.label)}</b><div class="row" style="margin-top:6px"><button class="sm" data-play="${k}">▶ Play</button><button class="sm pri" data-pick="${k}">Add</button></div></div>`).join('')}</div>`,
    actions: [{ label: 'Close', value: null }], onOpen: (w, close) => { w.onclick = (e) => { if (e.target.dataset.play) previewSfx(e.target.dataset.play); if (e.target.dataset.pick) close(e.target.dataset.pick); }; } });
}
function captionsFromVoice() {
  const items = []; for (const c of allClips().filter((c) => c.type === 'voice' && c.text).sort((a, b) => a.start - b.start)) items.push(...makeCaptionItems(c.text, c.start, c.start + c.dur, 3));
  return items;
}
async function recordVoice() {
  if (isRecording()) { const b = await stopRecording(); if (!b) return; const id = uid('a_'); await blobSet(id, b); const d = await durationOf(b); before(); place(newClip('voice', proj(), { start: st.recAt, dur: +d.toFixed(2), blobId: id, name: 'My voice' })); changed(); drawTL(); inspector(); toast('Recording added'); $('#add').disabled = false; return; }
  try { st.recAt = st.t; await startRecording(); } catch (e) { return toast('The microphone is not available: ' + e.message); }
  modal({ title: 'Recording…', body: '<p>Speak now. Press Stop when you are done.</p>', actions: [{ label: 'Stop', primary: true, value: 1 }] }).then(recordVoice);
}
async function ttsInto(c, voice) {
  const ch = channelOf(proj()); const v = voice || c.voice || ch?.voice || S.settings.voice.kokoroVoice;
  const bar = await progressBox('Making the voice', 'The first time, the free voice model (about 90 MB) downloads once and is then kept on this device.');
  try {
    const wav = await speakToWav(c.text, v, c.speed || S.settings.voice.speed, (p) => bar.set(p.progress ? p.progress / 100 : null, p.file ? `Downloading ${p.file}` : p.status));
    const id = uid('a_'); await blobSet(id, wav); const d = await durationOf(wav);
    before(); if (c.blobId) forgetBuffer(c.blobId); c.blobId = id; c.dur = +d.toFixed(2); c.voice = v; c.name = 'Voice: ' + c.text.slice(0, 24); changed(); drawTL(); inspector(); draw();
  } catch (e) { toast('Voice failed: ' + e.message, 6000); } finally { bar.close(); }
}
function progressBox(title, note = '') {
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal"><h2>${esc(title)}</h2><p class="dim" id="pn">${esc(note)}</p><div class="bar" style="height:12px"><i id="pbar" style="width:0%"></i></div><p id="pt" class="dim" style="font-size:13px"></p><div class="modal-actions"><button id="pcancel">Stop</button></div></div>`;
  document.body.appendChild(wrap); const ctl = new AbortController();
  $('#pcancel', wrap).onclick = () => ctl.abort();
  return { signal: ctl.signal, set: (p, txt) => { if (p != null) $('#pbar', wrap).style.width = Math.round(p * 100) + '%'; if (txt) $('#pt', wrap).textContent = txt; }, close: () => wrap.remove(), el: wrap };
}

// ---------- edit operations ----------
function split() {
  const c = selClip(); if (!c || st.t <= c.start + 0.02 || st.t >= c.start + c.dur - 0.02) return toast('Put the playhead inside the selected clip to split it');
  before(); const cut = st.t - c.start; const d = structuredClone(c); d.id = uid('c_');
  c.dur = cut; d.start = st.t; d.dur -= cut; d.in = (d.in || 0) + cut * (c.rate || 1);
  for (const k in d.kf || {}) { d.kf[k] = d.kf[k].map((x) => ({ ...x, t: x.t - cut })).filter((x) => x.t >= -0.001); if (!d.kf[k].length) { d.props[k] = propAt(c, k, cut); delete d.kf[k]; } }
  for (const k in c.kf || {}) { const v = propAt(c, k, cut); c.kf[k] = c.kf[k].filter((x) => x.t <= cut + 0.001); if (!c.kf[k].length) { c.props[k] = v; delete c.kf[k]; } }
  if (d.type === 'map') d.map.hl = d.map.hl.map((h) => ({ ...h, at: (h.at ?? 0) - cut }));
  trackOf(c).clips.push(d); trackOf(c).clips.sort((a, b) => a.start - b.start); st.sel = d.id; changed(); drawTL(); inspector(); draw();
}
function duplicate() { const c = selClip(); if (!c) return; before(); const d = structuredClone(c); d.id = uid('c_'); d.start = c.start + c.dur; trackOf(c).clips.push(d); st.sel = d.id; changed(); drawTL(); inspector(); draw(); }
function delSel() { const c = selClip(); if (!c) return; before(); const tr = trackOf(c); tr.clips = tr.clips.filter((x) => x !== c); st.sel = null; changed(); drawTL(); inspector(); draw(); }
function onKey(e) {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === ' ') { e.preventDefault(); play(); }
  else if (e.key === 's' || e.key === 'S') split();
  else if (e.key === 'd' || e.key === 'D') duplicate();
  else if (e.key === 'm' || e.key === 'M') $('#marker').click();
  else if (e.key === 'Delete' || e.key === 'Backspace') delSel();
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (e.key === 'ArrowLeft') seek(st.t - (e.shiftKey ? 1 : 1 / fps()));
  else if (e.key === 'ArrowRight') seek(st.t + (e.shiftKey ? 1 : 1 / fps()));
  else if (e.key === 'Home') seek(0);
}

// ---------- canvas: select and drag ----------
function bindCanvas() {
  const cv = st.cv; let drag = null;
  const toProj = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * proj().w, (e.clientY - r.top) / r.height * proj().h]; };
  cv.onpointerdown = (e) => {
    if (st.playing) return; const [x, y] = toProj(e); const c = hitTest(proj(), st.t, x, y) || (selClip() && isVisual(selClip()) ? null : null);
    if (c) { st.sel = c.id; drawTL(); inspector(); }
    const s = selClip(); if (!s || !isVisual(s) || ['solid', 'captions', 'adjust'].includes(s.type)) { draw(); return; }
    const lt = st.t - s.start;
    if (s.type === 'map') { drag = { map: true, x, y, lon: propAt(s, 'lon', lt), lat: propAt(s, 'lat', lt), zoom: propAt(s, 'zoom', lt) }; }
    else drag = { x, y, ox: propAt(s, 'x', lt), oy: propAt(s, 'y', lt) };
    before(); cv.setPointerCapture(e.pointerId); draw();
  };
  cv.onpointermove = (e) => {
    if (!drag) return; const s = selClip(); const [x, y] = toProj(e); const lt = st.t - s.start;
    if (drag.map) { const S2 = proj().w * 2 ** (drag.zoom - 1); setVal(s, 'lon', drag.lon - (x - drag.x) / S2 * 360, lt); setVal(s, 'lat', clamp(drag.lat + (y - drag.y) / S2 * 180, -80, 80), lt); }
    else { setVal(s, 'x', Math.round(drag.ox + x - drag.x), lt); setVal(s, 'y', Math.round(drag.oy + y - drag.y), lt); }
    draw();
  };
  cv.onpointerup = () => { if (drag) { drag = null; changed(); inspectorValues(); drawTL(); } };
  cv.onwheel = (e) => { const s = selClip(); if (!s || s.type !== 'map') return; e.preventDefault(); before(); const lt = st.t - s.start; setVal(s, 'zoom', clamp(propAt(s, 'zoom', lt) - e.deltaY * 0.002, 0.5, 10), lt); changed(); draw(); inspectorValues(); };
}
function setVal(c, k, v, lt) { if (c.kf?.[k]?.length) setKey(c, k, lt, v); else c.props[k] = v; }

// ---------- timeline ----------
const COLOR = (c) => `c-${c.type}`;
function drawTL() {
  if (!st) return; const p = proj(); const dur = Math.max(projectDuration(p) + 10, 30); const Z = st.zoom; const tli = $('#tli');
  const width = 96 + dur * Z;
  const step = Z > 120 ? 0.5 : Z > 50 ? 1 : Z > 20 ? 5 : 10;
  let ruler = ''; for (let s = 0; s <= dur; s += step) ruler += `<b style="left:${96 + s * Z}px"></b>${(s % (step * 2) === 0 || Z > 80) ? `<span style="left:${96 + s * Z}px">${fmtTime(s)}</span>` : ''}`;
  for (const mk of p.markers || []) ruler += `<i title="Marker" style="position:absolute;left:${96 + mk.t * Z - 4}px;top:12px;width:8px;height:8px;background:var(--acc2);transform:rotate(45deg)"></i>`;
  tli.style.width = width + 'px';
  tli.innerHTML = `<div class="tl-ruler" id="ruler">${ruler}</div>` + p.tracks.map((tr, ti) => `
    <div class="tl-track ${tr.kind === 'audio' ? 'audio' : ''}" data-ti="${ti}">
      <div class="tl-head"><b title="${esc(tr.name)}" style="overflow:hidden;text-overflow:ellipsis">${esc(tr.name)}</b><div class="row">
        <button data-tact="${tr.kind === 'audio' ? 'mute' : 'hide'}" data-ti="${ti}" title="${tr.kind === 'audio' ? 'Mute' : 'Hide'}">${tr.kind === 'audio' ? (tr.muted ? '🔇' : '🔊') : (tr.hidden ? '◌' : '◉')}</button>
        <button data-tact="lock" data-ti="${ti}" title="Lock">${tr.locked ? '🔒' : '🔓'}</button>
        <button data-tact="up" data-ti="${ti}" title="Move track up">↑</button><button data-tact="rm" data-ti="${ti}" title="Remove empty track">×</button></div></div>
      ${tr.clips.map((c) => {
        const kts = [...new Set(Object.values(c.kf || {}).flat().map((k) => k.t))].filter((k) => k >= 0 && k <= c.dur);
        return `<div class="clip ${COLOR(c)} ${c.id === st.sel ? 'sel' : ''}" data-id="${c.id}" style="left:${96 + c.start * Z}px;width:${Math.max(6, c.dur * Z)}px" title="${esc(c.name)}">
          ${['voice', 'sfx', 'audio', 'video'].includes(c.type) ? `<canvas data-wave="${c.id}" width="${Math.min(2000, Math.max(10, Math.round(c.dur * Z)))}" height="20"></canvas>` : ''}
          <span style="position:relative">${esc(c.type === 'text' ? (c.text.value || '').slice(0, 40) : c.name)}${c.type === 'voice' && !c.blobId ? ' ⚠' : ''}</span>
          ${kts.map((k) => `<i class="kd" style="left:${k * Z}px"></i>`).join('')}
          <div class="h l" data-h="l"></div><div class="h r" data-h="r"></div></div>`;
      }).join('')}
    </div>`).join('') + `<div class="playhead" id="ph" style="left:${96 + st.t * Z}px"></div>`;
  for (const cv of $$('canvas[data-wave]', tli)) { const c = allClips().find((x) => x.id === cv.dataset.wave); if (c) waveform(cv, c); }
}
async function waveform(cv, c) {
  const pk = await peaks(c, Math.min(400, cv.width)).catch(() => null); if (!pk) return;
  const g = cv.getContext('2d'); g.fillStyle = 'rgba(255,255,255,.9)'; const w = cv.width / pk.length;
  pk.forEach((v, i) => { const h = Math.max(1, v * 20); g.fillRect(i * w, (20 - h) / 2, Math.max(1, w - 0.5), h); });
}
function bindTimeline() {
  const tl = $('#tl'); let d = null;
  tl.addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (t.dataset.tact) return trackAction(t.dataset.tact, +t.dataset.ti);
    const rect = $('#tli').getBoundingClientRect();
    const timeAt = (cx) => Math.max(0, (cx - rect.left - 96) / st.zoom);
    if (t.id === 'ruler' || t.closest('#ruler')) { if (st.playing) stop(); seek(timeAt(e.clientX)); d = { scrub: true }; tl.setPointerCapture(e.pointerId); return; }
    const el = t.closest('.clip');
    if (!el) { if (e.target.classList.contains('tl-track')) { seek(timeAt(e.clientX)); st.sel = null; drawTL(); inspector(); } return; }
    const c = allClips().find((x) => x.id === el.dataset.id); st.sel = c.id;
    if (trackOf(c).locked) { drawTL(); inspector(); draw(); return; }
    before(); d = { c, mode: t.dataset.h || 'move', x0: e.clientX, y0: e.clientY, start: c.start, dur: c.dur, inn: c.in || 0, moved: false };
    tl.setPointerCapture(e.pointerId); drawTL(); inspector(); draw();
  });
  tl.addEventListener('pointermove', (e) => {
    if (!d) return; const rect = $('#tli').getBoundingClientRect();
    if (d.scrub) { seek(Math.max(0, (e.clientX - rect.left - 96) / st.zoom)); return; }
    const dt = (e.clientX - d.x0) / st.zoom; if (Math.abs(e.clientX - d.x0) > 3) d.moved = true; if (!d.moved) return;
    const c = d.c; const edges = snapEdges(c);
    const snap = (v) => { if (!st.snap) return v; for (const x of edges) if (Math.abs(x - v) * st.zoom < 8) return x; return v; };
    if (d.mode === 'move') {
      let s = Math.max(0, d.start + dt); const s2 = snap(s); const e2 = snap(s + c.dur) - c.dur; s = s2 !== s ? s2 : e2 !== s ? e2 : s; c.start = Math.max(0, +s.toFixed(3));
      const row = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tl-track'); const tr = row && proj().tracks[+row.dataset.ti];
      if (tr && tr !== trackOf(c) && tr.kind === trackOf(c).kind && !tr.locked) { const old = trackOf(c); old.clips = old.clips.filter((x) => x !== c); tr.clips.push(c); }
    } else if (d.mode === 'l') {
      const ns = clamp(snap(d.start + dt), Math.max(0, d.start - d.inn / (c.rate || 1)), d.start + d.dur - 0.1);
      const cut = ns - d.start; c.start = +ns.toFixed(3); c.dur = +(d.dur - cut).toFixed(3); if (c.in != null || ['video', 'voice', 'sfx', 'audio'].includes(c.type)) c.in = +Math.max(0, d.inn + cut * (c.rate || 1)).toFixed(3);
      for (const k in c.kf || {}) c.kf[k] = c.kf[k].map((x) => ({ ...x, t: x.t })); // keyframes keep their place in the clip
    } else {
      let ne = snap(d.start + d.dur + dt); let maxDur = Infinity;
      if (c.srcDur) maxDur = (c.srcDur - (c.in || 0)) / (c.rate || 1);
      if (c.type === 'sfx' && c.sfx) maxDur = sfxBuffer(c.sfx).duration;
      c.dur = +clamp(ne - c.start, 0.1, maxDur).toFixed(3);
    }
    drawTL();
    draw();
  });
  const up = () => { if (d && !d.scrub) { if (d.moved) { for (const tr of proj().tracks) tr.clips.sort((a, b) => a.start - b.start); changed(); inspector(); } else st.pending = null; } d = null; };
  tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', up);
  tl.addEventListener('dblclick', (e) => { const el = e.target.closest('.clip'); if (el) seek(allClips().find((x) => x.id === el.dataset.id).start); });
}
function snapEdges(c) { const out = [st.t, 0]; for (const x of allClips()) if (x !== c) out.push(x.start, x.start + x.dur); for (const m of proj().markers || []) out.push(m.t); return out; }
function trackAction(a, ti) {
  const p = proj(); const tr = p.tracks[ti]; before();
  if (a === 'mute') tr.muted = !tr.muted; if (a === 'hide') tr.hidden = !tr.hidden; if (a === 'lock') tr.locked = !tr.locked;
  if (a === 'up' && ti > 0) { [p.tracks[ti - 1], p.tracks[ti]] = [p.tracks[ti], p.tracks[ti - 1]]; }
  if (a === 'rm') { if (tr.clips.length) { st.pending = null; return toast('Empty the track first'); } p.tracks.splice(ti, 1); }
  changed(); drawTL(); draw();
}

// ---------- inspector ----------
function num(label, key, c, { step = 1, min = '', max = '', kf = true, digits = 2 } = {}) {
  const lt = st.t - c.start; const v = propAt(c, key, lt); const has = c.kf?.[key]?.length; const on = has && hasKeyAt(c, key, lt);
  return `<div class="kv"><span>${label}</span><input type="number" data-prop="${key}" step="${step}" min="${min}" max="${max}" value="${v == null ? '' : +(+v).toFixed(digits)}">${kf ? `<button class="kbtn ${on ? 'on' : has ? 'has' : ''}" data-key="${key}" title="${on ? 'Remove keyframe here' : 'Add keyframe at the playhead'}">◆</button>` : '<span></span>'}</div>`;
}
const sel = (label, path, opts, cur) => `<div class="kv"><span>${label}</span><select data-path="${path}">${opts.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select><span></span></div>`;
const inp = (label, path, cur, type = 'text', extra = '') => `<div class="kv"><span>${label}</span><input type="${type}" data-path="${path}" value="${esc(cur ?? '')}" ${extra}><span></span></div>`;
const chk = (label, path, cur) => `<div class="kv"><span>${label}</span><input type="checkbox" data-path="${path}" ${cur ? 'checked' : ''} style="justify-self:start"><span></span></div>`;
function inspector() {
  if (!st) return; const box = $('#insp'); const c = selClip(); const p = proj();
  if (!c) {
    box.innerHTML = `<h3 style="margin-top:0">Project</h3>
      ${inp('Name', 'p.name', p.name)}${sel('Channel', 'p.channelId', [['', 'None'], ...S.channels.map((ch) => [ch.id, ch.name])], p.channelId)}
      ${inp('Backdrop', 'p.bg', p.bg, 'color')}${sel('Frame rate', 'p.fps', [24, 25, 30, 50, 60], p.fps)}
      <p class="dim" style="font-size:13px">Tap a clip on the timeline or in the picture to edit it. Drag clips to move them, drag their edges to trim. ◆ adds a keyframe at the playhead. Keys: Space play, S split, D duplicate, Delete, arrows step a frame.</p>
      <h3>Captions file</h3><button class="sm" id="srt">Save captions (.srt)</button>
      <h3>Sound</h3><p class="dim" style="font-size:13px">Every export is levelled to ${S.settings.loudness} LUFS with peaks under ${S.settings.peak} dB. No music is added, ever.</p>`;
    $('#srt').onclick = () => { const items = captionItemsOf(p); if (!items.length) return toast('No captions or voice text yet'); download(new Blob([srt(items)], { type: 'text/plain' }), slug(p.name) + '.srt'); };
    bindInspector(box, null); return;
  }
  const lt = st.t - c.start; let h = `<div class="row"><h3 style="margin:0">${esc(c.type[0].toUpperCase() + c.type.slice(1))}</h3><span class="sp"></span><button class="sm" id="toStart">Go to clip</button></div>
    ${inp('Name', 'name', c.name)}${num('Start', '@start', c, { step: 0.05, kf: false })}${num('Length', '@dur', c, { step: 0.05, kf: false })}`;
  if (c.type === 'text') {
    const t = c.text;
    h += `<h3>Text</h3><textarea data-path="text.value" rows="3" style="margin-bottom:6px">${esc(t.value)}</textarea><p class="dim" style="font-size:12px;margin:0 0 6px">Wrap a word in *stars* to colour it. In a counter, {n} is the number.</p>
      ${sel('Font', 'text.font', FONTS, t.font)}${sel('Weight', 'text.weight', [400, 500, 600, 700, 800, 900], t.weight)}${num('Size', 'size', withProp(c, 'size', t.size), { step: 2 })}
      ${inp('Colour', 'text.color', t.color, 'color')}${inp('Highlight', 'text.accent', t.accent, 'color')}${inp('Outline', 'text.stroke', t.stroke, 'color')}${num('Outline px', '#text.strokeW', c, { kf: false })}
      ${num('Shadow', '#text.shadow', c, { step: 0.1, kf: false })}${inp('Box colour', 'text.bg', t.bg || '', 'text', 'placeholder="none or #000000aa"')}
      ${sel('Align', 'text.align', ['center', 'left', 'right'], t.align)}${num('Wrap width', '#text.maxW', c, { step: 0.02, kf: false })}${num('Line height', '#text.lineH', c, { step: 0.05, kf: false })}${num('Letter gap', '#text.letter', c, { kf: false })}
      ${chk('Capitals', 'text.upper', t.upper)}${sel('Animation', 'text.preset', TEXT_PRESETS, t.preset)}${num('Anim speed', '#text.speed', c, { step: 0.1, kf: false })}
      ${t.preset === 'counter' ? num('Count from', '#text.from', c, { kf: false }) + num('Count to', '#text.to', c, { kf: false }) : ''}`;
  }
  if (c.type === 'shape') {
    const s = c.shape;
    h += `<h3>Shape</h3>${sel('Kind', 'shape.kind', SHAPES, s.kind)}${inp('Fill', 'shape.fill', s.fill, 'text')}${inp('Line', 'shape.stroke', s.stroke || '', 'text', 'placeholder="none"')}${num('Line px', '#shape.strokeW', c, { kf: false })}${num('Rounding', '#shape.radius', c, { step: 0.02, kf: false })}
      ${num('Width', 'w', c)}${num('Height', 'h', c)}${num('Draw on', 'draw', c, { step: 0.05, min: 0, max: 1 })}${s.kind === 'bar' ? num('Value', 'value', c, { step: 0.05, min: 0, max: 1 }) : ''}`;
  }
  if (c.type === 'solid') h += `<h3>Fill</h3>${inp('Colour A', 'fill.a', c.fill.a, 'color')}${inp('Colour B', 'fill.b', c.fill.b, 'color')}${sel('Gradient', 'fill.grad', ['none', 'linear', 'radial'], c.fill.grad)}${num('Angle', '#fill.angle', c, { kf: false })}`;
  if (c.type === 'video' || c.type === 'image') {
    h += `<h3>Media</h3>${sel('Fit', 'fit', [['cover', 'Fill frame'], ['contain', 'Fit inside'], ['none', 'Original size']], c.fit)}${num('Corner', '#radius', c, { step: 0.02, kf: false })}${inp('Border', 'border', c.border || '', 'text', 'placeholder="none or #fff"')}
      ${sel('Mask', 'mask', ['none', 'circle', 'rect', 'roundrect'], c.mask || 'none')}${c.mask && c.mask !== 'none' ? num('Mask width', 'mw', withProp(c, 'mw', 0.6), { step: 0.02 }) + num('Mask height', 'mh', withProp(c, 'mh', 0.6), { step: 0.02 }) : ''}`;
    if (c.type === 'video') h += `${num('Source start', '#in', c, { step: 0.05, kf: false })}${num('Speed', '#rate', withRoot(c, 'rate', 1), { step: 0.05, kf: false })}${chk('Mute sound', 'mute', c.mute)}${num('Volume dB', '#gain', c, { kf: false })}`;
    h += `<p class="dim" style="font-size:12px">Ken Burns: set Scale ◆ at the start, move the playhead, change Scale or Position, and a second ◆ is added.</p>`;
  }
  if (c.type === 'map') h += mapPanel(c, lt);
  if (c.type === 'captions') {
    const cp = c.cap;
    h += `<h3>Captions</h3>${sel('Style', 'cap.style', [['yellow', 'Word pop (yellow)'], ['pill', 'Word in a box'], ['box', 'Black box'], ['minimal', 'Plain white']], cp.style)}${sel('Font', 'cap.font', FONTS, cp.font)}${num('Size', '#cap.size', c, { kf: false })}
      ${inp('Colour', 'cap.color', cp.color, 'color')}${inp('Highlight', 'cap.hi', cp.hi, 'color')}${num('Height on screen', '#cap.y', c, { step: 0.02, kf: false })}${chk('Capitals', 'cap.upper', cp.upper)}
      <div class="row"><button class="sm" id="capRebuild">Rebuild from voice</button><span class="dim" style="font-size:12px">${cp.items.length} lines</span></div>
      <details><summary>Edit lines</summary><textarea id="capText" rows="10" style="font-size:13px">${esc(cp.items.map((i) => `${i.t0.toFixed(2)} ${i.t1.toFixed(2)} ${i.text}`).join('\n'))}</textarea><button class="sm" id="capSave">Save lines</button></details>`;
  }
  if (['voice', 'sfx', 'audio'].includes(c.type)) {
    h += `<h3>Sound</h3>${num('Volume dB', '#gain', c, { kf: false })}${num('Fade in', '#fadeIn', c, { step: 0.05, kf: false })}${num('Fade out', '#fadeOut', c, { step: 0.05, kf: false })}${num('Pan', '#pan', withRoot(c, 'pan', 0), { step: 0.1, kf: false })}${c.type !== 'sfx' ? num('Source start', '#in', c, { step: 0.05, kf: false }) : ''}`;
    if (c.type === 'sfx') h += `${sel('Effect', 'sfx', Object.entries(SFX).map(([k, s]) => [k, s.label]), c.sfx)}<button class="sm" id="sfxPlay">▶ Play effect</button>`;
    if (c.type === 'voice') h += `<h3>Voice</h3><textarea data-path="text" rows="4">${esc(c.text || '')}</textarea>${sel('Voice', 'voice', Object.entries(KOKORO_VOICES), c.voice || channelOf(proj())?.voice || S.settings.voice.kokoroVoice)}${num('Voice speed', '#speed', withRoot(c, 'speed', 1), { step: 0.05, kf: false })}
      <div class="row"><button class="sm pri" id="tts">${c.blobId ? 'Remake voice' : 'Make voice'}</button><button class="sm" id="rec">${isRecording() ? 'Stop recording' : 'Record mine'}</button><button class="sm" id="imp">Import audio</button></div>`;
  }
  if (isVisual(c) && c.type !== 'captions') {
    h += `<h3>Position and motion</h3>${num('X', 'x', c, { digits: 0 })}${num('Y', 'y', c, { digits: 0 })}${num('Scale', 'scale', c, { step: 0.02 })}${num('Rotate°', 'rot', c)}${num('Opacity', 'opacity', c, { step: 0.05, min: 0, max: 1 })}
      <div class="row" style="margin:4px 0 8px"><button class="sm" id="center">Centre</button><button class="sm" id="kfEase">Keyframe ease…</button><button class="sm" id="kfClear">Clear keyframes</button></div>
      <h3>Animate in / out</h3>${sel('In', 'anim.in.type', ANIMS, c.anim.in.type)}${num('In length', '#anim.in.dur', c, { step: 0.05, kf: false })}${sel('In ease', 'anim.in.ease', EASE_NAMES, c.anim.in.ease)}
      ${sel('Out', 'anim.out.type', ANIMS, c.anim.out.type)}${num('Out length', '#anim.out.dur', c, { step: 0.05, kf: false })}${sel('Out ease', 'anim.out.ease', EASE_NAMES, c.anim.out.ease)}`;
  }
  if (isVisual(c) && c.type !== 'captions') {
    const fx = c.fx || {};
    h += `<h3>Effects${c.type === 'adjust' ? ' (applied to every layer below)' : ''}</h3>
      ${num('Brightness', '#fx.bright', withFx(c, 'bright', 1), { step: 0.05, kf: false })}${num('Contrast', '#fx.contrast', withFx(c, 'contrast', 1), { step: 0.05, kf: false })}${num('Saturation', '#fx.sat', withFx(c, 'sat', 1), { step: 0.05, kf: false })}
      ${num('Hue°', '#fx.hue', withFx(c, 'hue', 0), { kf: false })}${num('Blur px', '#fx.blur', withFx(c, 'blur', 0), { step: 0.5, kf: false })}${num('Greyscale', '#fx.gray', withFx(c, 'gray', 0), { step: 0.1, kf: false })}${num('Sepia', '#fx.sepia', withFx(c, 'sepia', 0), { step: 0.1, kf: false })}
      ${num('Vignette', '#fx.vignette', withFx(c, 'vignette', 0), { step: 0.05, kf: false })}${sel('Colour grade', 'fx.grade', Object.keys(GRADES), fx.grade || 'none')}${sel('Blend', 'fx.blend', ['normal', 'multiply', 'screen', 'overlay', 'lighten', 'darken', 'soft-light', 'hard-light', 'difference', 'color-dodge'], fx.blend || 'normal')}
      ${c.type === 'adjust' ? num('Shake', '#fx.shake', withFx(c, 'shake', 0), { step: 0.5, kf: false }) + num('Letterbox', '#fx.letterbox', withFx(c, 'letterbox', 0), { step: 0.05, kf: false }) + num('Film grain', '#fx.grain', withFx(c, 'grain', 0), { step: 0.1, kf: false }) : ''}`;
  }
  box.innerHTML = h; bindInspector(box, c);
}
const withProp = (c, k, d) => { if (c.props[k] == null && !c.kf?.[k]) c.props[k] = d; return c; };
const withRoot = (c, k, d) => { if (c[k] == null) c[k] = d; return c; };
const withFx = (c, k, d) => { c.fx ||= {}; if (c.fx[k] == null) c.fx[k] = d; return c; };
function getPath(o, path) { return path.split('.').reduce((a, k) => a?.[k], o); }
function setPath(o, path, v) { const ks = path.split('.'); const last = ks.pop(); const tgt = ks.reduce((a, k) => (a[k] ||= {}), o); tgt[last] = v; }
function inspectorValues() {
  if (!st) return; const c = selClip(); if (!c) return; const lt = st.t - c.start;
  for (const i of $$('#insp input[data-prop]')) { const k = i.dataset.prop; if (k.startsWith('@') || k.startsWith('#')) continue; const v = propAt(c, k, lt); if (document.activeElement !== i) i.value = v == null ? '' : +(+v).toFixed(2); const b = i.parentElement.querySelector('.kbtn'); if (b) { const has = c.kf?.[k]?.length; b.className = 'kbtn ' + (has && hasKeyAt(c, k, lt) ? 'on' : has ? 'has' : ''); } }
}
function bindInspector(box, c) {
  const p = proj();
  const onEdit = (e) => {
    const el = e.target; if (!el.dataset.path && !el.dataset.prop) return;
    const live = e.type === 'input'; if (live && (el.tagName === 'SELECT' || el.type === 'checkbox')) return;
    const val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value;
    if (el.type === 'number' && val == null) return;
    if (!st.pending) before();
    if (el.dataset.path?.startsWith('p.')) { const k = el.dataset.path.slice(2); p[k] = k === 'fps' ? +val : val; if (!live) { changed(); sizeCanvas(); } draw(); return; }
    if (!c) return;
    const lt = st.t - c.start;
    if (el.dataset.prop) {
      const k = el.dataset.prop;
      if (k === '@start') c.start = Math.max(0, val); else if (k === '@dur') c.dur = Math.max(0.05, val);
      else if (k.startsWith('#')) setPath(c, k.slice(1), val);
      else setVal(c, k, val, lt);
    } else setPath(c, el.dataset.path, el.dataset.path === 'text.weight' ? +val : val);
    if (!live) {
      changed(); drawTL();
      if (['text.preset', 'shape.kind', 'mask', 'sfx'].includes(el.dataset.path)) inspector();
      if (el.dataset.path === 'sfx') { c.name = SFX[c.sfx]?.label || c.name; c.dur = +sfxBuffer(c.sfx).duration.toFixed(2); drawTL(); }
    } else st.ver++;
    draw();
  };
  box.oninput = onEdit; box.onchange = onEdit;
  box.onclick = async (e) => {
    const b = e.target; if (!c) return; const lt = st.t - c.start;
    if (b.dataset.key) { before(); const k = b.dataset.key; if (hasKeyAt(c, k, lt)) removeKey(c, k, lt); else setKey(c, k, lt, propAt(c, k, lt) ?? 0); changed(); inspector(); drawTL(); draw(); }
    if (b.id === 'toStart') seek(c.start);
    if (b.id === 'center') { before(); setVal(c, 'x', p.w / 2, lt); setVal(c, 'y', p.h / 2, lt); changed(); inspector(); draw(); }
    if (b.id === 'kfClear') { before(); for (const k in c.kf || {}) { c.props[k] = propAt(c, k, lt); } c.kf = {}; changed(); inspector(); drawTL(); draw(); }
    if (b.id === 'kfEase') { const e2 = await modal({ title: 'Ease for every keyframe of this clip', body: `<select id="ez">${EASE_NAMES.map((n) => `<option>${n}</option>`).join('')}</select>`, actions: [{ label: 'Cancel', value: null }, { label: 'Apply', primary: true, value: (w) => $('#ez', w).value }] }); if (e2) { before(); for (const k in c.kf || {}) c.kf[k].forEach((x) => (x.e = e2)); changed(); draw(); } }
    if (b.id === 'sfxPlay') previewSfx(c.sfx);
    if (b.id === 'tts') ttsInto(c, c.voice);
    if (b.id === 'rec') { if (isRecording()) { const bl = await stopRecording(); const id = uid('a_'); await blobSet(id, bl); before(); c.blobId = id; c.dur = +(await durationOf(bl)).toFixed(2); c.in = 0; changed(); inspector(); drawTL(); } else { try { await startRecording(); b.textContent = 'Stop recording'; } catch (er) { toast('Microphone not available: ' + er.message); } } }
    if (b.id === 'imp') { const f = await pickFile('audio/*'); if (!f) return; const id = uid('a_'); await blobSet(id, f); before(); c.blobId = id; c.dur = +(await durationOf(f)).toFixed(2); c.in = 0; changed(); inspector(); drawTL(); }
    if (b.id === 'capRebuild') { before(); c.cap.items = captionsFromVoice(); c.dur = Math.max(c.dur, ...c.cap.items.map((i) => i.t1 - c.start)); changed(); inspector(); draw(); }
    if (b.id === 'capSave') { before(); c.cap.items = $('#capText').value.split('\n').map((l) => l.match(/^\s*([\d.]+)\s+([\d.]+)\s+(.*)$/)).filter(Boolean).map((m) => ({ t0: +m[1], t1: +m[2], text: m[3] })); changed(); toast('Caption lines saved'); draw(); }
    if (b.dataset.fly) { await loadMap(); const name = $('#flyName').value; const cam = fitCamera(name, p.w, p.h, 0.16); if (!cam) return toast('Country not found'); before(); for (const k of ['lon', 'lat', 'zoom']) setKey(c, k, lt, cam[k], 'inOut'); changed(); inspector(); drawTL(); draw(); }
    if (b.dataset.addhl) { const name = findCountry($('#hlName').value)?.name; if (!name) return toast('Country not found'); before(); c.map.hl.push({ name, fill: $('#hlFill').value, at: +lt.toFixed(2), raise: $('#hlRaise').checked, pulse: $('#hlPulse').checked, label: $('#hlLabel').checked }); c.map.hl.sort((a, b2) => a.at - b2.at); changed(); inspector(); draw(); T2sfx(c.start + lt, 'pop'); }
    if (b.dataset.delhl != null) { before(); c.map.hl.splice(+b.dataset.delhl, 1); changed(); inspector(); draw(); }
    if (b.dataset.addroute) { const a = findCountry($('#rtFrom').value)?.name, z = findCountry($('#rtTo').value)?.name; if (!a || !z) return toast('Pick two countries'); before(); c.map.routes.push({ from: a, to: z, at: +lt.toFixed(2), dur: 1.5, dashed: $('#rtDash').checked }); changed(); inspector(); draw(); T2sfx(c.start + lt, 'riser'); }
    if (b.dataset.delroute != null) { before(); c.map.routes.splice(+b.dataset.delroute, 1); changed(); inspector(); draw(); }
    if (b.dataset.addpin) { const lon = +$('#pinLon').value, lat = +$('#pinLat').value; if (Number.isNaN(lon) || Number.isNaN(lat)) return; before(); c.map.pins.push({ lon, lat, label: $('#pinLabel').value, at: +lt.toFixed(2) }); changed(); inspector(); draw(); T2sfx(c.start + lt, 'ping'); }
    if (b.dataset.delpin != null) { before(); c.map.pins.splice(+b.dataset.delpin, 1); changed(); inspector(); draw(); }
  };
}
function T2sfx(t, name) { if (!$('#autoSfx')?.checked) return; const p = proj(); const tr = trackFor('sfx'); tr.clips.push(newClip('sfx', p, { start: t, dur: +sfxBuffer(name).duration.toFixed(2), sfx: name, name: SFX[name].label, gain: -8 })); tr.clips.sort((a, b) => a.start - b.start); drawTL(); }
function mapPanel(c, lt) {
  const m = c.map; const names = countryNames();
  const dl = `<datalist id="cn">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  return `<h3>Map camera</h3>${sel('Style', 'map.style', Object.keys(MAP_STYLES), m.style)}${num('Longitude', 'lon', c, { step: 0.5 })}${num('Latitude', 'lat', c, { step: 0.5 })}${num('Zoom', 'zoom', c, { step: 0.1 })}${num('Tilt°', '#map.tilt', c, { kf: false })}${chk('Dim others', 'map.dim', m.dim)}
    <p class="dim" style="font-size:12px">Drag the map in the picture to pan; mouse wheel zooms. Fly to a country to set a camera keyframe here.</p>${dl}
    <div class="row"><input id="flyName" list="cn" placeholder="Country" style="flex:1"><button class="sm pri" data-fly="1">Fly here</button></div>
    <label class="row dim" style="font-size:13px;margin-top:6px"><input type="checkbox" id="autoSfx" checked> Add matching sound effects</label>
    <h3>Highlights (start at the playhead)</h3>
    <div class="row"><input id="hlName" list="cn" placeholder="Country" style="flex:1"><select id="hlFill" style="width:110px"><option value="flag">Flag</option><option value="#ffcc00">Yellow</option><option value="#ff5a36">Orange</option><option value="#e8251a">Red</option><option value="#30d158">Green</option><option value="#3ea6ff">Blue</option><option value="#ffffff">White</option></select></div>
    <div class="row dim" style="font-size:13px;margin:4px 0"><label><input type="checkbox" id="hlRaise" checked> Raise</label><label><input type="checkbox" id="hlPulse"> Pulse</label><label><input type="checkbox" id="hlLabel" checked> Label</label><button class="sm" data-addhl="1">Add</button></div>
    ${m.hl.map((x, i) => `<div class="row" style="font-size:13px"><span class="dot" style="background:${x.fill === 'flag' ? '#fff' : esc(x.fill)}"></span>${esc(x.name)} <span class="dim">at ${(+x.at).toFixed(1)}s</span><span class="sp"></span><button class="sm ghost" data-delhl="${i}">×</button></div>`).join('')}
    <h3>Routes</h3><div class="row"><input id="rtFrom" list="cn" placeholder="From" style="flex:1"><input id="rtTo" list="cn" placeholder="To" style="flex:1"></div><div class="row dim" style="font-size:13px;margin:4px 0"><label><input type="checkbox" id="rtDash"> Dashed</label><button class="sm" data-addroute="1">Add route</button></div>
    ${m.routes.map((r, i) => `<div class="row" style="font-size:13px">${esc(r.from)} → ${esc(r.to)} <span class="dim">at ${(+r.at).toFixed(1)}s</span><span class="sp"></span><button class="sm ghost" data-delroute="${i}">×</button></div>`).join('')}
    <h3>Pins</h3><div class="g3"><input id="pinLon" placeholder="Lon"><input id="pinLat" placeholder="Lat"><input id="pinLabel" placeholder="Label"></div><button class="sm" data-addpin="1" style="margin-top:4px">Add pin</button>
    ${m.pins.map((r, i) => `<div class="row" style="font-size:13px">${esc(r.label || 'Pin')} <span class="dim">${r.lon}, ${r.lat} at ${(+r.at).toFixed(1)}s</span><span class="sp"></span><button class="sm ghost" data-delpin="${i}">×</button></div>`).join('')}`;
}

// ---------- export ----------
async function exportDialog() {
  stop();
  const p = proj(); const dur = projectDuration(p);
  const missing = allClips().filter((c) => c.type === 'voice' && !c.blobId).length;
  const opt = await modal({ title: 'Export video', body: `
    <p>${p.w}×${p.h}, ${p.fps} fps, ${fmtTime(dur)}. Rendered on this device with its own video encoder; nothing is uploaded.</p>
    ${missing ? `<p style="color:var(--warn)">${missing} voice clip${missing > 1 ? 's have' : ' has'} no audio yet. Make or record the voice first, or export without it.</p>` : ''}
    <label class="fld">Size<select id="xs"><option value="1">Full (${p.w}×${p.h})</option><option value="0.6667">Smaller (${Math.round(p.w * 2 / 3)}×${Math.round(p.h * 2 / 3)})</option><option value="0.5">Preview (${p.w / 2}×${p.h / 2})</option></select></label>
    <label class="fld">Part<select id="xr"><option value="all">Whole video</option><option value="20">First 20 seconds (quick check)</option></select></label>`,
    actions: [{ label: 'Cancel', value: null }, { label: 'Export', primary: true, value: (w) => ({ scale: +$('#xs', w).value, part: $('#xr', w).value }) }] });
  if (!opt) return;
  const bar = progressBox('Exporting');
  try {
    const res = await exportVideo(p, { scale: opt.scale, to: opt.part === 'all' ? null : Math.min(20, dur), signal: bar.signal, onProgress: (e) => bar.set(e.p, `${e.stage}${e.frames ? ` · frame ${e.frame} of ${e.frames}` : ''}${e.eta ? ` · about ${Math.ceil(e.eta)} s left` : ''}`) });
    bar.close();
    const id = uid('x_'); await blobSet(id, res.blob);
    const video = p.videoId && byId('videos', p.videoId);
    const teaserOf = p.cutOf && byId('videos', p.cutOf);
    if (teaserOf && opt.part === 'all') { teaserOf.teaserBlobId = id; teaserOf.teaserMeta = { size: res.blob.size, ext: res.ext, container: res.container, vcodec: res.vcodec, acodec: res.acodec, w: res.w, h: res.h, dur: res.dur, at: Date.now() }; await save('videos', teaserOf); }
    if (video && opt.part === 'all') { video.exportBlobId = id; video.exportMeta = { size: res.blob.size, ext: res.ext, container: res.container, vcodec: res.vcodec, acodec: res.acodec, w: res.w, h: res.h, dur: res.dur, at: Date.now() }; if (['idea', 'script', 'voice', 'edit'].includes(video.stage)) video.stage = 'thumbnail'; await save('videos', video);  import('../integrations.js').then((m) => m.emit('video.exported', { video: m.videoInfo(video) })).catch(() => {}); }
    const url = URL.createObjectURL(res.blob);
    await modal({ title: 'Video ready', wide: true, body: `<video src="${url}" controls style="width:100%;max-height:60vh;background:#000;border-radius:8px"></video><p class="dim">${res.w}×${res.h} · ${res.container.toUpperCase()} (${res.vcodec} + ${res.acodec}) · ${fmtBytes(res.blob.size)}${video ? ' · saved to the video in your Queue' : teaserOf ? ' · saved as the teaser of ' + esc(teaserOf.title) : ''}</p>`,
      actions: [{ label: 'Close', value: null }, { label: 'Save file', primary: true, value: () => download(res.blob, slug(p.name) + res.ext) }] });
  } catch (e) { bar.close(); if (e.message !== 'Export stopped') toast('Export failed: ' + e.message, 7000); console.error(e); }
}
async function saveThumb() {
  const p = proj(); const b = await exportStill(p, Math.min(st.t, projectDuration(p) - 0.01), { maxBytes: 2 * 1024 * 1024 });
  const id = uid('th_'); await blobSet(id, b); p.thumbBlobId = id; await save('projects', p);
  const v = p.videoId && byId('videos', p.videoId); if (v) { v.thumbBlobId = id; if (v.stage === 'thumbnail') v.stage = 'ready'; await save('videos', v); }
  download(b, slug(p.name) + '-thumbnail.jpg'); toast(`Thumbnail saved (${fmtBytes(b.size)})${v ? ' and attached to the video' : ''}`);
}
export { importFile };

// 16:9 -> 9:16 cut of a time range, re-laid for the tall frame.
export async function verticalCut(src, from, to, video) {
  const p = newProject({ format: 'short', name: (src.name || 'Video') + ' (vertical teaser)', channelId: src.channelId });
  p.cutOf = video?.id || src.videoId || null; p.cutKind = 'teaser'; p.fps = src.fps;
  const kx = p.w / src.w, ky = p.h / src.h;
  p.tracks = src.tracks.map((tr) => ({ ...structuredClone(tr), id: uid('t_'), clips: tr.clips.filter((c) => c.start < to && c.start + c.dur > from).map((c0) => {
    const c = structuredClone(c0); c.id = uid('c_');
    const cut = Math.max(0, from - c.start);
    if (cut) { c.in = (c.in || 0) + cut * (c.rate || 1); for (const k in c.kf || {}) { const v = propAt(c0, k, cut); c.kf[k] = c.kf[k].map((x) => ({ ...x, t: x.t - cut })).filter((x) => x.t > 0); c.kf[k].unshift({ t: 0, v }); } if (c.map) { c.map.hl = c.map.hl.map((h) => ({ ...h, at: (h.at ?? 0) - cut })); c.map.routes = (c.map.routes || []).map((r) => ({ ...r, at: (r.at ?? 0) - cut })); c.map.pins = (c.map.pins || []).map((r) => ({ ...r, at: (r.at ?? 0) - cut })); } }
    c.start = Math.max(0, c.start - from); c.dur = Math.min(c0.start + c0.dur, to) - Math.max(c0.start, from);
    const relay = (k, f) => { if (c.props?.[k] != null) c.props[k] = f(c.props[k]); for (const x of c.kf?.[k] || []) x.v = f(x.v); };
    if (isVisual(c) && !['solid', 'map', 'captions', 'adjust'].includes(c.type)) { relay('x', (x) => p.w / 2 + (x - src.w / 2) * kx); relay('y', (y) => p.h / 2 + (y - src.h / 2) * Math.min(ky, 1.25)); }
    if (['solid', 'map', 'captions', 'adjust'].includes(c.type)) { relay('x', () => p.w / 2); relay('y', () => p.h / 2); }
    if (c.type === 'shape') { relay('w', (w) => w * Math.max(kx, 0.75)); relay('h', (h) => h * Math.max(kx, 0.75)); }
    if (c.type === 'text') { c.text.maxW = Math.min(0.9, (c.text.maxW || 0.86) + 0.04); }
    if (c.type === 'captions') { c.cap.items = c.cap.items.filter((i) => i.t1 > from && i.t0 < to).map((i) => ({ ...i, t0: Math.max(0, i.t0 - from), t1: i.t1 - from })); c.cap.y = 0.7; c.cap.size = Math.round(Math.min(p.w, p.h) * 0.07); }
    return c;
  }) }));
  await save('projects', p); if (video) { video.teaserProjectId = p.id; await save('videos', video); }
  return p;
}
