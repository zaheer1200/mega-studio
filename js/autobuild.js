// Script to video: turns a video's scenes into a finished, editable Studio project.
// Map scenes fly the camera from country to country with reveals; on-screen words animate in;
// chapter cards, counters, captions, a 60-second timer for daily recaps, and sound effects
// placed by the house rules (whoosh on moves, pop on reveals, impact on chapter cards).
import { newProject, newClip, makeCaptionItems } from './engine.js';
import { fitCamera, findCountry, loadMap } from './map.js';
import { S } from './store.js';
import { words, spokenText, uid } from './util.js';

export function sceneSeconds(sc, format) {
  if (sc.voiceDur) return sc.voiceDur + 0.15;
  const wpm = format === 'long' ? S.settings.wpm : S.settings.shortWpm;
  return Math.max(1.6, words(spokenText(sc.vo)) / wpm * 60 + 0.3);
}

export async function buildProject(video, channel, { captions = video.format !== 'long' || /^\s*[AB]\s*:/im.test(video.scenes.map((x) => x.vo).join('\n')), timer = /dawn/i.test(channel?.name || '') } = {}) {
  await loadMap().catch(() => {});
  const fmt = video.format === 'long' ? 'long' : 'short';
  const p = newProject({ format: fmt, name: video.title || 'Video', channelId: video.channelId, videoId: video.id });
  const W = p.w, H = p.h, m = Math.min(W, H); const br = channel?.brand || {};
  const T = (n) => p.tracks.find((t) => t.name === n);
  const paper = br.bg && parseInt(br.bg.slice(1, 3), 16) > 180; // light brand (like the Dawn page)
  let t = 0; const times = video.scenes.map((sc) => { const s = { t0: t, dur: sceneSeconds(sc, video.format) }; t += s.dur; return s; });
  const total = Math.max(1, t);
  T('Background').clips.push(newClip('solid', p, { start: 0, dur: total, fill: { a: br.bg2 || '#1c2430', b: br.bg || '#0e1116', grad: 'radial' } }));

  // one continuous map clip, the camera flying between the scenes' countries
  const mapScenes = video.scenes.map((sc, i) => ({ sc, i })).filter(({ sc }) => sc.country && findCountry(sc.country));
  if (mapScenes.length) {
    const first = mapScenes[0].i; const start = times[first].t0;
    const mapClip = newClip('map', p, { start, dur: total - start, name: 'Map', map: { style: paper ? 'paper' : 'satellite', hl: [], routes: [], pins: [], labels: [], dim: false } });
    const kf = { lon: [], lat: [], zoom: [] }; let prev = null;
    for (const { sc, i } of mapScenes) {
      const lt = times[i].t0 - start; const list = [sc.country, sc.country2].filter(Boolean);
      const cam = fitCamera(list, W, H, fmt === 'short' ? 0.12 : 0.2) || { lon: 0, lat: 20, zoom: 1 };
      const at = lt + Math.min(0.9, times[i].dur * 0.35);
      if (prev) { kf.lon.push({ t: Math.max(prev.t + 0.01, lt - 0.05), v: prev.cam.lon, e: 'inOut' }); kf.lat.push({ t: Math.max(prev.t + 0.01, lt - 0.05), v: prev.cam.lat, e: 'inOut' }); kf.zoom.push({ t: Math.max(prev.t + 0.01, lt - 0.05), v: prev.cam.zoom, e: 'inOut' }); }
      const arrive = lt + Math.min(1.1, times[i].dur * 0.45);
      kf.lon.push({ t: arrive, v: cam.lon, e: 'inOut' }); kf.lat.push({ t: arrive, v: cam.lat, e: 'inOut' }); kf.zoom.push({ t: arrive, v: cam.zoom, e: 'inOut' });
      // slow push-in while the narrator talks
      const hold = lt + times[i].dur - 0.1; if (hold > arrive + 0.5) { kf.lon.push({ t: hold, v: cam.lon, e: 'linear' }); kf.lat.push({ t: hold, v: cam.lat, e: 'linear' }); kf.zoom.push({ t: hold, v: cam.zoom + 0.12, e: 'linear' }); }
      prev = { t: hold > arrive ? hold : arrive, cam: { ...cam, zoom: hold > arrive + 0.5 ? cam.zoom + 0.12 : cam.zoom } };
      if (!mapClip.map.hl.some((h) => h.name === findCountry(sc.country).name)) mapClip.map.hl.push({ name: findCountry(sc.country).name, fill: sc.flag === false ? '' : 'flag', at: arrive - 0.1, label: true, raise: true });
      if (sc.country2 && findCountry(sc.country2)) {
        if (!mapClip.map.hl.some((h) => h.name === findCountry(sc.country2).name)) mapClip.map.hl.push({ name: findCountry(sc.country2).name, fill: '#ff5a36', at: arrive + 0.5, label: true });
        mapClip.map.routes.push({ from: findCountry(sc.country).name, to: findCountry(sc.country2).name, at: arrive + 0.3, dur: 1.4 });
        T('Sound effects').clips.push(newClip('sfx', p, { start: start + arrive + 0.3, dur: 1.5, sfx: 'riser', name: 'Riser', gain: -9 }));
      }
      T('Sound effects').clips.push(newClip('sfx', p, { start: start + Math.max(0, lt - 0.05), dur: 0.9, sfx: 'whoosh', name: 'Whoosh', gain: -8 }));
      T('Sound effects').clips.push(newClip('sfx', p, { start: start + arrive - 0.1, dur: 0.5, sfx: 'pop', name: 'Pop', gain: -7 }));
      T('Sound effects').clips.push(newClip('sfx', p, { start: start + arrive - 0.05, dur: 0.6, sfx: 'thud', name: 'Thud', gain: -9 }));
    }
    mapClip.kf = kf; T('Media').clips.push(mapClip);
    if (first > 0) T('Media').clips.push(newClip('solid', p, { start: 0, dur: start, fill: { a: br.bg2 || '#1c2430', b: br.bg || '#0e1116', grad: 'radial' } }));
  }

  let textY = fmt === 'short' ? H * 0.2 : H * 0.8;
  // Two-friends pictures: the brand's picture of friend A or B appears while a scene that starts with A: or B: plays.
  // Drawn friends are made in the app, so a synced device that lacks the pictures simply draws them again.
  if (br.charDrawn) await (await import('./friends.js')).ensureDrawnFriends(br, channel?.color);
  const named = {};
  const pics = {}; for (const k of ['A', 'B', 'Ao', 'Bo']) { const id = br['char' + k]; if (id) { const { blobGet } = await import('./db.js'); if (await blobGet(id).catch(() => null)) pics[k] = id; } }
  // Long two-friends videos: the friends stand larger at the sides and the on-screen words sit big in the middle.
  const friendsLong = fmt === 'long' && !!(pics.A || pics.B); if (friendsLong) textY = H * 0.4;
  else if (fmt === 'long' && captions) textY = H * 0.2; // captions sit at the bottom, so on-screen words go near the top
  // With friends on screen, a low desk across the bottom makes it feel like a show set.
  if (pics.A || pics.B) T('Background').clips.push(newClip('shape', p, { start: 0, dur: total, name: 'Desk', shape: { kind: 'roundrect', fill: '#ffffff12', stroke: '', strokeW: 0 }, props: { x: W / 2, y: H * (fmt === 'short' ? 0.66 : 0.97), w: W * 1.1, h: H * (fmt === 'short' ? 0.07 : 0.14), rot: 0 }, anim: { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } } }));
  let chapter = 0;
  video.scenes.forEach((sc, i) => {
    const { t0, dur } = times[i]; const vis = sc.visual || 'text';
    if (vis === 'chapter') {
      chapter++;
      T('Graphics').clips.push(newClip('shape', p, { start: t0, dur: Math.min(2.4, dur), name: 'Chapter band', shape: { kind: 'rect', fill: 'rgba(0,0,0,0.72)' }, props: { w: W, h: m * 0.34, y: H / 2 }, anim: { in: { type: 'wipeL', dur: 0.35 }, out: { type: 'fade', dur: 0.3 } } }));
      T('Text').clips.push(newClip('text', p, { start: t0 + 0.1, dur: Math.min(2.3, dur), name: 'Chapter', text: { value: `CHAPTER ${chapter}\n*${(sc.screen || sc.title || '').toUpperCase()}*`, font: br.font || 'Oswald', size: Math.round(m * 0.085), color: br.ink || '#fff', accent: br.accent || '#ffcc00', lineH: 1.05 }, props: { y: H / 2 }, anim: { in: { type: 'slideU', dur: 0.4, ease: 'out' }, out: { type: 'fade', dur: 0.25 } } }));
      T('Sound effects').clips.push(newClip('sfx', p, { start: t0, dur: 0.9, sfx: 'whoosh', gain: -7 }), newClip('sfx', p, { start: t0 + 0.15, dur: 1.2, sfx: 'impact', gain: -10 }));
      // After the chapter card, the chapter's name stays small in the top corner so the screen is never empty.
      const ttl = (sc.screen || sc.title || '').toUpperCase(); if (ttl && dur > 3) T('Text').clips.push(newClip('text', p, { start: t0 + 2.4, dur: dur - 2.4, name: 'Chapter tag', text: { value: `${chapter} · ${ttl}`, font: br.font || 'Oswald', size: Math.round(m * (fmt === 'short' ? 0.045 : 0.04)), color: br.ink || '#fff', accent: br.accent || '#ffcc00', strokeW: 0, shadow: 0.6, bg: '#00000088', align: 'left', upper: true }, props: { x: W * 0.05, y: H * (fmt === 'short' ? 0.1 : 0.08) }, anim: { in: { type: 'fade', dur: 0.3 }, out: { type: 'fade', dur: 0.2 } } }));
    } else if (sc.screen) {
      const num = String(sc.screen).match(/^([^\d-]*)(-?[\d,.]+)(.*)$/);
      const counter = vis === 'counter' && num;
      const tc = newClip('text', p, {
        start: t0 + 0.05, dur: Math.max(1, dur - 0.05), name: 'On-screen words',
        text: { value: counter ? `${num[1]}{n}${num[3]}` : sc.screen, font: br.font || 'Oswald', size: Math.round(m * (fmt === 'short' || friendsLong ? 0.1 : 0.075)), color: br.ink || '#fff', accent: br.accent || '#ffcc00', preset: counter ? 'counter' : 'words', from: 0, to: counter ? +num[2].replace(/,/g, '') : 0, dec: counter ? ((num[2].split('.')[1] || '').length) : undefined, strokeW: 0, shadow: 0.8, bg: counter ? (br.accent || '#e8251a') : '' , upper: true },
        props: { y: textY }, anim: { in: { type: counter ? 'pop' : 'none', dur: 0.3, ease: 'back' }, out: { type: 'fade', dur: 0.2 } },
      });
      T('Text').clips.push(tc);
      if (counter) T('Sound effects').clips.push(newClip('sfx', p, { start: t0 + 0.05, dur: 1.2, sfx: 'ticks', gain: -10 }));
      else if (!sc.country) T('Sound effects').clips.push(newClip('sfx', p, { start: t0 + 0.05, dur: 0.3, sfx: i === 0 ? 'impact' : 'pop', gain: -9 }));
    }
    if (sc.sfx && sc.sfx !== 'none' && !['whoosh', 'pop'].includes(sc.sfx)) T('Sound effects').clips.push(newClip('sfx', p, { start: t0, dur: 1, sfx: sc.sfx, gain: -9 }));
    // A scene can hold lines from both friends: each friend shows for their own share of the scene.
    for (const { who, s: segS, d: segD } of speakerSegments(sc.vo, t0, dur, sc.voiceBlobId && !sc.voiceStale ? sc.voiceMarks : null)) { const t0 = segS, dur = segD;
    if (who && pics[who]) { const fc = newClip('image', p, { start: t0, dur, name: `Friend ${who}`, blobId: pics[who], fit: 'contain', props: fmt === 'short' ? { x: W * (who === 'A' ? 0.28 : 0.72), y: H * 0.46, scale: 0.5 } : { x: W * (who === 'A' ? 0.15 : 0.85), y: H * 0.62, scale: 0.8 }, anim: { in: { type: 'pop', dur: 0.25 }, out: { type: 'fade', dur: 0.15 } } });
      // A gentle bob while the friend talks, so the picture feels alive.
      const y0 = fc.props.y, amp = H * 0.006; fc.kf.y = []; for (let t = 0, i = 0; t <= dur + 0.01; t += 0.45, i++) fc.kf.y.push({ t: +t.toFixed(3), v: i % 2 ? y0 - amp : y0, e: 'inOut' });
      T('Media').clips.push(fc);
      // The first time each friend talks, a small name tag shows above them.
      const nm = br['name' + who]; if (nm && !named[who]) { named[who] = true; T('Text').clips.push(newClip('text', p, { start: t0 + 0.2, dur: Math.min(2.2, dur), name: `Name ${who}`, text: { value: nm, font: 'Montserrat', size: Math.round(m * (fmt === 'short' ? 0.06 : 0.045)), color: '#ffffff', accent: br.accent || '#ffcc00', preset: 'none', strokeW: 0, shadow: 0.6, bg: who === 'B' ? '#2563eb' : (br.accent || '#16a34a'), upper: false }, props: { x: fc.props.x, y: fc.props.y - H * (fmt === 'short' ? 0.15 : 0.43) }, anim: { in: { type: 'pop', dur: 0.25, ease: 'back' }, out: { type: 'fade', dur: 0.2 } } })); }
      // Drawn friends also have an open-mouth picture: it flickers on top while they talk.
      if (pics[who + 'o']) { const oc = structuredClone(fc); oc.id = uid('c_'); oc.name = `Friend ${who} talking`; oc.blobId = pics[who + 'o']; oc.kf.opacity = [{ t: 0, v: 0, e: 'hold' }];
        let i = 0; for (let t = 0.25; t < dur - 0.2; t += 0.12 + ((i * 37) % 5) * 0.02, i++) oc.kf.opacity.push({ t: +t.toFixed(3), v: i % 2 ? 0 : 1, e: 'hold' });
        oc.kf.opacity.push({ t: +Math.max(0.3, dur - 0.15).toFixed(3), v: 0, e: 'hold' }); oc.props.opacity = 0; T('Media').clips.push(oc); } } }
    if (sc.voiceBlobId) T('Voice').clips.push(newClip('voice', p, { start: t0, dur: sc.voiceDur, blobId: sc.voiceBlobId, name: `Voice ${i + 1}`, text: spokenText(sc.vo) }));
    else if (sc.vo) T('Voice').clips.push(newClip('voice', p, { start: t0, dur: dur - 0.15, name: `Voice ${i + 1} (needs audio)`, text: spokenText(sc.vo) }));
  });
  if (captions) {
    const items = []; video.scenes.forEach((sc, i) => { if (!sc.vo) return; const segs = speakerSegments(sc.vo, times[i].t0, sc.voiceDur || times[i].dur - 0.15, sc.voiceBlobId && !sc.voiceStale ? sc.voiceMarks : null);
      // In two-friends scripts, friend B's words light up in B's colour so viewers can tell who is talking.
      for (const g of segs.length ? segs : [{ text: sc.vo, s: times[i].t0, d: sc.voiceDur || times[i].dur - 0.15 }]) { const mine = makeCaptionItems(spokenText(g.text), g.s, g.s + g.d, 3); if (g.who === 'B') for (const it of mine) it.hi = '#5ec8ff'; items.push(...mine); } });
    const c = newClip('captions', p, { start: 0, dur: total, name: 'Captions' }); c.cap.items = items; c.cap.font = 'Montserrat'; c.cap.hi = br.accent || '#ffd400'; c.cap.y = fmt === 'short' ? 0.7 : 0.86; c.cap.size = Math.round(m * (fmt === 'short' ? 0.07 : 0.05));
    T('Captions').clips.push(c);
  }
  if (timer) T('Graphics').clips.push(newClip('shape', p, { start: 0, dur: Math.min(60, total), name: '60-second timer', shape: { kind: 'timer', fill: br.accent || '#0a8f5b', stroke: 'rgba(0,0,0,.15)' }, props: { x: W - m * 0.12, y: m * 0.12, w: m * 0.14, h: m * 0.14 } }));
  T('Graphics').clips.push(newClip('adjust', p, { start: 0, dur: total, name: 'Look (vignette)', fx: { vignette: paper ? 0.15 : 0.4, grade: 'none' } }));
  for (const tr of p.tracks) tr.clips.sort((a, b) => a.start - b.start);
  return p;
}

