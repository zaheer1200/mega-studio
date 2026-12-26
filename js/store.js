// In-memory copy of the device database, with save helpers and change events.
import * as db from './db.js';
import { uid } from './util.js';

export const S = { channels: [], videos: [], ideas: [], projects: [], uploads: [], accounts: [], settings: {} };
const listeners = new Set();
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const emit = (what) => listeners.forEach((f) => f(what));

export const DEFAULT_SETTINGS = {
  apiKey: '', oauthClientId: '', region: 'US', tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  wpm: 145, shortWpm: 165,
  ai: { provider: 'none', key: '', model: '', base: '' },
  metaAppId: '',
  voice: { engine: 'kokoro', kokoroVoice: 'am_michael', speed: 1, dtype: 'q8' },
  loudness: -14, peak: -1.5, noMusic: true,
  uploadsToday: { date: '', n: 0 },
};

export async function load() {
  for (const s of ['channels', 'videos', 'ideas', 'projects', 'uploads', 'accounts']) S[s] = await db.all(s);
  S.settings = Object.assign({}, DEFAULT_SETTINGS, (await db.kvGet('settings')) || {});
  S.settings.ai = Object.assign({}, DEFAULT_SETTINGS.ai, S.settings.ai);
  S.settings.voice = Object.assign({}, DEFAULT_SETTINGS.voice, S.settings.voice);
  if (!S.channels.length) await seed();
  if (!S.settings.accountsSeeded) { await seedAccounts(); S.settings.accountsSeeded = true; await saveSettings(); }
  if (!S.settings.fix3) await fixPlatforms();
  if (!S.settings.fix5) await fillIdeaPacks();
  // Ideas whose video was deleted go back to the idea bank.
  { const ids = new Set(S.videos.map((v) => v.id)); for (const i of S.ideas) if (i.used && !ids.has(i.used)) { i.used = null; await save('ideas', i); } }
  if (!S.settings.fix4) { for (const a of S.accounts.filter((x) => x.platform === 'whatsapp' && x.needsApproval == null)) { a.needsApproval = true; await save('accounts', a); } S.settings.fix4 = true; await saveSettings(); }
}
export const ACCENTS = { red: ['#ff3b30', '#ff6a3d'], blue: ['#2f7bff', '#4f9bff'], green: ['#1fb85a', '#3bd273'], purple: ['#8b5cf6', '#a78bfa'], orange: ['#ff8a00', '#ffab3d'], pink: ['#ec4899', '#f472b6'] };
export function applyLook() { const a = ACCENTS[S.settings.accent] || ACCENTS.red; const r = document.documentElement.style; r.setProperty('--acc', a[0]); r.setProperty('--acc-b', a[1]); }
export async function saveSettings() { await db.kvSet('settings', S.settings); applyLook(); emit('settings'); }
export async function save(store, obj) {
  obj.updated = Date.now();
  const list = S[store]; const i = list.findIndex((o) => o.id === obj.id);
  if (i < 0) list.push(obj); else list[i] = obj;
  await db.put(store, obj); emit(store); return obj;
}
export async function remove(store, id) { S[store] = S[store].filter((o) => o.id !== id); await db.del(store, id); import('./sync.js').then((m) => m.noteDeleted(id)).catch(() => {}); emit(store); }
export const byId = (store, id) => S[store].find((o) => o.id === id);
export const channelOf = (v) => byId('channels', v?.channelId) || S.channels[0];

export const STAGES = ['idea', 'script', 'voice', 'edit', 'thumbnail', 'ready', 'scheduled', 'published'];
export const STAGE_LABEL = { idea: 'Idea', script: 'Script', voice: 'Voice', edit: 'Edit', thumbnail: 'Thumbnail', ready: 'Ready to upload', scheduled: 'Scheduled', published: 'Published' };

