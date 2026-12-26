// App shell: navigation, routing between views, service worker for offline use.
import { $, esc, toast } from './util.js';
import { load, S, onChange, saveSettings, applyLook } from './store.js';
import { finishSignIn } from './oauth.js';

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  channels: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  find: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  tools: '<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="M19 15l.8 1.9 1.9.8-1.9.8L19 20l-.8-1.9-1.9-.8 1.9-.8z"/>',
  trends: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  research: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  ideas: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z"/>',
  writer: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  studio: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M3 20h18M7 20v-4M12 20v-4M17 20v-4"/>',
  thumbs: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
  queue: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  guide: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"/>',
  record: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
  connect: '<path d="M9 15l6-6"/><path d="M11 6l1.5-1.5a4.2 4.2 0 0 1 6 6L17 12"/><path d="M13 18l-1.5 1.5a4.2 4.2 0 0 1-6-6L7 12"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  setup: '<path d="M5 13l4 4L19 7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
};
// If a screen fails because this device still holds an older copy of part of the app,
// clear the saved copy and reload once, so updates always load cleanly.
async function selfHeal(e) {
  const msg = String(e && (e.message || e));
  if (!/does not provide an export|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg)) return false;
  if (sessionStorage.getItem('ms-healed') === location.hash) return false;
  sessionStorage.setItem('ms-healed', location.hash);
  const m = document.querySelector('#main'); if (m) m.innerHTML = '<div class="card"><h2>Updating Mega Studio…</h2><p class="dim">Loading the newest version.</p></div>';
  try { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); const rs = await navigator.serviceWorker?.getRegistrations?.() || []; await Promise.all(rs.map((r) => r.unregister())); } catch {}
  location.reload(); return true;
}
export const ROUTES = [
  ['home', 'Home'], ['trends', 'Trends'], ['research', 'Research'], ['ideas', 'Ideas'], ['writer', 'Writer'], ['studio', 'Studio'], ['record', 'Record'], ['thumbs', 'Thumbnails'],
  ['queue', 'Queue'], ['connect', 'Connect'], ['channels', 'Brands'], ['analytics', 'Analytics'], ['tools', 'AI & add-ons'], ['guide', 'Guide'], ['settings', 'Settings'],
];
const GROUPS = [[null, ['home']], ['Create', ['trends', 'research', 'ideas', 'writer', 'studio', 'record', 'thumbs']], ['Publish', ['queue', 'connect', 'channels']], ['Grow', ['analytics', 'tools', 'guide']]];
const PHONE = ['home', 'trends', 'writer', 'queue'];
const views = {
  home: () => import('./views/home.js'), trends: () => import('./views/trends.js'), tools: () => import('./views/tools.js'), channels: () => import('./views/accounts.js'), research: () => import('./views/research.js'),
  ideas: () => import('./views/ideas.js'), writer: () => import('./views/writer.js'), studio: () => import('./views/studio.js'),
  thumbs: () => import('./views/thumbs.js'), queue: () => import('./views/queue.js'), analytics: () => import('./views/analytics.js'),
  guide: () => import('./views/guide.js'), settings: () => import('./views/settings.js'), connect: () => import('./views/connect.js'),
  setup: () => import('./views/setup.js'), approve: () => import('./views/approve.js'), record: () => import('./views/record.js'),
};
const LABEL = Object.fromEntries(ROUTES);
const ico = (r) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[r] || ICON.more}</svg>`;
const link = (r, cls = '') => `<a href="#${r}" data-r="${r}" class="${cls}">${ico(r)}<span>${LABEL[r] || r}</span></a>`;
function drawNav() {
  const setupLeft = !S.settings.setupDone;
  $('#nav').innerHTML = `<div class="brand"><i>▶</i>Mega Studio</div><a href="#" class="desk findbtn" id="findBtn" title="Find anything (Ctrl K)">${ico('find')}<span>Find</span><kbd>Ctrl K</kbd></a>
    ${GROUPS.map(([g, rs]) => `${g ? `<div class="ngroup">${g}</div>` : ''}${rs.map((r) => link(r, PHONE.includes(r) ? 'ph' : 'desk')).join('')}`).join('')}
    <div class="sp desk"></div>${setupLeft ? `<a href="#setup" data-r="setup" class="desk setup-cta">${ico('setup')}<span>Finish setup</span></a>` : ''}${link('settings', 'desk')}
    <a href="#" class="ph" id="moreBtn" data-r="more">${ico('more')}<span>More</span></a>`;
  $('#moreBtn').onclick = (e) => { e.preventDefault(); openMore(); };
  $('#findBtn').onclick = (e) => { e.preventDefault(); find(); };
}
function find() { import('./finder.js').then((m) => m.openFinder(ROUTES, go)); }
addEventListener('keydown', (e) => { const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable; if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) { e.preventDefault(); find(); } });
function openMore() {
  const w = document.createElement('div'); w.className = 'sheet-wrap';
  w.innerHTML = `<div class="sheet" role="dialog" aria-label="All screens"><div class="grab"></div><div class="sheet-grid"><a href="#" data-find="1">${ico('find')}<span>Find</span></a>${[...ROUTES.map(([r]) => r).filter((r) => !PHONE.includes(r)), ...(S.settings.setupDone ? [] : ['setup'])].map((r) => `<a href="#${r}">${ico(r)}<span>${r === 'setup' ? 'Finish setup' : LABEL[r]}</span></a>`).join('')}</div></div>`;
  w.onclick = (e) => { if (e.target.closest('[data-find]')) { e.preventDefault(); w.remove(); find(); return; } if (e.target === w || e.target.closest('a')) w.remove(); };
  document.body.appendChild(w);
}
let current;
export function go(route, arg) { location.hash = arg ? `${route}-${arg}` : route; }

async function show() {
  if (/(^#|&)(access_token|error)=/.test(location.hash)) await finishSignIn();
  const raw = location.hash.slice(1) || 'home';
  const [route, ...rest] = raw.split('-'); const arg = rest.join('-');
  const name = views[route] ? route : 'home';
  for (const a of document.querySelectorAll('#nav a')) a.classList.toggle('on', a.dataset.r === name || (a.dataset.r === 'more' && !PHONE.includes(name)));
  document.body.dataset.view = name;
  try { current?.destroy?.(); } catch { /* ignore */ }
  const main = $('#main'); main.className = ''; main.scrollTop = 0;
  try {
    const mod = await views[name]();
    current = mod; await mod.render(main, arg || null);
  } catch (e) { console.error(e); if (await selfHeal(e)) return; main.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="dim">Your work is saved. Try the screen again, or copy the details for a fix.</p><div class="row"><button class="pri" id="errretry">Try again</button><button id="errcopy">Copy details</button></div><pre>${esc(e.stack || e.message)}</pre></div>`; main.querySelector('#errretry').onclick = () => location.reload(); const c = main.querySelector('#errcopy'); if (c) c.onclick = () => navigator.clipboard?.writeText(String(e.stack || e.message)).then(() => toast('Copied'), () => {}); }
}

