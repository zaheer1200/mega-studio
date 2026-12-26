// Connect: one card per platform with a Connect button and a guided flow for each.
// YouTube and Instagram/Facebook post through their official free APIs with the owner's own
// developer apps; TikTok, Threads, X, WhatsApp and LinkedIn post by sharing to the phone's app.
import { $, esc, toast, modal, confirmBox } from '../util.js';
import { S, save, byId, newAccount, saveSettings } from '../store.js';
import { PLATFORMS } from '../platforms.js';
import { signInRedirect, redirectUri, signOut, signedIn } from '../youtube.js';
import { igTokenCheck, igTokenDaysLeft, metaTargets, metaSignedIn, metaSignInRedirect } from '../meta.js';
import { editAccount } from './accounts.js';

export const ORDER = ['youtube', 'instagram', 'facebook', 'tiktok', 'threads', 'x', 'whatsapp', 'linkedin'];
const MARK = { youtube: '▶', instagram: 'IG', facebook: 'f', tiktok: 'TT', threads: '@', x: 'X', whatsapp: 'WA', linkedin: 'in', other: '•' };
const BLURB = {
  youtube: 'Uploads, schedules, thumbnails, playlists and captions, straight from the app.',
  instagram: 'Posts Reels for you at the planned time.',
  facebook: 'Posts and schedules Page Reels.',
  tiktok: 'Sends the video to the TikTok app with the caption copied.',
  threads: 'Sends the video to Threads with the caption copied.',
  x: 'Sends the video to X with the caption copied.',
  whatsapp: 'Sends the video to your WhatsApp channel with the caption copied.',
  linkedin: 'Sends the video to LinkedIn with the caption copied.',
};
export const pmark = (k, size = 44) => { const p = PLATFORMS[k] || PLATFORMS.other; return `<span class="pmark${['threads', 'x'].includes(k) ? ' darkmark' : ''}${k === 'tiktok' ? ' lightmark' : ''}" style="--pc:${esc(p.color)};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px">${MARK[k] || '•'}</span>`; };
const chip = (t, tone = '') => `<span class="chip ${tone}">${esc(t)}</span>`;
const brandSel = (id, sel) => `<select id="${id}">${S.channels.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
const linked = (a) => a.method === 'api' && ((a.platform === 'instagram' && a.igId) || (a.platform === 'facebook' && a.pageId));

// What is set up for a platform, for the cards here, the setup wizard and Home.
export function platformState(k) {
  if (k === 'youtube') {
    const rows = S.channels.filter((b) => b.yt !== false).map((b) => ({ brand: b, name: b.name, sub: b.ytTitle ? 'YouTube: ' + b.ytTitle : 'Not signed in yet', ok: !!b.ytChannelId }));
    const n = rows.filter((r) => r.ok).length;
    return { rows, n, ready: !!S.settings.oauthClientId, label: !S.settings.oauthClientId ? 'Setup needed' : n ? `${n} of ${rows.length} linked` : 'Ready to sign in', tone: n ? 'ok' : 'warn' };
  }
  const accs = S.accounts.filter((a) => a.platform === k && a.status !== 'paused');
  const api = ['instagram', 'facebook'].includes(k);
  const rows = accs.map((a) => ({ acc: a, brand: byId('channels', a.brandId), name: a.name, sub: api ? (linked(a) ? (a.igUsername ? '@' + a.igUsername : a.pageName || 'Linked') + (a.igToken ? ` · token ${igTokenDaysLeft(a) ?? '?'} days, renews itself` : '') : 'Posts by Share until you connect it') : (a.handle || 'Share from your phone'), ok: api ? linked(a) : true }));
  const n = rows.filter((r) => r.ok).length;
  return { rows, n, label: !rows.length ? 'Not added' : api ? (n ? `${n} connected` : 'Not connected') : `${rows.length} added`, tone: !rows.length ? '' : n ? 'ok' : 'warn' };
}

export async function render(main) {
  const draw = () => {
    main.innerHTML = `<div class="view-head"><div><h1>Connect</h1><p class="dim">Connect each account once. Then every video knows where it goes and when. Nothing is posted until you press Post.</p></div><span class="sp"></span><a class="btn" href="#setup">Open the setup guide</a></div>
    <div class="pgrid">${ORDER.map((k) => {
      const P = PLATFORMS[k]; const st = platformState(k);
      return `<section class="pcard">
        <div class="pc-head">${pmark(k)}<div class="sp"><h3>${esc(P.label)}</h3><p class="dim">${esc(BLURB[k])}</p></div>${chip(st.label, st.tone)}</div>
        ${st.rows.length ? `<ul class="pc-list">${st.rows.map((r) => `<li><span class="dot" style="background:${esc(r.brand?.color || '#888')}"></span><div class="sp"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div>${r.ok ? '<span class="tick" title="Connected">✓</span>' : ''}${r.acc ? `<button class="sm ghost" data-manage="${r.acc.id}">Manage</button>` : signedIn(r.brand.id) ? `<button class="sm ghost" data-yout="${r.brand.id}">Sign out</button>` : `<button class="sm" data-ytb="${r.brand.id}">${r.ok ? 'Sign in again' : 'Continue with Google'}</button>`}</li>`).join('')}</ul>` : `<p class="pc-empty">No ${esc(P.label)} account yet.</p>`}
        <div class="pc-foot"><button class="${['youtube', 'instagram', 'facebook'].includes(k) ? 'pri' : ''}" data-connect="${k}">${k === 'youtube' ? (st.ready ? 'Link YouTube channels' : 'Connect YouTube') : ['instagram', 'facebook'].includes(k) ? `Connect ${esc(P.label)}` : `Add ${esc(P.label)} account`}</button></div>
      </section>`;
    }).join('')}</div>
    <p class="dim" style="font-size:13px;margin-top:14px">Why some apps use Share: TikTok's posting API keeps every post private until TikTok reviews the app, and it needs a server for its secret key. Threads, X, WhatsApp and LinkedIn either need a paid plan or a server for video uploads. Share hands the finished video to the app on your phone with the caption copied, so it takes one tap there.</p>`;
  };
  draw();
  const resume = sessionStorage.getItem('ms-resume');
  if (resume) { sessionStorage.removeItem('ms-resume'); try { const r = JSON.parse(resume); setTimeout(() => connectPlatform(r.platform, r.brandId || null, draw), 50); } catch { /* ignore */ } }
  main.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
    if (d.connect) await connectPlatform(d.connect, null, draw);
    if (d.manage) editAccount(byId('accounts', d.manage), main, false, () => draw());
    if (d.ytb) await linkYouTube(byId('channels', d.ytb));
    if (d.yout) { await signOut(d.yout); const b = S.channels.find((c) => c.id === d.yout); if (b && b.ytChannelId) { b.ytChannelId = ''; b.ytTitle = ''; await save('channels', b); } toast('Signed out. You can now link this brand to any channel.'); draw(); }
  };
}

