// Sync between your phone and computer through your own Google Drive.
// The app keeps one hidden file in Drive's app data folder (only this app can see it; it does not
// show in your Drive files). It holds brands, accounts, ideas, videos' scripts and plans, and
// projects. Video files, voice and pictures stay on each device. Keys and sign-ins are never synced.
import { S } from './store.js';
import * as db from './db.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email';
const FILE = 'mega-studio-sync.json';
const STORES = ['channels', 'videos', 'ideas', 'projects', 'uploads', 'accounts'];
const SECRET = ['igToken', 'igTokenAt', 'igTokenExp'];
let tok = null;

export async function loadSync() { try { const t = await db.kvGet('driveUser'); if (t?.exp > Date.now() + 60000) tok = t; } catch { /* storage off */ } }
export const syncReady = () => !!tok && tok.exp > Date.now() + 60000;
export const syncAccount = () => tok?.email || S.settings.syncEmail || '';
export function syncSignInRedirect(back = 'settings') {
  if (!S.settings.oauthClientId) throw new Error('Add your Google OAuth client ID first (Connect, YouTube).');
  const state = 'dr.' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem('ms-oauth', JSON.stringify({ kind: 'drive', state, back }));
  const q = new URLSearchParams({ client_id: S.settings.oauthClientId, redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ''), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', state });
  if (S.settings.syncEmail) q.set('login_hint', S.settings.syncEmail); else q.set('prompt', 'select_account');
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
export async function acceptSyncReturn(p) {
  if (p.get('error')) throw new Error('Google Drive sign-in was not allowed: ' + p.get('error'));
  const t = { token: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000, email: '' };
  try { const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.token } }); t.email = (await r.json()).email || ''; } catch { /* no email */ }
  tok = t; await db.kvSet('driveUser', t);
  if (t.email) S.settings.syncEmail = t.email;
  return t;
}
export async function syncSignOut() { const t = tok; tok = null; await db.kvSet('driveUser', null); if (t?.token) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t.token), { method: 'POST' }); } catch { /* offline */ } } }

