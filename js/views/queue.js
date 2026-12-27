// Queue: a free Buffer for YouTube. Every channel has posting slots; videos move through
// stages on a board, sit on a week calendar, and upload (now or scheduled) with your press.
// Autopilot makes the day's videos from your idea bank: script (with your AI key, or a
// template to fill), voices, build, export. Scheduled videos are published by YouTube itself.
import { $, $$, esc, toast, modal, fmtBytes, fmtTime, localDate, localDT, parseLocalDT, uid, confirmBox } from '../util.js';
import { S, save, remove, byId, channelOf, newVideo, STAGES, STAGE_LABEL } from '../store.js';
import { blobGet, blobSet, blobDel } from '../db.js';
import { signIn, tokenFor, uploadVideo, setThumbnail, addToPlaylist, uploadCaptions } from '../youtube.js';
import { exportVideo, srt, captionItemsOf } from '../export.js';
import { buildProject } from '../autobuild.js';
import { aiReady, draftScript } from '../ai.js';
import { SCRIPT_TEMPLATES, templateFor } from '../knowledge.js';
import { go } from '../app.js';
import { editPost, statusChip, isOpen } from './postedit.js';
import { pmark } from './connect.js';
import { PLATFORMS, allPosts, planPosts } from '../platforms.js';
import { postNow, markPosted } from '../publish.js';

export function slotsOn(ch, day, format) { return (ch.slots?.[format === 'long' ? 'long' : 'short'] || []).map((hm) => { const [h, m] = hm.split(':').map(Number); const d = new Date(day); d.setHours(h, m, 0, 0); return d; }); }
const taken = (ch) => new Set(S.videos.filter((v) => v.channelId === ch.id && v.publishAt).map((v) => parseLocalDT(v.publishAt).getTime()));
export function nextSlot(ch, format, after = new Date(Date.now() + 20 * 60000)) {
  if (!ch) return null; const used = taken(ch);
  for (let i = 0; i < 60; i++) { const day = new Date(after); day.setDate(day.getDate() + i); for (const s of slotsOn(ch, day, format)) if (s > after && !used.has(s.getTime())) return s; }
  return null;
}

