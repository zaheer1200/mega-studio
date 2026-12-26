// Channels: as many as you like, each with its own niche, rules, brand, voice, posting slots,
// daily targets, YouTube sign-in and playlist.
import { $, esc, toast, modal, confirmBox, uid } from '../util.js';
import { S, save, remove, newChannel } from '../store.js';
import { KOKORO_VOICES } from '../audio.js';
import { FONTS } from '../engine.js';
import { signIn, myChannel, myPlaylists, tokenFor, linkSignedIn } from '../youtube.js';

export async function render(main) {
  main.innerHTML = `<div class="view-head"><div><h1>Brands</h1><p class="dim">Each brand keeps its own rules, look, voice and posting times.</p></div><span class="sp"></span><button class="pri" id="add">Add brand</button></div>
  <div class="grid">${S.channels.map((c) => `<div class="card" style="border-top:3px solid ${esc(c.color)}"><div class="row"><h3 style="margin:0">${esc(c.name)}</h3><span class="sp"></span><span class="pill">${c.status === 'paused' ? 'Paused' : 'Active'}</span></div>
    <p class="dim" style="font-size:13px">${esc(c.niche)}<br>${esc(c.lang)} · audience ${esc(c.audience)}<br>Daily: ${c.dailyLong} long, ${c.dailyShort} Shorts · slots ${esc([...(c.slots.long || []), ...(c.slots.short || [])].join(', '))}<br>${c.ytTitle ? 'YouTube: ' + esc(c.ytTitle) : 'YouTube not linked yet'}</p>
    <div class="row"><button class="sm pri" data-edit="${c.id}">Edit</button><button class="sm" data-yt="${c.id}">${tokenFor(c.id) ? 'Signed in' : 'Link YouTube'}</button></div></div>`).join('')}</div>`;
  // Nothing is saved until Save is pressed, so a cancelled add leaves no empty brand behind.
  $('#add').onclick = () => addBrand(main);
  main.onclick = async (e) => {
    const d = e.target.dataset; const c = S.channels.find((x) => x.id === (d.edit || d.yt)); if (!c) return;
    if (d.edit) edit(c, main);
    if (d.yt) { try { const tok = await signIn(c.id); const me = await myChannel(tok); if (me) { const r = await linkSignedIn(c, tok, me); if (r.ok) await save('channels', c); toast(r.msg, r.ok ? 5000 : 12000); render(main); } } catch (er) { toast(er.message, 6000); } }
  };
}
// For brands with a US audience: when the US afternoon falls in this device's time, since posting times are this device's time.
// This device's HH:MM for an hour in New York today.
function nyHour(h, zone = 'America/New_York') { try { for (let k = 0; k < 24; k++) { const d = new Date(); d.setHours(k, 0, 0, 0); if (+d.toLocaleString('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }) === h) return d.toTimeString().slice(0, 5); } } catch { /* no time zone data */ } return ''; }
function usHint(c) {
  if (!/\bUS\b|USA|United States/i.test(c.audience || '')) return '';
  try { const here = (zone, h) => nyHour(h, zone);
    const ny = here('America/New_York', 14), la = here('America/Los_Angeles', 14); if (!ny) return '';
    return `<p class="dim small" style="grid-column:1/-1;margin:-4px 0 6px">Times are this device's time. 2 PM in New York is ${ny} here${la ? `, and 2 PM in Los Angeles is ${la}` : ''}; YouTube posts at the time you set even while you sleep.</p>`; } catch { return ''; }
}
export async function edit(c, main, after) {
  const v = (k) => esc(c[k] ?? ''); const b = c.brand || {};
  const res = await modal({ title: c.isNew ? 'New brand' : 'Brand', wide: true, body: `
    <div class="g2"><label class="fld">Name<input id="name" value="${v('name')}"></label><label class="fld">Handle<input id="handle" value="${v('handle')}" placeholder="@yourhandle"></label>
    <label class="fld">Niche<input id="niche" value="${v('niche')}"></label><label class="fld">Language<input id="lang" value="${v('lang')}"></label>
    <label class="fld">Main audience countries<input id="audience" value="${v('audience')}"></label><label class="fld">Status<select id="status"><option value="active">Active</option><option value="paused" ${c.status === 'paused' ? 'selected' : ''}>Paused</option></select></label>
    <label class="fld">Long videos a day<input id="dailyLong" type="number" min="0" value="${v('dailyLong')}"></label><label class="fld">Shorts a day<input id="dailyShort" type="number" min="0" value="${v('dailyShort')}"></label>
    <label class="fld">Long-video slots (HH:MM, comma separated)<input id="slotsL" value="${esc((c.slots.long || []).join(', '))}"></label><label class="fld">Shorts slots<input id="slotsS" value="${esc((c.slots.short || []).join(', '))}"></label>${usHint(c)}
    <label class="fld">Voice<select id="voice">${Object.entries(KOKORO_VOICES).map(([k, l]) => `<option value="${k}" ${k === c.voice ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="fld">Playlist for uploads<select id="playlist"><option value="">None</option>${c.playlistId ? `<option value="${v('playlistId')}" selected>${v('playlistTitle') || v('playlistId')}</option>` : ''}</select></label>
    <label class="fld">YouTube<select id="ytk"><option value="1">This brand has a YouTube channel</option><option value="0" ${c.yt === false ? 'selected' : ''}>No YouTube channel (other apps only)</option></select></label><label class="fld">Business contact line (for the description)<input id="contact" value="${v('contact')}"></label><label class="fld">Label colour<input id="color" type="color" value="${v('color')}"></label></div>
    <label class="fld">Brand instructions (the app follows these when it writes and builds)<textarea id="instructions" rows="4">${v('instructions')}</textarea></label>
    <h3>Look</h3><div class="g3"><label class="fld">Background<input type="color" id="bg" value="${esc(b.bg)}"></label><label class="fld">Background 2<input type="color" id="bg2" value="${esc(b.bg2)}"></label><label class="fld">Text<input type="color" id="ink" value="${esc(b.ink)}"></label><label class="fld">Accent<input type="color" id="accent" value="${esc(b.accent)}"></label><label class="fld">Font<select id="font">${FONTS.map((f) => `<option ${f === b.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div>
    <details class="more"><summary><b>Two friends: names and pictures</b> <span class="dim small">(optional, for scripts with A: and B: lines)</span></summary><p class="dim small">Add a picture of each friend (PNG with a clear background works best). When a scene starts with A: or B:, that friend appears in the video while they talk.</p><div class="g2"><label class="fld">Friend A's name<input id="nameA" value="${esc(b.nameA || '')}" placeholder="e.g. Sam"></label><label class="fld">Friend B's name<input id="nameB" value="${esc(b.nameB || '')}" placeholder="e.g. Mia"></label></div><div class="g2"><label class="fld">Friend A${b.charA ? ' (added)' : ''}<input type="file" id="charA" accept="image/png,image/webp,image/jpeg"></label><label class="fld">Friend B${b.charB ? ' (added)' : ''}<input type="file" id="charB" accept="image/png,image/webp,image/jpeg"></label></div>${b.charA || b.charB ? '<label class="row"><input type="checkbox" id="charX"> Remove both pictures</label>' : ''}<label class="row"><input type="checkbox" id="charD"> ${b.charA || b.charB ? 'Replace them with' : 'No pictures yet? Use'} two simple drawn friends (made in the app, free to use)</label></details>
    <h3>Progress numbers (from YouTube Studio, or pulled in Analytics)</h3><div class="g3"><label class="fld">Subscribers<input id="subs" type="number" value="${c.stats?.subs || 0}"></label><label class="fld">Watch hours (12 months)<input id="hours" type="number" value="${c.stats?.hours || 0}"></label><label class="fld">Shorts views (90 days)<input id="shorts" type="number" value="${c.stats?.shortsViews || 0}"></label></div>`,
    actions: [{ label: 'Delete', danger: true, value: 'del' }, { label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => w }],
    onOpen: async (w) => { const tok = tokenFor(c.id); if (tok) { try { const pls = await myPlaylists(tok); w.querySelector('#playlist').innerHTML = '<option value="">None</option>' + pls.map((p) => `<option value="${esc(p.id)}" ${p.id === c.playlistId ? 'selected' : ''}>${esc(p.title)}</option>`).join(''); } catch { /* offline */ } } },
  });
  if (res === 'del') { if (c.isNew) return; if (await confirmBox('Delete brand?', `"${esc(c.name)}" is removed from this app. Its videos stay.`, 'Delete', true)) { await remove('channels', c.id); (after || render)(main); } return; }
  if (!res) return;
  const g = (id) => res.querySelector('#' + id).value; const slots = (s) => s.split(',').map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0'));
  Object.assign(c, { yt: g('ytk') === '1', name: g('name'), handle: g('handle'), niche: g('niche'), lang: g('lang'), audience: g('audience'), status: g('status'), dailyLong: +g('dailyLong'), dailyShort: +g('dailyShort'), voice: g('voice'), contact: g('contact'), color: g('color'), instructions: g('instructions'), playlistId: g('playlist'), playlistTitle: res.querySelector('#playlist').selectedOptions[0]?.text || '', slots: { long: slots(g('slotsL')), short: slots(g('slotsS')) }, brand: { ...(c.brand || {}), bg: g('bg'), bg2: g('bg2'), ink: g('ink'), accent: g('accent'), font: g('font'), nameA: (res.querySelector('#nameA')?.value || '').trim().slice(0, 20), nameB: (res.querySelector('#nameB')?.value || '').trim().slice(0, 20) }, stats: { ...(c.stats || {}), subs: +g('subs'), hours: +g('hours'), shortsViews: +g('shorts') } });
  // Friend pictures are kept on this device like other media (they do not sync).
  if (res.querySelector('#charX')?.checked) { for (const k of ['charA', 'charB', 'charAo', 'charBo', 'charDrawn']) delete c.brand[k]; }
  if (res.querySelector('#charD')?.checked) { const { drawnFriends } = await import('../friends.js'); const { blobSet } = await import('../db.js'); const fr = await drawnFriends(c.brand.accent || c.color || '#22c55e'); for (const k of ['A', 'B', 'Ao', 'Bo']) { const id = uid('img_'); await blobSet(id, fr[k]); c.brand['char' + k] = id; } c.brand.charDrawn = true; }
  for (const k of ['charA', 'charB']) { const f = res.querySelector('#' + k)?.files?.[0]; if (f && f.size < 15e6 && /^image\//.test(f.type)) { const { blobSet } = await import('../db.js'); const id = uid('img_'); await blobSet(id, f); c.brand[k] = id; delete c.brand[k + 'o']; delete c.brand.charDrawn; } }
  if (!c.name.trim()) c.name = 'My brand'; const wasNew = c.isNew; delete c.isNew;
  await save('channels', c);
  // A new brand starts with the matching idea pack (business, maps, 3D or news), ready on the Ideas page.
  if (wasNew) { const { fillIdeaPacks } = await import('../store.js'); await fillIdeaPacks(c); }
  (after || render)(main);
}

// Add a brand from a starting kind. Nothing is saved until Save is pressed, so a cancelled add leaves no empty brand behind.
export async function addBrand(main, after) {
  const k = await modal({ title: 'What kind of brand?', body: `<div class="list">${STARTS.map(([key, label, d]) => `<button class="litem" data-k="${key}"><div class="sp"><b>${esc(label)}</b><small>${esc(d.niche || 'Start empty and fill everything in yourself.')}</small></div></button>`).join('')}</div>`,
    actions: [{ label: 'Cancel', value: null }], onOpen: (w, close) => w.querySelector('.list').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) close(b.dataset.k); }) });
  if (!k) return; const [, label, d] = STARTS.find(([key]) => key === k); const start = structuredClone(d);
  // Starters for a US audience post in the US afternoon and evening, turned into this device's time.
  if (/\bUS\b/.test(start.audience || '') && start.slots) { const L = (h) => nyHour(h); const long = start.slots.long?.length ? [L(14)] : []; const short = (start.slots.short || []).map((_, i) => L([12, 18, 20][i] || 12)); if (long.every(Boolean) && short.every(Boolean)) start.slots = { long, short }; }
  return edit(newChannel({ ...start, name: k === 'blank' ? '' : label, isNew: true }), main, after);
}
// Starting points for a new brand. Every field can be changed afterwards.
const STARTS = [
  ['business', 'Business stories', { niche: 'True stories of companies and founders, told by two friends in a 2D cartoon style', audience: 'US, UK, CA, AU', color: '#1f9d55', dailyLong: 1, dailyShort: 1, slots: { long: ['17:00'], short: ['13:00'] }, instructions: 'Two friends tell the story in plain US English. Voiceover and sound effects only, no music. Check every number in two sources and mark unsure facts.', brand: { bg: '#0f1a14', bg2: '#1a2b22', ink: '#ffffff', accent: '#2ecc71', font: 'Montserrat' } }],
  ['ugc', 'Beauty and skincare (UGC)', { niche: 'Short beauty and skincare videos: honest reviews, routines and ingredient tips', audience: 'US, UK, CA, AU, PK', color: '#ec4899', yt: true, dailyLong: 0, dailyShort: 2, slots: { long: [], short: ['13:00', '20:00'] }, voice: 'af_heart', instructions: 'Short, friendly and honest. Show the product on camera. No medical claims; follow the brand\'s own claims and disclose paid partnerships. Voiceover and sound effects only, no music.', brand: { bg: '#1a0f16', bg2: '#2b1724', ink: '#ffffff', accent: '#f472b6', font: 'Montserrat' } }],
  ['map', 'Maps and history', { niche: 'Map-animated history and geography explainers', color: '#e8251a', instructions: 'Real satellite or terrain maps. Voiceover and sound effects only, no music. Check every date and number in two sources.' }],
  ['compare', '3D size comparisons', { niche: '3D-style size and scale comparisons, long videos and Shorts', color: '#3ea6ff', instructions: 'Real sizes from two sources. Voiceover and sound effects only, no music.', brand: { bg: '#0b1220', bg2: '#16213a', ink: '#ffffff', accent: '#3ea6ff', font: 'Bebas Neue' } }],
  ['news', 'Daily news recap', { niche: 'A short daily recap of the news for students', dailyLong: 0, dailyShort: 1, slots: { long: [], short: ['08:00'] }, color: '#ff9f0a', instructions: 'Same format every day, 60 seconds with an on-screen timer. Facts from the paper only. Voiceover and sound effects only, no music.' }],
  ['blank', 'Start empty', {}],
];
