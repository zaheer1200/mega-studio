// YouTube, with your own free Google Cloud keys: research with an API key (YouTube Data API v3),
// sign in per channel with your own OAuth client (Google Identity Services, in the browser),
// resumable upload, scheduled publishing, thumbnails, playlists, captions and analytics.
// Nothing here runs unless you press a button.
import { S } from './store.js';
import { kvGet, kvSet } from './db.js';

const API = 'https://www.googleapis.com/youtube/v3/';
// Research works with a free API key, or, with no key, through any YouTube sign-in made on Connect.
export const hasKey = () => !!S.settings.apiKey || !!anyToken();
export function anyToken() { for (const t of tokens.values()) if (t.exp > Date.now() + 60000) return t.token; return null; }
export async function api(path, params = {}, token) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ''));
  if (!token && !S.settings.apiKey) token = anyToken();
  if (!token && !S.settings.apiKey) throw new Error('Add your free YouTube API key on Connect, or sign in to YouTube there, to use YouTube research.');
  if (!token) qs.set('key', S.settings.apiKey);
  const r = await fetch(API + path + '?' + qs, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `YouTube API error ${r.status}`);
  return j;
}
const n = (v) => +v || 0;
export const isoDaysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString();
export function parseDur(iso) { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || ''); return m ? n(m[1]) * 3600 + n(m[2]) * 60 + n(m[3]) : 0; }

export async function withStats(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await api('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(',') });
    out.push(...j.items);
  }
  return out.map((v) => ({ id: v.id, title: v.snippet.title, channelId: v.snippet.channelId, channel: v.snippet.channelTitle, published: v.snippet.publishedAt, thumb: v.snippet.thumbnails?.medium?.url, tags: v.snippet.tags || [], views: n(v.statistics.viewCount), likes: n(v.statistics.likeCount), comments: n(v.statistics.commentCount), secs: parseDur(v.contentDetails.duration) }));
}
export async function channelStats(ids) {
  const map = new Map(); const u = [...new Set(ids)];
  for (let i = 0; i < u.length; i += 50) {
    const j = await api('channels', { part: 'statistics,snippet', id: u.slice(i, i + 50).join(',') });
    for (const c of j.items) map.set(c.id, { subs: n(c.statistics.subscriberCount), views: n(c.statistics.viewCount), videos: n(c.statistics.videoCount), title: c.snippet.title, created: c.snippet.publishedAt });
  }
  return map;
}
// Videos breaking out in a niche: searched by views over the last N days, scored against their channel's average.
export async function breakouts(q, { days = 90, region = S.settings.region, max = 50, duration = 'any', lang = '' } = {}) {
  const j = await api('search', { part: 'snippet', q, type: 'video', order: 'viewCount', publishedAfter: isoDaysAgo(days), regionCode: region, maxResults: Math.min(50, max), videoDuration: duration, relevanceLanguage: lang });
  const vids = await withStats(j.items.map((i) => i.id.videoId));
  const ch = await channelStats(vids.map((v) => v.channelId));
  return vids.map((v) => { const c = ch.get(v.channelId) || {}; const avg = c.videos ? c.views / c.videos : 0; return { ...v, subs: c.subs, chAvg: avg, outlier: avg ? v.views / avg : 0, perDay: v.views / Math.max(1, (Date.now() - Date.parse(v.published)) / 864e5) }; })
    .sort((a, b) => b.outlier - a.outlier);
}
export async function trending({ region = S.settings.region, category = '', max = 50 } = {}) {
  const j = await api('videos', { part: 'snippet,statistics,contentDetails', chart: 'mostPopular', regionCode: region, videoCategoryId: category, maxResults: max });
  return j.items.map((v) => ({ id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, channelId: v.snippet.channelId, published: v.snippet.publishedAt, thumb: v.snippet.thumbnails?.medium?.url, views: n(v.statistics.viewCount), secs: parseDur(v.contentDetails.duration), tags: v.snippet.tags || [] }));
}
export async function channelLookup(handleOrId) {
  const h = handleOrId.trim(); const p = h.startsWith('UC') ? { id: h } : { forHandle: h.replace(/^@?/, '@') };
  const j = await api('channels', { part: 'snippet,statistics,contentDetails', ...p });
  const c = j.items?.[0]; if (!c) throw new Error('Channel not found');
  const up = await api('playlistItems', { part: 'contentDetails', playlistId: c.contentDetails.relatedPlaylists.uploads, maxResults: 50 });
  const vids = await withStats(up.items.map((i) => i.contentDetails.videoId));
  const avg = n(c.statistics.viewCount) / Math.max(1, n(c.statistics.videoCount));
  return { id: c.id, title: c.snippet.title, subs: n(c.statistics.subscriberCount), views: n(c.statistics.viewCount), videos: n(c.statistics.videoCount), avg, recent: vids.map((v) => ({ ...v, outlier: v.views / Math.max(1, avg) })) };
}
export async function topComments(videoId, max = 50) {
  const j = await api('commentThreads', { part: 'snippet', videoId, maxResults: max, order: 'relevance', textFormat: 'plainText' });
  return j.items.map((c) => ({ text: c.snippet.topLevelComment.snippet.textDisplay, likes: c.snippet.topLevelComment.snippet.likeCount }));
}
export const CATEGORIES = { '': 'All', 27: 'Education', 22: 'People & Blogs', 24: 'Entertainment', 28: 'Science & Technology', 25: 'News & Politics', 26: 'Howto & Style', 20: 'Gaming', 19: 'Travel & Events', 17: 'Sports', 10: 'Music' };