export function newChannel(p = {}) {
  return Object.assign({
    id: uid('ch_'), name: 'New channel', handle: '', niche: '', lang: 'English', audience: 'US, UK, CA, AU',
    color: '#e8251a', yt: true, instructions: 'Voiceover and sound effects only. No music.',
    dailyLong: 1, dailyShort: 2, slots: { long: ['18:00'], short: ['12:00', '20:00'] },
    brand: { bg: '#0e1116', bg2: '#1c2430', ink: '#ffffff', accent: '#e8251a', font: 'Oswald' },
    voice: 'am_michael', status: 'active', stats: { subs: 0, hours: 0, shortsViews: 0, updated: '' }, playlistId: '', ytChannelId: '',
  }, p);
}
export function newVideo(p = {}) {
  return Object.assign({ id: uid('v_'), channelId: S.channels[0]?.id, title: '', format: 'short', stage: 'idea', keyword: '', angle: '', scenes: [], titles: [], description: '', tags: '', privacy: 'private', publishAt: '', checklist: {}, notes: '', created: Date.now() }, p);
}

async function seed() {
  // Starting channels from the owner's projects. He can edit or remove them.
  const map = newChannel({ name: 'MapInfo Insights', niche: 'Map-animated history and geography explainers', color: '#e8251a', voice: 'am_michael',
    instructions: 'History on the map beats geography facts. Male voice, no music, sound effects about 6 dB under the voice. Dark map, 2-3 bright colours, flags inside countries. Shorts 30-50 s that loop; long videos 8:00 with 6-8 chapters. Final loudness -14 LUFS, peak -1.5 dB.',
    brand: { bg: '#0b1220', bg2: '#16233a', ink: '#ffffff', accent: '#ffcc00', font: 'Oswald' } });
  const tower = newChannel({ name: 'Tap to Tower', niche: '3D-style long videos and Shorts', color: '#2f7bff', dailyLong: 0, dailyShort: 2, voice: 'am_adam',
    brand: { bg: '#0d0d12', bg2: '#22223a', ink: '#ffffff', accent: '#2f7bff', font: 'Anton' } });
  const dawn = newChannel({ name: 'Zaheer | Dawn Brief & English', yt: false, niche: 'Daily Dawn current affairs for CSS/PMS students', lang: 'English + Urdu', audience: 'Pakistan', color: '#0a8f5b', dailyLong: 0, dailyShort: 1,
    slots: { long: [], short: ['20:00'] }, voice: 'am_michael',
    instructions: 'Same format every day: a 60-second recap of Dawn highlights with an on-screen 60-second timer, smooth soft transitions, no harsh sound. English with Urdu, editorial word of the day, map or graph visuals where they fit. End with "join my WhatsApp channel English with Zaheer". Exam-paper style, PPSC/FPSC level.',
    brand: { bg: '#f4f1ea', bg2: '#e3ddd0', ink: '#111111', accent: '#0a8f5b', font: 'Montserrat' } });
  for (const c of [map, tower, dawn]) await save('channels', c);
  const ideas = [
    ['The day the biggest country on Earth disappeared', 'soviet union collapse map', 'anniversary angle, 15 republics one by one', 'long'],
    ['Why Russia has an exclave inside Europe', 'kaliningrad history', 'one strange border, story with a twist', 'short'],
    ['How one country became two in a single night', 'country split map', 'dated event, map reveals', 'short'],
    ['Why Africa\'s borders are so straight', 'africa borders explained', 'map lines drawn on screen', 'long'],
    ['The tiny country that owns a slice of another', 'enclave exclave map', 'pins and zoom', 'short'],
  ];
  for (const [idea, keyword, angle, format] of ideas) await save('ideas', { id: uid('i_'), channelId: map.id, idea, keyword, angle, format, source: 'Starter ideas', created: Date.now() });
}