export async function connectPlatform(k, brandId = null, after = () => {}) {
  if (k === 'youtube') return connectYouTube(after);
  if (k === 'instagram') return connectInstagram(brandId, after);
  if (k === 'facebook') return connectFacebook(brandId, after);
  return connectShare(k, brandId, after);
}

async function linkYouTube(b) {
  if (!S.settings.oauthClientId) { toast('Add your Google OAuth client ID first (Connect YouTube).', 5000); return false; }
  try { signInRedirect(b.id, '', 'connect'); } catch (er) { toast(er.message, 7000); }
  return false;
}

export async function connectYouTube(after = () => {}) {
  const s = S.settings;
  await modal({ title: 'Connect YouTube', wide: true, body: `
    <ol class="steps">
      <li class="${s.oauthClientId ? 'done' : 'now'}"><b>Your free Google project (once)</b>
        <p class="dim">The app uploads with your own Google project, so there is no middleman and no cost.</p>
        <label class="fld">OAuth client ID<input id="cid" value="${esc(s.oauthClientId)}" placeholder="…apps.googleusercontent.com" autocomplete="off"></label>
        <label class="fld">API key for research (optional)<input id="akey" value="${esc(s.apiKey)}" autocomplete="off"></label>
        <details><summary>Where do I get these?</summary><ol class="mini">
          <li>Open console.cloud.google.com with the Google account that owns your channel and create a project.</li>
          <li>APIs and Services, Library: turn on YouTube Data API v3 and YouTube Analytics API.</li>
          <li>OAuth consent screen: External; add your Google accounts as test users.</li>
          <li>Credentials, Create credentials, OAuth client ID, Web application. Under Authorized JavaScript origins add <code>${esc(location.origin)}</code>, and under Authorized redirect URIs add <code>${esc(redirectUri())}</code>. Copy the client ID here.</li>
          <li>Credentials, Create credentials, API key (for research). Copy it here.</li></ol>
          <p class="dim">Until Google audits your project, API uploads start as private. You switch them to public in YouTube Studio.</p></details>
        <button class="sm pri" id="csave">Save</button></li>
      <li class="${S.channels.some((c) => c.ytChannelId) ? 'done' : 'now'}"><b>Sign in for each channel</b>
        <p class="dim">Press Continue with Google and pick the Google account that owns the channel. You come straight back here. The app remembers the sign-in for about an hour and asks again when it needs to upload.</p>
        <div id="ylist"></div></li>
    </ol>`, actions: [{ label: 'Done', primary: true, value: true }],
  onOpen: (w) => {
    const list = () => { w.querySelector('#ylist').innerHTML = S.channels.filter((c) => c.yt !== false).map((c) => `<div class="lrow"><span class="dot" style="background:${esc(c.color)}"></span><div class="sp"><b>${esc(c.name)}</b><small>${c.ytTitle ? 'Linked to ' + esc(c.ytTitle) : 'Not linked'}</small></div>${c.ytChannelId ? '<span class="tick">✓</span>' : ''}<button class="sm ${c.ytChannelId ? '' : 'pri'} gbtn" data-y="${c.id}">${c.ytChannelId ? 'Sign in again' : 'Continue with Google'}</button></div>`).join(''); };
    list();
    w.querySelector('#csave').onclick = async () => { s.oauthClientId = w.querySelector('#cid').value.trim(); s.apiKey = w.querySelector('#akey').value.trim(); await saveSettings(); toast('Saved'); w.querySelector('.steps li').className = s.oauthClientId ? 'done' : 'now'; };
    w.querySelector('#ylist').onclick = async (e) => { const id = e.target.dataset.y; if (!id) return; if (w.querySelector('#cid').value.trim() !== s.oauthClientId) { s.oauthClientId = w.querySelector('#cid').value.trim(); await saveSettings(); } await linkYouTube(byId('channels', id)); };
  } });
  after();
}