let tab = 'board', weekOff = 0;
export async function render(main, arg) {
  if (['board', 'cal', 'up', 'posts', 'log'].includes(arg)) tab = arg;
  if (arg === 'plan') { history.replaceState(null, '', '#queue'); setTimeout(() => planWeek(main), 50); }
  main.innerHTML = `<div class="view-head"><div><h1>Queue</h1><p class="dim">Plan, schedule and upload for every brand. Nothing goes to YouTube until you press Upload.</p></div><span class="sp"></span>
    <button id="auto" class="pri" title="Make today's videos from your best ideas">Autopilot: today</button><button id="week">Plan the week</button>${S.videos.some((v) => v.planBatch && v.planBatch === S.settings.lastPlan && !v.scenes.some((x) => x.vo?.trim())) ? '<button id="unplan" class="ghost" title="Remove the videos the last Plan the week made that you have not written yet">Undo plan</button>' : ''}<button id="nv">New video</button></div>
    <div class="tabs" id="qt">${[['board', 'Board'], ['cal', 'Calendar'], ['up', 'Ready to upload'], ['posts', 'Other accounts'], ['log', 'Upload log']].map(([k, l]) => `<button data-t="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="qb"></div>`;
  $$('#qt button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; render(main); }));
  $('#nv').onclick = async () => { const v = newVideo({ stage: 'idea' }); await save('videos', v); go('writer', v.id); };
  $('#auto').onclick = () => autopilot(main);
  $('#week').onclick = () => planWeek(main);
  $('#unplan') && ($('#unplan').onclick = async () => {
    const list = S.videos.filter((v) => v.planBatch === S.settings.lastPlan && !v.scenes.some((x) => x.vo?.trim()));
    if (!(await confirmBox(`Remove ${list.length} planned video${list.length > 1 ? 's' : ''}?`, 'These are the videos the last Plan the week made that have no words yet. Their ideas go back to the idea bank. Videos you started writing stay.', 'Remove', true))) return;
    for (const v of list) { for (const i of S.ideas.filter((x) => x.used === v.id)) { i.used = null; await save('ideas', i); } await remove('videos', v.id); }
    toast(`${list.length} planned videos removed`); render(main);
  });
  const body = $('#qb');
  if (tab === 'board') board(body); if (tab === 'cal') calendar(body, main); if (tab === 'up') uploads(body, main); if (tab === 'posts') posts(body, main); if (tab === 'log') log(body);
}
function vcard(v) {
  const ch = channelOf(v);
  return `<div class="vcard" data-v="${v.id}" draggable="true" style="border-left:3px solid ${esc(ch?.color || '#666')}"><b>${esc(v.title || '(untitled)')}</b><div class="dim" style="font-size:12px">${esc(ch?.name || '')} · ${v.format === 'long' ? 'Long' : 'Short'}${v.publishAt ? ' · ' + parseLocalDT(v.publishAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}${v.exportBlobId ? ' · file ready' : ''}</div></div>`;
}
function board(el) {
  if (!S.videos.length) { el.innerHTML = `<div class="empty"><b>No videos yet</b><br>Press Plan the week to give every free posting time your best ideas, Autopilot: today to make today's videos, or start one from <a href="#ideas">Ideas</a> or <a href="#trends">Trends</a>. On Home, Use top idea fills one posting time.</div>`; return; }
  el.innerHTML = `<div class="kanban">${STAGES.map((s) => { const vs = S.videos.filter((v) => v.stage === s).sort((a, b) => (a.publishAt || '9').localeCompare(b.publishAt || '9')); return `<div class="col" data-stage="${s}"><div class="row"><b>${STAGE_LABEL[s]}</b><span class="sp"></span><span class="pill">${vs.length}</span></div>${vs.map(vcard).join('')}</div>`; }).join('')}</div>`;
  el.onclick = (e) => { const c = e.target.closest('[data-v]'); if (c) go('writer', c.dataset.v); };
  // Drag a card to another column to change its stage (computer); the Writer's stage picker does the same on a phone.
  let dragId = null;
  el.ondragstart = (e) => { const c = e.target.closest('[data-v]'); if (!c) return; dragId = c.dataset.v; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); c.classList.add('dragging'); };
  el.ondragend = (e) => { e.target.closest?.('[data-v]')?.classList.remove('dragging'); el.querySelectorAll('.col.drop').forEach((x) => x.classList.remove('drop')); };
  el.ondragover = (e) => { const col = e.target.closest('.col[data-stage]'); if (!col || !dragId) return; e.preventDefault(); el.querySelectorAll('.col.drop').forEach((x) => x !== col && x.classList.remove('drop')); col.classList.add('drop'); };
  el.ondrop = async (e) => { const col = e.target.closest('.col[data-stage]'); const v = dragId && byId('videos', dragId); dragId = null; if (!col || !v) return; e.preventDefault();
    if (v.stage !== col.dataset.stage) { v.stage = col.dataset.stage; await save('videos', v); toast(`Moved to ${STAGE_LABEL[v.stage]}`); }
    board(el); };
}
// Planned videos and posts for the next 30 days as an .ics file (opens in Google Calendar, Apple or Outlook).
export function icsText(now = Date.now()) {
  const end = now + 30 * 864e5, stamp = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const fold = (s) => String(s).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
  const ev = [];
  for (const v of S.videos) { const t = v.publishAt ? parseLocalDT(v.publishAt)?.getTime() : 0; if (!t || t < now - 864e5 || t > end || v.stage === 'published') continue;
    ev.push([`v-${v.id}`, t, `${channelOf(v)?.name || 'Video'}: ${v.title || 'Untitled'} (${v.format === 'long' ? 'long video' : 'Short'})`, `Stage: ${STAGE_LABEL[v.stage] || v.stage}. Open Mega Studio to finish and upload.`]); }
  for (const { v, p, acc } of allPosts()) { const t = p.at ? (parseLocalDT(p.at) || new Date(p.at)).getTime() : 0; if (!t || t < now - 864e5 || t > end || !isOpen(p)) continue;
    ev.push([`p-${p.id}`, t, `${acc?.name || PLATFORMS[acc?.platform]?.name || 'Post'}: ${(p.caption || v.title || 'post').split('\n')[0].slice(0, 60)}`, 'Planned post in Mega Studio.']); }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mega Studio//EN', 'CALSCALE:GREGORIAN',
    ...ev.flatMap(([id, t, sum, desc]) => ['BEGIN:VEVENT', `UID:${id}@mega-studio`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 15 * 6e4)}`, `SUMMARY:${fold(sum)}`, `DESCRIPTION:${fold(desc)}`, 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${fold(sum)}`, 'END:VALARM', 'END:VEVENT']),
    'END:VCALENDAR'].join('\r\n') + '\r\n';
}
async function icsExport() {
  const t = icsText(); const n = (t.match(/BEGIN:VEVENT/g) || []).length;
  if (!n) return toast('Nothing planned in the next 30 days yet');
  const { download } = await import('../util.js'); await download(new Blob([t], { type: 'text/calendar' }), 'mega-studio-plan.ics'); toast(`${n} planned item${n > 1 ? 's' : ''} saved as a calendar file`);
}
function calendar(el, main) {
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + weekOff * 7);
  const days = [...Array(7)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const today = localDate();
  el.innerHTML = `<div class="row" style="margin-bottom:8px"><button id="pw">◀ Week</button><button id="tw">This week</button><button id="nw">Week ▶</button><span class="dim">${days[0].toLocaleDateString()} to ${days[6].toLocaleDateString()}</span><span class="sp"></span><button id="ics" class="ghost" title="Download the next 30 days of planned videos and posts as a calendar file for Google Calendar or your phone">Add to my calendar</button></div>
  <div class="cal">${days.filter((d) => innerWidth > 620 || !days.some((x) => localDate(x) === today) || localDate(d) >= today).map((d) => {
    const ds = localDate(d); const items = [];
    for (const ch of S.channels.filter((c) => c.status !== 'paused')) for (const fmt of ['long', 'short']) for (const s of slotsOn(ch, d, fmt)) {
      const v = S.videos.find((x) => x.channelId === ch.id && x.publishAt && parseLocalDT(x.publishAt).getTime() === s.getTime());
      items.push({ s, html: v ? `<div class="slot" data-v="${v.id}" ${v.ytId ? '' : 'draggable="true" data-move="1"'} style="border-left-color:${esc(ch.color)}"><b>${s.toTimeString().slice(0, 5)}</b> ${esc(v.title || '(untitled)')}<div class="dim">${esc(ch.name)} · ${STAGE_LABEL[v.stage]}</div></div>` : `<div class="slot free${s < new Date() ? ' past' : ''}" data-free="${ch.id}|${fmt}|${localDT(s)}" style="border-left-color:${esc(ch.color)}"><b>${s.toTimeString().slice(0, 5)}</b> Free ${fmt} slot<div class="dim">${esc(ch.name)}</div></div>` });
    }
    for (const v of S.videos.filter((x) => x.publishAt && x.publishAt.startsWith(ds))) if (!items.some((i) => i.html.includes(v.id))) items.push({ s: parseLocalDT(v.publishAt), html: `<div class="slot" data-v="${v.id}" ${v.ytId ? '' : 'draggable="true" data-move="1"'}><b>${v.publishAt.slice(11)}</b> ${esc(v.title || '(untitled)')}<div class="dim">off-slot</div></div>` });
    for (const { v, p, acc } of allPosts().filter((x) => (x.p.at || '').startsWith(ds))) { const P = PLATFORMS[acc?.platform] || PLATFORMS.other; items.push({ s: parseLocalDT(p.at), html: `<div class="slot" data-v="${v.id}" style="border-left-color:${P.color}"><b>${p.at.slice(11)}</b> ${esc(P.label)}: ${esc(v.title || '(untitled)')}<div class="dim">${esc(acc?.name || '')} · ${esc(p.status)}</div></div>` }); }
    items.sort((a, b) => a.s - b.s);
    return `<div class="day ${ds === today ? 'today' : ''}"><b>${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</b>${items.map((i) => i.html).join('')}</div>`;
  }).join('')}</div><p class="dim">Tap a free slot to put a video there. On a computer, drag a planned video onto a free slot of its brand to move it. Posting times come from each brand's settings in Brands.</p>`;
  $('#pw').onclick = () => { weekOff--; render(main); }; $('#nw').onclick = () => { weekOff++; render(main); }; $('#tw').onclick = () => { weekOff = 0; render(main); };
  $('#ics').onclick = () => icsExport();
  let dragId = null; const clear = () => el.querySelectorAll('.slot.drop').forEach((x) => x.classList.remove('drop'));
  const fits = (f) => { const v = dragId && byId('videos', dragId); if (!v || !f) return false; const [chId, fmt] = f.dataset.free.split('|'); return chId === v.channelId && fmt === (v.format === 'long' ? 'long' : 'short') && parseLocalDT(f.dataset.free.split('|')[2]) > new Date(); };
  el.ondragstart = (e) => { const c = e.target.closest('[data-move]'); if (!c) return; dragId = c.dataset.v; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); };
  el.ondragover = (e) => { const f = e.target.closest('[data-free]'); clear(); if (fits(f)) { e.preventDefault(); f.classList.add('drop'); } };
  el.ondragend = () => { dragId = null; clear(); };
  el.ondrop = async (e) => { const f = e.target.closest('[data-free]'); if (!fits(f)) return; e.preventDefault(); const v = byId('videos', dragId); dragId = null; v.publishAt = f.dataset.free.split('|')[2]; await save('videos', v); toast(`Moved to ${parseLocalDT(v.publishAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`); render(main); };
  el.onclick = async (e) => {
    const v = e.target.closest('[data-v]'); if (v) return go('writer', v.dataset.v);
    const f = e.target.closest('[data-free]'); if (!f) return;
    const [chId, fmt, at] = f.dataset.free.split('|');
    if (parseLocalDT(at) < new Date()) return toast('That posting time has passed');
    const pool = S.videos.filter((x) => x.channelId === chId && !x.publishAt && x.format === fmt && x.stage !== 'published');
    const best = ideasLeft(byId('channels', chId), fmt).slice(0, 3);
    const pick = await modal({ title: 'Fill this slot', body: (pool.length ? pool.map((x) => `<div class="vcard" data-pick="${x.id}">${esc(x.title || '(untitled)')} <span class="dim">· ${STAGE_LABEL[x.stage]}</span></div>`).join('') : '<p class="dim">No unscheduled videos of this format for this brand.</p>') + (best.length ? `<h3>Or start one of your best ideas</h3>${best.map((i) => `<div class="vcard" data-pick="idea:${i.id}">${esc(i.idea)} <span class="dim">· priority ${i.priority || 0}${i.demand ? ' · score ' + i.demand.score : ''}</span></div>`).join('')}` : ''), actions: [{ label: 'Cancel', value: null }, { label: 'New video here', value: 'new', primary: true }], onOpen: (w, close) => (w.onclick = (ev) => { const p = ev.target.closest('[data-pick]'); if (p) close(p.dataset.pick); }) });
    if (!pick) return;
    if (pick.startsWith('idea:')) { const i = byId('ideas', pick.slice(5)); const ch = byId('channels', chId); const nv = newVideo({ channelId: chId, format: fmt, publishAt: at, stage: 'script', title: i.idea, keyword: i.keyword || '', angle: i.angle || '' }); nv.scenes = SCRIPT_TEMPLATES[tplKey(ch, fmt)].map(([n, d, vis]) => ({ id: uid('s_'), vo: '', placeholder: `${n}: ${d}`, visual: vis, sfx: 'none' })); i.used = nv.id; await save('ideas', i); await save('videos', nv); go('writer', nv.id); return; }
    if (pick === 'new') { const nv = newVideo({ channelId: chId, format: fmt, publishAt: at, stage: 'idea' }); await save('videos', nv); go('writer', nv.id); }
    else { const x = byId('videos', pick); x.publishAt = at; await save('videos', x); render(main); }
  };
}
// A draft thumbnail from the brand's template, so a made video can go out; change it any time in Thumbnails.
async function draftThumb(v, say) {
  if (v.thumbBlobId) return;
  try { const { thumbProject } = await import('./writer.js'); const { exportStill } = await import('../export.js'); const tp = (v.thumbProjectId && byId('projects', v.thumbProjectId)) || await thumbProject(v);
    const tb = await exportStill(tp, 0, { maxBytes: 2 * 1024 * 1024 }); const tid = uid('th_'); await blobSet(tid, tb); tp.thumbBlobId = tid; await save('projects', tp); v.thumbBlobId = tid; v.stage = 'ready'; await save('videos', v); say('  draft thumbnail made (change it in Thumbnails)');
  } catch (e) { say('  thumbnail: make one in Thumbnails (' + e.message + ')'); }
}
// Videos whose every scene has words, with no unchecked facts, that have not been made into a file yet.
const writtenNotMade = () => S.videos.filter((v) => ['script', 'voice', 'edit'].includes(v.stage) && !v.exportBlobId && v.scenes.length && v.scenes.every((x) => (x.vo || '').trim()) && !v.scenes.some((x) => /\[(check|year|date)\]/i.test(x.vo)));
async function finishWritten(main) {
  const list = writtenNotMade(); if (!list.length) return;
  if (!(await confirmBox(`Make ${list.length} video${list.length > 1 ? 's' : ''}?`, `<p>For each one: any missing voices, then the video, then its file. Nothing is uploaded.</p><ul>${list.map((v) => `<li>${esc(v.title || '(untitled)')} <span class="dim">· ${esc(channelOf(v)?.name || '')}</span></li>`).join('')}</ul>`, 'Start'))) return;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = '<div class="modal"><h2>Making videos</h2><div class="bar" style="height:12px"><i id="fb" style="width:0%"></i></div><pre id="fl" style="max-height:300px;overflow:auto"></pre></div>'; document.body.appendChild(wrap);
  const say = (t) => { $('#fl', wrap).textContent += t + '\n'; }; const { voiceFor } = await import('./writer.js'); let k = 0;
  for (const v of list) { const ch = channelOf(v); say(`${ch?.name || ''}: ${v.title || 'untitled'}`);
    try { const need = v.scenes.filter((x) => !x.voiceBlobId || x.voiceStale); if (need.length) { await voiceFor(need, v); await save('videos', v); say('  voices made'); }
      const p = await buildProject(v, ch); await save('projects', p); v.projectId = p.id; say('  video built');
      const res = await exportVideo(p, { onProgress: (e) => ($('#fb', wrap).style.width = Math.round((k + e.p) / list.length * 100) + '%') });
      const id = uid('x_'); await blobSet(id, res.blob); v.exportBlobId = id; v.exportMeta = { size: res.blob.size, ext: res.ext, container: res.container, vcodec: res.vcodec, acodec: res.acodec, w: res.w, h: res.h, dur: res.dur, at: Date.now() }; v.stage = 'thumbnail'; await save('videos', v); say(`  file ready (${fmtBytes(res.blob.size)})`);
      await draftThumb(v, say);
    } catch (e) { say('  stopped: ' + e.message); }
    k++; $('#fb', wrap).style.width = Math.round(k / list.length * 100) + '%'; }
  say('Done. Watch each one and check its thumbnail, then upload from here.');
  const close = document.createElement('button'); close.className = 'pri'; close.textContent = 'Close'; close.onclick = () => { wrap.remove(); render(main); }; $('.modal', wrap).appendChild(close);
}
function uploads(el, main) {
  const ready = S.videos.filter((v) => ['ready', 'thumbnail', 'edit'].includes(v.stage) && v.exportBlobId && channelOf(v)?.yt !== false).sort((a, b) => (a.publishAt || '9').localeCompare(b.publishAt || '9'));
  const today = S.settings.uploadsToday.date === localDate() ? S.settings.uploadsToday.n : 0;
  const written = writtenNotMade();
  el.innerHTML = `${written.length ? `<div class="card install-card"><div class="sp"><b>${written.length} written video${written.length > 1 ? 's are' : ' is'} ready to be made</b><div class="dim small">Voices, the video, its file and a draft thumbnail, one after another, on this device. Keep the app open while it works.</div></div><button id="finish" class="pri">Make ${written.length > 1 ? 'them' : 'it'}</button></div>` : ''}<div class="row" style="margin-bottom:10px"><span class="pill">Uploaded today: ${today}</span><span class="dim" style="font-size:13px">Google sets a daily upload limit for each Cloud project; the Cloud console shows yours.</span><span class="sp"></span>${ready.length > 1 ? `<button class="pri" id="all">Upload all ${ready.length}…</button>` : ''}</div>
  ${(() => { const other = S.videos.filter((v) => v.exportBlobId && channelOf(v)?.yt === false && !['published'].includes(v.stage)); return other.length ? `<p class="dim" style="font-size:13px">${other.length} finished video${other.length > 1 ? 's are' : ' is'} for brands with no YouTube channel; they post from the Other accounts tab.</p>` : ''; })()}
  ${ready.length ? `<div class="grid">${ready.map((v) => { const ch = channelOf(v); return `<div class="card"><h3 style="margin-top:0">${esc(v.title || '(untitled)')}</h3><p class="dim">${esc(ch?.name)} · ${v.format === 'long' ? 'Long' : 'Short'} · ${fmtTime(v.exportMeta?.dur || 0)} · ${fmtBytes(v.exportMeta?.size || 0)}<br>${v.publishAt ? 'Scheduled for ' + parseLocalDT(v.publishAt).toLocaleString() : 'Publishes as ' + v.privacy + ' on upload'}<br>${v.thumbBlobId ? 'Thumbnail ready' : 'No thumbnail yet'} · ${tokenFor(ch?.id) ? 'Signed in' : 'Sign-in needed'}</p>${cloudLine(v)}<div class="row"><button class="pri sm" data-up="${v.id}">Check and upload</button>${v.cloud?.state === 'waiting' ? `<button class="sm" data-clx="${v.id}">Take back from the cloud</button>` : `<button class="sm" data-cl="${v.id}" title="Your Drive keeps the file and the cloud uploads it, even with your phone and computer off">Upload from the cloud</button>`}<button class="sm" data-dl="${v.id}">Save file</button><button class="sm" data-ed="${v.id}">Edit</button></div></div>`; }).join('')}</div>` : '<div class="empty">No exported videos waiting. Export a video in the Studio and it appears here.</div>'}`;
  $('#finish') && ($('#finish').onclick = () => finishWritten(main));
  el.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.up) { await uploadOne(byId('videos', d.up)); render(main); }
    if (d.cl) { await sendToCloud(byId('videos', d.cl)); render(main); }
    if (d.clx) { await takeBack(byId('videos', d.clx)); render(main); }
    if (d.ed) go('writer', d.ed);
    if (d.dl) { const v = byId('videos', d.dl); const b = await blobGet(v.exportBlobId); const { download } = await import('../util.js'); download(b, (v.title || 'video').replace(/[^\w-]+/g, '-') + (v.exportMeta?.ext || '.mp4')); }
    if (e.target.id === 'all') { if (!(await confirmBox(`Upload ${ready.length} videos?`, ready.map((v) => `• ${esc(v.title)} (${esc(channelOf(v)?.name)}) ${v.publishAt ? 'scheduled ' + parseLocalDT(v.publishAt).toLocaleString() : v.privacy}`).join('<br>') + '<br><br>Each goes to its own channel with its title, description, tags, thumbnail and time as shown in the Writer.', 'Upload all'))) return; for (const v of ready) { const ok = await uploadOne(v, true); if (!ok) break; } render(main); }
  };
}
function packageHtml(v) {
  const ch = channelOf(v);
  return `<table><tbody>
    <tr><th>Channel</th><td>${esc(ch?.name)}</td></tr><tr><th>Title</th><td>${esc(v.title)} <span class="dim">(${v.title.length}/100)</span></td></tr>
    <tr><th>Description</th><td><pre style="max-height:160px;overflow:auto;margin:0">${esc(v.description || '(empty)')}</pre></td></tr>
    <tr><th>Tags</th><td>${esc(v.tags || '(none)')}</td></tr><tr><th>Privacy</th><td>${v.publishAt ? 'Private until ' + parseLocalDT(v.publishAt).toLocaleString() + ', then public' : esc(v.privacy)}</td></tr>
    <tr><th>Made for kids</th><td>${v.madeForKids ? 'Yes' : 'No'}</td></tr><tr><th>Synthetic label</th><td>${v.synthetic ? 'Yes' : 'No'}</td></tr>
    <tr><th>Thumbnail</th><td>${v.thumbBlobId ? 'Yes' : 'No'}</td></tr><tr><th>Playlist</th><td>${esc(ch?.playlistId || 'None')}</td></tr><tr><th>File</th><td>${esc(v.exportMeta?.container?.toUpperCase() || '')} ${v.exportMeta?.w}×${v.exportMeta?.h}, ${fmtBytes(v.exportMeta?.size || 0)}</td></tr>
  </tbody></table>`;
}
function cloudLine(v) {
  const c = v.cloud; if (!c?.state || c.state === 'done') return '';
  if (c.state === 'waiting') return `<p class="small" style="margin:0 0 8px"><span class="chip ok">In the cloud</span> Uploads on the cloud's next run (every 15 minutes)${S.settings.cloudLastRun ? '' : '. The cloud runner has not run yet: Settings, Cloud and Claude'}.</p>`;
  return `<p class="small warn-t" style="margin:0 0 8px">The cloud did not upload it: ${esc(c.error || c.state)}</p>`;
}
// Upload from the cloud: the exported file (and thumbnail) go to your own Google Drive's hidden app folder,
// and the cloud runner uploads them to YouTube with this video's title, description, tags and schedule.
// Pressing it, after seeing the package, is your yes for this exact video.
export async function sendToCloud(v) {
  const sync = await import('../sync.js'); const ch = channelOf(v);
  if (!sync.syncReady()) { toast('Turn on Sync first (Settings, Sync), with the Google account your cloud runner uses.', 7000); return false; }
  if (!v.title) { toast('Give the video a title first (Writer)'); return false; }
  if (v.ytId) { toast('This video is already on YouTube.'); return false; }
  const unchecked = v.scenes.filter((x) => /\[check\]/i.test(x.vo || '')).length;
  if (unchecked) { toast(`${unchecked} fact${unchecked > 1 ? 's are' : ' is'} still marked [check]. Check and remove the mark in the Writer first.`, 7000); return false; }
  const late = v.publishAt && parseLocalDT(v.publishAt) < new Date(Date.now() + 45 * 60000);
  const blob = await blobGet(v.exportBlobId); if (!blob) { toast('The exported file is missing; export again'); return false; }
  if (!(await modal({ title: 'Upload this video from the cloud?', wide: true, body: `${late ? '<p class="warn-t">Its publish time is less than 45 minutes away or past. If the cloud gets to it after that time, it uploads as private and you publish it yourself.</p>' : ''}${S.settings.cloudLastRun ? '' : '<p class="warn-t">The cloud runner has not run yet. Set it up first: Settings, Cloud and Claude. Until then the video waits in your Drive.</p>'}${packageHtml(v)}<p class="small dim">The file (${fmtBytes(blob.size)}) goes to your own Google Drive app folder, then the cloud uploads it to ${esc(ch?.ytTitle || ch?.name)} within about 15 minutes, with this title, description and schedule, and deletes the file from Drive. Your phone and computer can be off.</p>`, actions: [{ label: 'Cancel', value: false }, { label: 'Send to the cloud', primary: true, value: true }] }))) return false;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = `<div class="modal"><h2>Sending to your Drive</h2><p>${esc(v.title)}</p><div class="bar" style="height:12px"><i id="ub" style="width:0%"></i></div><p id="us" class="dim"></p></div>`; document.body.appendChild(wrap);
  try {
    if (v.cloud?.fileId) await sync.cloudDelete(v.cloud.fileId); if (v.cloud?.thumbId) await sync.cloudDelete(v.cloud.thumbId);
    const fileId = await sync.cloudPut(blob, `video-${v.id}.mp4`, (p) => { $('#ub', wrap).style.width = Math.round(p * 100) + '%'; $('#us', wrap).textContent = `${Math.round(p * 100)}% of ${fmtBytes(blob.size)}`; });
    let thumbId = ''; if (v.thumbBlobId) { const t = await blobGet(v.thumbBlobId); if (t) thumbId = await sync.cloudPut(t, `thumb-${v.id}.jpg`); }
    let captions = ''; if (v.uploadCaptions !== false && v.projectId) { const p = byId('projects', v.projectId); const items = p ? captionItemsOf(p) : []; if (items.length) captions = srt(items); }
    v.cloud = { state: 'waiting', fileId, thumbId, sentAt: Date.now(), uploadAt: Date.now(), publishAt: v.publishAt ? parseLocalDT(v.publishAt).getTime() : 0,
      meta: { title: v.title, description: v.description, tags: String(v.tags || '').split(',').map((t) => t.trim()).filter(Boolean), categoryId: v.categoryId || '27', privacy: v.privacy, madeForKids: v.madeForKids, synthetic: v.synthetic, lang: v.lang || 'en', captions } };
    await save('videos', v);
    try { await sync.syncNow(); } catch { /* the next sync carries it */ }
    toast('Sent. The cloud uploads it on its next run, about every 15 minutes.', 7000); return true;
  } catch (e) { toast(e.message === 'signin' ? 'Your Drive sign-in ended. Sign in again in Settings, Sync.' : 'Could not send it: ' + e.message, 8000); return false; }
  finally { wrap.remove(); }
}
async function takeBack(v) {
  if (!(await confirmBox('Take it back from the cloud?', 'The file is removed from your Drive and the cloud will not upload it. You can still upload it from here.', 'Take it back'))) return;
  const sync = await import('../sync.js'); if (sync.syncReady()) { await sync.cloudDelete(v.cloud.fileId); await sync.cloudDelete(v.cloud.thumbId); }
  v.cloud = null; await save('videos', v); try { await sync.syncNow(); } catch { /* next sync */ } toast('Taken back from the cloud');
}
export async function uploadOne(v, batch = false) {
  const ch = channelOf(v);
  if (ch?.yt === false) { toast(`${ch.name} has no YouTube channel. Post it from the Other accounts tab.`, 6000); return false; }
  if (!v.title) { toast('Give the video a title first (Writer)'); return false; }
  if (v.publishAt && parseLocalDT(v.publishAt) < new Date(Date.now() + 15 * 60000)) { toast('The publish time is in the past or too close. Pick a later slot.'); return false; }
  if (v.cloud?.state === 'waiting') { toast(`"${v.title}" is waiting in the cloud, which uploads it. Take it back from the cloud first to upload it here.`, 7000); return false; }
  if (v.ytId) { if (batch) { toast(`"${v.title}" skipped: it is already on YouTube`, 5000); return false; }
    if (!(await confirmBox('Already on YouTube', `<p>This video was uploaded before (<a href="https://studio.youtube.com/video/${esc(v.ytId)}/edit" target="_blank" rel="noopener">open it in YouTube Studio</a>). Uploading again makes a second copy on your channel.</p>`, 'Upload a second copy', true))) return false; }
  const unchecked = v.scenes.filter((x) => /\[check\]/i.test(x.vo || '')).length;
  if (unchecked && batch) { toast(`"${v.title}" skipped: ${unchecked} fact${unchecked > 1 ? 's are' : ' is'} still marked [check]`, 6000); return false; }
  if (!batch && !(await modal({ title: 'Upload this video?', wide: true, body: (unchecked ? `<p class="warn-t"><b>${unchecked} scene${unchecked > 1 ? 's have' : ' has'} a fact still marked [check].</b> Check it in two sources and remove the mark in the Writer before you upload.</p>` : '') + (/add your sources here/.test(v.description || '') ? '<p class="warn-t">The description still says "add your sources here". Add your sources in the Writer, or delete that line.</p>' : '') + packageHtml(v) + '<p class="dim">This sends the file to YouTube from this device. You can change everything later in YouTube Studio.</p>', actions: [{ label: 'Cancel', value: false }, { label: 'Upload now', primary: true, value: true }] }))) return false;
  let token = tokenFor(ch.id);
  if (!token) { try { toast(`Sign in to the Google account of "${ch.name}"`); token = await signIn(ch.id); } catch (e) { toast('Sign-in: ' + e.message, 6000); return false; } }
  const blob = await blobGet(v.exportBlobId); if (!blob) { toast('The exported file is missing; export again'); return false; }
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = `<div class="modal"><h2>Uploading</h2><p>${esc(v.title)}</p><div class="bar" style="height:12px"><i id="ub" style="width:0%"></i></div><p id="us" class="dim"></p></div>`; document.body.appendChild(wrap);
  try {
    const meta = { title: v.title, description: v.description, tags: String(v.tags || '').split(',').map((t) => t.trim()).filter(Boolean), categoryId: v.categoryId || '27', privacy: v.privacy, publishAt: v.publishAt ? parseLocalDT(v.publishAt) : null, madeForKids: v.madeForKids, synthetic: v.synthetic, lang: v.lang || 'en' };
    const res = await uploadVideo(token, blob, meta, (p) => { $('#ub', wrap).style.width = Math.round(p * 100) + '%'; $('#us', wrap).textContent = `${Math.round(p * 100)}% of ${fmtBytes(blob.size)}`; });
    v.ytId = res.id; v.ytStatus = res.status?.privacyStatus; v.stage = v.publishAt ? 'scheduled' : 'published'; v.uploadedAt = Date.now();
    if (!(v.posts || []).length) v.posts = planPosts(v); // other accounts follow the brand's routes
    const notes = [];
    if (v.thumbBlobId) { try { await setThumbnail(token, res.id, await blobGet(v.thumbBlobId)); notes.push('thumbnail set'); } catch (e) { notes.push('thumbnail not set (' + e.message + ')'); } }
    if (ch.playlistId) { try { await addToPlaylist(token, ch.playlistId, res.id); notes.push('added to playlist'); } catch (e) { notes.push('playlist: ' + e.message); } }
    if (v.uploadCaptions !== false && v.projectId) { const p = byId('projects', v.projectId); const items = p ? captionItemsOf(p) : []; if (items.length) { try { await uploadCaptions(token, res.id, srt(items), (v.lang || 'en').slice(0, 2)); notes.push('captions added'); } catch (e) { notes.push('captions: ' + e.message); } } }
    await save('videos', v);
    await save('uploads', { id: uid('u_'), at: Date.now(), videoId: v.id, ytId: res.id, title: v.title, channel: ch.name, status: res.status?.privacyStatus, publishAt: v.publishAt || '', notes: notes.join(', ') });
    const d = localDate(); S.settings.uploadsToday = { date: d, n: (S.settings.uploadsToday.date === d ? S.settings.uploadsToday.n : 0) + 1 }; const { saveSettings } = await import('../store.js'); await saveSettings();
    toast(`Uploaded: youtu.be/${res.id} (${res.status?.privacyStatus}${notes.length ? ', ' + notes.join(', ') : ''})`, 8000);
    return true;
  } catch (e) { toast('Upload failed: ' + e.message, 8000); return false; }
  finally { wrap.remove(); }
}
let postFilter = 'open';
function posts(el, main) {
  const all = allPosts(); const now = Date.now();
  const rows = all.filter(({ p }) => postFilter === 'all' ? true : postFilter === 'open' ? isOpen(p) && p.status !== 'held' : postFilter === 'held' ? p.status === 'held' : !isOpen(p));
  const unplanned = S.videos.filter((v) => (v.exportBlobId || v.stage === 'scheduled' || v.stage === 'published') && !(v.posts || []).length);
  const count = (f) => all.filter(({ p }) => f === 'open' ? isOpen(p) && p.status !== 'held' : f === 'held' ? p.status === 'held' : !isOpen(p)).length;
  el.innerHTML = `<div class="row" style="margin-bottom:10px"><div class="seg">${[['open', 'Coming up'], ['held', 'On hold'], ['done', 'Done or cancelled'], ['all', 'All']].map(([k, l]) => `<button data-f="${k}" class="${postFilter === k ? 'on' : ''}">${l}${k === 'all' ? '' : ' ' + count(k)}</button>`).join('')}</div><span class="sp"></span>${unplanned.length ? `<button class="pri" id="planAll">Plan posts for ${unplanned.length} video${unplanned.length > 1 ? 's' : ''}</button>` : ''}</div>
  ${rows.length ? `<div class="list">${rows.map(({ v, p, acc }, i) => { const due = ['planned', 'approved'].includes(p.status) && p.at && parseLocalDT(p.at).getTime() <= now + 30 * 60000;
    return `<div class="postcard ${due ? 'due' : ''}">${pmark(acc?.platform || 'other', 40)}<div class="sp"><div class="row"><b>${esc(acc?.name || 'Removed account')}</b>${statusChip(p)}${due ? '<span class="chip warn">Due now</span>' : ''}</div>
      <small>${p.at ? parseLocalDT(p.at).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'No time set'} · ${esc(v.title || '(untitled)')} · ${p.cut === 'teaser' ? 'vertical teaser' : 'main video'}</small>
      <p class="cap">${esc((p.caption || '').slice(0, 160))}${(p.caption || '').length > 160 ? '…' : ''}</p></div>
      <div class="pbtns"><button class="sm" data-pe="${i}">Edit</button>${p.caption ? `<button class="sm ghost" data-pc="${i}">Copy caption</button>` : ''}${isOpen(p) && p.status !== 'held' ? `<button class="sm pri" data-pp="${i}">${p.status === 'shared' ? 'Share again' : 'Post'}</button>` : ''}${p.status === 'shared' ? `<button class="sm" data-pd="${i}">Mark posted</button>` : ''}${isOpen(p) ? `<button class="sm ghost" data-ph="${i}">${p.status === 'held' ? 'Resume' : 'Hold'}</button>` : ''}</div></div>`; }).join('')}</div>`
    : `<div class="empty">${all.length ? 'Nothing here.' : 'No posts planned for other accounts yet. Add accounts on Connect, then press Make the plan on a video (Writer, Where it goes).'}</div>`}`;
  el.onclick = async (e) => {
    const f = e.target.closest('[data-f]'); if (f) { postFilter = f.dataset.f; posts(el, main); return; }
    if (e.target.id === 'planAll') { for (const v of unplanned) { v.posts = planPosts(v); await save('videos', v); } posts(el, main); return; }
    const d = e.target.dataset; const r = rows[+(d.pp ?? d.pd ?? d.pe ?? d.ph ?? d.pc)]; if (!r) return;
    if (d.pc != null) { const { copyText } = await import('../util.js'); copyText(r.p.caption); return; }
    if (d.pe != null) await editPost(r.v, r.p);
    if (d.pp != null) await postNow(r.v, r.p);
    if (d.pd != null) await markPosted(r.v, r.p);
    if (d.ph != null) { r.p.status = r.p.status === 'held' ? (r.p.approved ? 'approved' : 'planned') : 'held'; r.p.edited = true; await save('videos', r.v); toast(r.p.status === 'held' ? 'On hold: it will not post' : 'Back in the plan'); }
    posts(el, main);
  };
}
function log(el) {
  const rows = [...S.uploads].sort((a, b) => b.at - a.at);
  // Exported files of videos that are already published can be removed to free space; the script and project stay.
  const done = S.videos.filter((v) => ['published', 'scheduled'].includes(v.stage) && v.exportBlobId); const mb = Math.round(done.reduce((t, v) => t + (v.exportMeta?.size || 0), 0) / 1e6);
  const free = done.length ? `<div class="card row" style="margin-bottom:10px"><div class="sp"><b>Free up space</b><div class="dim small">${done.length} uploaded video${done.length > 1 ? 's still keep their' : ' still keeps its'} exported file on this device (about ${mb} MB). The script, project and thumbnail stay.</div></div><button id="freeup">Remove ${done.length > 1 ? 'these files' : 'this file'}</button></div>` : '';
  setTimeout(() => { const b = $('#freeup'); if (b) b.onclick = async () => { if (!(await confirmBox('Remove exported files?', `${done.length} exported file${done.length > 1 ? 's' : ''} of published videos will be deleted from this device. You can export again from the Studio.`, 'Remove', true))) return; for (const v of done) { await blobDel(v.exportBlobId); v.exportBlobId = ''; await save('videos', v); } toast('Space freed'); log(el); }; });
  el.innerHTML = free + (rows.length ? `<div class="scroll"><table><thead><tr><th>When</th><th>Channel</th><th>Title</th><th>Status</th><th>Link</th></tr></thead><tbody>${rows.map((u) => `<tr><td>${new Date(u.at).toLocaleString()}</td><td>${esc(u.channel)}</td><td>${esc(u.title)}<div class="dim" style="font-size:12px">${esc(u.notes || '')}</div></td><td>${esc(u.status)}${u.publishAt ? '<br>' + esc(u.publishAt) : ''}</td><td><a href="https://youtu.be/${encodeURIComponent(u.ytId)}" target="_blank" rel="noopener">Open</a></td></tr>`).join('')}</tbody></table></div><p class="dim">If your Google Cloud project has not been audited yet, YouTube keeps API uploads private: switch them to public in YouTube Studio.</p>` : '<div class="empty">No uploads yet.</div>');
}

