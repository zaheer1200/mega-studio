// Accounts hub: every brand (a YouTube channel) with all its other accounts (Instagram, Facebook,
// TikTok, Threads, X, WhatsApp channel, LinkedIn), each with its formats and posting times, plus the
// routing plan that says which video or cut goes to which account and how long after YouTube.
import { $, esc, toast, modal, confirmBox } from '../util.js';
import { S, save, remove, byId, newChannel, newAccount } from '../store.js';
import { PLATFORMS, CUT_LABEL, brandAccounts, effectiveRoutes, accountById } from '../platforms.js';
import { edit as editBrand } from './channels.js';
import { signInRedirect } from '../youtube.js';
import { metaTargets, metaSignedIn, igTokenDaysLeft } from '../meta.js';

const badge = (p) => `<span class="pill" style="border-color:${esc(PLATFORMS[p]?.color || '#666')};color:var(--ink)"><span class="dot" style="background:${esc(PLATFORMS[p]?.color || '#666')}"></span>${esc(PLATFORMS[p]?.label || p)}</span>`;

export async function render(main) {
  main.innerHTML = `<div class="view-head"><div><h1>Accounts</h1><p class="dim">Each brand has its YouTube channel and any other accounts. Routes decide which video goes where, and when.</p></div><span class="sp"></span><button class="pri" id="addBrand">Add brand</button><button id="addAcc">Add account</button></div>
  ${S.channels.map((b) => {
    const accs = brandAccounts(b); const routes = effectiveRoutes(b);
    return `<div class="card" style="border-top:3px solid ${esc(b.color)};margin-bottom:14px">
      <div class="row"><h2 style="margin:0">${esc(b.name)}</h2><span class="pill">${b.status === 'paused' ? 'Paused' : 'Active'}</span><span class="sp"></span><button class="sm" data-editb="${b.id}">Edit brand</button>${b.yt === false ? '' : `<button class="sm" data-yt="${b.id}">${b.ytChannelId ? 'YouTube linked' : 'Link YouTube'}</button>`}<button class="sm" data-routes="${b.id}">Routes</button><button class="sm pri" data-adda="${b.id}">Add account</button></div>
      <p class="dim" style="font-size:13px">${esc(b.niche)} · ${b.dailyLong} long + ${b.dailyShort} Shorts a day${b.yt === false ? ' · no YouTube channel' : b.ytTitle ? ' · YouTube: ' + esc(b.ytTitle) : ''}</p>
      <div class="scroll"><table><thead><tr><th>Account</th><th>Takes</th><th>Posting times</th><th>How it posts</th><th></th></tr></thead><tbody>
      ${accs.map((a) => `<tr><td>${badge(a.platform)} <b>${esc(a.name)}</b>${a.handle ? `<div class="dim" style="font-size:12px">${esc(a.handle)}</div>` : ''}</td><td style="font-size:13px">${a.formats.map((f) => esc(CUT_LABEL[f] || f)).join('<br>')}</td><td>${esc((a.slots || []).join(', ') || '-')}${a.delayMin ? `<div class="dim" style="font-size:12px">${a.delayMin} min after YouTube</div>` : ''}</td><td style="font-size:13px">${a.platform === 'youtube' ? 'Upload from the app' : (a.method === 'api' && (a.igId || a.pageId) ? 'Meta API (linked)' : a.method === 'api' ? 'Meta API (not linked yet)' : 'Share to the app')}</td><td>${a.virtual ? '' : `<button class="sm" data-edita="${a.id}">Edit</button>`}</td></tr>`).join('')}
      </tbody></table></div>
      <h3>Routes</h3><ul style="margin:0;padding-left:18px;font-size:14px">${routes.map((r) => { const a = accountById(r.to); return a ? `<li>${r.from === 'long' ? 'Long video' : 'Short'} → ${esc(a.name)} <span class="dim">as ${esc(CUT_LABEL[r.cut] || r.cut)}${r.delayMin ? `, from ${r.delayMin} min after YouTube` : ', from the YouTube time'}${a.slots?.length && a.platform !== 'youtube' ? ' at its next posting time' : ''}</span></li>` : ''; }).join('')}</ul>${b.routes?.length ? '' : '<p class="dim" style="font-size:12px">Default routes from each account\'s formats. Press Routes to set your own.</p>'}
    </div>`;
  }).join('')}
  <h2>What each platform takes, and how the app posts there</h2>
  <div class="scroll"><table><thead><tr><th>Platform</th><th>Longest video</th><th>Caption</th><th>Route</th></tr></thead><tbody>${Object.entries(PLATFORMS).filter(([k]) => k !== 'other').map(([k, p]) => `<tr><td>${badge(k)}</td><td>${Object.entries(p.maxSec).map(([f, s]) => `${f}: ${s >= 3600 ? Math.round(s / 3600) + ' h' : s >= 60 ? Math.round(s / 60) + ' min' : s + ' s'}`).join('<br>')}</td><td>${p.caption.toLocaleString()} characters</td><td style="font-size:13px">${esc(p.how)}</td></tr>`).join('')}</tbody></table></div>
  <p class="dim" style="font-size:13px">Limits from each platform's developer documentation, read 26 Dec 2026. The platform has the final word.</p>`;
  $('#addBrand').onclick = async () => { const c = newChannel(); await save('channels', c); editBrand(c, main, render); };
  $('#addAcc').onclick = () => editAccount(newAccount({ brandId: S.channels[0]?.id }), main, true);
  main.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.editb) editBrand(byId('channels', d.editb), main, render);
    if (d.adda) editAccount(newAccount({ brandId: d.adda }), main, true);
    if (d.edita) editAccount(byId('accounts', d.edita), main);
    if (d.routes) editRoutes(byId('channels', d.routes), main);
    if (d.yt) { try { signInRedirect(d.yt, '', 'channels'); } catch (er) { toast(er.message, 6000); } }
  };
}