// Finds the brand's account on a platform, or makes a new one.
function accountFor(k, brandId, match = () => false) {
  return S.accounts.find((a) => a.platform === k && a.brandId === brandId && (match(a) || !(a.igId || a.pageId))) || null;
}

export async function connectInstagram(brandId = null, after = () => {}, acc = null) {
  const s = S.settings; let found = null;
  await modal({ title: 'Connect Instagram', wide: true, body: `
    <div class="seg" role="tablist"><button class="on" data-tab="fb">Continue with Facebook</button><button data-tab="tok">Paste a token instead</button></div>
    <div data-pane="fb"><ol class="steps">
      <li class="now"><b>Professional account linked to a Page</b><p class="dim">In the Instagram app: Settings, Account type and tools, Switch to professional (free). Then in Accounts Center, link it to a Facebook Page you manage.</p></li>
      <li class="${s.metaAppId ? 'done' : 'now'}"><b>Your free Meta app (once)</b><p class="dim">On developers.facebook.com: My Apps, Create app, type Business, add Facebook Login for Business. In Facebook Login settings add <code>${esc(redirectUri())}</code> as a Valid OAuth Redirect URI and turn on Client OAuth login and Web OAuth login.</p>
        <label class="fld">Meta app ID<input id="mapp" value="${esc(s.metaAppId || '')}" autocomplete="off" placeholder="15 or 16 digits"></label></li>
      <li class="now"><b>Sign in and pick the account</b><div class="row"><button class="pri fbtn" id="fbsign">${metaSignedIn() ? 'Show my Instagram accounts' : 'Continue with Facebook'}</button></div><div id="fblist"></div></li>
    </ol></div>
    <div data-pane="tok" hidden><ol class="steps">
      <li class="now"><b>Generate your token</b><p class="dim">In your Meta app's dashboard open Instagram, then API setup with Instagram business login. Add your Instagram account, press Generate token, log in and copy it. This way needs no Facebook Page.</p></li>
      <li class="now"><b>Paste it here</b>
        <div class="g2"><label class="fld">Brand${brandSel('ibrand', brandId || acc?.brandId || S.channels[0]?.id)}</label><label class="fld">Token<input id="itok" type="password" autocomplete="off" placeholder="Paste the whole token"></label></div>
        <div class="row"><button class="pri" id="icheck">Check and connect</button><span id="ist" class="dim"></span></div>
        <p class="dim" style="font-size:12px">The token stays on this device only, is never put in backups, lasts 60 days and the app renews it by itself.</p></li>
    </ol></div>`, actions: [{ label: 'Close', value: null }],
  onOpen: (w) => {
    w.querySelector('.seg').onclick = (e) => { const t = e.target.dataset.tab; if (!t) return; w.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); w.querySelectorAll('[data-pane]').forEach((p) => (p.hidden = p.dataset.pane !== t)); };
    w.querySelector('#icheck').onclick = async () => {
      const st = w.querySelector('#ist'); st.textContent = 'Checking with Instagram…';
      try {
        const me = await igTokenCheck(w.querySelector('#itok').value); const bid = w.querySelector('#ibrand').value; const b = byId('channels', bid);
        const a = acc || accountFor('instagram', bid, (x) => x.igId === me.igId) || newAccount({ platform: 'instagram', brandId: bid, name: `${b.name} on Instagram`, formats: ['short', 'teaser'], slots: ['19:00'] });
        Object.assign(a, { brandId: bid, igId: me.igId, igUsername: me.username, handle: '@' + me.username, igToken: me.token, igTokenAt: Date.now(), igTokenExp: Date.now() + 60 * 864e5, igTokenErr: '', method: 'api', linkMode: 'igtoken', status: 'active' });
        await save('accounts', a); found = a;
        st.innerHTML = `<span class="ok">Connected @${esc(me.username)} to ${esc(b.name)}.</span>`;
        toast(`Instagram @${me.username} is connected`);
      } catch (er) { st.innerHTML = `<span class="bad">${esc(er.message)}</span>`; }
    };
    const listIg = async () => {
      const ts = (await metaTargets()).filter((t) => t.igId); const box = w.querySelector('#fblist');
      box.innerHTML = ts.length ? ts.map((t, i) => `<div class="lrow">${pmark('instagram', 28)}<div class="sp"><b>@${esc(t.igUsername)}</b><small>Page ${esc(t.pageName)}</small></div>${brandSel('fb' + i, brandId || S.channels[0]?.id)}<button class="sm pri" data-use="${i}">Use</button></div>`).join('') : '<p class="dim">No Instagram professional account is linked to your Facebook Pages yet. Link it in the Instagram app (Accounts Center), then try again.</p>';
      box.onclick = async (e) => { const i = e.target.dataset.use; if (i == null) return; const t = ts[+i]; const bid = w.querySelector('#fb' + i).value; const b = byId('channels', bid);
        const a = acc || accountFor('instagram', bid, (x) => x.igId === t.igId) || newAccount({ platform: 'instagram', brandId: bid, name: `${b.name} on Instagram`, formats: ['short', 'teaser'], slots: ['19:00'] });
        Object.assign(a, { brandId: bid, igId: t.igId, igUsername: t.igUsername, handle: '@' + t.igUsername, pageId: t.pageId, pageName: t.pageName, igToken: '', method: 'api', linkMode: 'facebook', status: 'active' });
        await save('accounts', a); found = a; e.target.textContent = 'Connected'; e.target.disabled = true; toast(`@${t.igUsername} is connected to ${b.name}`); };
    };
    w.querySelector('#fbsign').onclick = async () => {
      const id = w.querySelector('#mapp').value.trim(); if (!id) return toast('Paste your Meta app ID first');
      if (id !== s.metaAppId) { s.metaAppId = id; await saveSettings(); }
      if (!metaSignedIn()) { try { metaSignInRedirect('instagram', brandId || '', 'connect'); } catch (er) { toast(er.message, 7000); } return; }
      try { await listIg(); } catch (er) { toast(er.message, 7000); }
    };
    if (metaSignedIn()) listIg().catch((er) => toast(er.message, 7000));
  } });
  after(found);
}

