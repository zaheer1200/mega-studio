// Offline support: keeps the whole app (code, fonts, maps, flags) on the device after the first visit.
const CACHE = 'mega-studio-v113';
const CORE = [
  "./",
  "css/app.css",
  "css/fonts.css",
  "data/countries-110m.json",
  "data/countries-50m.json",
  "data/countries.json",
  "data/earth-satellite-mercator-2k.jpg",
  "data/earth-satellite-mercator.jpg",
  "fonts/anton-latin-400-normal.woff2",
  "fonts/bebas-neue-latin-400-normal.woff2",
  "fonts/inter-latin-400-normal.woff2",
  "fonts/inter-latin-800-normal.woff2",
  "fonts/montserrat-latin-800-normal.woff2",
  "fonts/noto-nastaliq-urdu-arabic-700-normal.woff2",
  "fonts/oswald-latin-600-normal.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "js/ai.js",
  "js/app.js",
  "js/audio.js",
  "js/autobuild.js",
  "js/db.js",
  "js/engine.js",
  "js/export.js",
  "js/knowledge.js",
  "js/map.js",
  "js/media.js",
  "js/meta.js",
  "js/platforms.js",
  "js/publish.js",
  "js/store.js",
  "js/util.js",
  "js/views/accounts.js",
  "js/views/connect.js",
  "js/views/setup.js",
  "js/oauth.js",
  "js/seo.js",
  "js/gmail.js",
  "js/views/approve.js",
  "js/views/record.js",
  "js/views/postedit.js",
  "js/trends.js",
  "js/ideapacks.js",
  "js/finder.js",
  "js/friends.js",
  "js/sync.js",
  "js/integrations.js",
  "js/views/tools.js",
  "js/views/trends.js",
  "js/views/analytics.js",
  "js/views/channels.js",
  "js/views/guide.js",
  "js/views/home.js",
  "js/views/ideas.js",
  "js/views/queue.js",
  "js/views/research.js",
  "js/views/settings.js",
  "js/views/studio.js",
  "js/views/thumbs.js",
  "js/views/writer.js",
  "js/youtube.js",
  "lib/kokoro.web.js",
  "lib/mediabunny.min.mjs",
  "lib/topojson-client.min.js",
  "manifest.webmanifest"
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google, YouTube, AI and voice model requests go straight to the network
  // App code and pages: newest from the network, the saved copy when offline.
  // Fonts, maps, flags and libraries: the saved copy first, since they rarely change.
  const code = u.pathname.endsWith('/') || /\.(html|js|mjs|css|webmanifest|json)$/.test(u.pathname) && !u.pathname.includes('/data/');
  const save = (r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return r; };
  if (code) e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(save).catch(() => caches.match(e.request, { ignoreSearch: true })));
  else e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then(save)));
});
