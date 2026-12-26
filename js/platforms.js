// What each platform accepts, how the app posts there, and the routing plan that decides
// which video (or cut) goes to which account and when. Limits from each platform's own
// developer documentation, read 26 Dec 2026; the platform has the final word.
import { S, byId } from './store.js';
import { parseLocalDT, localDT, toast, copyText } from './util.js';
import { blobGet } from './db.js';

export const PLATFORMS = {
  youtube: { label: 'YouTube', color: '#ff0033', ratios: { long: '16:9', short: '9:16' }, maxSec: { long: 43200, short: 180 }, minSec: 1, caption: 5000, tags: 3,
    route: 'api', how: 'Uploads straight from the app with your own Google project; YouTube itself publishes at the scheduled time.' },
  instagram: { label: 'Instagram', color: '#e1306c', ratios: { short: '9:16', teaser: '9:16' }, maxSec: { short: 900, teaser: 900 }, minSec: 3, caption: 2200, tags: 5, needsMp4: true, perDay: 50,
    route: 'api+share', how: 'Reels through Meta\'s free Graph API (professional account linked to a Facebook Page, your own Meta app). Instagram has no scheduled publishing in its API, so the app posts when you press, at the planned time. The Share button sends the file to the Instagram app on your phone.' },
  facebook: { label: 'Facebook Page', color: '#1877f2', ratios: { short: '9:16', teaser: '9:16' }, maxSec: { short: 90, teaser: 90 }, minSec: 3, caption: 5000, tags: 3, perDay: 30,
    route: 'api+share', how: 'Page Reels through Meta\'s free Graph API (3 to 90 seconds); Facebook schedules them itself, 10 minutes to 29 days ahead.' },
  tiktok: { label: 'TikTok', color: '#25f4ee', ratios: { short: '9:16', teaser: '9:16' }, maxSec: { short: 600, teaser: 600 }, minSec: 3, caption: 2200, tags: 5,
    route: 'share', how: 'TikTok\'s posting API keeps every post private until TikTok audits the app, and it needs a server for its secret key. So the app shares the video to the TikTok app on your phone, with the caption copied, and you press Post there.' },
  threads: { label: 'Threads', color: '#000000', ratios: { short: '9:16', teaser: '9:16' }, maxSec: { short: 300, teaser: 300 }, minSec: 1, caption: 500, tags: 1, route: 'share', how: 'Share to the Threads app with the caption copied.' },
  x: { label: 'X', color: '#111111', ratios: { short: '9:16', teaser: '16:9' }, maxSec: { short: 140, teaser: 140 }, minSec: 1, caption: 280, tags: 2, route: 'share', how: 'Share to the X app with the caption copied.' },
  whatsapp: { label: 'WhatsApp channel', color: '#25d366', ratios: { short: '9:16', teaser: '9:16' }, maxSec: { short: 180, teaser: 180 }, minSec: 1, caption: 1000, tags: 0, route: 'share', how: 'Share to WhatsApp, pick your channel, the caption is copied.' },
  linkedin: { label: 'LinkedIn', color: '#0a66c2', ratios: { short: '9:16', long: '16:9' }, maxSec: { short: 600, long: 600 }, minSec: 3, caption: 3000, tags: 3, route: 'share', how: 'Share to the LinkedIn app with the caption copied.' },
  other: { label: 'Other', color: '#888888', ratios: { short: '9:16', long: '16:9' }, maxSec: { short: 600, long: 7200 }, minSec: 1, caption: 2000, tags: 3, route: 'share', how: 'Share or save the file and paste the caption.' },
};
export const CUT_LABEL = { short: 'Short / Reel (9:16)', long: 'Long video (16:9)', teaser: 'Vertical teaser cut from the long video' };

// Accounts of a brand. The brand's own YouTube channel is a virtual account "yt:<channelId>".
export const hasYouTube = (brand) => brand?.yt !== false;
export function brandAccounts(brand) {
  const out = !hasYouTube(brand) ? [] : [{ id: 'yt:' + brand.id, platform: 'youtube', name: brand.name + ' (YouTube)', handle: brand.handle, brandId: brand.id, formats: ['long', 'short'], slots: [...(brand.slots?.short || []), ...(brand.slots?.long || [])], virtual: true }];
  return out.concat(S.accounts.filter((a) => a.brandId === brand.id && a.status !== 'paused'));
}
export function accountById(id) { if (String(id).startsWith('yt:')) { const b = byId('channels', id.slice(3)); return b && hasYouTube(b) ? brandAccounts(b)[0] : null; } return byId('accounts', id); }

// Default routes when a brand has none: Shorts go everywhere that takes Shorts; long videos go to YouTube
// and a vertical teaser goes to the accounts that take teasers.
export function effectiveRoutes(brand) {
  if (brand.routes?.length) return brand.routes;
  const out = [];
  for (const a of brandAccounts(brand)) {
    if (a.platform === 'youtube') { out.push({ from: 'short', to: a.id, cut: 'short', delayMin: 0 }, { from: 'long', to: a.id, cut: 'long', delayMin: 0 }); continue; }
    if (a.formats.includes('short')) out.push({ from: 'short', to: a.id, cut: 'short', delayMin: a.delayMin || 0 });
    if (a.formats.includes('teaser')) out.push({ from: 'long', to: a.id, cut: 'teaser', delayMin: a.delayMin || 60 });
  }
  return out;
}

