// Google helpers for Mega Studio's cloud runner and Claude connector (Node 18 or newer, no packages).
// Everything uses your own Google OAuth client and refresh token, kept as secrets in GitHub or Vercel,
// never in this code. The app's data lives in your Google Drive "app data" folder: a hidden folder that
// only the "Mega Studio web" client can see. It does not show in your Drive files.
import fs from 'node:fs';

export const SYNC_FILE = 'mega-studio-sync.json';   // written by the app on each sync
export const CLOUD_FILE = 'mega-studio-cloud.json';  // written here: what the cloud did
export const INBOX_FILE = 'mega-studio-inbox.json';  // written by the Claude connector, read by the app

const env = (k) => (process.env[k] || '').trim();
const cache = new Map();
// Fresh access token from a refresh token (cached until a minute before it ends).
export async function accessToken(refresh = env('GOOGLE_REFRESH_TOKEN')) {
  if (!refresh || !env('GOOGLE_CLIENT_ID') || !env('GOOGLE_CLIENT_SECRET')) throw new Error('setup: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN are needed');
  const c = cache.get(refresh); if (c && c.exp > Date.now() + 60000) return c.token;
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), refresh_token: refresh, grant_type: 'refresh_token' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error === 'invalid_grant' ? 'setup: the refresh token has ended or was removed; make a new one (README, Cloud runner)' : 'Google sign-in failed: ' + (j.error_description || j.error || r.status));
  cache.set(refresh, { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 });
  return j.access_token;
}
// Every YouTube channel the cloud may upload to: the Sync account's token, plus one token per extra
// channel in YOUTUBE_REFRESH_TOKENS (one per line). Each token belongs to the channel chosen when it was made.
export const ytRefreshList = () => [...new Set([env('GOOGLE_REFRESH_TOKEN'), env('YOUTUBE_REFRESH_TOKEN'), ...env('YOUTUBE_REFRESH_TOKENS').split(/[\s,]+/)].filter(Boolean))];
let ytCurrent = '';
export const ytRefresh = () => ytCurrent || env('YOUTUBE_REFRESH_TOKEN') || env('GOOGLE_REFRESH_TOKEN');
export const useChannelToken = (refresh) => { ytCurrent = refresh || ''; };

async function g(url, opts = {}, refresh) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + await accessToken(refresh), ...(opts.headers || {}) } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error?.message || `Google error ${r.status} on ${url.split('?')[0]}`); }
  return r;
}
// --- Drive app data folder ---
export async function findFile(name) {
  const r = await g(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,size,modifiedTime)&q=${encodeURIComponent(`name='${name.replace(/'/g, "\\'")}'`)}`);
  return (await r.json()).files?.[0] || null;
}
export async function readJson(name, fallback = null) {
  const f = await findFile(name); if (!f) return fallback;
  return (await g(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).json().catch(() => fallback);
}
export async function writeJson(name, obj) {
  const body = JSON.stringify(obj); const f = await findFile(name);
  if (f) return g(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
  const bd = 'ms' + Math.random().toString(36).slice(2);
  const mp = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n--${bd}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${bd}--`;
  return g('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body: mp });
}
export async function downloadTo(fileId, path) {
  const r = await g(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
  fs.writeFileSync(path, Buffer.from(await r.arrayBuffer()));
  return fs.statSync(path).size;
}
export async function deleteFile(fileId) { try { await g(`https://www.googleapis.com/drive/v3/files/${fileId}`, { method: 'DELETE' }); } catch { /* already gone */ } }

// --- YouTube ---
export async function myChannelId(refresh = ytRefresh()) {
  const r = await g('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', {}, refresh);
  return (await r.json()).items?.[0]?.id || '';
}
// Resumable upload from a file on disk, in 8 MB pieces, with retries.
export async function uploadVideoFile(path, meta) {
  const size = fs.statSync(path).size; const token = await accessToken(ytRefresh());
  const body = {
    snippet: { title: String(meta.title || 'Untitled').slice(0, 100), description: meta.description || '', tags: (meta.tags || []).slice(0, 30), categoryId: meta.categoryId || '27', defaultLanguage: meta.lang || 'en', defaultAudioLanguage: meta.lang || 'en' },
    status: { privacyStatus: meta.publishAt ? 'private' : meta.privacy || 'private', selfDeclaredMadeForKids: !!meta.madeForKids, embeddable: true, license: 'youtube', containsSyntheticMedia: !!meta.synthetic },
  };
  if (meta.publishAt) body.status.publishAt = new Date(meta.publishAt).toISOString();
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size) }, body: JSON.stringify(body) });
  if (!init.ok) throw new Error((await init.json().catch(() => ({}))).error?.message || 'Upload could not start (' + init.status + ')');
  const url = init.headers.get('Location'); const CH = 8 * 1024 * 1024; const fd = fs.openSync(path, 'r'); let off = 0, tries = 0;
  try {
    while (off < size) {
      const end = Math.min(size, off + CH); const buf = Buffer.alloc(end - off); fs.readSync(fd, buf, 0, end - off, off);
      try {
        const r = await fetch(url, { method: 'PUT', headers: { 'Content-Range': `bytes ${off}-${end - 1}/${size}` }, body: buf });
        if (r.status === 308) { const rg = r.headers.get('Range'); off = rg ? +rg.split('-')[1] + 1 : end; tries = 0; continue; }
        if (r.ok) return await r.json();
        if (r.status >= 500 && tries++ < 5) { await sleep(1000 * 2 ** tries); continue; }
        throw new Error((await r.json().catch(() => ({}))).error?.message || 'Upload failed (' + r.status + ')');
      } catch (e) {
        if (tries++ >= 5) throw e; await sleep(1000 * 2 ** tries);
        const st = await fetch(url, { method: 'PUT', headers: { 'Content-Range': `bytes */${size}` } }).catch(() => null);
        if (st?.status === 308) { const rg = st.headers.get('Range'); off = rg ? +rg.split('-')[1] + 1 : 0; }
      }
    }
  } finally { fs.closeSync(fd); }
  throw new Error('Upload ended without an answer from YouTube');
}
export async function setThumbnailFile(videoId, path) {
  await g(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: fs.readFileSync(path) }, ytRefresh());
}
export async function addToPlaylist(playlistId, videoId) {
  await g('https://www.googleapis.com/youtube/v3/playlistItems?part=snippet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } }) }, ytRefresh());
}
export async function uploadCaptions(videoId, srtText, lang = 'en') {
  const bd = 'b' + Math.random().toString(36).slice(2);
  const body = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ snippet: { videoId, language: lang, name: 'English', isDraft: false } })}\r\n--${bd}\r\nContent-Type: application/octet-stream\r\n\r\n${srtText}\r\n--${bd}--`;
  await g('https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bd }, body }, ytRefresh());
}
const sleep = (ms) => new Promise((z) => setTimeout(z, ms));
