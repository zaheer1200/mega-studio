// App shell: navigation, routing between views, service worker for offline use.
import { $, esc, toast } from './util.js';
import { load, S } from './store.js';
import { loadMap } from './map.js';

const ICON = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  channels: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
  research: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  ideas: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z"/>',
  writer: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  studio: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M3 20h18M7 20v-4M12 20v-4M17 20v-4"/>',
  thumbs: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>',
  queue: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  analytics: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  guide: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
};
export const ROUTES = [
  ['home', 'Home'], ['channels', 'Channels'], ['research', 'Research'], ['ideas', 'Ideas'], ['writer', 'Writer'],
  ['studio', 'Studio'], ['thumbs', 'Thumbnails'], ['queue', 'Queue'], ['analytics', 'Analytics'], ['guide', 'Guide'], ['settings', 'Settings'],
];
const views = {
  home: () => import('./views/home.js'), channels: () => import('./views/channels.js'), research: () => import('./views/research.js'),
  ideas: () => import('./views/ideas.js'), writer: () => import('./views/writer.js'), studio: () => import('./views/studio.js'),
  thumbs: () => import('./views/thumbs.js'), queue: () => import('./views/queue.js'), analytics: () => import('./views/analytics.js'),
  guide: () => import('./views/guide.js'), settings: () => import('./views/settings.js'),
};
let current;
export function go(route, arg) { location.hash = arg ? `${route}-${arg}` : route; }

async function show() {
  const raw = location.hash.slice(1) || 'home';
  const [route, ...rest] = raw.split('-'); const arg = rest.join('-');
  const name = views[route] ? route : 'home';
  for (const a of document.querySelectorAll('#nav a')) a.classList.toggle('on', a.dataset.r === name);
  try { current?.destroy?.(); } catch { /* ignore */ }
  const main = $('#main'); main.className = ''; main.scrollTop = 0;
  try {
    const mod = await views[name]();
    current = mod; await mod.render(main, arg || null);
  } catch (e) { console.error(e); main.innerHTML = `<div class="card"><h2>Something went wrong</h2><pre>${esc(e.stack || e.message)}</pre></div>`; }
}

async function boot() {
  $('#nav').innerHTML = `<div class="brand"><i>▶</i>Mega Studio</div>` + ROUTES.map(([r, l]) => `<a href="#${r}" data-r="${r}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[r]}</svg><span>${l}</span></a>`).join('');
  try { await load(); } catch (e) { $('#main').innerHTML = `<div class="card"><h2>Storage is not available here</h2><p>This browser blocked on-device storage. Open the app from its own address (see Settings, Hosting) so it can save your work.</p><pre>${esc(e.message)}</pre></div>`; return; }
  addEventListener('hashchange', show);
  await show();
  loadMap().catch(() => {});
  // Fonts ship in fonts/; a copy without them takes the same open-licence fonts from a public CDN.
  fetch('fonts/oswald-latin-600-normal.woff2', { method: 'HEAD' }).then((r) => { if (!r.ok) throw 0; }).catch(() => {
    for (const f of ['inter@5/400.css', 'inter@5/800.css', 'oswald@5/600.css', 'bebas-neue@5/400.css', 'anton@5/400.css', 'montserrat@5/800.css', 'noto-nastaliq-urdu@5/700.css']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/@fontsource/' + f; document.head.appendChild(l); }
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__install = e; });
  window.__S = S;
}
boot();
export { toast };
