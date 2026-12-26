// Posting one planned post: shows you the exact video, account and caption first, then posts
// through the platform's API where it is linked, or hands the file to the app on your phone.
import { esc, modal, toast, fmtBytes, parseLocalDT } from './util.js';
import { save, byId } from './store.js';
import { PLATFORMS, accountById, checkPost, fileForPost, shareFile } from './platforms.js';
import { publishInstagramReel, publishFacebookReel, igTokenRenew } from './meta.js';

export async function postNow(video, post) {
  const acc = accountById(post.accountId); if (!acc) return toast('That account was removed');
  const P = PLATFORMS[acc.platform] || PLATFORMS.other; const issues = checkPost(video, post);
  if (post.status === 'held') return toast('This post is on hold. Resume it first.');
  if (post.status === 'posted') return toast('This post already went out. Make a new post to share it again.');
  if (post.status === 'cancelled') return toast('This post was cancelled. Restore it first.');
  if (acc.needsApproval && !post.approved) return askApproval(video, post, acc);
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
    try { const r = await shareFile(f.blob, f.name, post.caption); if (r === 'cancelled') return; post.status = 'shared'; post.doneAt = Date.now(); post.note = 'Shared to the app; confirm it went up'; await save('videos', video); hook('post.shared', video, post, acc); toast('Shared. Mark it posted once it is live.'); } catch (e) { toast('Share failed: ' + e.message, 6000); }
    return;
  }
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap'; wrap.innerHTML = `<div class="modal"><h2>Posting to ${esc(acc.name)}</h2><div class="bar" style="height:12px"><i id="pb" style="width:0%"></i></div><p id="pt" class="dim"></p></div>`; document.body.appendChild(wrap);
  const prog = (p, t) => { wrap.querySelector('#pb').style.width = Math.round(p * 100) + '%'; if (t) wrap.querySelector('#pt').textContent = t; };
  try {
    let r;
    if (acc.platform === 'instagram') { if (await igTokenRenew(acc)) await save('accounts', acc); r = await publishInstagramReel({ igId: acc.igId, igToken: acc.igToken || '', blob: f.blob, caption: post.caption, onProgress: prog }); }
    else { const { metaTargets } = await import('./meta.js'); const t = (await metaTargets()).find((x) => x.pageId === acc.pageId); if (!t) throw new Error('The Facebook Page is not in your sign-in; link it again in Accounts'); r = await publishFacebookReel({ pageId: acc.pageId, pageToken: t.pageToken, blob: f.blob, description: post.caption, scheduleAt: future ? parseLocalDT(post.at) : null, onProgress: prog }); }
    post.status = r.scheduled ? 'scheduled' : 'posted'; post.remoteId = r.id; post.doneAt = Date.now(); await save('videos', video); hook('post.posted', video, post, acc);
    toast(r.scheduled ? 'Scheduled on Facebook' : `Posted to ${P.label}`, 6000);
  } catch (e) { post.note = e.message; await save('videos', video); toast(e.message, 9000); }
  finally { wrap.remove(); }
}
export async function markPosted(video, post) { post.status = 'posted'; post.doneAt = Date.now(); await save('videos', video); hook('post.posted', video, post, accountById(post.accountId)); }
function hook(ev, v, p, acc) { import('./integrations.js').then((m) => m.emit(ev, { video: m.videoInfo(v), post: m.postInfo(p, acc) })).catch(() => {}); }
export { byId };

// Posts to accounts marked "ask me by email first" wait for the Approve link in your Gmail.
export async function askApproval(video, post, acc) {
  const { gmailReady, gmailSignInRedirect, requestApproval, gmailAddress } = await import('./gmail.js');
  const waiting = post.status === 'awaiting';
  const go = await modal({ title: 'Approve this post by email first', body: `<p>${esc(acc.name)} is set to wait for your OK. The app emails you the caption with Approve and Reject links${gmailAddress() ? ' at <b>' + esc(gmailAddress()) + '</b>' : ''}. After you press Approve in the email, this post opens with a Share button.</p>${waiting ? '<p class="dim">An approval email already went out. Sending again makes a new email with the same links.</p>' : ''}${gmailReady() ? '' : '<p class="dim">First the app needs your Gmail sign-in, with permission to send email only. You come straight back here.</p>'}`,
    actions: [{ label: 'Cancel', value: null }, { label: gmailReady() ? (waiting ? 'Send again' : 'Send approval email') : 'Continue with Google', primary: true, value: true }] });
  if (!go) return;
  if (!gmailReady()) { try { gmailSignInRedirect(location.hash.slice(1) || 'queue-posts'); } catch (e) { toast(e.message, 7000); } return; }
  try { await requestApproval(video, post, acc); toast('Approval email sent. Open it and press Approve.', 6000); }
  catch (e) { if (e.message === 'signin') { gmailSignInRedirect(location.hash.slice(1) || 'queue-posts'); return; } toast(e.message, 8000); }
}
