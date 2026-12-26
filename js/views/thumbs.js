// Thumbnails: 1280x720 designs made in the Studio's layer editor, templates, and a phone-size
// check that puts yours beside each other the way they look in a feed.
import { $, esc, uid } from '../util.js';
import { S, save, byId, remove } from '../store.js';
import { blobGet } from '../db.js';
import { newProject, newClip } from '../engine.js';
import { thumbProject } from './writer.js';
import { loadMap, fitCamera } from '../map.js';
import { go } from '../app.js';

const TEMPLATES = {
  map: 'Map with one country lit up and 1-3 words',
  number: 'One huge number and a short label',
  versus: 'Two sides with a VS badge',
  photo: 'Your picture, a circle highlight and an arrow',
  money: 'Business story: a big dollar figure, a rising arrow and 3 words',
};
export async function render(main) {
  if (S.projects.some((p) => p.kind === 'thumb' && p.tracks?.some((t) => t.clips.some((c) => c.type === 'map')))) await loadMap().catch(() => {});
  const list = S.projects.filter((p) => p.kind === 'thumb').sort((a, b) => (b.updated || 0) - (a.updated || 0));
  main.innerHTML = `<div class="view-head"><div><h1>Thumbnails</h1><p class="dim">One subject, 1 to 3 words, high contrast, readable on a phone. Title and thumbnail tell one story without repeating each other.</p></div><span class="sp"></span>
    <select id="tpl" style="width:auto">${Object.entries(TEMPLATES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="pri" id="new">New thumbnail</button></div>
  ${list.length ? `<h2>Phone check</h2><div class="thumbgrid" id="phone" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))"></div><h2>All thumbnails</h2><div class="grid">${list.map((p) => `<div class="card"><div id="im-${p.id}" style="aspect-ratio:16/9;background:#000;border-radius:8px;margin-bottom:8px"></div><b>${esc(p.name)}</b><div class="row" style="margin-top:6px"><button class="sm pri" data-open="${p.id}">Edit</button><button class="sm" data-copy="${p.id}">Make a variant</button><button class="sm ghost" data-del="${p.id}">×</button></div></div>`).join('')}</div>` : '<div class="empty">No thumbnails yet. Make one from a video in the Writer (Titles tab), or start from a template here.</div>'}`;
  for (const p of list) if (p.thumbBlobId) { const b = await blobGet(p.thumbBlobId); if (b) { const u = URL.createObjectURL(b); $('#im-' + p.id).innerHTML = `<img src="${u}" alt="" style="width:100%;border-radius:8px">`; $('#phone')?.insertAdjacentHTML('beforeend', `<div><img src="${u}" alt=""><div style="font-size:12px;margin-top:4px">${esc((byId('videos', p.videoId)?.title || p.name).slice(0, 60))}</div></div>`); } }
  $('#new').onclick = async () => { const p = await fromTemplate($('#tpl').value); go('studio', p.id); };
  main.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.open) go('studio', d.open);
    if (d.del) { await remove('projects', d.del); render(main); }
    if (d.copy) { const p = structuredClone(byId('projects', d.copy)); p.id = uid('p_'); p.name += ' B'; p.thumbBlobId = null; await save('projects', p); go('studio', p.id); }
  };
}
async function fromTemplate(k) {
  const p = newProject({ format: 'thumb', kind: 'thumb', name: TEMPLATES[k] }); const W = p.w, H = p.h; const T = (n) => p.tracks.find((t) => t.name === n);
  const still = { anim: { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } }, start: 0, dur: 1 };
  T('Background').clips.push(newClip('solid', p, { ...still, fill: { a: '#1c2430', b: '#05070a', grad: 'radial' } }));
  if (k === 'map') { await loadMap(); const m = newClip('map', p, { ...still, map: { style: 'satellite dark', hl: [{ name: 'Pakistan', fill: 'flag', at: -1, raise: true }], dim: true } }); const cam = fitCamera('Pakistan', W, H, 0.08); cam.zoom += Math.log2(0.6); Object.assign(m.props, cam, { x: W * 0.68 }); T('Media').clips.push(m); T('Text').clips.push(newClip('text', p, { ...still, text: { value: '*WHY* THIS SHAPE?', font: 'Anton', size: 140, strokeW: 14, align: 'left', maxW: 0.45, lineH: 1, shadow: 1 }, props: { x: W * 0.05, y: H / 2 } })); }
  if (k === 'number') { T('Text').clips.push(newClip('text', p, { ...still, text: { value: '*15*', font: 'Anton', size: 420, strokeW: 0, shadow: 1, accent: '#ffcc00' }, props: { y: H * 0.45 } }), newClip('text', p, { ...still, text: { value: 'COUNTRIES IN 1 NIGHT', font: 'Oswald', size: 80, bg: '#e8251a' }, props: { y: H * 0.82 } })); }
  if (k === 'versus') { T('Media').clips.push(newClip('shape', p, { ...still, shape: { kind: 'rect', fill: '#2563c9' }, props: { x: W * 0.25, y: H / 2, w: W / 2, h: H } }), newClip('shape', p, { ...still, shape: { kind: 'rect', fill: '#c62828' }, props: { x: W * 0.75, y: H / 2, w: W / 2, h: H } })); T('Graphics').clips.push(newClip('shape', p, { ...still, shape: { kind: 'circle', fill: '#111', stroke: '#fff', strokeW: 10 }, props: { w: 230, h: 230 } })); T('Text').clips.push(newClip('text', p, { ...still, text: { value: 'VS', font: 'Anton', size: 130 } }), newClip('text', p, { ...still, text: { value: 'LEFT', font: 'Anton', size: 120, strokeW: 10 }, props: { x: W * 0.22, y: H * 0.8 } }), newClip('text', p, { ...still, text: { value: 'RIGHT', font: 'Anton', size: 120, strokeW: 10 }, props: { x: W * 0.78, y: H * 0.8 } })); }
  if (k === 'photo') { T('Graphics').clips.push(newClip('shape', p, { ...still, shape: { kind: 'ring', fill: '', stroke: '#ff3b30', strokeW: 16 }, props: { x: W * 0.62, y: H * 0.48, w: 320, h: 320 } }), newClip('shape', p, { ...still, shape: { kind: 'arrow', fill: '#ff3b30', stroke: '#ff3b30', strokeW: 26 }, props: { x: W * 0.36, y: H * 0.62, w: 300, h: 80, rot: -20 } })); T('Text').clips.push(newClip('text', p, { ...still, text: { value: 'ADD YOUR PHOTO', font: 'Anton', size: 90, strokeW: 10, align: 'left', maxW: 0.4 }, props: { x: W * 0.05, y: H * 0.2 } })); }
  if (k === 'money') { T('Background').clips[0].fill = { a: '#12301f', b: '#040a06', grad: 'radial' };
    T('Graphics').clips.push(newClip('shape', p, { ...still, shape: { kind: 'arrow', fill: '#2ecc71', stroke: '#2ecc71', strokeW: 30 }, props: { x: W * 0.74, y: H * 0.42, w: 420, h: 110, rot: -35 } }));
    T('Text').clips.push(newClip('text', p, { ...still, text: { value: '*$1B*', font: 'Anton', size: 380, strokeW: 0, shadow: 1, accent: '#2ecc71', align: 'left' }, props: { x: W * 0.06, y: H * 0.42 } }), newClip('text', p, { ...still, text: { value: 'FROM ONE KITCHEN', font: 'Oswald', size: 84, bg: '#111', align: 'left' }, props: { x: W * 0.06, y: H * 0.8 } })); }
  if (k === 'money') { // a brand's friend picture, when one exists, makes the thumbnail feel like the channel
    const br = S.channels.find((c) => c.brand?.charA && /business|compan|dollar|startup|founder/i.test(`${c.niche} ${c.name}`)) || S.channels.find((c) => c.brand?.charA);
    if (br?.brand.charDrawn) await (await import('../friends.js')).ensureDrawnFriends(br.brand, br.color);
    if (br && await blobGet(br.brand.charA)) { p.channelId = br.id; T('Media').clips.push(newClip('image', p, { ...still, name: 'Friend A', blobId: br.brand.charA, fit: 'contain', props: { x: W * 0.84, y: H * 0.7, scale: 0.85 } }));
      const ar = T('Graphics').clips.find((c) => c.shape?.kind === 'arrow'); if (ar) Object.assign(ar.props, { x: W * 0.6, y: H * 0.34 }); }
  }
  T('Graphics').clips.push(newClip('adjust', p, { ...still, fx: { vignette: 0.45, sat: 1.15, contrast: 1.08 } }));
  await save('projects', p); return p;
}
export { thumbProject };