async function drive(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + tok.token, ...(opts.headers || {}) } });
  if (r.status === 401) { tok = null; await db.kvSet('driveUser', null); throw new Error('signin'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); const m = j.error?.message || `Google Drive error ${r.status}`; throw new Error(/has not been used|is disabled/i.test(m) ? 'drive-off' : m); }
  return r;
}
async function findFile() {
  const r = await drive(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,modifiedTime)&q=${encodeURIComponent(`name='${FILE}'`)}`);
  return (await r.json()).files?.[0] || null;
}
// Instagram tokens stay on the device. Approval codes do sync, so an approval email can be opened on either device.
const clean = (store, o) => { const c = { ...o }; if (store === 'accounts') for (const k of SECRET) delete c[k]; return c; };

// Pull, merge (the newer copy of each item wins; deletions carry over), then push the result.
export async function syncNow() {
  if (!syncReady()) throw new Error('signin');
  const tomb = (await db.kvGet('tomb')) || {};
  const f = await findFile();
  let cloud = null;
  if (f) cloud = await (await drive(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json().catch(() => null);
  let got = 0, sent = 0;
  if (cloud?.records && !S.settings.lastSync) await firstMerge(cloud.records);
  if (cloud?.records) {
    for (const [id, t] of Object.entries(cloud.tomb || {})) if (!tomb[id] || tomb[id] < t) tomb[id] = t;
    for (const s of STORES) {
      for (const o of cloud.records[s] || []) {
        if (tomb[o.id] && tomb[o.id] >= (o.updated || 0)) continue;
        const i = S[s].findIndex((x) => x.id === o.id); const cur = S[s][i];
        if (cur && (cur.updated || 0) >= (o.updated || 0)) continue;
        const merged = s === 'accounts' && cur ? { ...o, ...Object.fromEntries(SECRET.filter((k) => cur[k] != null).map((k) => [k, cur[k]])) } : o;
        if (s === 'videos' && cur?.posts && merged.posts) merged.posts = merged.posts.map((p, k) => ({ ...p, approveCode: cur.posts[k]?.approveCode || p.approveCode }));
        if (i < 0) S[s].push(merged); else S[s][i] = merged; await db.put(s, merged); got++;
      }
      for (const o of [...S[s]]) if (tomb[o.id] && tomb[o.id] >= (o.updated || 0)) { S[s] = S[s].filter((x) => x.id !== o.id); await db.del(s, o.id); }
    }
    if (!S.settings.oauthClientId && cloud.oauthClientId) S.settings.oauthClientId = cloud.oauthClientId;
    await db.kvSet('tomb', tomb);
  }
  try { got += await takeCloud(); } catch (e) { if (e.message === 'signin') throw e; /* the cloud files are extras; sync still goes on */ }
  const out = { v: 1, at: Date.now(), from: navigator.userAgent.includes('Mobile') ? 'phone' : 'computer', oauthClientId: S.settings.oauthClientId || '', tomb, records: Object.fromEntries(STORES.map((s) => [s, S[s].map((o) => clean(s, o))])) };
  sent = STORES.reduce((n, s) => n + S[s].length, 0);
  const body = JSON.stringify(out);
  if (f) await drive(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  else {
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify({ name: FILE, parents: ['appDataFolder'] })], { type: 'application/json' }));
    fd.append('file', new Blob([body], { type: 'application/json' }));
    await drive('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', body: fd });
  }
  S.settings.lastSync = Date.now(); S.settings.lastBackup = Date.now();
  return { got, sent };
}
// Remember deletions so they reach the other device too.
export async function noteDeleted(id) { try { const t = (await db.kvGet('tomb')) || {}; t[id] = Date.now(); await db.kvSet('tomb', t); } catch { /* storage off */ } }

// The first time a device joins, its starter brands, ideas and accounts usually repeat what the other
// device already has under other ids. Match them by name, point this device's work at the shared ids,
// and drop the repeats. A copy of this device's data is kept first (kv "preSync").
async function firstMerge(rec) {
  try { await db.kvSet('preSync', await db.exportAll(false)); } catch { /* best effort */ }
  const low = (x) => String(x || '').trim().toLowerCase();
  const idMap = new Map();
  for (const c of [...S.channels]) { const m = (rec.channels || []).find((x) => low(x.name) === low(c.name)); if (m && m.id !== c.id) { idMap.set(c.id, m.id); S.channels = S.channels.filter((x) => x !== c); await db.del('channels', c.id); } }
  const re = (id) => idMap.get(id) || id;
  for (const st of ['videos', 'ideas', 'projects', 'uploads']) for (const o of S[st]) if (o.channelId && idMap.has(o.channelId)) { o.channelId = re(o.channelId); await db.put(st, o); }
  for (const a of S.accounts) if (a.brandId && idMap.has(a.brandId)) { a.brandId = re(a.brandId); await db.put('accounts', a); }
  const ideaKey = (i) => low(i.channelId) + '|' + low(i.idea);
  const cloudIdeas = new Set((rec.ideas || []).map(ideaKey));
  for (const i of [...S.ideas]) if (cloudIdeas.has(ideaKey(i)) && !(rec.ideas || []).some((x) => x.id === i.id)) { S.ideas = S.ideas.filter((x) => x !== i); await db.del('ideas', i.id); }
  const accKey = (a) => low(a.brandId) + '|' + a.platform + '|' + low(a.name);
  const cloudAcc = new Map((rec.accounts || []).map((a) => [accKey(a), a]));
  for (const a of [...S.accounts]) { const m = cloudAcc.get(accKey(a)); if (m && m.id !== a.id) { for (const k of SECRET) if (a[k] != null && m[k] == null) m[k] = a[k]; S.accounts = S.accounts.filter((x) => x !== a); await db.del('accounts', a.id); } }
}

// ---- Cloud runner and Claude connector ----
// The cloud runner (GitHub Actions, cloud/runner.mjs) and the Claude connector (cloud/mcp.mjs) use the same
// hidden app data folder. The runner writes what it uploaded to CLOUD; Claude's ideas and drafts arrive in INBOX.
const CLOUD = 'mega-studio-cloud.json', INBOX = 'mega-studio-inbox.json';
async function appFile(name) { const r = await drive(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id)&q=${encodeURIComponent(`name='${name}'`)}`); return (await r.json()).files?.[0] || null; }
async function readApp(name) { const f = await appFile(name); return f ? { f, data: await (await drive(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json().catch(() => null) } : { f: null, data: null }; }
async function takeCloud() {
  const { save, newVideo, byId, channelOf } = await import('./store.js'); const { uid } = await import('./util.js'); let n = 0;
  const { data: cloud } = await readApp(CLOUD);
  if (cloud) {
    S.settings.cloudLastRun = cloud.lastRun || null;
    for (const [vid, j] of Object.entries(cloud.jobs || {})) {
      const v = byId('videos', vid); if (!v?.cloud) continue;
      if (j.state === 'done' && !v.ytId) {
        v.ytId = j.ytId; v.ytStatus = j.status; v.stage = j.publishAt ? 'scheduled' : 'published'; v.uploadedAt = j.at; v.cloud = { ...v.cloud, state: 'done', fileId: '', thumbId: '', note: j.notes || '' };
        await save('videos', v); await save('uploads', { id: uid('u_'), at: j.at || Date.now(), videoId: v.id, ytId: j.ytId, title: v.title, channel: channelOf(v)?.name || '', status: j.status, publishAt: v.publishAt || '', notes: ['from the cloud', j.notes].filter(Boolean).join(', ') }); n++;
      } else if (['failed', 'cancelled'].includes(j.state) && v.cloud.state !== j.state && (j.at || 0) >= (v.cloud.sentAt || 0)) { v.cloud = { ...v.cloud, state: j.state, error: j.error || '' }; await save('videos', v); n++; }
    }
  }
  const { f, data: inbox } = await readApp(INBOX);
  if (f && inbox?.items?.length) {
    const seen = new Set((await db.kvGet('inboxSeen')) || []);
    for (const it of inbox.items) {
      if (seen.has(it.id) || !S.channels.some((c) => c.id === it.brandId)) continue; seen.add(it.id);
      if (it.kind === 'idea') await save('ideas', { id: uid('i_'), channelId: it.brandId, idea: String(it.idea || '').slice(0, 300), format: it.format || 'short', angle: String(it.note || '').slice(0, 1000), source: 'Claude', created: Date.now() });
      else if (it.kind === 'edit') { const v = byId('videos', it.videoId); if (!v || v.ytId || !['idea', 'script'].includes(v.stage) || (v.updated || 0) > (it.base || 0)) continue; const c = it.changes || {};
        if (c.title) v.title = String(c.title).slice(0, 100); if (c.description != null) v.description = String(c.description); if (c.tags != null) v.tags = String(c.tags);
        if (Array.isArray(c.scenes) && c.scenes.length) v.scenes = c.scenes.map((x) => ({ id: uid('s_'), vo: String(x.vo || ''), screen: String(x.screen || ''), visual: x.visual || 'text', country: x.country || '', sfx: 'auto' }));
        v.stage = 'script'; v.notes = [v.notes, 'Edited by Claude ' + new Date().toLocaleDateString() + '. Check every fact before you voice it.'].filter(Boolean).join('\n'); await save('videos', v); }
      else if (it.kind === 'video') await save('videos', newVideo({ channelId: it.brandId, title: String(it.title || '').slice(0, 100), format: it.format === 'long' ? 'long' : 'short', stage: 'script', description: String(it.description || ''), notes: 'Drafted by Claude. Check every fact before you voice it.', scenes: (it.scenes || []).map((x) => ({ id: uid('s_'), vo: String(x.vo || ''), screen: String(x.screen || ''), visual: x.visual || 'text', country: x.country || '', sfx: 'auto' })) }));
      n++;
    }
    await db.kvSet('inboxSeen', [...seen].slice(-1000));
    await drive(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: 1, items: [] }) });
  }
  return n;
}
// Put a file in the app data folder with a resumable upload (works for big videos), and return its id.
export async function cloudPut(blob, name, onProgress = () => {}) {
  if (!syncReady()) throw new Error('signin');
  const init = await drive('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify({ name, parents: ['appDataFolder'] }) });
  const url = init.headers.get('Location'); const CH = 8 * 1024 * 1024; let off = 0, tries = 0;
  while (off < blob.size || blob.size === 0) {
    const end = Math.min(blob.size, off + CH);
    const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': blob.size ? `bytes ${off}-${end - 1}/${blob.size}` : 'bytes */0' }, body: blob.slice(off, end) }).catch(() => null);
    if (r?.status === 308) { const rg = r.headers.get('Range'); off = rg ? +rg.split('-')[1] + 1 : end; tries = 0; onProgress(off / blob.size); continue; }
    if (r?.ok) { onProgress(1); return (await r.json()).id; }
    if (tries++ >= 5) throw new Error('The upload to your Drive stopped (' + (r?.status || 'no connection') + ')');
    await new Promise((z) => setTimeout(z, 1000 * 2 ** tries));
  }
}
export async function cloudDelete(id) { if (id && syncReady()) { try { await drive(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' }); } catch { /* already gone */ } } }
