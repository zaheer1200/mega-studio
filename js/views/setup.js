// Setup guide: six short steps that take a new user from an empty app to connected accounts.
// Every step can be skipped and opened again later from Home or the More menu.
import { $, esc, toast } from '../util.js';
import { S, save, byId, newChannel, newAccount, saveSettings, remove } from '../store.js';
import { PLATFORMS } from '../platforms.js';
import { ORDER, pmark, platformState, connectPlatform, setupChecks } from './connect.js';
import { go } from '../app.js';

const STEPS = ['Welcome', 'Your brands', 'Where they post', 'YouTube', 'Instagram and Facebook', 'Posting times', 'Done'];
let step = 0;

export async function render(main, arg) {
  if (arg != null && !Number.isNaN(+arg)) step = Math.max(0, Math.min(STEPS.length - 1, +arg));
  main.className = 'setup-main';
  const draw = () => {
    const checks = setupChecks(); const done = checks.filter((c) => c.done).length;
    main.innerHTML = `<div class="wiz">
      <aside class="wiz-side"><div class="wiz-title">Set up Mega Studio</div><div class="wiz-prog"><i style="width:${Math.round(done / checks.length * 100)}%"></i></div><small class="dim">${done} of ${checks.length} things ready</small>
        <ol>${STEPS.map((t, i) => `<li class="${i === step ? 'on' : ''} ${i < step ? 'past' : ''}" data-step="${i}"><span>${i + 1}</span>${esc(t)}</li>`).join('')}</ol>
        <button class="ghost sm" id="wclose">Close the guide</button></aside>
      <section class="wiz-body"><div class="wiz-count dim">Step ${step + 1} of ${STEPS.length}</div><div id="wpane"></div>
        <div class="wiz-nav">${step ? '<button id="wback">Back</button>' : ''}<span class="sp"></span>${step < STEPS.length - 1 ? `<button class="ghost" id="wskip">Skip</button><button class="pri" id="wnext">${step ? 'Next' : 'Start'}</button>` : '<button class="pri" id="wfinish">Go to Home</button>'}</div></section></div>`;
    panes[step]($('#wpane'), draw);
    $('#wnext') && ($('#wnext').onclick = () => { step++; draw(); main.scrollTop = 0; });
    $('#wskip') && ($('#wskip').onclick = () => { step++; draw(); });
    $('#wback') && ($('#wback').onclick = () => { step--; draw(); });
    $('#wfinish') && ($('#wfinish').onclick = finish);
    $('#wclose').onclick = () => go('home');
    main.querySelector('.wiz-side ol').onclick = (e) => { const li = e.target.closest('[data-step]'); if (li) { step = +li.dataset.step; draw(); } };
  };
  draw();
}
async function finish() { S.settings.setupDone = true; await saveSettings(); step = 0; go('home'); }