// ---------- autopilot ----------
// The script shape for a brand: the daily recap for Dawn, the two-friends story for business brands' long videos.
const tplKey = templateFor;
// Unused ideas for a brand and format, best first: priority, then demand score.
const ideasLeft = (ch, fmt) => S.ideas.filter((i) => i.channelId === ch.id && !i.used && (i.format || 'short') === fmt).sort((a, b) => ((b.priority || 0) * 1000 + (b.demand?.score || 0)) - ((a.priority || 0) * 1000 + (a.demand?.score || 0)));
async function autopilot(main) {
  const today = localDate(); const plan = [];
  for (const ch of S.channels.filter((c) => c.status !== 'paused')) for (const fmt of ['long', 'short']) {
    const want = +(fmt === 'long' ? ch.dailyLong : ch.dailyShort) || 0;
    const have = S.videos.filter((v) => v.channelId === ch.id && v.format === fmt && (v.publishAt || '').startsWith(today)).length;
    for (let i = have; i < want; i++) plan.push({ ch, fmt });
  }
  if (!plan.length) return toast('Today is already planned for every brand');
  const body = `<p>For each brand, Autopilot takes the top idea from the idea bank, ${aiReady() ? 'drafts the script with your AI key' : 'starts the script from your template (you fill in the words)'}, ${aiReady() ? 'makes the voices, builds the video and exports it' : 'and puts it in a free slot'}. Uploading still waits for your press.</p>
    <table><tbody>${plan.map(({ ch, fmt }) => `<tr><td>${esc(ch.name)}</td><td>${fmt}</td><td>${ideasLeft(ch, fmt).length ? esc(ideasLeft(ch, fmt)[0].idea) : '<span class="dim">no idea in the bank: a blank video</span>'}</td></tr>`).join('')}</tbody></table>
    <p class="dim">Keep this app open while it works. Your own review of every script is still the step that makes a video original.</p>`;
  if (!(await confirmBox(`Make ${plan.length} video${plan.length > 1 ? 's' : ''} for today?`, body, 'Start'))) return;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = `<div class="modal"><h2>Autopilot</h2><div class="bar" style="height:12px"><i id="ab" style="width:0%"></i></div><pre id="al" style="max-height:300px;overflow:auto"></pre></div>`; document.body.appendChild(wrap);
  const say = (t) => { $('#al', wrap).textContent += t + '\n'; };
  const { voiceFor } = await import('./writer.js');
  let k = 0;
  for (const { ch, fmt } of plan) {
    const idea = ideasLeft(ch, fmt)[0]; const slot = nextSlot(ch, fmt, new Date(Math.max(Date.now() + 30 * 60000, new Date(today + 'T00:00').getTime())));
    const v = newVideo({ channelId: ch.id, format: fmt, title: idea?.idea || '', keyword: idea?.keyword || '', angle: idea?.angle || '', stage: 'script', publishAt: slot ? localDT(slot) : '' });
    if (idea) { idea.used = v.id; await save('ideas', idea); }
    say(`${ch.name} · ${fmt}: ${v.title || 'blank video'}${slot ? ' · slot ' + slot.toLocaleString() : ''}`);
    try {
      if (aiReady() && v.title) {
        const r = await draftScript(v, ch, tplKey(ch, fmt)); v.scenes = (r.scenes || []).map((s) => ({ id: uid('s_'), vo: s.vo || '', screen: s.screen || '', visual: s.visual || 'text', country: s.country || '', country2: s.country2 || '', sfx: s.sfx || 'none' })); v.titles = r.titles || []; v.sources = r.sources; say('  script drafted');
        await save('videos', v); await voiceFor(v.scenes, v); say('  voices made');
        const p = await buildProject(v, ch); await save('projects', p); v.projectId = p.id; say('  video built');
        const res = await exportVideo(p, { onProgress: (e) => ($('#ab', wrap).style.width = Math.round((k + e.p) / plan.length * 100) + '%') });
        const id = uid('x_'); await blobSet(id, res.blob); v.exportBlobId = id; v.exportMeta = { size: res.blob.size, ext: res.ext, container: res.container, vcodec: res.vcodec, acodec: res.acodec, w: res.w, h: res.h, dur: res.dur, at: Date.now() }; v.stage = 'thumbnail'; say(`  exported ${fmtBytes(res.blob.size)}`);
        await save('videos', v); await draftThumb(v, say);
      } else {
        const tpl = SCRIPT_TEMPLATES[tplKey(ch, fmt)]; v.scenes = tpl.map(([n, d, vis]) => ({ id: uid('s_'), vo: '', placeholder: `${n}: ${d}`, visual: vis, sfx: 'none' })); say('  template ready for your words');
      }
    } catch (e) { say('  stopped: ' + e.message); }
    await save('videos', v); k++; $('#ab', wrap).style.width = Math.round(k / plan.length * 100) + '%';
  }
  say('Done. Review each video in the Writer, then upload from "Ready to upload".');
  const close = document.createElement('button'); close.className = 'pri'; close.textContent = 'Close'; close.onclick = () => { wrap.remove(); render(main); }; $('.modal', wrap).appendChild(close);
}