export async function connectFacebook(brandId = null, after = () => {}) {
  const s = S.settings;
  await modal({ title: 'Connect a Facebook Page', wide: true, body: `<ol class="steps">
      <li class="${s.metaAppId ? 'done' : 'now'}"><b>Your free Meta app (once)</b><p class="dim">On developers.facebook.com: My Apps, Create app, type Business, add Facebook Login for Business. In Facebook Login settings add <code>${esc(redirectUri())}</code> as a Valid OAuth Redirect URI and turn on Client OAuth login and Web OAuth login. Copy the App ID.</p>
        <label class="fld">Meta app ID<input id="mapp" value="${esc(s.metaAppId || '')}" autocomplete="off" placeholder="15 or 16 digits"></label></li>
      <li class="now"><b>Sign in and pick the Page</b><p class="dim">Facebook Page Reels can be 3 to 90 seconds, and Facebook schedules them itself.</p><div class="row"><button class="pri fbtn" id="fbsign">${metaSignedIn() ? 'Show my Pages' : 'Continue with Facebook'}</button></div><div id="fblist"></div></li></ol>`,
  actions: [{ label: 'Close', value: null }],
  onOpen: (w) => {
    const listPages = async () => {
      try {
        const ts = await metaTargets(); const box = w.querySelector('#fblist');
        box.innerHTML = ts.length ? ts.map((t, i) => `<div class="lrow">${pmark('facebook', 28)}<div class="sp"><b>${esc(t.pageName)}</b></div>${brandSel('fb' + i, brandId || S.channels[0]?.id)}<button class="sm pri" data-use="${i}">Use</button></div>`).join('') : '<p class="dim">No Facebook Pages found on this sign-in.</p>';
        box.onclick = async (e) => { const i = e.target.dataset.use; if (i == null) return; const t = ts[+i]; const bid = w.querySelector('#fb' + i).value; const b = byId('channels', bid);
          const a = accountFor('facebook', bid, (x) => x.pageId === t.pageId) || newAccount({ platform: 'facebook', brandId: bid, name: `${b.name} Facebook Page`, formats: ['short', 'teaser'], slots: ['19:30'] });
          Object.assign(a, { brandId: bid, pageId: t.pageId, pageName: t.pageName, handle: t.pageName, method: 'api', status: 'active' });
          await save('accounts', a); e.target.textContent = 'Connected'; e.target.disabled = true; toast(`${t.pageName} is connected to ${b.name}`); };
      } catch (er) { toast(er.message, 7000); }
    };
    w.querySelector('#fbsign').onclick = async () => {
      const id = w.querySelector('#mapp').value.trim(); if (!id) return toast('Paste your Meta app ID first');
      if (id !== s.metaAppId) { s.metaAppId = id; await saveSettings(); }
      if (!metaSignedIn()) { try { metaSignInRedirect('facebook', brandId || '', 'connect'); } catch (er) { toast(er.message, 7000); } return; }
      listPages();
    };
    if (metaSignedIn()) listPages();
  } });
  after();
}