async function boot() {
  try { await load(); applyLook(); } catch (e) { $('#main').innerHTML = `<div class="card"><h2>Storage is not available here</h2><p>This browser blocked on-device storage. Open the app from its own address (see Settings, Hosting) so it can save your work.</p><pre>${esc(e.message)}</pre></div>`; return; }
  drawNav(); onChange((w) => { if (w === 'settings') drawNav(); });
  const { loadTokens } = await import('./youtube.js'); const { loadMetaToken } = await import('./meta.js');
  const { loadGmail } = await import('./gmail.js'); const sync = await import('./sync.js');
  await Promise.all([loadTokens(), loadMetaToken(), loadGmail(), sync.loadSync()]);
  // While signed in to Drive, keep this device and your other one in step: on open, then every 5 minutes.
  const autoSync = async () => { if (!sync.syncReady() || document.hidden) return; try { const r = await sync.syncNow(); await saveSettings(); if (r.got) toast(`${r.got} updates came in from your other device. Open a screen again to see them.`, 6000); } catch { /* shown on Settings */ } };
  setTimeout(autoSync, 2500); setInterval(autoSync, 5 * 60000);
  // While the app is open, a post whose time has come shows a reminder (a device notice if you allowed it in Settings).
  const told = new Set(JSON.parse(sessionStorage.getItem('ms-told') || '[]'));
  const remind = async () => {
    const { dueNow } = await import('./platforms.js');
    for (const { v, p, acc } of dueNow(0).filter(({ p }) => new Date(p.at).getTime() > Date.now() - 6 * 36e5)) { // older ones wait on Home and in the Queue
      const key = `${v.id}|${acc?.id || ''}|${p.at}`; if (told.has(key)) continue; told.add(key);
      const text = `Time to post "${v.title || 'your video'}"${acc?.name ? ' on ' + acc.name : ''}.`;
      if (window.Notification?.permission === 'granted' && document.hidden) { try { const n = new Notification('Mega Studio', { body: text, icon: 'icons/icon-192.png', tag: key }); n.onclick = () => { focus(); go('queue', 'posts'); n.close(); }; } catch { toast(text, 8000); } }
      else toast(text, 8000);
    }
    sessionStorage.setItem('ms-told', JSON.stringify([...told].slice(-200)));
  };
  setTimeout(remind, 4000); setInterval(remind, 60000);
  const back = await finishSignIn();
  // A first visit opens the setup guide; it can be closed and found again under More.
  if (!back && !S.settings.setupDone && !S.settings.setupSeen && (!location.hash || location.hash === '#home')) { S.settings.setupSeen = true; saveSettings(); history.replaceState(null, '', '#setup'); }
  // A More menu opens toward the side that has room, so it never hides under the sidebar or off the screen.
  document.addEventListener('toggle', (e) => { const d = e.target; if (!d.matches?.('details.menu') || !d.open) return; const p = d.querySelector('.menu-pop'); if (!p) return;
    p.style.left = ''; p.style.right = ''; const r = p.getBoundingClientRect(); const minX = Math.max(8, $('#main')?.getBoundingClientRect().left || 0);
    if (r.left < minX) { p.style.left = '0'; p.style.right = 'auto'; } }, true);
  addEventListener('hashchange', show);
  await show();
  // The world map (about 850 KB) loads only when a screen that draws maps opens, so the app starts fast on phones.
  // Fonts ship in fonts/; a copy without them takes the same open-licence fonts from a public CDN.
  fetch('fonts/oswald-latin-600-normal.woff2', { method: 'HEAD' }).then((r) => { if (!r.ok) throw 0; }).catch(() => {
    for (const f of ['inter@5/400.css', 'inter@5/800.css', 'oswald@5/600.css', 'bebas-neue@5/400.css', 'anton@5/400.css', 'montserrat@5/800.css', 'noto-nastaliq-urdu@5/700.css']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/@fontsource/' + f; document.head.appendChild(l); }
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
    // When a new version arrives, offer a reload instead of leaving the old one on screen.
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; const b = document.createElement('div'); b.className = 'update-bar'; b.innerHTML = 'Mega Studio was updated. <button class="sm pri">Reload</button>'; b.querySelector('button').onclick = () => location.reload(); document.body.appendChild(b); });
  }
  const net = () => document.body.classList.toggle('offline', !navigator.onLine); addEventListener('online', net); addEventListener('offline', net); net();
  // Ask the browser to keep this app's data even when the phone runs low on space.
  try { navigator.storage?.persist?.(); } catch {}
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__install = e; });
  window.__S = S;
}
boot();
export { toast };