export function captionFor(video, acc) {
  const P = PLATFORMS[acc.platform] || PLATFORMS.other;
  const first = (video.description || '').split('\n').filter(Boolean).slice(0, 2).join(' ').trim() || video.title || '';
  const tags = (acc.hashtags || '').split(/\s+/).filter((t) => t.startsWith('#')).slice(0, Math.max(P.tags, 0));
  let body = acc.platform === 'x' ? video.title : `${video.title}\n\n${first !== video.title ? first + '\n\n' : ''}`;
  if (acc.platform !== 'youtube' && acc.platform !== 'x') body += (acc.cta || 'Full video on YouTube.') + '\n';
  const out = (body.trim() + (tags.length ? '\n\n' + tags.join(' ') : '')).trim();
  return out.length > P.caption ? out.slice(0, P.caption - 1) + '…' : out;
}

// Build (or refresh) a video's post plan from the brand's routes. Keeps posts already done.
export function planPosts(video) {
  const brand = byId('channels', video.channelId); if (!brand) return [];
  const base = video.publishAt ? parseLocalDT(video.publishAt) : null;
  // Your own changes stay: edited, held, cancelled, approved or already sent posts are kept as they are.
  const keep = (video.posts || []).filter((p) => ['posted', 'shared', 'scheduled', 'held', 'cancelled', 'approved', 'awaiting'].includes(p.status) || p.edited);
  const out = [...keep];
  for (const r of effectiveRoutes(brand)) {
    if (r.from !== (video.format === 'long' ? 'long' : 'short')) continue;
    const acc = accountById(r.to); if (!acc || acc.platform === 'youtube') continue; // YouTube is the video's own upload
    if (keep.some((p) => p.accountId === acc.id && p.cut === r.cut)) continue;
    let at = base ? new Date(base.getTime() + (r.delayMin || 0) * 60000) : null;
    if (at && acc.slots?.length) at = nextSlotOf(acc.slots, at);
    out.push({ id: 'post_' + Math.random().toString(36).slice(2, 9), accountId: acc.id, cut: r.cut, at: at ? localDT(at) : '', caption: captionFor(video, acc), status: 'planned' });
  }
  return out;
}

// The account's first posting time at or after a moment (same day, else the next days).
export function nextSlotOf(slots, after) {
  for (let d = 0; d < 8; d++) for (const hm of [...slots].sort()) { const [h, m] = hm.split(':').map(Number); const t = new Date(after); t.setDate(t.getDate() + d); t.setHours(h, m, 0, 0); if (t >= after) return t; }
  return after;
}
export function checkPost(video, post) {
  const acc = accountById(post.accountId); if (!acc) return ['The account was removed'];
  const P = PLATFORMS[acc.platform] || PLATFORMS.other; const issues = [];
  const meta = post.cut === 'teaser' ? video.teaserMeta : video.exportMeta;
  if (!meta) issues.push(post.cut === 'teaser' ? 'No teaser cut exported yet (Studio: Vertical cut, then export)' : 'Video not exported yet');
  else {
    const max = P.maxSec[post.cut === 'teaser' ? 'teaser' : (video.format === 'long' ? 'long' : 'short')] ?? 600;
    if (meta.dur > max) issues.push(`${P.label} takes up to ${max} s here; this is ${Math.round(meta.dur)} s`);
    if (meta.dur < P.minSec) issues.push(`${P.label} needs at least ${P.minSec} s`);
    if (meta.w > meta.h && (P.ratios[post.cut] || '9:16') === '9:16') issues.push(`${P.label} wants a vertical 9:16 file`);
    if (P.needsMp4 && meta.container !== 'mp4') issues.push(`${P.label}'s API needs MP4 (H.264 + AAC). This device exported ${meta.container?.toUpperCase()}; use Share, or export on a phone or computer whose Chrome makes MP4`);
  }
  if ((post.caption || '').length > P.caption) issues.push(`Caption is over ${P.caption} characters`);
  return issues;
}

export function allPosts() {
  const out = [];
  for (const v of S.videos) for (const p of v.posts || []) out.push({ v, p, acc: accountById(p.accountId) });
  return out.sort((a, b) => (a.p.at || '9').localeCompare(b.p.at || '9'));
}

// Android share sheet (Web Share API with files): Instagram, TikTok, Facebook, WhatsApp, Threads, X.
export async function shareFile(blob, name, caption) {
  const file = new File([blob], name, { type: blob.type || 'video/mp4' });
  await copyText(caption || '');
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: caption || '' }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; throw e; }
  }
  const { download } = await import('./util.js'); await download(blob, name);
  toast('This browser cannot share files to apps. The file was saved and the caption copied; post it in the app.', 7000);
  return 'saved';
}
export async function fileForPost(video, post) {
  if (post.fileBlobId) { const b = await blobGet(post.fileBlobId); if (b) return { blob: b, name: (post.fileName || 'post-file').replace(/[^\w.-]+/g, '-') }; }
  const id = post.cut === 'teaser' ? video.teaserBlobId : video.exportBlobId; if (!id) return null;
  const b = await blobGet(id); const meta = post.cut === 'teaser' ? video.teaserMeta : video.exportMeta;
  return { blob: b, name: (video.title || 'video').replace(/[^\w-]+/g, '-').slice(0, 60) + (post.cut === 'teaser' ? '-teaser' : '') + (meta?.ext || '.mp4') };
}
export function dueNow(withinMin = 90) {
  const now = Date.now();
  return allPosts().filter(({ p }) => ['planned', 'approved', 'awaiting'].includes(p.status) && p.at && parseLocalDT(p.at).getTime() <= now + withinMin * 60000);
}
