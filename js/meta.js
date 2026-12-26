// Instagram and Facebook Page publishing with Meta's free Graph API and your own Meta app.
// Sign-in is Facebook Login in the browser; tokens stay in memory for this session only.
// Instagram: professional account linked to a Facebook Page; Reels 3 s to 15 min, MP4 H.264 + AAC,
// no scheduling in the API (the app posts at the time you press). Facebook Page Reels: 3 to 90 s,
// scheduled by Facebook 10 minutes to 29 days ahead.
import { S } from './store.js';

const V = 'v27.0';
const G = `https://graph.facebook.com/${V}/`;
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
export const metaSignedIn = () => !!user;
export async function metaSignIn() {
  const FB = await loadSDK();
  const scope = 'pages_show_list,pages_read_engagement,pages_manage_posts,business_management,instagram_basic,instagram_content_publish,publish_video';
  const r = await new Promise((res) => FB.login(res, { scope, return_scopes: true }));
  if (!r.authResponse) throw new Error('Facebook sign-in was closed');
  user = { token: r.authResponse.accessToken, exp: Date.now() + (r.authResponse.expiresIn || 3600) * 1000 }; targets = null;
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
  if (!user) await metaSignIn();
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
export async function publishInstagramReel({ igId, blob, caption, onProgress = () => {} }) {
  if (!user) await metaSignIn();
  const c = await g(`${igId}/media`, { media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: 'true' }, 'POST');
  onProgress(0.05, 'Uploading');
  await rupload(c.uri || `https://rupload.facebook.com/ig-api-upload/${V}/${c.id}`, user.token, blob, (p) => onProgress(0.1 + p * 0.5, 'Uploading'));
  for (let i = 0; i < 60; i++) {
    const st = await g(c.id, { fields: 'status_code,status' });
    if (st.status_code === 'FINISHED') break;
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error('Instagram could not process the video: ' + (st.status || st.status_code));
    onProgress(0.6 + i / 60 * 0.3, 'Instagram is processing the video'); await new Promise((r) => setTimeout(r, 10000));
  }
  const pub = await g(`${igId}/media_publish`, { creation_id: c.id }, 'POST');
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
