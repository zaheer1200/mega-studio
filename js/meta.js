// Instagram and Facebook Page publishing with Meta's free Graph API and your own Meta app.
// Two ways in: an Instagram token pasted once (kept on this device only, renewed by the app),
// or Facebook Login in the browser (token kept in memory for this session only).
// Instagram: professional account linked to a Facebook Page; Reels 3 s to 15 min, MP4 H.264 + AAC,
// no scheduling in the API (the app posts at the time you press). Facebook Page Reels: 3 to 90 s,
// scheduled by Facebook 10 minutes to 29 days ahead.
import { S } from './store.js';
import { kvGet, kvSet } from './db.js';

const V = 'v27.0';
const G = `https://graph.facebook.com/${V}/`;
const GI = `https://graph.instagram.com/${V}/`;
let sdk, user = null, targets = null;
function loadSDK() {
  if (sdk) return sdk;
  sdk = new Promise((res, rej) => {
    if (!S.settings.metaAppId) return rej(new Error('Add your Meta app ID in Settings first.'));
    window.fbAsyncInit = () => { window.FB.init({ appId: S.settings.metaAppId, cookie: false, xfbml: false, version: V }); res(window.FB); };
    const s = document.createElement('script'); s.src = 'https://connect.facebook.net/en_US/sdk.js'; s.async = true;
    s.onerror = () => { sdk = null; rej(new Error('Facebook sign-in could not load. Open the app from its own web address.')); };
    document.head.appendChild(s);
  });
  return sdk;
}
export const metaSignedIn = () => !!user && user.exp > Date.now() + 60000;
const SCOPE = 'pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish';
export async function loadMetaToken() { try { const u = await kvGet('metaUser'); if (u?.exp > Date.now() + 60000) user = u; } catch { /* storage off */ } }
async function keep() { try { await kvSet('metaUser', user); } catch { /* storage off */ } }
// Same-tab Facebook sign-in: the page goes to Facebook's own login and comes back with the access.
export function metaSignInRedirect(want = 'instagram', brandId = '', back = 'connect') {
  if (!S.settings.metaAppId) throw new Error('Add your Meta app ID first.');
  const state = 'meta.' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem('ms-oauth', JSON.stringify({ kind: 'meta', want, brandId, state, back }));
  const q = new URLSearchParams({ client_id: S.settings.metaAppId, redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ''), response_type: 'token', scope: SCOPE, state });
  location.assign(`https://www.facebook.com/${V}/dialog/oauth?` + q);
}
export async function acceptMetaReturn(p) {
  if (p.get('error')) throw new Error(p.get('error_reason') === 'user_denied' ? 'Facebook sign-in was cancelled.' : 'Facebook sign-in failed: ' + (p.get('error_description') || p.get('error')).replace(/\+/g, ' '));
  user = { token: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000 }; targets = null; await keep();
}
export async function metaSignOut() { user = null; targets = null; try { await kvSet('metaUser', null); } catch { /* storage off */ } }
export async function metaSignIn() {
  const FB = await loadSDK();
  const r = await new Promise((res) => FB.login(res, { scope: SCOPE, return_scopes: true }));
  if (!r.authResponse) throw new Error('Facebook sign-in was closed');
  user = { token: r.authResponse.accessToken, exp: Date.now() + (r.authResponse.expiresIn || 3600) * 1000 }; targets = null; await keep();
  return user;
}
async function g(path, params = {}, method = 'GET', token = user?.token) {
  const qs = new URLSearchParams({ ...params, access_token: token });
  const r = await fetch(G + path + (method === 'GET' ? '?' + qs : ''), method === 'GET' ? {} : { method, body: qs });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error?.message || `Meta API error ${r.status}`); return j;
}
// Pages you manage, with their linked Instagram professional accounts.
export async function metaTargets() {
  if (targets) return targets;
  if (!metaSignedIn()) await metaSignIn();
  const j = await g('me/accounts', { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100 });
  targets = (j.data || []).map((p) => ({ pageId: p.id, pageName: p.name, pageToken: p.access_token, igId: p.instagram_business_account?.id || '', igUsername: p.instagram_business_account?.username || '' }));
  return targets;
}
async function rupload(url, token, blob, onProgress) {
  // Meta's resumable upload host. It may refuse browser requests (CORS); then the error says to use Share.
  try {
    const r = await fetch(url, { method: 'POST', headers: { Authorization: 'OAuth ' + token, offset: '0', file_size: String(blob.size) }, body: blob });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error?.message || j.debug_info?.message || 'Upload refused (' + r.status + ')');
    onProgress?.(1); return j;
  } catch (e) { throw new Error(`Meta's upload server did not accept the file from this browser (${e.message}). Use Share to post from the app instead.`); }
}
// Quick route: Instagram API with Instagram Login. The owner makes a token in his own Meta app
// (Instagram > API setup with Instagram business login > Generate token) and pastes it here once.
// It lasts 60 days and the app renews it on its own (renewal needs no secret).
async function gi(path, params = {}, method = 'GET', token) {
  const qs = new URLSearchParams({ ...params, access_token: token });
  const r = await fetch(GI + path + (method === 'GET' ? '?' + qs : ''), method === 'GET' ? {} : { method, body: qs });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram API error ${r.status}`); return j;
}
export async function igTokenCheck(token) {
  token = String(token || '').trim().replace(/^Bearer\s+/i, '');
  if (token.length < 40) throw new Error('That does not look like a full token. Copy the whole token from Meta.');
  const j = await gi('me', { fields: 'user_id,username,account_type,profile_picture_url' }, 'GET', token);
  return { igId: String(j.user_id || j.id), username: j.username, accountType: j.account_type, picture: j.profile_picture_url || '', token };
}
// Renews the token when it is over a day old; returns true when the account changed.
export async function igTokenRenew(acc) {
  if (!acc?.igToken) return false;
  const age = Date.now() - (acc.igTokenAt || 0);
  if (age < 864e5) return false;
  try {
    const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(acc.igToken)}`);
    const j = await r.json(); if (!r.ok || j.error || !j.access_token) throw new Error(j.error?.message || 'renewal refused');
    acc.igToken = j.access_token; acc.igTokenAt = Date.now(); acc.igTokenExp = Date.now() + (j.expires_in || 5184000) * 1000; acc.igTokenErr = '';
  } catch (e) { acc.igTokenErr = e.message; }
  return true;
}
export const igTokenDaysLeft = (acc) => acc?.igTokenExp ? Math.max(0, Math.round((acc.igTokenExp - Date.now()) / 864e5)) : null;