// YouTube autocomplete (free, no key). Uses JSONP because the endpoint has no CORS headers.
export function suggest(q, lang = 'en') {
  return new Promise((res, rej) => {
    const cb = '__yts' + Math.random().toString(36).slice(2); const s = document.createElement('script');
    const t = setTimeout(() => { cleanup(); rej(new Error('Autocomplete did not answer')); }, 8000);
    const cleanup = () => { clearTimeout(t); delete window[cb]; s.remove(); };
    window[cb] = (d) => { cleanup(); res((d[1] || []).map((x) => (Array.isArray(x) ? x[0] : x))); };
    s.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=${lang}&q=${encodeURIComponent(q)}&callback=${cb}`;
    s.onerror = () => { cleanup(); rej(new Error('Autocomplete is blocked here')); };
    document.head.appendChild(s);
  });
}
export async function expandKeyword(seed, mods = ['', 'why ', 'how ', 'what if ', 'history of ']) {
  const out = new Map();
  const jobs = [...mods.map((m) => m + seed), ...'abcdefghijklmnopqrstuvwxyz'.split('').map((c) => seed + ' ' + c)];
  for (const q of jobs) { try { for (const s of await suggest(q)) out.set(s, (out.get(s) || 0) + 1); } catch { /* skip */ } }
  return [...out.entries()].sort((a, b) => b[1] - a[1]).map(([k, c]) => ({ k, c }));
}

// ---------- OAuth (per channel) ----------
// Only what the app uses: upload, manage your own videos, playlists, thumbnails and captions, read your analytics.
const SCOPES = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl https://www.googleapis.com/auth/yt-analytics.readonly';
const tokens = new Map(); // channelId -> {token, exp}
let gis;
function loadGIS() {
  if (gis) return gis;
  gis = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = () => res(window.google); s.onerror = () => rej(new Error('Google sign-in could not load here. Open the app from its own web address.')); document.head.appendChild(s); });
  return gis;
}
export function tokenFor(chId) { const t = tokens.get(chId); return t && t.exp > Date.now() + 60000 ? t.token : null; }
// Sign-ins are kept on this device until they run out (about an hour), so a reload does not lose them.
async function keepTokens() { try { await kvSet('ytTokens', Object.fromEntries([...tokens].filter(([, t]) => t.exp > Date.now()))); } catch { /* storage off */ } }
export async function loadTokens() { try { const o = (await kvGet('ytTokens')) || {}; for (const [k, t] of Object.entries(o)) if (t.exp > Date.now() + 60000) tokens.set(k, t); } catch { /* storage off */ } }
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
// Same-tab sign-in: the page goes to Google's own sign-in and comes back with the access.
// Used by Connect; the popup below is kept for sign-ins in the middle of an upload.
export function signInRedirect(chId, hint = '', back = 'connect', prompt = 'select_account') {
  if (!S.settings.oauthClientId) throw new Error('Add your Google OAuth client ID first.');
  const state = 'yt.' + chId + '.' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem('ms-oauth', JSON.stringify({ kind: 'yt', chId, state, back }));
  const q = new URLSearchParams({ client_id: S.settings.oauthClientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPES, include_granted_scopes: 'true', state });
  if (prompt) q.set('prompt', prompt);
  if (hint) q.set('login_hint', hint);
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
export async function acceptGoogleReturn(p, pending) {
  if (p.get('error')) throw new Error(p.get('error') === 'access_denied' ? 'Google sign-in was not allowed. If Google said the app is in testing, your Gmail must be added as a test user in the Google project.' : 'Google sign-in failed: ' + p.get('error'));
  tokens.set(pending.chId, { token: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000 });
  await keepTokens(); return p.get('access_token');
}
export async function signIn(chId, hint = '') {
  if (!S.settings.oauthClientId) throw new Error('Add your OAuth client ID in Settings first.');
  const google = await loadGIS();
  return new Promise((res, rej) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: S.settings.oauthClientId, scope: SCOPES, prompt: 'select_account', hint,
      callback: (r) => { if (r.error) return rej(new Error(r.error_description || r.error)); tokens.set(chId, { token: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 }); keepTokens(); res(r.access_token); },
      error_callback: (e) => rej(new Error(e.message || e.type || 'Sign-in was closed')),
    });
    client.requestAccessToken();
  });
}
// Sign out of one channel on this device, and ask Google to cancel that sign-in.
export async function signOut(chId) {
  const t = tokens.get(chId); tokens.delete(chId); await keepTokens();
  if (t?.token) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t.token), { method: 'POST' }); } catch { /* offline */ } }
}
export async function signOutAll() { for (const k of [...tokens.keys()]) await signOut(k); }
export const signedIn = (chId) => !!tokenFor(chId);
export async function myChannel(token) { const j = await api('channels', { part: 'snippet,statistics,contentDetails', mine: true }, token); return j.items?.[0]; }
export async function myPlaylists(token) { const j = await api('playlists', { part: 'snippet', mine: true, maxResults: 50 }, token); return j.items.map((p) => ({ id: p.id, title: p.snippet.title })); }

// Resumable upload in 8 MB pieces, so a dropped phone connection only repeats one piece.
export async function uploadVideo(token, blob, meta, onProgress = () => {}, signal) {
  const body = {
    snippet: { title: meta.title.slice(0, 100), description: meta.description || '', tags: (meta.tags || []).slice(0, 30), categoryId: meta.categoryId || '27', defaultLanguage: meta.lang || 'en', defaultAudioLanguage: meta.lang || 'en' },
    status: { privacyStatus: meta.publishAt ? 'private' : meta.privacy || 'private', selfDeclaredMadeForKids: !!meta.madeForKids, embeddable: true, license: 'youtube', containsSyntheticMedia: !!meta.synthetic },
  };
  if (meta.publishAt) body.status.publishAt = new Date(meta.publishAt).toISOString();
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', signal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'video/mp4', 'X-Upload-Content-Length': String(blob.size) }, body: JSON.stringify(body),
  });
  if (!init.ok) throw new Error((await init.json().catch(() => ({}))).error?.message || 'Upload could not start (' + init.status + ')');
  const url = init.headers.get('Location'); const CH = 8 * 1024 * 1024; let off = 0, tries = 0;
  while (off < blob.size) {
    const end = Math.min(blob.size, off + CH);
    try {
      const r = await fetch(url, { method: 'PUT', signal, headers: { 'Content-Range': `bytes ${off}-${end - 1}/${blob.size}` }, body: blob.slice(off, end) });
      if (r.status === 308) { const rg = r.headers.get('Range'); off = rg ? +rg.split('-')[1] + 1 : end; tries = 0; onProgress(off / blob.size); continue; }
      if (r.ok) { onProgress(1); return await r.json(); }
      if (r.status >= 500 && tries++ < 5) { await new Promise((z) => setTimeout(z, 1000 * 2 ** tries)); continue; }
      throw new Error((await r.json().catch(() => ({}))).error?.message || 'Upload failed (' + r.status + ')');
    } catch (e) {
      if (signal?.aborted || tries++ >= 5) throw e;
      await new Promise((z) => setTimeout(z, 1000 * 2 ** tries));
      const st = await fetch(url, { method: 'PUT', headers: { 'Content-Range': `bytes */${blob.size}` } }).catch(() => null);
      if (st?.status === 308) { const rg = st.headers.get('Range'); off = rg ? +rg.split('-')[1] + 1 : 0; }
    }
  }
}
export async function setThumbnail(token, videoId, blob) {
  const r = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': blob.type || 'image/jpeg' }, body: blob });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error?.message || 'Thumbnail failed');
}
export async function addToPlaylist(token, playlistId, videoId) {
  const r = await fetch(API + 'playlistItems?part=snippet', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error?.message || 'Playlist failed');
}
export async function uploadCaptions(token, videoId, srtText, lang = 'en', name = 'English') {
  const bd = 'b' + Math.random().toString(36).slice(2);
  const body = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ snippet: { videoId, language: lang, name, isDraft: false } })}\r\n--${bd}\r\nContent-Type: application/octet-stream\r\n\r\n${srtText}\r\n--${bd}--`;
  const r = await fetch('https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary=' + bd }, body });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error?.message || 'Captions failed');
}
export async function analytics(token, { start, end, dims = 'day', metrics = 'views,estimatedMinutesWatched,averageViewDuration,subscribersGained', sort = '', max = '' } = {}) {
  const qs = new URLSearchParams({ ids: 'channel==MINE', startDate: start, endDate: end, metrics }); if (dims) qs.set('dimensions', dims); if (sort) qs.set('sort', sort); if (max) qs.set('maxResults', max);
  const r = await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + qs, { headers: { Authorization: 'Bearer ' + token } });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'Analytics failed');
  return j.rows?.map((row) => Object.fromEntries(j.columnHeaders.map((h, i) => [h.name, row[i]]))) || [];
}
export async function videoTitles(token, ids) { if (!ids.length) return {}; const j = await api('videos', { part: 'snippet,statistics,status', id: ids.join(',') }, token); return Object.fromEntries(j.items.map((v) => [v.id, v])); }

