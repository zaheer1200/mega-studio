// Home: what to do today, setup progress, quick actions, every brand's schedule and the payout bar.
import { esc, localDate, localDT, parseLocalDT, uid } from '../util.js';
import { S, channelOf, STAGE_LABEL } from '../store.js';
import { YPP, TIPS, scenesFor, templateFor } from '../knowledge.js';
import { go } from '../app.js';
const slotsOn = (ch, day, format) => (ch.slots?.[format === 'long' ? 'long' : 'short'] || []).map((hm) => { const [h, m] = hm.split(':').map(Number); const d = new Date(day); d.setHours(h, m, 0, 0); return d; });
import { dueNow, allPosts } from '../platforms.js';
import { setupChecks, pmark } from './connect.js';

// The idea to use next for a brand: highest priority first, then the best demand score, matching the slot's format when possible.
const topIdea = (chId, format) => {
  const left = S.ideas.filter((i) => i.channelId === chId && !i.used);
  const rank = (i) => (i.priority || 0) * 1000 + (i.demand?.score || 0);
  const same = left.filter((i) => (i.format || 'short') === format);
  return (same.length ? same : left).sort((a, b) => rank(b) - rank(a))[0];
};
const hello = (h) => (h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

export async function render(main) {
  const today = localDate(); const now = new Date();
  // Device storage: warn before it fills up, since videos are kept on this device.
  const est = await navigator.storage?.estimate?.().catch(() => null); const full = est?.quota ? est.usage / est.quota : 0;
  const afterFeb = now >= new Date(YPP.after.from); const bar = afterFeb ? YPP.after : YPP.before;
  const allTips = Object.entries(TIPS).flatMap(([k, a]) => a.map((t) => [k, t]));
  const tip = allTips[Math.floor(now.getTime() / 864e5) % allTips.length];
  const open = S.videos.filter((v) => !['published', 'scheduled'].includes(v.stage));
  const next = [...open].sort((a, b) => (a.publishAt || '9').localeCompare(b.publishAt || '9')).slice(0, 6);
  const step = (v) => ({ idea: 'Write the script', script: 'Make the voice', voice: 'Build the video', edit: 'Export the video', thumbnail: 'Make the thumbnail', ready: 'Upload or post' }[v.stage]);
  const checks = setupChecks(); const left = checks.filter((c) => !c.done);
  const week = new Date(now.getTime() + 7 * 864e5);
  // A US-audience brand whose posting times land in the New York night or early morning.
  const nyAt = (hm) => { const [h, m] = hm.split(':').map(Number); const d = new Date(); d.setHours(h, m || 0, 0, 0); return +d.toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }); };
  const offHours = S.channels.find((c) => !c.usTimesAsked && c.status !== 'paused' && c.yt !== false && /\bUS\b/.test(c.audience || '') && [...(c.slots?.long || []), ...(c.slots?.short || [])].some((hm) => { const h = nyAt(hm); return h < 10 || h > 22; }));
  const noFriends = S.channels.find((c) => c.status !== 'paused' && templateFor(c, 'long') === 'story' && !c.brand?.charA);
  const scheduled = S.videos.filter((v) => v.publishAt && parseLocalDT(v.publishAt) >= now && parseLocalDT(v.publishAt) <= week).length;
  // This week's goal: each active brand's daily videos times 7, against videos ready, scheduled or published for this Monday to Sunday.
  const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); const sun = new Date(mon); sun.setDate(sun.getDate() + 7);
  const goal = S.channels.filter((c) => c.status !== 'paused').reduce((n, c) => n + ((+c.dailyLong || 0) + (+c.dailyShort || 0)) * 7, 0);
  const made = S.videos.filter((v) => ['ready', 'scheduled', 'published'].includes(v.stage) && v.publishAt && parseLocalDT(v.publishAt) >= mon && parseLocalDT(v.publishAt) < sun).length;
  const posts = allPosts().filter(({ p }) => (p.at || '').startsWith(today));
  const due = dueNow(90);
  const connected = S.channels.filter((c) => c.yt !== false && c.ytChannelId).length + S.accounts.filter((a) => a.status !== 'paused' && a.method === 'api' && (a.igId || a.pageId)).length;

  main.innerHTML = `
  <div class="hero"><div><p class="dim">${now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hello(now.getHours())}</h1></div><span class="sp"></span>
    <button class="pri lg" data-go="ideas">+ New video</button><button class="lg" data-go="queue">Open the queue</button></div>
  ${[() => (offHours ? `<div class="card install-card"><div class="sp"><b>${esc(offHours.name)} posts while most of the US sleeps</b><div class="dim small">${esc([...(offHours.slots.long || []), ...(offHours.slots.short || [])].map((hm) => `${hm} here is ${nyAt(hm)}:00 in New York`).join(', '))}. Use US times moves them to the US afternoon and evening, when most US viewers are awake.</div></div><button class="pri" data-ust="${offHours.id}">Use US times</button><button class="ghost" data-ustx="${offHours.id}">Keep mine</button></div>` : ''), () => (noFriends ? `<div class="card install-card"><div class="sp"><b>${esc(noFriends.name)} has no friend pictures yet</b><div class="dim small">Two-friends videos show each friend while they talk. Use two simple drawn friends now, or add your own pictures in Brands.</div></div><button class="pri" data-drawn="${noFriends.id}">Use drawn friends</button></div>` : ''), () => (full > 0.8 ? `<div class="card install-card" style="border-color:var(--warn)"><div class="sp"><b>This device's storage is ${Math.round(full * 100)}% full</b><div class="dim small">Save a backup, then free space in Queue, Upload log, which removes the exported files of videos you have already uploaded.</div></div><a class="btn" href="#settings">Back up</a></div>` : ''), () => (S.settings.seenNews !== 'dec27f' ? `<div class="card install-card news"><div class="sp"><b>New in Mega Studio</b><div class="dim small">Drawn cartoon friends that talk, with names and a show-style desk. Queue &gt; Ready to upload &gt; Make written videos makes voices, videos, files and draft thumbnails in one go. Drag and drop in Queue, Add to my calendar, and Which pillars work in Analytics. Guide has a two-friends video step by step.</div></div><a class="btn" href="#trends">See Trends</a><button class="ghost sm" id="newsx">Got it</button></div>` : ''), () => (left.length && !S.settings.setupDone ? `<div class="card setup-card"><div class="ring" style="--p:${Math.round((checks.length - left.length) / checks.length * 100)}"><b>${checks.length - left.length}/${checks.length}</b></div><div class="sp"><h3>Finish setting up</h3><p class="dim">Next: ${esc(left[0].label)}</p></div><button class="pri" data-go="setup-${left[0].step}">Continue</button></div>` : ''), () => (S.videos.length + S.ideas.length > 3 && Date.now() - (S.settings.lastBackup || 0) > 7 * 864e5 ? `<div class="card install-card"><div class="sp"><b>Save a backup of your work</b><div class="dim small">${S.settings.lastBackup ? 'Last one was ' + Math.round((Date.now() - S.settings.lastBackup) / 864e5) + ' days ago.' : 'You have not saved one yet.'} It keeps scripts, ideas and plans safe if this device is lost.</div></div><a class="btn" href="#settings">Back up</a></div>` : ''), () => (matchMedia('(display-mode: standalone)').matches || S.settings.hideInstall ? '' : `<div class="card install-card"><div class="sp"><h3 style="margin:0">Install Mega Studio on this phone or computer</h3><p class="dim small" style="margin:4px 0 0">${window.__install ? 'One tap adds it to your home screen. It opens full screen and works offline.' : /iPhone|iPad/.test(navigator.userAgent) ? 'In Safari, tap Share, then Add to Home Screen.' : 'In Chrome, open the menu (three dots), then Install app or Add to Home screen.'}</p></div>${window.__install ? '<button class="pri" id="inst">Install</button>' : ''}<button class="ghost sm" id="instx">Hide</button></div>`)].map((f) => f()).find(Boolean) || ''}
  <div class="stats">
    <div class="stat"><span>In progress</span><b>${open.length}</b></div>
    <div class="stat"><span>Scheduled this week</span><b>${scheduled}</b></div>
    ${goal ? `<button class="stat" data-go="queue" title="Videos ready, scheduled or published for this Monday to Sunday, against your brands' daily targets"><span>Week goal</span><b>${made} of ${goal}</b><i class="goalbar"><i style="width:${Math.min(100, Math.round(made / goal * 100))}%"></i></i></button>` : ''}
    <div class="stat"><span>Posts planned today</span><b>${posts.length}</b></div>
    <button class="stat" data-go="connect"><span>Accounts connected</span><b>${connected}</b></button>
  </div>
  ${due.length ? `<div class="card due"><h3>${due.length} post${due.length > 1 ? 's are' : ' is'} due now</h3>${due.map(({ v, p, acc }) => `<div class="lrow">${pmark(acc?.platform || 'other', 28)}<div class="sp"><b>${esc(v.title)}</b><small>${esc(acc?.name || '')} · ${esc(p.at.slice(11))}</small></div></div>`).join('')}<button class="pri sm" data-go="queue-posts">Open the posts</button></div>` : ''}
  <div class="quick">${[['trends', 'See what is trending', 'YouTube, Shorts, Reddit, searches'], ['writer', 'Write a script', 'Hooks, titles and checks'], ['studio', 'Open the Studio', 'Edit and export'], ['thumbs', 'Make a thumbnail', 'Templates per brand'], ['connect', 'Connect accounts', 'YouTube, Instagram and more']].map(([r, t, d]) => `<button class="qa" data-go="${r}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
  <h2>Today for each brand</h2>
  <div class="grid">${S.channels.filter((c) => c.status !== 'paused').map((ch) => {
    const yt = ch.yt !== false;
    const slots = [...slotsOn(ch, now, 'long').map((s) => [s, yt ? 'Long video' : 'Video']), ...slotsOn(ch, now, 'short').map((s) => [s, yt ? 'Short' : 'Video'])].sort((a, b) => a[0] - b[0]);
    const vids = S.videos.filter((v) => v.channelId === ch.id && (v.publishAt || '').startsWith(today));
    const accs = S.accounts.filter((a) => a.brandId === ch.id && a.status !== 'paused');
    const st = ch.stats || {}; const pct = (a, b) => Math.min(100, (a || 0) / b * 100);
    return `<div class="card bcard" style="--bc:${esc(ch.color)}"><div class="row"><h3>${esc(ch.name)}</h3><span class="sp"></span><span class="marks">${yt ? pmark('youtube', 22) : ''}${accs.map((a) => pmark(a.platform, 22)).join('')}</span></div>
      <p class="dim small">${esc(ch.niche)}</p>
      ${(() => { const n = S.ideas.filter((i) => i.channelId === ch.id && !i.used).length; return n < 5 ? `<p class="small" style="margin:4px 0"><span class="warn-t">${n ? `Only ${n} idea${n > 1 ? 's' : ''} left` : 'No ideas left'}</span> · <a href="#trends">Find more in Trends</a></p>` : ''; })()}
      ${slots.map(([s, f]) => { const v = vids.find((x) => parseLocalDT(x.publishAt).getTime() === s.getTime()); return `<div class="slotrow"><b>${s.toTimeString().slice(0, 5)}</b><span class="dim">${f}</span><span class="sp"></span>${v ? `<a href="#writer-${v.id}">${esc(v.title || '(untitled)')}</a> <span class="pill">${STAGE_LABEL[v.stage]}</span>` : s > now && topIdea(ch.id, f === 'Long video' ? 'long' : 'short') ? `<button class="sm" data-fill="${ch.id}|${localDT(s)}|${f === 'Long video' ? 'long' : 'short'}" title="${esc(topIdea(ch.id, f === 'Long video' ? 'long' : 'short').idea)}">Use top idea</button>` : '<span class="mute">Free</span>'}</div>`; }).join('') || '<p class="dim small">No posting time set.</p>'}
      ${yt ? `<details class="payout"><summary>YouTube payout progress</summary>
        <div class="pbar"><span>Subscribers ${(st.subs || 0).toLocaleString()} / ${bar.subs.toLocaleString()}</span><div class="bar"><i style="width:${pct(st.subs, bar.subs)}%"></i></div></div>
        <div class="pbar"><span>Watch hours ${(st.hours || 0).toLocaleString()} / ${bar.hours.toLocaleString()}</span><div class="bar"><i style="width:${pct(st.hours, bar.hours)}%;background:var(--acc2)"></i></div></div>
        <div class="pbar"><span>or Shorts views ${(st.shortsViews || 0).toLocaleString()} / ${bar.shorts / 1e6}M</span><div class="bar"><i style="width:${pct(st.shortsViews, bar.shorts)}%;background:var(--blue)"></i></div></div>
        <small class="dim">${afterFeb ? 'Rules from 1 Feb 2027' : 'Rules until 31 Jan 2027'}</small></details>` : ''}
    </div>`;
  }).join('')}</div>
  <h2>Next steps</h2>
  ${next.length ? `<div class="list">${next.map((v) => `<button class="litem" data-v="${v.id}"><span class="stage s-${v.stage}">${esc(STAGE_LABEL[v.stage])}</span><div class="sp"><b>${esc(v.title || '(untitled)')}</b><small>${esc(step(v) || '')} · ${esc(channelOf(v)?.name || '')}</small></div><span class="dim small">${v.publishAt ? parseLocalDT(v.publishAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</span></button>`).join('')}</div>` : '<div class="empty"><b>Nothing in progress</b><br>Press New video, or let Autopilot in the Queue fill today\'s slots.</div>'}
  <div class="card tip"><span class="pill">${esc(tip[0])}</span><p>${esc(tip[1])}</p></div>`;
  main.querySelector('#inst') && (main.querySelector('#inst').onclick = async () => { await window.__install.prompt(); });
  main.querySelector('#instx') && (main.querySelector('#instx').onclick = async () => { S.settings.hideInstall = true; const { saveSettings } = await import('../store.js'); await saveSettings(); render(main); });
  main.querySelector('#newsx') && (main.querySelector('#newsx').onclick = async () => { S.settings.seenNews = 'dec27f'; const { saveSettings } = await import('../store.js'); await saveSettings(); render(main); });
  main.onclick = async (e) => {
    const ut = e.target.closest('[data-ust], [data-ustx]'); if (ut) { const { save } = await import('../store.js'); const { nyHour, toast } = await import('../util.js');
      if (ut.dataset.ust) { const c = S.channels.find((x) => x.id === ut.dataset.ust); const L = (c.slots.long || []).map(() => nyHour(14)); const Sh = (c.slots.short || []).map((_, i) => nyHour([12, 18, 20][i] || 12)); if (L.concat(Sh).every(Boolean)) { c.slots = { long: L, short: Sh }; await save('channels', c); toast(`${c.name} now posts at ${L.concat(Sh).join(', ')} your time`, 5000); } }
      const cb = S.channels.find((x) => x.id === (ut.dataset.ust || ut.dataset.ustx)); if (cb) { cb.usTimesAsked = true; await save('channels', cb); } render(main); return; }
    const dr = e.target.closest('[data-drawn]'); if (dr) { const c = S.channels.find((x) => x.id === dr.dataset.drawn); if (!c) return; dr.disabled = true;
      const { drawnFriends } = await import('../friends.js'); const { blobSet } = await import('../db.js'); const { save } = await import('../store.js'); const fr = await drawnFriends(c.brand?.accent || c.color || '#22c55e');
      c.brand = { ...(c.brand || {}) }; for (const k of ['A', 'B', 'Ao', 'Bo']) { const id = uid('img_'); await blobSet(id, fr[k]); c.brand['char' + k] = id; } c.brand.charDrawn = true; await save('channels', c);
      const { toast } = await import('../util.js'); toast(`${c.name} now has two drawn friends. Name them in Brands.`, 5000); render(main); return; }
    const g = e.target.closest('[data-go]'); if (g) { const [r, a] = g.dataset.go.split('-'); go(r, a); return; }
    const v = e.target.closest('[data-v]'); if (v) { go('writer', v.dataset.v); return; }
    const f = e.target.closest('[data-fill]'); if (f) fill(...f.dataset.fill.split('|'));
  };
}

// One press: the brand's best unused idea becomes a video planned for that slot, and the Writer opens.
async function fill(chId, at, format) {
  const i = topIdea(chId, format); if (!i) return;
  const { save, newVideo } = await import('../store.js');
  const v = newVideo({ channelId: chId, title: i.idea, keyword: i.keyword || '', angle: i.angle || '', format, stage: 'script', publishAt: at, notes: i.demand ? `Demand score ${i.demand.score} when checked.` : '' });
  v.scenes = scenesFor(S.channels.find((c) => c.id === chId), format, uid);
  await save('videos', v); i.used = v.id; await save('ideas', i);
  go('writer', v.id);
}