const panes = [
  // 0 welcome
  (el) => { el.innerHTML = `<h1>Welcome to Mega Studio</h1><p class="lead">One free app for every channel: find ideas, write, edit, make thumbnails, and post to YouTube, Instagram and your other accounts at the right time.</p>
    <div class="feat">${[['research', 'Find ideas', 'Trends and breakout videos in your niche.'], ['writer', 'Write', 'Scripts, titles and descriptions with checks.'], ['studio', 'Edit', 'Timeline, maps, captions, voice and sound effects.'], ['queue', 'Post', 'One plan for every account, posted on your press.']].map(([i, t, d]) => `<div class="fcard"><b>${t}</b><span class="dim">${d}</span></div>`).join('')}</div>
    <p class="dim">This takes about ten minutes. You can skip any step and come back from Home. Nothing is ever posted until you press Post or Upload.</p>`; },
  // 1 brands
  (el, draw) => {
    el.innerHTML = `<h1>Your brands</h1><p class="lead">A brand is one project, like a YouTube channel or an Instagram page, with its own look, voice and posting times.</p>
      <div class="blist">${S.channels.map((c) => `<div class="brow"><input type="color" data-c="${c.id}" value="${esc(c.color)}" aria-label="Colour"><div class="sp"><input data-n="${c.id}" value="${esc(c.name)}" aria-label="Name"><input data-ni="${c.id}" value="${esc(c.niche)}" placeholder="What it is about" aria-label="Niche"></div>
        <label class="row" style="font-size:13px"><input type="checkbox" data-yt="${c.id}" ${c.yt !== false ? 'checked' : ''}> Has a YouTube channel</label><button class="sm ghost" data-del="${c.id}" aria-label="Remove ${esc(c.name)}">Remove</button></div>`).join('')}</div>
      <button id="badd">+ Add a brand</button>`;
    el.oninput = el.onchange = async (e) => { const d = e.target.dataset; const id = d.c || d.n || d.ni || d.yt; if (!id) return; const c = byId('channels', id);
      if (d.c) c.color = e.target.value; if (d.n) c.name = e.target.value; if (d.ni) c.niche = e.target.value; if (d.yt) c.yt = e.target.checked; await save('channels', c); };
    el.onclick = async (e) => { if (e.target.id === 'badd') { await save('channels', newChannel({ name: 'New brand' })); draw(); } const del = e.target.dataset.del; if (del && S.channels.length > 1) { await remove('channels', del); draw(); } };
  },
  // 2 where they post
  (el, draw) => {
    const P = ORDER.filter((k) => k !== 'youtube');
    el.innerHTML = `<h1>Where does each brand post?</h1><p class="lead">Tick every app a brand uses. The app then plans each video for those accounts.</p>
      <div class="scroll"><table class="matrix"><thead><tr><th></th><th>${pmark('youtube', 28)}<small>YouTube</small></th>${P.map((k) => `<th>${pmark(k, 28)}<small>${esc(PLATFORMS[k].label)}</small></th>`).join('')}</tr></thead>
      <tbody>${S.channels.map((c) => `<tr><td><span class="dot" style="background:${esc(c.color)}"></span> <b>${esc(c.name)}</b></td><td><input type="checkbox" data-ytb="${c.id}" ${c.yt !== false ? 'checked' : ''} aria-label="${esc(c.name)} on YouTube"></td>${P.map((k) => { const a = S.accounts.find((x) => x.brandId === c.id && x.platform === k); return `<td><input type="checkbox" data-b="${c.id}" data-p="${k}" ${a && a.status !== 'paused' ? 'checked' : ''} aria-label="${esc(c.name)} on ${esc(PLATFORMS[k].label)}"></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    el.onchange = async (e) => { const d = e.target.dataset;
      if (d.ytb) { const c = byId('channels', d.ytb); c.yt = e.target.checked; await save('channels', c); return; }
      if (!d.b) return; const c = byId('channels', d.b); let a = S.accounts.find((x) => x.brandId === d.b && x.platform === d.p);
      if (e.target.checked) { a = a || newAccount({ platform: d.p, brandId: d.b, name: `${c.name} on ${PLATFORMS[d.p].label}`, formats: ['short', 'teaser'], slots: [(c.slots.short || [])[0] || '19:00'], method: 'share' }); a.status = 'active'; await save('accounts', a); }
      else if (a) { a.status = 'paused'; await save('accounts', a); } };
  },
  // 3 YouTube
  (el, draw) => {
    const st = platformState('youtube');
    el.innerHTML = `<h1>Connect YouTube</h1><p class="lead">Press Continue with Google and pick the Google account that owns the channel. You come straight back here.</p>
      ${st.rows.length ? `<div class="clist">${st.rows.map((r) => `<div class="lrow roomy">${pmark('youtube', 36)}<div class="sp"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div>${r.ok ? '<span class="tick">✓</span>' : ''}<button class="${r.ok ? '' : 'pri'}" data-yt="${r.brand.id}">${r.ok ? 'Sign in again' : 'Continue with Google'}</button></div>`).join('')}</div>` : '<div class="empty">None of your brands has a YouTube channel. Skip this step.</div>'}
      ${S.settings.oauthClientId ? '' : '<div class="note">First the app needs your free Google project (one time). <button class="sm" id="gproj">Set it up</button></div>'}`;
    el.onclick = async (e) => { if (e.target.id === 'gproj') { await connectPlatform('youtube', null, draw); return; } const id = e.target.dataset.yt; if (!id) return;
      if (!S.settings.oauthClientId) return connectPlatform('youtube', null, draw);
      const { signInRedirect } = await import('../youtube.js'); try { signInRedirect(id, '', 'setup-3'); } catch (er) { toast(er.message, 6000); } };
  },
  // 4 Meta
  (el, draw) => {
    const ig = platformState('instagram'), fb = platformState('facebook');
    el.innerHTML = `<h1>Connect Instagram and Facebook</h1><p class="lead">Instagram Reels and Facebook Page Reels post straight from the app once these are connected. Until then they post with Share, one tap in the Instagram or Facebook app.</p>
      <div class="pgrid two">${[['instagram', ig], ['facebook', fb]].map(([k, st]) => `<section class="pcard"><div class="pc-head">${pmark(k)}<div class="sp"><h3>${esc(PLATFORMS[k].label)}</h3><p class="dim">${esc(st.label)}</p></div></div>
        ${st.rows.length ? `<ul class="pc-list">${st.rows.map((r) => `<li><span class="dot" style="background:${esc(r.brand?.color || '#888')}"></span><div class="sp"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div>${r.ok ? '<span class="tick">✓</span>' : ''}</li>`).join('')}</ul>` : `<p class="pc-empty">No ${esc(PLATFORMS[k].label)} account ticked in step 3.</p>`}
        <div class="pc-foot"><button class="pri" data-c="${k}">Connect ${esc(PLATFORMS[k].label)}</button></div></section>`).join('')}</div>
      <p class="dim" style="font-size:13px">TikTok, Threads, X, WhatsApp and LinkedIn need nothing here: they post with Share from your phone.</p>`;
    el.onclick = async (e) => { const k = e.target.dataset.c; if (k) await connectPlatform(k, null, () => draw()); };
  },
  // 5 times
  (el) => {
    const active = S.accounts.filter((a) => a.status !== 'paused');
    el.innerHTML = `<h1>Posting times</h1><p class="lead">When should each account post? Use your audience's busiest hours. Separate several times with commas.</p>
      ${S.channels.map((c) => `<div class="tblock"><h3><span class="dot" style="background:${esc(c.color)}"></span> ${esc(c.name)}</h3>
        ${c.yt !== false ? `<div class="trow">${pmark('youtube', 26)}<span class="sp">YouTube long videos</span><input data-cl="${c.id}" value="${esc((c.slots.long || []).join(', '))}" placeholder="18:00"></div><div class="trow">${pmark('youtube', 26)}<span class="sp">YouTube Shorts</span><input data-cs="${c.id}" value="${esc((c.slots.short || []).join(', '))}" placeholder="12:00, 20:00"></div>` : `<div class="trow"><span class="sp">Daily video time</span><input data-cs="${c.id}" value="${esc((c.slots.short || []).join(', '))}" placeholder="20:00"></div>`}
        ${active.filter((a) => a.brandId === c.id).map((a) => `<div class="trow">${pmark(a.platform, 26)}<span class="sp">${esc(a.name)}</span><input data-a="${a.id}" value="${esc((a.slots || []).join(', '))}" placeholder="19:00"></div>`).join('')}</div>`).join('')}`;
    const parse = (v) => v.split(',').map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0'));
    el.onchange = async (e) => { const d = e.target.dataset;
      if (d.cl || d.cs) { const c = byId('channels', d.cl || d.cs); c.slots[d.cl ? 'long' : 'short'] = parse(e.target.value); await save('channels', c); }
      if (d.a) { const a = byId('accounts', d.a); a.slots = parse(e.target.value); await save('accounts', a); }
      S.settings.timesSet = true; await saveSettings(); toast('Saved'); };
    if (!S.settings.timesSet) { S.settings.timesSet = true; saveSettings(); }
  },
  // 6 done
  (el) => {
    const checks = setupChecks();
    el.innerHTML = `<h1>You're set</h1><p class="lead">Here is what is ready. Anything left can be done later from Home or Connect.</p>
      <ul class="checklist">${checks.map((c) => `<li class="${c.done ? 'ok' : ''}"><span>${c.done ? '✓' : '○'}</span>${esc(c.label)}${c.done ? '' : ` <button class="sm" data-step="${c.step}">Do it</button>`}</li>`).join('')}</ul>
      <div class="card" style="margin-top:14px"><b>Using a phone and a computer?</b><p class="dim small" style="margin:4px 0 8px">Turn on sync in Settings on both, with the same Google account, and your brands, ideas, scripts and plans stay the same everywhere.</p><a class="btn" href="#settings">Open sync in Settings</a></div>
      <div class="row" style="margin-top:14px"><button id="first">Make my first video</button></div>`;
    el.onclick = (e) => { if (e.target.dataset.step) { step = +e.target.dataset.step; render($('#main')); } if (e.target.id === 'first') { S.settings.setupDone = true; saveSettings(); go('ideas'); } };
  },
];