export async function publishInstagramReel({ igId, blob, caption, igToken = '', onProgress = () => {} }) {
  let call, tok;
  if (igToken) { call = (p, prm, m) => gi(p, prm, m, igToken); tok = igToken; }
  else { if (!user) await metaSignIn(); call = (p, prm, m) => g(p, prm, m); tok = user.token; }
  const c = await call(`${igId}/media`, { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true' }, 'POST');
  onProgress(0.05, 'Uploading');
  await rupload(c.uri || `https://rupload.facebook.com/ig-api-upload/${V}/${c.id}`, tok, blob, (p) => onProgress(0.1 + p * 0.5, 'Uploading'));
  for (let i = 0; i < 60; i++) {
    const st = await call(c.id, { fields: 'status_code,status' });
    if (st.status_code === 'FINISHED') break;
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error('Instagram could not process the video: ' + (st.status || st.status_code));
    onProgress(0.6 + i / 60 * 0.3, 'Instagram is processing the video'); await new Promise((r) => setTimeout(r, 10000));
  }
  const pub = await call(`${igId}/media_publish`, { creation_id: c.id }, 'POST');
  onProgress(1, 'Published'); return { id: pub.id };
}
export async function publishFacebookReel({ pageId, pageToken, blob, description, scheduleAt = null, onProgress = () => {} }) {
  const s = await g(`${pageId}/video_reels`, { upload_phase: 'start' }, 'POST', pageToken);
  onProgress(0.05, 'Uploading');
  await rupload(s.upload_url || `https://rupload.facebook.com/video-upload/${V}/${s.video_id}`, pageToken, blob, (p) => onProgress(0.1 + p * 0.7, 'Uploading'));
  const fin = { upload_phase: 'finish', video_id: s.video_id, description, video_state: scheduleAt ? 'SCHEDULED' : 'PUBLISHED' };
  if (scheduleAt) fin.scheduled_publish_time = String(Math.floor(scheduleAt.getTime() / 1000));
  await g(`${pageId}/video_reels`, fin, 'POST', pageToken);
  onProgress(1, scheduleAt ? 'Scheduled' : 'Published'); return { id: s.video_id, scheduled: !!scheduleAt };
}
export async function igPublishingLimit(igId) { try { const j = await g(`${igId}/content_publishing_limit`, { fields: 'quota_usage,config' }); return j.data?.[0]; } catch { return null; } }
