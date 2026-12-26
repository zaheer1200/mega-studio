// Approval by email: the app sends you an email from your own Gmail (Gmail API, send-only
// permission) with the post and two links back to this app. Nothing is posted until you open the
// Approve link; then the app hands the video and caption to WhatsApp (or the other app) for you.
// WhatsApp has no official API for Channels, so the app never posts there by itself.
import { S, save, byId } from './store.js';
import { kvGet, kvSet } from './db.js';
import { uid } from './util.js';

const SCOPE = 'https://www.googleapis.com/auth/gmail.send openid email';
let tok = null;
export async function loadGmail() { try { const t = await kvGet('gmailUser'); if (t?.exp > Date.now() + 60000) tok = t; } catch { /* storage off */ } }
export const gmailReady = () => !!tok && tok.exp > Date.now() + 60000;
export const gmailAddress = () => tok?.email || S.settings.approvalEmail || '';
export function gmailSignInRedirect(back = 'queue-posts') {
  if (!S.settings.oauthClientId) throw new Error('Add your Google OAuth client ID first (Connect, YouTube).');
  const state = 'gm.' + Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem('ms-oauth', JSON.stringify({ kind: 'gmail', state, back }));
  const q = new URLSearchParams({ client_id: S.settings.oauthClientId, redirect_uri: location.origin + location.pathname.replace(/index\.html$/, ''), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', prompt: 'select_account', state });
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
}
export async function acceptGmailReturn(p) {
  if (p.get('error')) throw new Error('Gmail sign-in was not allowed: ' + p.get('error'));
  const t = { token: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') || 3600) * 1000, email: '' };
  try { const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + t.token } }); const j = await r.json(); t.email = j.email || ''; } catch { /* no email */ }
  tok = t; await kvSet('gmailUser', t);
  if (t.email && !S.settings.approvalEmail) { S.settings.approvalEmail = t.email; }
  return t;
}
export async function gmailSignOut() { const t = tok; tok = null; await kvSet('gmailUser', null); if (t?.token) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t.token), { method: 'POST' }); } catch { /* offline */ } } }

const b64url = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

// Sends the approval email for one planned post. Only ever to your own address.
export async function requestApproval(video, post, acc) {
  if (!gmailReady()) throw new Error('signin');
  const to = gmailAddress(); if (!to) throw new Error('Add the email address for approvals in Settings.');
  post.approveCode = post.approveCode || uid('ap').slice(-14); post.status = 'awaiting'; post.askedAt = Date.now();
  const idx = video.posts.indexOf(post);
  const link = (what) => `${appUrl()}#approve-${video.id}~${idx}~${post.approveCode}~${what}`;
  const when = post.at ? post.at.replace('T', ' at ') : 'when you approve';
  const body = [
    `Mega Studio has a post ready for ${acc.name}.`,
    '',
    `Video: ${video.title || '(untitled)'}`,
    `Planned for: ${when}`,
    '',
    'Caption:',
    post.caption || '(no caption)',
    '',
    `Approve it: ${link('yes')}`,
    `Reject it: ${link('no')}`,
    '',
    'Open the link on the device where you made the video; the video file is stored there.',
    'Nothing is posted until you approve, and then you post it yourself with one tap.',
  ].join('\r\n');
  const raw = [`To: ${to}`, `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent('Approve post: ' + (video.title || 'new video') + ' for ' + acc.name)))}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', body].join('\r\n');
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: 'Bearer ' + tok.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401) { tok = null; throw new Error('signin'); } throw new Error(j.error?.message || 'Gmail did not send the email (' + r.status + ')'); }
  await save('videos', video); return true;
}

// Reads an approve link: #approve-<videoId>~<index>~<code>~yes|no
export async function applyApproval(arg) {
  const [vid, i, code, what] = String(arg || '').split('~');
  const v = byId('videos', vid); const p = v?.posts?.[+i];
  if (!v || !p) return { status: 'missing' };
  if (!p.approveCode || p.approveCode !== code) return { status: 'badcode', v, p };
  if (what === 'no') { p.status = 'rejected'; p.approved = false; } else { p.approved = true; p.status = 'approved'; p.approvedAt = Date.now(); } if (what !== 'no') import('./integrations.js').then((m) => m.emit('post.approved', { video: m.videoInfo(v), post: m.postInfo(p) })).catch(() => {});
  await save('videos', v); return { status: what === 'no' ? 'rejected' : 'approved', v, p };
}
export { kvGet };
