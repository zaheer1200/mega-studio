// Posting one planned post: shows you the exact video, account and caption first, then posts
// through the platform's API where it is linked, or hands the file to the app on your phone.
import { esc, modal, toast, fmtBytes, parseLocalDT } from './util.js';
import { save, byId } from './store.js';
import { PLATFORMS, accountById, checkPost, fileForPost, shareFile } from './platforms.js';
import { publishInstagramReel, publishFacebookReel, igTokenRenew } from './meta.js';

export async function postNow(video, post) {
  const acc = accountById(post.accountId); if (!acc) return toast('That account was removed');
  const P = PLATFORMS[acc.platform] || PLATFORMS.other; const issues = checkPost(video, post);
  const f = await fileForPost(video, post);
  if (!f?.blob) return toast(post.cut === 'teaser' ? 'Make and export the vertical teaser first (Studio: Vertical cut)' : 'Export the video first');
  const viaApi = acc.method === 'api' && ((acc.platform === 'instagram' && acc.igId) || (acc.platform === 'facebook' && acc.pageId));
  const future = post.at && parseLocalDT(post.at) > new Date(Date.now() + 11 * 60000);
  const url = URL.createObjectURL(f.blob);
  const choice = await modal({ title: `Post to ${acc.name}?`, wide: true, body: `
    <div class="g2"><video src="${url}" controls style="width:100%;max-height:50vh;background:#000;border-radius:8px"></video>
    <div><p><b>${esc(P.label)}</b> ${esc(acc.handle || '')}<br><span class="dim">${esc(video.title)} · ${post.cut === 'teaser' ? 'vertical teaser' : 'main video'} · ${fmtBytes(f.blob.size)}</span></p>
    <label class="fld">Caption<textarea id="cap" rows="8">${esc(post.caption || '')}</textarea></label>
    ${issues.length ? `<ul style="color:var(--warn);font-size:13px">${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
    <p class="dim" style="font-size:13px">${viaApi ? (acc.platform === 'facebook' && future ? `Facebook will publish it at ${esc(parseLocalDT(post.at).toLocaleString())}.` : 'Posts now through the Meta API.') : 'Opens the share sheet: pick the app, your caption is already copied, then press Post there.'}</p></div></div>`,
    actions: [{ label: 'Cancel', value: null }, ...(viaApi ? [{ label: 'Share instead', value: (w) => ({ how: 'share', cap: w.querySelector('#cap').value }) }] : []), { label: viaApi ? (acc.platform === 'facebook' && future ? 'Schedule on Facebook' : 'Post now') : 'Share to the app', primary: true, value: (w) => ({ how: viaApi ? 'api' : 'share', cap: w.querySelector('#cap').value }) }] });
  URL.revokeObjectURL(url);
  if (!choice) return;
  post.caption = choice.cap;
  if (choice.how === 'share') {
    try { const r = await shareFile(f.blob, f.name, post.caption); if (r === 'cancelled') return; post.status = 'shared'; post.doneAt = Date.now(); post.note = 'Shared to the app; confirm it went up'; await save('videos', video); toast('Shared. Mark it posted once it is live.'); } catch (e) { toast('Share failed: ' + e.message, 6000); }
    return;
  }
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = `<div class="modal"><h2>Posting to ${esc(acc.name)}</h2><div class="bar" style="height:12px"><i id="pb" style="width:0%"></i></div><p id="pt" class="dim"></p></div>`; document.body.appendChild(wrap);
  const prog = (p, t) => { wrap.querySelector('#pb').style.width = Math.round(p * 100) + '%'; if (t) wrap.querySelector('#pt').textContent = t; };
  try {
    let r;
    if (acc.platform === 'instagram') { if (await igTokenRenew(acc)) await save('accounts', acc); r = await publishInstagramReel({ igId: acc.igId, igToken: acc.igToken || '', blob: f.blob, caption: post.caption, onProgress: prog }); }
    else { const { metaTargets } = await import('./meta.js'); const t = (await metaTargets()).find((x) => x.pageId === acc.pageId); if (!t) throw new Error('The Facebook Page is not in your sign-in; link it again in Accounts'); r = await publishFacebookReel({ pageId: acc.pageId, pageToken: t.pageToken, blob: f.blob, description: post.caption, scheduleAt: future ? parseLocalDT(post.at) : null, onProgress: prog }); }
    post.status = r.scheduled ? 'scheduled' : 'posted'; post.remoteId = r.id; post.doneAt = Date.now(); await save('videos', video);
    toast(r.scheduled ? 'Scheduled on Facebook' : `Posted to ${P.label}`, 6000);
  } catch (e) { post.note = e.message; await save('videos', video); toast(e.message, 9000); }
  finally { wrap.remove(); }
}
export async function markPosted(video, post) { post.status = 'posted'; post.doneAt = Date.now(); await save('videos', video); }
export { byId };
