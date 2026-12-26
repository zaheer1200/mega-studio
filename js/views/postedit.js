// One place to change a planned post, on phone or computer: text, time, account, file, approval,
// hold or cancel. Works until the post is sent; a post Facebook already scheduled is changed there.
import { esc, modal, toast, pickFile, uid, fmtBytes, parseLocalDT } from '../util.js';
import { save, byId } from '../store.js';
import { PLATFORMS, accountById, brandAccounts, checkPost, fileForPost, CUT_LABEL } from '../platforms.js';
import { blobSet } from '../db.js';

export const STATUS = {
  planned: ['Planned', ''], awaiting: ['Waiting for your email OK', 'warn'], approved: ['Approved', 'ok'], held: ['On hold', 'warn'],
  cancelled: ['Cancelled', ''], rejected: ['Rejected', ''], shared: ['Shared to app', 'warn'], posted: ['Posted', 'ok'], scheduled: ['Scheduled', 'ok'],
};
export const statusChip = (p) => { const s = STATUS[p.status] || STATUS.planned; return `<span class="chip ${s[1]}">${s[0]}</span>`; };
export const isOpen = (p) => !['posted', 'cancelled', 'rejected'].includes(p.status);

export async function editPost(v, p) {
  const brand = byId('channels', v.channelId); const accs = brand ? brandAccounts(brand).filter((a) => a.platform !== 'youtube') : [];
  const f = await fileForPost(v, p).catch(() => null); const url = f?.blob ? URL.createObjectURL(f.blob) : '';
  const acc = accountById(p.accountId); const P = PLATFORMS[acc?.platform] || PLATFORMS.other;
  const remote = p.status === 'scheduled';
  const res = await modal({ title: 'Edit post', wide: true, body: `
    <div class="g2 postedit">${url ? `<video src="${url}" controls playsinline style="width:100%;max-height:46vh;background:#000;border-radius:12px"></video>` : '<div class="empty">No file yet: export the video in the Studio, or pick a file below.</div>'}
    <div>
      ${remote ? '<p class="note">Facebook already holds this post for its scheduled time. Changes here do not reach Facebook; edit or delete it in Meta Business Suite.</p>' : ''}
      <div class="row">${statusChip(p)}<span class="dim small">${esc(v.title || '(untitled)')}</span></div>
      <label class="fld">Post to<select id="pa">${accs.map((a) => `<option value="${a.id}" ${a.id === p.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <div class="g2"><label class="fld">When<input id="pat" type="datetime-local" value="${esc(p.at || '')}"></label>
      <label class="fld">Which video<select id="pc">${Object.entries(CUT_LABEL).filter(([k]) => k !== 'long').map(([k, l]) => `<option value="${k}" ${k === p.cut ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <label class="fld">Caption <span class="dim" id="cc"></span><textarea id="pcap" rows="7">${esc(p.caption || '')}</textarea></label>
      <div class="row small"><button class="sm" id="pfile">Use another file</button><span class="dim" id="pfn">${p.fileBlobId ? 'Own file: ' + esc(p.fileName || '') : f?.blob ? fmtBytes(f.blob.size) : ''}</span></div>
      ${acc?.needsApproval ? `<label class="row small" style="margin-top:8px"><input type="checkbox" id="pap" ${p.approved ? 'checked' : ''}> I approve this post (same as the Approve link in the email)</label>` : ''}
      <ul id="piss" class="lint" style="color:var(--warn)"></ul>
    </div></div>`,
    actions: [
      ...(isOpen(p) ? [{ label: p.status === 'held' ? 'Resume' : 'Hold', value: () => ({ k: p.status === 'held' ? 'resume' : 'hold' }) }, { label: 'Cancel post', danger: true, value: () => ({ k: 'cancel' }) }] : p.status === 'cancelled' ? [{ label: 'Restore', value: () => ({ k: 'resume' }) }] : []),
      { label: 'Close', value: null }, { label: 'Save', primary: true, value: (w) => ({ k: 'save', x: w._get() }) }],
    onOpen: (w) => {
      const cap = w.querySelector('#pcap'); let newFile = null;
      const upd = () => { const a = accountById(w.querySelector('#pa').value) || acc; const lim = (PLATFORMS[a?.platform] || P).caption; w.querySelector('#cc').textContent = `${cap.value.length} / ${lim}`; w.querySelector('#cc').style.color = cap.value.length > lim ? 'var(--bad)' : ''; const iss = checkPost(v, { ...p, accountId: w.querySelector('#pa').value, cut: w.querySelector('#pc').value, caption: cap.value }); w.querySelector('#piss').innerHTML = iss.map((x) => `<li>${esc(x)}</li>`).join(''); };
      cap.oninput = upd; w.querySelector('#pa').onchange = upd; w.querySelector('#pc').onchange = upd; upd();
      w.querySelector('#pfile').onclick = async () => { const file = await pickFile('video/*,image/*'); if (!file) return; newFile = file; w.querySelector('#pfn').textContent = 'Will use: ' + file.name + ' (' + fmtBytes(file.size) + ')'; w._file = file; };
      w._get = () => ({ accountId: w.querySelector('#pa').value, at: w.querySelector('#pat').value, cut: w.querySelector('#pc').value, caption: cap.value, approved: w.querySelector('#pap')?.checked, file: w._file || newFile });
    },
  });
  if (url) URL.revokeObjectURL(url);
  if (!res) return false;
  const k = res.k;
  if (k === 'hold') { p.status = 'held'; p.edited = true; }
  if (k === 'resume') { p.status = p.approved ? 'approved' : 'planned'; p.edited = true; }
  if (k === 'cancel') { p.status = 'cancelled'; p.edited = true; }
  if (k === 'save') {
    const x = res.x; Object.assign(p, { accountId: x.accountId, at: x.at, cut: x.cut, caption: x.caption, edited: true });
    if (x.file) { const id = uid('pf_'); await blobSet(id, x.file); p.fileBlobId = id; p.fileName = x.file.name; }
    if (x.approved != null) { if (x.approved && !p.approved) { p.approved = true; p.approvedAt = Date.now(); if (['planned', 'awaiting'].includes(p.status)) p.status = 'approved'; } else if (!x.approved && p.approved) { p.approved = false; if (p.status === 'approved') p.status = 'planned'; } }
  }
  await save('videos', v); toast(k === 'hold' ? 'On hold: it will not post' : k === 'cancel' ? 'Post cancelled' : k === 'resume' ? 'Back in the plan' : 'Saved'); return true;
}
export { parseLocalDT };
