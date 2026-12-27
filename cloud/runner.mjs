// Mega Studio cloud runner. GitHub Actions runs this every 15 minutes (see .github/workflows/cloud.yml),
// so your plan keeps moving while your phone and computer are off.
// What it does: uploads to YouTube the videos you sent to the cloud from the app (Queue > Ready to upload >
// Upload from the cloud). Sending a video there is your approval for that exact video. It never makes, edits,
// approves or posts anything else. A brand linked to a different YouTube channel is skipped, never uploaded.
// Results go to a small file in your Drive app data folder; the app reads it on its next sync.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import * as G from './google.mjs';

const MAX_PER_RUN = 3, MAX_PER_DAY = 5, MAX_TRIES = 3;
const now = Date.now(); const day = new Date().toISOString().slice(0, 10);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export async function run() {
  try { await G.accessToken(); } catch (e) { if (/^setup:/.test(e.message)) { log('Cloud runner is not set up yet:', e.message.slice(7)); return { setup: false }; } throw e; }
  const sync = await G.readJson(G.SYNC_FILE);
  const cloud = await G.readJson(G.CLOUD_FILE, null) || { v: 1, jobs: {}, runs: [] };
  cloud.jobs ||= {}; cloud.runs ||= [];
  if (!sync?.records) { note(cloud, 'No synced plan found yet. Turn on Sync in the app (Settings) with the same Google account.'); await G.writeJson(G.CLOUD_FILE, cloud); return cloud; }
  // Which YouTube channel each refresh token uploads to.
  const tokenFor = new Map();
  for (const rt of G.ytRefreshList()) { try { const id = await G.myChannelId(rt); if (id && !tokenFor.has(id)) tokenFor.set(id, rt); } catch (e) { log('A YouTube sign-in did not work:', e.message); } }
  const channelId = [...tokenFor.keys()].join(', ');
  const brands = sync.records.channels || [];
  // Sending a video to the cloud again (after a fix) starts it fresh.
  for (const v of sync.records.videos || []) { const j = cloud.jobs[v.id]; if (j && j.state !== 'done' && (v.cloud?.sentAt || 0) > (j.at || 0)) delete cloud.jobs[v.id]; }
  const waiting = (sync.records.videos || []).filter((v) => v.cloud?.fileId && !v.ytId && !['done', 'cancelled'].includes(cloud.jobs[v.id]?.state) && (cloud.jobs[v.id]?.tries || 0) < MAX_TRIES && (v.cloud.uploadAt || 0) <= now);
  const today = Object.values(cloud.jobs).filter((j) => j.state === 'done' && j.day === day).length;
  let did = 0;
  for (const v of waiting) {
    if (did >= MAX_PER_RUN || today + did >= MAX_PER_DAY) { log('Daily or per-run limit reached; the rest wait for the next run.'); break; }
    const brand = brands.find((b) => b.id === v.channelId); const job = cloud.jobs[v.id] = { ...(cloud.jobs[v.id] || {}), title: v.title, brand: brand?.name || '' };
    if (!tokenFor.size) { job.state = 'failed'; job.error = 'Could not read which YouTube channel the cloud is signed in to.'; continue; }
    const target = brand?.ytChannelId || (tokenFor.size === 1 ? [...tokenFor.keys()][0] : '');
    if (!target) { job.state = 'cancelled'; job.error = `${brand?.name || 'This brand'} is not linked to a YouTube channel. Link it in the app (Connect), then send the video again.`; continue; }
    if (!tokenFor.has(target)) { job.state = 'cancelled'; job.error = `The cloud has no sign-in for ${brand?.ytTitle || brand?.name || 'this channel'}. Add one (README, Cloud runner), then send the video again. Nothing was uploaded.`; continue; }
    G.useChannelToken(tokenFor.get(target));
    if (/\[check\]/i.test((v.scenes || []).map((s) => s.vo).join(' '))) { job.state = 'cancelled'; job.error = 'A fact is still marked [check]. Nothing was uploaded.'; continue; }
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-')); job.tries = (job.tries || 0) + 1; job.at = Date.now();
    try {
      log('Uploading', JSON.stringify(v.title));
      const file = path.join(dir, 'video.mp4'); await G.downloadTo(v.cloud.fileId, file);
      let publishAt = v.cloud.publishAt || null; const notes = [];
      if (publishAt && publishAt < Date.now() + 15 * 60000) { publishAt = null; notes.push('its publish time had passed, so it was uploaded as private'); }
      const res = await G.uploadVideoFile(file, { ...v.cloud.meta, captions: undefined, publishAt, privacy: publishAt ? 'private' : (v.cloud.meta?.privacy || 'private') });
      if (v.cloud.thumbId) { try { const t = path.join(dir, 'thumb.jpg'); await G.downloadTo(v.cloud.thumbId, t); await G.setThumbnailFile(res.id, t); notes.push('thumbnail set'); } catch (e) { notes.push('thumbnail not set (' + e.message + ')'); } }
      if (v.cloud.meta?.captions) { try { await G.uploadCaptions(res.id, v.cloud.meta.captions, (v.cloud.meta.lang || 'en').slice(0, 2)); notes.push('captions added'); } catch (e) { notes.push('captions not added (' + e.message + ')'); } }
      if (brand?.playlistId) { try { await G.addToPlaylist(brand.playlistId, res.id); notes.push('added to playlist'); } catch (e) { notes.push('playlist: ' + e.message); } }
      Object.assign(job, { state: 'done', ytId: res.id, status: res.status?.privacyStatus || '', publishAt: publishAt || 0, day, notes: notes.join(', '), error: '' });
      await G.deleteFile(v.cloud.fileId); if (v.cloud.thumbId) await G.deleteFile(v.cloud.thumbId);
      did++; log('Done:', 'youtu.be/' + res.id, notes.join(', '));
    } catch (e) { job.state = 'failed'; job.error = e.message; log('Failed:', e.message); }
    finally { fs.rmSync(dir, { recursive: true, force: true }); await G.writeJson(G.CLOUD_FILE, cloud); }
  }
  note(cloud, did ? `Uploaded ${did} video${did > 1 ? 's' : ''}.` : waiting.length ? 'Videos are waiting; see each one for why.' : 'Nothing to do.', channelId);
  await G.writeJson(G.CLOUD_FILE, cloud);
  return cloud;
}
function note(cloud, text, channelId = '') { cloud.lastRun = { at: Date.now(), text, channelId }; cloud.runs = [{ at: Date.now(), text }, ...(cloud.runs || [])].slice(0, 20); log(text); }

if (import.meta.url === `file://${process.argv[1]}`) run().catch((e) => { console.error('Cloud runner error:', e.message); process.exitCode = 1; });