// Plan the week: every free posting time in the next 7 days gets the brand's best unused idea,
// with the script template ready for your words. Nothing is written, voiced or posted.
async function planWeek(main) {
  const now = new Date(Date.now() + 20 * 60000); const plan = []; const usedIdeas = new Set();
  for (const ch of S.channels.filter((c) => c.status !== 'paused')) {
    const busy = taken(ch);
    for (let d = 0; d < 7; d++) {
      const day = new Date(); day.setDate(day.getDate() + d);
      for (const fmt of ['long', 'short']) for (const slot of slotsOn(ch, day, fmt)) {
        if (slot <= now || busy.has(slot.getTime())) continue;
        const idea = ideasLeft(ch, fmt).find((i) => !usedIdeas.has(i.id)); if (!idea) continue;
        usedIdeas.add(idea.id); plan.push({ ch, fmt, slot, idea });
      }
    }
  }
  if (!plan.length) return toast('Every free posting time this week is planned, or the idea bank is empty for it');
  plan.sort((a, b) => a.slot - b.slot);
  const body = `<p>Each free posting time in the next 7 days gets the best unused idea for that brand, with its script template ready for your words. Nothing is written, voiced, uploaded or posted.</p>
    <div class="scroll" style="max-height:50vh"><table><tbody>${plan.map(({ ch, fmt, slot, idea }) => `<tr><td>${slot.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(ch.name)}</td><td>${fmt === 'long' ? 'Long' : 'Short'}</td><td>${esc(idea.idea)}</td></tr>`).join('')}</tbody></table></div>`;
  if (!(await confirmBox(`Plan ${plan.length} video${plan.length > 1 ? 's' : ''} this week?`, body, 'Plan them'))) return;
  const batch = uid('plan_'); S.settings.lastPlan = batch; const { saveSettings } = await import('../store.js'); await saveSettings();
  for (const { ch, fmt, slot, idea } of plan) {
    const v = newVideo({ channelId: ch.id, format: fmt, title: idea.idea, keyword: idea.keyword || '', angle: idea.angle || '', stage: 'script', publishAt: localDT(slot), planBatch: batch });
    v.scenes = SCRIPT_TEMPLATES[tplKey(ch, fmt)].map(([n, d, vis]) => ({ id: uid('s_'), vo: '', placeholder: `${n}: ${d}`, visual: vis, sfx: 'none' }));
    idea.used = v.id; await save('ideas', idea); await save('videos', v);
  }
  toast(`${plan.length} videos planned. Open each one in the Writer to write it.`, 6000); tab = 'cal'; render(main);
}
