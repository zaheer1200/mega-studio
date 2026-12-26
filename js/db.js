// Everything is stored on this device in IndexedDB: records (channels, videos, ideas,
// projects, settings) and media blobs (clips, voice, exports). No server.
const DB_NAME = 'mega-studio', VER = 2;
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['channels', 'videos', 'ideas', 'projects', 'uploads', 'accounts']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
      if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
    };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); location.reload(); }; res(d); };
    r.onerror = () => rej(r.error);
    // An older copy of the app open in another tab or window holds the database; say so instead of hanging.
    r.onblocked = () => { const m = document.querySelector('#main'); if (m) m.innerHTML = '<div class="card"><h2>Close the other Mega Studio tab</h2><p>An older copy of Mega Studio is open in another tab or window. Close it (or reload it), and this page continues by itself.</p></div>'; };
  });
  return dbp;
}
const tx = async (store, mode, fn) => {
  const d = await open();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); const s = t.objectStore(store);
    const out = fn(s);
    t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
    t.onerror = () => rej(t.error);
  });
};
export const all = (store) => tx(store, 'readonly', (s) => s.getAll());
export const get = (store, id) => tx(store, 'readonly', (s) => s.get(id));
export const put = (store, obj) => tx(store, 'readwrite', (s) => { s.put(obj); return obj; });
export const del = (store, id) => tx(store, 'readwrite', (s) => s.delete(id));
export const kvGet = (k) => tx('kv', 'readonly', (s) => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', (s) => s.put(v, k));
export const blobGet = (k) => tx('blobs', 'readonly', (s) => s.get(k));
export const blobSet = (k, v) => tx('blobs', 'readwrite', (s) => s.put(v, k));
export const blobDel = (k) => tx('blobs', 'readwrite', (s) => s.delete(k));
export const blobKeys = () => tx('blobs', 'readonly', (s) => s.getAllKeys());

export async function exportAll(withMedia = false) {
  const out = { app: 'mega-studio', version: 1, at: new Date().toISOString() };
  for (const s of ['channels', 'videos', 'ideas', 'projects', 'uploads', 'accounts']) out[s] = await all(s);
  // Sign-in tokens stay on this device: a backup file never carries them.
  out.accounts = out.accounts.map(({ igToken, igTokenAt, igTokenExp, ...a }) => a);
  // Keys stay out of backup files too; paste them again after a restore.
  const st = await kvGet('settings'); out.settings = st && { ...st, apiKey: '', ai: { ...(st.ai || {}), key: '' }, aiTools: (st.aiTools || []).map((t) => ({ ...t, key: '' })), hooks: (st.hooks || []).map((h) => ({ ...h, url: '' })) };
  if (withMedia) {
    out.blobs = {};
    for (const k of await blobKeys()) {
      const b = await blobGet(k);
      if (b instanceof Blob) out.blobs[k] = { type: b.type, data: await blobToB64(b) };
    }
  }
  return out;
}
export async function importAll(data) {
  for (const s of ['channels', 'videos', 'ideas', 'projects', 'uploads', 'accounts']) for (const o of data[s] || []) { if (s === 'accounts') { const cur = await get(s, o.id); if (cur?.igToken && !o.igToken) Object.assign(o, { igToken: cur.igToken, igTokenAt: cur.igTokenAt, igTokenExp: cur.igTokenExp }); } await put(s, o); }
  if (data.settings) { const cur = (await kvGet('settings')) || {}; await kvSet('settings', { ...data.settings, apiKey: data.settings.apiKey || cur.apiKey || '', ai: { ...(data.settings.ai || {}), key: data.settings.ai?.key || cur.ai?.key || '' }, aiTools: cur.aiTools?.length ? cur.aiTools : (data.settings.aiTools || []), hooks: cur.hooks?.length ? cur.hooks : (data.settings.hooks || []) }); }
  for (const [k, v] of Object.entries(data.blobs || {})) await blobSet(k, b64ToBlob(v.data, v.type));
}
function blobToB64(b) { return new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b); }); }
function b64ToBlob(s, type) { const bin = atob(s); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type }); }
