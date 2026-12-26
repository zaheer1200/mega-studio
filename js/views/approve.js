// Opened from the Approve or Reject link in an approval email.
import { esc } from '../util.js';
import { applyApproval } from '../gmail.js';
import { accountById } from '../platforms.js';
import { postNow } from '../publish.js';
import { go } from '../app.js';

export async function render(main, arg) {
  let r = await applyApproval(arg);
  if (r.status === 'missing') {
    // The plan may have been made on your other device: fetch the newest copy through sync, then try again.
    const sync = await import('../sync.js');
    if (sync.syncReady()) { main.innerHTML = '<p class="dim">Getting the newest plan from your other device…</p>'; try { await sync.syncNow(); r = await applyApproval(arg); } catch { /* fall through */ } }
  }
  history.replaceState(null, '', '#approve');
  if (r.status === 'missing') { main.innerHTML = `<div class="card" style="max-width:560px"><h1>This post is on another device</h1><p class="dim">The video and its plan are saved on the device where you made it. Open the approval email there and press Approve again, or turn on sync in Settings on both devices.</p><button class="pri" data-go="home">Go to Home</button></div>`; }
  else if (r.status === 'badcode') { main.innerHTML = `<div class="card" style="max-width:560px"><h1>This link is not valid</h1><p class="dim">It does not match the post's approval code, so nothing changed. Use the newest approval email.</p><button class="pri" data-go="home">Go to Home</button></div>`; }
  else {
    const acc = accountById(r.p.accountId); const ok = r.status === 'approved';
    main.innerHTML = `<div class="card" style="max-width:620px"><span class="chip ${ok ? 'ok' : 'warn'}">${ok ? 'Approved' : 'Rejected'}</span><h1 style="margin-top:8px">${esc(r.v.title || 'Your post')}</h1>
      <p class="dim">${esc(acc?.name || '')}${r.p.at ? ' · planned for ' + esc(r.p.at.replace('T', ' at ')) : ''}</p><pre>${esc(r.p.caption || '')}</pre>
      ${ok ? '<p>Press Post to open the share sheet: pick WhatsApp, choose your channel, and send. The caption is copied for you.</p><div class="row"><button class="pri lg" id="post">Post now</button><button data-go="queue-posts">Later</button></div>' : '<p class="dim">It will not be posted. You can edit it in the Writer and ask again.</p><button data-go="queue-posts">Open the posts</button>'}</div>`;
    main.querySelector('#post') && (main.querySelector('#post').onclick = () => postNow(r.v, r.p));
  }
  main.onclick = (e) => { const g = e.target.closest('[data-go]'); if (g) { const [a, b] = g.dataset.go.split('-'); go(a, b); } };
}