export async function editAccount(a, main, isNew = false, after = render) {
  const res = await modal({ title: isNew ? 'Add account' : 'Account', wide: true, body: `
    <div class="g2"><label class="fld">Platform<select id="pf">${Object.entries(PLATFORMS).filter(([k]) => k !== 'youtube').map(([k, p]) => `<option value="${k}" ${k === a.platform ? 'selected' : ''}>${p.label}</option>`).join('')}</select></label>
    <label class="fld">Brand<select id="br">${S.channels.map((c) => `<option value="${c.id}" ${c.id === a.brandId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label class="fld">Name in the app<input id="nm" value="${esc(a.name)}" placeholder="MapInfo on Instagram"></label><label class="fld">Handle or page name<input id="hd" value="${esc(a.handle)}" placeholder="@yourhandle"></label>
    <label class="fld">Posting times (HH:MM, comma separated)<input id="sl" value="${esc((a.slots || []).join(', '))}"></label><label class="fld">Minutes after the YouTube upload<input id="dl" type="number" min="0" value="${a.delayMin || 0}"></label></div>
    <div class="row" style="margin-bottom:10px"><b style="font-size:13px">Takes:</b>${['short', 'teaser', 'long'].map((f) => `<label class="row" style="font-size:13px"><input type="checkbox" data-f="${f}" ${a.formats.includes(f) ? 'checked' : ''}> ${esc(CUT_LABEL[f])}</label>`).join('')}</div>
    <label class="fld">Hashtags for this account<input id="ht" value="${esc(a.hashtags || '')}" placeholder="#maps #history"></label>
    <label class="fld">Closing line in captions<input id="cta" value="${esc(a.cta || '')}" placeholder="Full video on YouTube."></label>
    <div class="g2"><label class="fld">How it posts<select id="md"><option value="share">Share to the app on my phone</option><option value="api" ${a.method === 'api' ? 'selected' : ''}>Meta Graph API (Instagram, Facebook Page)</option></select></label><label class="fld">Status<select id="st"><option value="active">Active</option><option value="paused" ${a.status === 'paused' ? 'selected' : ''}>Paused</option></select></label></div>
    <div id="metaBox" class="card" style="padding:10px"><b>Meta link</b> <span class="dim" id="mlinked">${a.igId ? 'Instagram account @' + esc(a.igUsername || a.igId) + (a.igToken ? ` (Instagram token, ${igTokenDaysLeft(a) ?? '?'} days left, renews itself)` : ' (through Facebook)') : a.pageId ? 'Page ' + esc(a.pageName || a.pageId) : 'not linked'}</span><div class="row" style="margin-top:6px"><button class="sm pri" id="mtok">Connect with an Instagram token</button><button class="sm" id="mlink">Sign in with Facebook and pick</button>${a.igId || a.pageId ? '<button class="sm danger" id="munlink">Disconnect</button>' : ''}</div><div id="mlist"></div></div>
    <label class="fld" style="margin-top:8px">Notes<input id="nt" value="${esc(a.note || '')}"></label>`,
    actions: [...(isNew ? [] : [{ label: 'Delete', danger: true, value: 'del' }]), { label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => w }],
    onOpen: (w, close) => {
      const sync = () => { const pf = w.querySelector('#pf').value; w.querySelector('#metaBox').hidden = !['instagram', 'facebook'].includes(pf); w.querySelector('#mtok').hidden = pf !== 'instagram'; };
      w.querySelector('#pf').onchange = sync; sync();
      w.querySelector('#mtok').onclick = async () => { const { connectInstagram } = await import('./connect.js'); close?.(null); connectInstagram(a.brandId, after.bind(null, main), a); };
      w.querySelector('#munlink') && (w.querySelector('#munlink').onclick = async () => { Object.assign(a, { igId: '', igUsername: '', igToken: '', igTokenAt: 0, igTokenExp: 0, pageId: '', pageName: '', method: 'share' }); await save('accounts', a); toast('Disconnected. It posts by Share until you connect it again.'); close?.(null); after(main); });
      w.querySelector('#mlink').onclick = async () => {
        try {
          const list = await metaTargets(); const pf = w.querySelector('#pf').value;
          const opts = pf === 'instagram' ? list.filter((t) => t.igId) : list;
          w.querySelector('#mlist').innerHTML = opts.length ? opts.map((t, i) => `<div class="row" style="font-size:13px;margin-top:4px"><span>${pf === 'instagram' ? '@' + esc(t.igUsername) + ' <span class="dim">(Page ' + esc(t.pageName) + ')</span>' : esc(t.pageName)}</span><span class="sp"></span><button class="sm" data-pick="${i}">Use</button></div>`).join('') : `<p class="dim">${pf === 'instagram' ? 'No Instagram professional account is linked to your Facebook Pages.' : 'No Facebook Pages found.'}</p>`;
          w.querySelector('#mlist').onclick = (ev) => { const i = ev.target.dataset.pick; if (i == null) return; const t = opts[+i]; Object.assign(a, { pageId: t.pageId, pageName: t.pageName, igId: pf === 'instagram' ? t.igId : '', igUsername: t.igUsername }); w.querySelector('#mlinked').textContent = pf === 'instagram' ? 'Instagram account @' + t.igUsername : 'Page ' + t.pageName; w.querySelector('#md').value = 'api'; };
        } catch (er) { toast(er.message, 7000); }
      };
    },
  });
  if (res === 'del') { if (await confirmBox('Remove this account?', 'Its planned posts stay on the videos until you remove them.', 'Remove', true)) { await remove('accounts', a.id); after(main); } return; }
  if (!res) return;
  const q = (id) => res.querySelector('#' + id).value;
  const slots = q('sl').split(',').map((x) => x.trim()).filter((x) => /^\d{1,2}:\d{2}$/.test(x)).map((x) => x.padStart(5, '0'));
  Object.assign(a, { platform: q('pf'), brandId: q('br'), name: q('nm') || `${byId('channels', q('br'))?.name} on ${PLATFORMS[q('pf')].label}`, handle: q('hd'), slots, delayMin: +q('dl') || 0, hashtags: q('ht'), cta: q('cta'), method: q('md'), status: q('st'), note: q('nt'), formats: [...res.querySelectorAll('[data-f]')].filter((x) => x.checked).map((x) => x.dataset.f) });
  if (!a.formats.length) a.formats = ['short'];
  await save('accounts', a); after(main);
  if (a.method === 'api' && !metaSignedIn() && !a.igId && !a.pageId) toast('Link the Meta account when you are ready: Settings has the one-time Meta app steps.', 6000);
}

async function editRoutes(b, main) {
  let rows = structuredClone(effectiveRoutes(b)); const accs = brandAccounts(b);
  const draw = (w) => { w.querySelector('#rt').innerHTML = rows.map((r, i) => `<tr><td><select data-i="${i}" data-k="from"><option value="short">Short</option><option value="long" ${r.from === 'long' ? 'selected' : ''}>Long video</option></select></td>
    <td><select data-i="${i}" data-k="to">${accs.map((a) => `<option value="${a.id}" ${a.id === r.to ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></td>
    <td><select data-i="${i}" data-k="cut">${Object.entries(CUT_LABEL).map(([k, l]) => `<option value="${k}" ${k === r.cut ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></td>
    <td><input type="number" min="0" data-i="${i}" data-k="delayMin" value="${r.delayMin || 0}" style="width:80px"></td><td><button class="sm ghost" data-del="${i}">×</button></td></tr>`).join(''); };
  const res = await modal({ title: `Routes for ${b.name}`, wide: true, body: `<p class="dim">Each line: when this kind of video is made, post it (or its cut) to that account, this many minutes after the YouTube time.</p>
    <div class="scroll"><table><thead><tr><th>When</th><th>Post to</th><th>As</th><th>Minutes after</th><th></th></tr></thead><tbody id="rt"></tbody></table></div><div class="row" style="margin-top:8px"><button class="sm" id="radd">+ Route</button><button class="sm" id="rdef">Back to defaults</button></div>`,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save routes', primary: true, value: () => rows }],
    onOpen: (w) => { draw(w);
      w.addEventListener('change', (e) => { const i = e.target.dataset.i; if (i == null) return; const k = e.target.dataset.k; rows[+i][k] = k === 'delayMin' ? +e.target.value : e.target.value; });
      w.addEventListener('click', (e) => { if (e.target.dataset.del != null) { rows.splice(+e.target.dataset.del, 1); draw(w); } if (e.target.id === 'radd') { rows.push({ from: 'short', to: accs[0].id, cut: 'short', delayMin: 0 }); draw(w); } if (e.target.id === 'rdef') { b.routes = []; rows = structuredClone(effectiveRoutes(b)); draw(w); } });
    } });
  if (!res) return; b.routes = res; await save('channels', b); render(main);
}