// ---------- social accounts (Instagram, Facebook, TikTok and others) ----------
// A channel above is a brand/project with its own YouTube channel. Accounts are the other places
// the same brand posts to. Routes say which video (and which cut) goes to which account, and when.
export function newAccount(p = {}) {
  const o = Object.assign({ id: uid('ac_'), platform: 'instagram', name: '', handle: '', brandId: S.channels[0]?.id, formats: ['short'], slots: ['19:00'], daily: 1, delayMin: 0, method: 'share', hashtags: '', status: 'active', note: '' }, p);
  if (o.needsApproval == null) o.needsApproval = o.platform === 'whatsapp';
  return o;
}
export function routesOf(brand) { return brand?.routes || []; }
// Zaheer | Dawn Brief & English is an Instagram page (zaheer.dawnbrief) with no YouTube channel, and
// MapInfo Insights is a YouTube channel only; earlier copies guessed other accounts for it.
async function fixPlatforms() {
  const dawn = S.channels.find((c) => /dawn/i.test(c.name));
  if (dawn && !dawn.ytChannelId) { dawn.yt = false; await save('channels', dawn); }
  const map = S.channels.find((c) => /mapinfo/i.test(c.name));
  if (map) for (const a of S.accounts.filter((x) => x.brandId === map.id && ['instagram', 'facebook', 'tiktok'].includes(x.platform) && !x.igId && !x.pageId)) { a.status = 'paused'; await save('accounts', a); }
  for (const a of S.accounts.filter((x) => x.platform === 'whatsapp' && x.needsApproval == null)) { a.needsApproval = true; await save('accounts', a); }
  S.settings.fix3 = true; await saveSettings();
}
async function seedAccounts() {
  if (S.accounts.length) return;
  const dawn = S.channels.find((c) => /dawn/i.test(c.name));
  const map = S.channels.find((c) => /mapinfo/i.test(c.name));
  const list = [];
  if (dawn) list.push(newAccount({ platform: 'instagram', name: 'Dawn Brief on Instagram', handle: 'zaheer.dawnbrief', brandId: dawn.id, formats: ['short'], slots: ['20:00'], hashtags: '#css #pms #dawn #currentaffairs #ppsc', note: 'Daily 60-second recap Reel' }),
    newAccount({ platform: 'whatsapp', name: 'English with Zaheer (WhatsApp channel)', handle: 'English with Zaheer', brandId: dawn.id, formats: ['short'], slots: ['20:15'], note: 'Share the Reel with the day\'s summary' }));
  for (const a of list) await save('accounts', a);
}

// Fill every brand that has fewer than 10 ideas with its starter pack, once, and give the old starter ideas a pillar.
const OLD_PILLAR = { 'africa borders explained': ['Strange borders', 4], 'enclave exclave map': ['Strange borders', 4], 'country split map': ['History on the map', 4], 'kaliningrad history': ['Strange borders', 5], 'soviet union collapse map': ['History on the map', 5] };
export async function fillIdeaPacks(brand) {
  const { packFor } = await import('./ideapacks.js');
  for (const c of brand ? [brand] : S.channels) {
    const mine = S.ideas.filter((i) => i.channelId === c.id);
    for (const i of mine) { const o = OLD_PILLAR[i.keyword]; if (o && !i.pillar) { i.pillar = o[0]; i.priority = i.priority || o[1]; await save('ideas', i); } }
    if (!brand && mine.length >= 10) continue;
    const have = new Set(mine.map((i) => i.idea.toLowerCase()));
    let n = 0;
    for (const [idea, keyword, angle, format, pillar, priority] of packFor(c)) {
      if (have.has(idea.toLowerCase())) continue;
      await save('ideas', { id: uid('i_'), channelId: c.id, idea, keyword, angle, format, pillar, priority, source: 'Starter pack', created: Date.now() - n++ });
    }
  }
  if (!brand) { S.settings.fix5 = true; await saveSettings(); }
}

// Near-duplicate check for ideas: shared words against the same brand's ideas and video titles.
const IDEA_STOP = new Set('the a an of to in on for and or how why what is are was with from by at its it this that your you do does did vs'.split(' '));
const bag = (t) => new Set(String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !IDEA_STOP.has(w)));
export function similar(text, chId, selfId) {
  const a = bag(text); if (a.size < 2) return null;
  const pool = [...S.ideas.filter((x) => x.id !== selfId && x.channelId === chId).map((x) => ({ kind: 'idea', text: x.idea })), ...S.videos.filter((v) => v.channelId === chId && v.title).map((v) => ({ kind: 'video', text: v.title }))];
  let best = null, top = 0;
  for (const p of pool) { const b = bag(p.text); if (!b.size) continue; let n = 0; for (const w of a) if (b.has(w)) n++; const sc = n / Math.min(a.size, b.size); if (n >= 2 && sc > top) { top = sc; best = p; } }
  return top >= 0.6 ? best : null;
}