export async function connectShare(k, brandId = null, after = () => {}) {
  const P = PLATFORMS[k];
  const res = await modal({ title: `Add a ${P.label} account`, body: `
    <div class="how">${pmark(k, 36)}<p>${esc(P.how)}</p></div>
    <label class="fld">Brand${brandSel('sb', brandId || S.channels[0]?.id)}</label>
    <div class="g2"><label class="fld">Handle or name<input id="sh" placeholder="${k === 'whatsapp' ? 'Channel name' : '@yourhandle'}"></label><label class="fld">Posting time<input id="stime" type="time" value="${k === 'tiktok' ? '21:00' : '20:00'}"></label></div>
    <label class="fld">It takes<select id="sf"><option value="short,teaser">Shorts and teasers of long videos</option><option value="short">Shorts only</option>${P.maxSec.long ? '<option value="short,long">Shorts and long videos</option>' : ''}</select></label>`,
  actions: [{ label: 'Cancel', value: null }, { label: 'Add account', primary: true, value: (w) => ({ b: w.querySelector('#sb').value, h: w.querySelector('#sh').value.trim(), t: w.querySelector('#stime').value, f: w.querySelector('#sf').value.split(',') }) }] });
  if (res) {
    const b = byId('channels', res.b);
    const a = S.accounts.find((x) => x.platform === k && x.brandId === res.b) || newAccount({ platform: k, brandId: res.b });
    Object.assign(a, { name: a.name || `${b.name} on ${P.label}`, handle: res.h || a.handle, slots: res.t ? [res.t] : a.slots, formats: res.f, method: 'share', status: 'active' });
    await save('accounts', a); toast(`${P.label} added for ${b.name}`);
  }
  after();
}

// Setup progress, shared by the setup guide and Home.
export function setupChecks() {
  const named = S.channels.length && S.channels.every((c) => c.name && c.name !== 'New channel');
  const active = S.accounts.filter((a) => a.status !== 'paused');
  return [
    { k: 'brands', label: 'Name your channels', done: !!named, step: 1 },
    { k: 'apps', label: 'Pick where each channel posts', done: active.length > 0, step: 2 },
    { k: 'google', label: 'Add your Google project', done: !!S.settings.oauthClientId, step: 3 },
    { k: 'yt', label: 'Link your YouTube channels', done: S.channels.some((c) => c.ytChannelId), step: 3 },
    { k: 'ig', label: 'Connect Instagram', done: active.some((a) => a.platform === 'instagram' && a.igId), step: 4, optional: !active.some((a) => a.platform === 'instagram') },
    { k: 'times', label: 'Set posting times', done: !!S.settings.timesSet, step: 5 },
  ];
}
export { $ };
