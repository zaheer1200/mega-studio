// Channels: as many as you like, each with its own niche, rules, brand, voice, posting slots,
// daily targets, YouTube sign-in and playlist.
import { $, esc, toast, modal, confirmBox } from '../util.js';
import { S, save, remove, newChannel } from '../store.js';
import { KOKORO_VOICES } from '../audio.js';
import { FONTS } from '../engine.js';
import { signIn, myChannel, myPlaylists, tokenFor } from '../youtube.js';

export async function render(main) {
  main.innerHTML = `<div class="view-head"><div><h1>Channels</h1><p class="dim">Each channel keeps its own rules, look, voice and posting times.</p></div><span class="sp"></span><button class="pri" id="add">Add channel</button></div>
  <div class="grid">${S.channels.map((c) => `<div class="card" style="border-top:3px solid ${esc(c.color)}"><div class="row"><h3 style="margin:0">${esc(c.name)}</h3><span class="sp"></span><span class="pill">${c.status === 'paused' ? 'Paused' : 'Active'}</span></div>
    <p class="dim" style="font-size:13px">${esc(c.niche)}<br>${esc(c.lang)} · audience ${esc(c.audience)}<br>Daily: ${c.dailyLong} long, ${c.dailyShort} Shorts · slots ${esc([...(c.slots.long || []), ...(c.slots.short || [])].join(', '))}<br>${c.ytTitle ? 'YouTube: ' + esc(c.ytTitle) : 'YouTube not linked yet'}</p>
    <div class="row"><button class="sm pri" data-edit="${c.id}">Edit</button><button class="sm" data-yt="${c.id}">${tokenFor(c.id) ? 'Signed in' : 'Link YouTube'}</button></div></div>`).join('')}</div>`;
  $('#add').onclick = async () => { const c = newChannel(); await save('channels', c); edit(c, main); };
  main.onclick = async (e) => {
    const d = e.target.dataset; const c = S.channels.find((x) => x.id === (d.edit || d.yt)); if (!c) return;
    if (d.edit) edit(c, main);
    if (d.yt) { try { const tok = await signIn(c.id); const me = await myChannel(tok); if (me) { c.ytChannelId = me.id; c.ytTitle = me.snippet.title; c.stats = { ...(c.stats || {}), subs: +me.statistics.subscriberCount || 0, updated: new Date().toISOString() }; await save('channels', c); toast('Linked to ' + me.snippet.title); render(main); } } catch (er) { toast(er.message, 6000); } }
  };
}
export async function edit(c, main, after) {
  const v = (k) => esc(c[k] ?? ''); const b = c.brand || {};
  const res = await modal({ title: 'Channel', wide: true, body: `
    <div class="g2"><label class="fld">Name<input id="name" value="${v('name')}"></label><label class="fld">Handle<input id="handle" value="${v('handle')}" placeholder="@yourhandle"></label>
    <label class="fld">Niche<input id="niche" value="${v('niche')}"></label><label class="fld">Language<input id="lang" value="${v('lang')}"></label>
    <label class="fld">Main audience countries<input id="audience" value="${v('audience')}"></label><label class="fld">Status<select id="status"><option value="active">Active</option><option value="paused" ${c.status === 'paused' ? 'selected' : ''}>Paused</option></select></label>
    <label class="fld">Long videos a day<input id="dailyLong" type="number" min="0" value="${v('dailyLong')}"></label><label class="fld">Shorts a day<input id="dailyShort" type="number" min="0" value="${v('dailyShort')}"></label>
    <label class="fld">Long-video slots (HH:MM, comma separated)<input id="slotsL" value="${esc((c.slots.long || []).join(', '))}"></label><label class="fld">Shorts slots<input id="slotsS" value="${esc((c.slots.short || []).join(', '))}"></label>
    <label class="fld">Voice<select id="voice">${Object.entries(KOKORO_VOICES).map(([k, l]) => `<option value="${k}" ${k === c.voice ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label class="fld">Playlist for uploads<select id="playlist"><option value="">None</option>${c.playlistId ? `<option value="${v('playlistId')}" selected>${v('playlistTitle') || v('playlistId')}</option>` : ''}</select></label>
    <label class="fld">YouTube<select id="ytk"><option value="1">This brand has a YouTube channel</option><option value="0" ${c.yt === false ? 'selected' : ''}>No YouTube channel (other apps only)</option></select></label><label class="fld">Business contact line (for the description)<input id="contact" value="${v('contact')}"></label><label class="fld">Label colour<input id="color" type="color" value="${v('color')}"></label></div>
    <label class="fld">Channel instructions (the app follows these when it writes and builds)<textarea id="instructions" rows="4">${v('instructions')}</textarea></label>
    <h3>Look</h3><div class="g3"><label class="fld">Background<input type="color" id="bg" value="${esc(b.bg)}"></label><label class="fld">Background 2<input type="color" id="bg2" value="${esc(b.bg2)}"></label><label class="fld">Text<input type="color" id="ink" value="${esc(b.ink)}"></label><label class="fld">Accent<input type="color" id="accent" value="${esc(b.accent)}"></label><label class="fld">Font<select id="font">${FONTS.map((f) => `<option ${f === b.font ? 'selected' : ''}>${f}</option>`).join('')}</select></label></div>
    <h3>Progress numbers (from YouTube Studio, or pulled in Analytics)</h3><div class="g3"><label class="fld">Subscribers<input id="subs" type="number" value="${c.stats?.subs || 0}"></label><label class="fld">Watch hours (12 months)<input id="hours" type="number" value="${c.stats?.hours || 0}"></label><label class="fld">Shorts views (90 days)<input id="shorts" type="number" value="${c.stats?.shortsViews || 0}"></label></div>`,
    actions: [{ label: 'Delete', danger: true, value: 'del' }, { label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => w }],
    onOpen: async (w) => { const tok = tokenFor(c.id); if (tok) { try { const pls = await myPlaylists(tok); w.querySelector('#playlist').innerHTML = '<option value="">None</option>' + pls.map((p) => `<option value="${esc(p.id)}" ${p.id === c.playlistId ? 'selected' : ''}>${esc(p.title)}</option>`).join(''); } catch { /* offline */ } } },
  });
  if (res === 'del') { if (await confirmBox('Delete channel?', `"${esc(c.name)}" is removed from this app. Its videos stay.`, 'Delete', true)) { await remove('channels', c.id); (after || render)(main); } return; }
  if (!res) return;
  const g = (id) => res.querySelector('#' + id).value; const slots = (s) => s.split(',').map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0'));
  Object.assign(c, { yt: g('ytk') === '1', name: g('name'), handle: g('handle'), niche: g('niche'), lang: g('lang'), audience: g('audience'), status: g('status'), dailyLong: +g('dailyLong'), dailyShort: +g('dailyShort'), voice: g('voice'), contact: g('contact'), color: g('color'), instructions: g('instructions'), playlistId: g('playlist'), playlistTitle: res.querySelector('#playlist').selectedOptions[0]?.text || '', slots: { long: slots(g('slotsL')), short: slots(g('slotsS')) }, brand: { bg: g('bg'), bg2: g('bg2'), ink: g('ink'), accent: g('accent'), font: g('font') }, stats: { ...(c.stats || {}), subs: +g('subs'), hours: +g('hours'), shortsViews: +g('shorts') } });
  await save('channels', c); (after || render)(main);
}