// Links a brand to the YouTube channel a sign-in belongs to, but never silently swaps it for another channel,
// so a video can't go to the wrong channel. A sign-in for a different channel is kept for research only.
export async function linkSignedIn(brand, token, me) {
  const other = S.channels.find((c) => c.id !== brand.id && c.ytChannelId === me.id);
  if ((brand.ytChannelId && brand.ytChannelId !== me.id) || other) {
    const t = tokens.get(brand.id); tokens.delete(brand.id); if (t) tokens.set('research', t); await keepTokens();
    return { ok: false, msg: other ? `You signed in as ${me.snippet.title}, which is already linked to ${other.name}. ${brand.name} was not changed. It still works for research.` : `You signed in as ${me.snippet.title}, but ${brand.name} is linked to ${brand.ytTitle || 'another channel'}. Nothing changed. To switch channels, press Sign out on Connect first.` };
  }
  brand.ytChannelId = me.id; brand.ytTitle = me.snippet.title;
  brand.stats = { ...(brand.stats || {}), subs: +me.statistics?.subscriberCount || 0, updated: new Date().toISOString() };
  return { ok: true, msg: `${brand.name} is linked to YouTube: ${me.snippet.title}` };
}

// Your own channel's newest comments, and a reply to one of them (posted only when you press Post reply).
export async function myComments(token, channelId, max = 40) {
  const j = await api('commentThreads', { part: 'snippet', allThreadsRelatedToChannelId: channelId, maxResults: max, order: 'time', textFormat: 'plainText' }, token);
  return (j.items || []).map((t) => { const c = t.snippet.topLevelComment.snippet; return { id: t.snippet.topLevelComment.id, video: t.snippet.videoId, author: c.authorDisplayName, text: c.textDisplay, likes: c.likeCount || 0, at: c.publishedAt, replies: t.snippet.totalReplyCount || 0, mine: c.authorChannelId?.value === channelId }; });
}
export async function replyComment(token, parentId, text) {
  const r = await fetch(API + 'comments?part=snippet', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { parentId, textOriginal: text } }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Reply failed (${r.status})`);
  return j;
}