// Splits a scene's lines into runs by speaker (A: or B:), timed by their share of the words.
// A line without a label belongs to the speaker before it.
export function speakerSegments(vo, t0, dur, marks) {
  const lines = []; let cur; let li = -1;
  const all = String(vo || '').replace(/\*/g, '').replace(/\s*\[check\]/gi, '').split('\n').filter((l) => l.trim()); const exact = Array.isArray(marks) && marks.length === all.length;
  for (const l of all) { li++; const m = /^\s*([AB])\s*:/i.exec(l); if (m) cur = m[1].toUpperCase(); const w = Math.max(1, words(spokenText(l))); const last = lines[lines.length - 1];
    if (last && last.who === cur) { last.w += w; last.text += '\n' + l; } else lines.push({ who: cur, w, text: l, at: exact ? marks[li] : null }); }
  if (!lines.some((x) => x.who)) return [];
  const total = lines.reduce((n, x) => n + x.w, 0); let acc = 0;
  // With the voice's own line marks the timing is exact; otherwise each run gets its share of the words.
  if (exact) return lines.map((x, k) => { const s = t0 + x.at, e = k + 1 < lines.length ? t0 + lines[k + 1].at : t0 + dur; return { who: x.who, text: x.text, s: +s.toFixed(3), d: +Math.max(0.2, e - s).toFixed(3) }; });
  return lines.map((x) => { const s = t0 + dur * acc / total; acc += x.w; return { who: x.who, text: x.text, s: +s.toFixed(3), d: +(dur * x.w / total).toFixed(3) }; });
}
