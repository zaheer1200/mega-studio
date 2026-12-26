// Growth tools written for this app, in the spirit of the best creator extensions:
// keyword score and tag finder (like vidIQ, TubeBuddy, Keywords Everywhere), SEO score for a video,
// script readability (like a grammar checker), competitor tracker (like Social Blade and VisualPing)
// and a snippets library (like a clipboard manager). All free: YouTube Data API key and autocomplete.
import { S } from './store.js';
import { kvGet, kvSet } from './db.js';
import { api, withStats, channelStats, suggest, channelLookup, isoDaysAgo } from './youtube.js';

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const STOP = new Set('a an the and or of to in on for with is are was were be by at from as it this that these those how why what when who your you my i we our their his her its into vs not no do does did can will'.split(' '));

// ---------- keyword score and tag finder ----------
// Volume: how often YouTube autocomplete offers the phrase and its variants, plus views a day of
// the top results. Competition: how big the channels in the top results are and how many put the
// exact phrase in the title. Opportunity = demand against competition, 0 to 100.
export async function keywordReport(q) {
  q = q.trim(); if (!q) throw new Error('Type a keyword');
  const sug = await suggest(q).catch(() => []);
  const longer = await Promise.all(['', ' how', ' why', ' best'].map((m) => suggest(q + m).catch(() => [])));
  const related = [...new Set([...sug, ...longer.flat()])].filter((s) => s.toLowerCase() !== q.toLowerCase()).slice(0, 30);
  const j = await api('search', { part: 'snippet', q, type: 'video', maxResults: 25, order: 'relevance', regionCode: S.settings.region });
  const vids = await withStats(j.items.map((i) => i.id.videoId));
  const ch = await channelStats(vids.map((v) => v.channelId));
  const now = Date.now();
  const rows = vids.map((v) => { const c = ch.get(v.channelId) || {}; const days = Math.max(1, (now - Date.parse(v.published)) / 864e5); return { ...v, subs: c.subs || 0, perDay: v.views / days, days, exact: v.title.toLowerCase().includes(q.toLowerCase()), outlier: c.videos ? v.views / (c.views / c.videos) : 0 }; });
  const perDay = median(rows.map((r) => r.perDay)); const subs = median(rows.map((r) => r.subs));
  const exact = rows.filter((r) => r.exact).length / Math.max(1, rows.length);
  const fresh = rows.filter((r) => r.days < 180).length / Math.max(1, rows.length);
  const small = rows.filter((r) => r.subs < 50000 && r.views > 10000).length;
  const volume = clamp(Math.round(sug.length * 4 + Math.log10(1 + perDay) * 16));
  const competition = clamp(Math.round(Math.log10(1 + subs) * 14 + exact * 25 - small * 2));
  const score = clamp(Math.round(volume * 0.6 + (100 - competition) * 0.4 + fresh * 8));
  // Tags used by the top videos, counted, plus words common in their titles.
  const tagCount = new Map();
  for (const r of rows) for (const t of r.tags || []) { const k = t.toLowerCase().trim(); if (k) tagCount.set(k, (tagCount.get(k) || 0) + 1); }
  const words = new Map();
  for (const r of rows) for (const w of r.title.toLowerCase().match(/[\p{L}\d']+/gu) || []) if (!STOP.has(w) && w.length > 2) words.set(w, (words.get(w) || 0) + 1);
  return {
    q, score, volume, competition, related, perDay, subs, exact, fresh, small,
    tags: [...tagCount].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, c]) => ({ t, c })),
    words: [...words].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w, c]) => ({ w, c })),
    results: rows.sort((a, b) => b.perDay - a.perDay),
  };
}
export const scoreWord = (s) => (s >= 70 ? 'Excellent' : s >= 55 ? 'Good' : s >= 40 ? 'Fair' : 'Hard');

// Tags for a video: the keyword, its autocomplete phrases, then tags the top videos share. YouTube
// allows 500 characters of tags; a short, exact set works better than a long one.
export async function suggestTags(keyword, title = '') {
  const out = []; const add = (t) => { t = t.toLowerCase().replace(/[<>,]/g, '').trim(); if (t && !out.includes(t) && out.join(',').length + t.length < 450) out.push(t); };
  add(keyword);
  for (const s of (await suggest(keyword).catch(() => [])).slice(0, 6)) add(s);
  if (S.settings.apiKey) { try { const r = await keywordReport(keyword); for (const x of r.tags.filter((x) => x.c >= 2).slice(0, 10)) add(x.t); } catch { /* key or quota */ } }
  for (const w of (title.toLowerCase().match(/[\p{L}\d']+/gu) || []).filter((w) => !STOP.has(w) && w.length > 3).slice(0, 3)) add(w);
  return out;
}

// ---------- SEO score for one video ----------
export function seoScore(v) {
  const kw = (v.keyword || '').toLowerCase().trim(); const title = v.title || ''; const d = v.description || '';
  const tags = String(v.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
  const first = d.slice(0, 160).toLowerCase(); const kw1 = kw.split(' ')[0] || '';
  const checks = [
    [!!kw, 10, 'A target keyword is set', 'Set a target keyword at the top of the Writer'],
    [!!kw && title.toLowerCase().includes(kw), 14, 'The title has the exact keyword', 'Put the exact keyword in the title'],
    [!!kw1 && title.toLowerCase().indexOf(kw1) > -1 && title.toLowerCase().indexOf(kw1) < 25, 6, 'The keyword comes early in the title', 'Move the keyword nearer the start of the title'],
    [title.length >= 25 && title.length <= 70, 8, `The title length is good (${title.length} characters)`, `Keep the title between 25 and 70 characters (now ${title.length})`],
    [!!kw && first.includes(kw), 12, 'The first two lines of the description have the keyword', 'Use the keyword in the first two lines of the description'],
    [d.length >= 250, 8, 'The description is full enough', 'Write at least 250 characters of description'],
    [v.format !== 'long' || /(^|\n)0?0:00/.test(d), 8, v.format === 'long' ? 'The description has chapters' : 'Shorts need no chapters', 'Add chapters (0:00 Intro …) to the description'],
    [(d.match(/#[\p{L}\d_]+/gu) || []).length >= 1 && (d.match(/#[\p{L}\d_]+/gu) || []).length <= 5, 6, 'There are 1 to 5 hashtags', 'Add 1 to 5 hashtags (YouTube ignores all of them past 15)'],
    [tags.length >= 5 && tags.join(',').length <= 500, 8, `There are ${tags.length} tags`, tags.join(',').length > 500 ? 'Tags are over 500 characters: cut some' : 'Add 5 to 15 tags (press Find tags)'],
    [!!kw && tags.some((t) => t.toLowerCase() === kw), 6, 'The first tag is the keyword', 'Make the keyword one of the tags'],
    [!!v.thumbBlobId, 8, 'A thumbnail is ready', 'Make a thumbnail'],
    [!!(v.pinned || '').trim(), 6, 'A pinned comment is ready', 'Write a pinned comment that asks a question'],
  ];
  let s = 0, max = 0; const good = [], fix = [];
  for (const [ok, w, yes, no] of checks) { max += w; if (ok) { s += w; good.push(yes); } else fix.push(no); }
  return { score: Math.round(s / max * 100), good, fix };
}

// ---------- readability (plain-English checker for scripts) ----------
const syl = (w) => { w = w.toLowerCase().replace(/[^a-z]/g, ''); if (w.length <= 3) return 1; w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, ''); return Math.max(1, (w.match(/[aeiouy]{1,2}/g) || []).length); };
export function readability(text) {
  const t = String(text || '').trim(); if (!t) return null;
  const sentences = t.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => /\w/.test(x));
  const words = t.match(/[A-Za-z']+/g) || []; if (!words.length) return null;
  const syllables = words.reduce((a, w) => a + syl(w), 0);
  const wps = words.length / Math.max(1, sentences.length);
  const flesch = Math.round(206.835 - 1.015 * wps - 84.6 * (syllables / words.length));
  const long = sentences.filter((x) => (x.match(/\S+/g) || []).length > 22);
  const passive = sentences.filter((x) => /\b(is|are|was|were|be|been|being)\s+\w+(ed|en)\b/i.test(x));
  const counts = new Map(); for (const w of words.map((x) => x.toLowerCase())) if (!STOP.has(w) && w.length > 4) counts.set(w, (counts.get(w) || 0) + 1);
  const repeated = [...counts].filter(([, c]) => c >= Math.max(4, words.length / 60)).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const doubles = [...t.matchAll(/\b(\w+)\s+\1\b/gi)].map((m) => m[0]).slice(0, 5);
  const grade = flesch >= 80 ? 'Very easy' : flesch >= 65 ? 'Easy' : flesch >= 50 ? 'Fairly hard' : 'Hard';
  return { flesch, grade, wps: +wps.toFixed(1), long, passive, repeated, doubles, words: words.length };
}

// ---------- competitor tracker ----------
export async function trackerList() { return (await kvGet('tracker')) || []; }
async function trackerSave(l) { await kvSet('tracker', l); }
export async function trackerAdd(handle) {
  const c = await channelLookup(handle); const l = await trackerList();
  if (l.some((x) => x.id === c.id)) throw new Error(c.title + ' is already tracked');
  l.push({ id: c.id, title: c.title, snaps: [snap(c)] }); await trackerSave(l); return c;
}
function snap(c) { const last = [...c.recent].sort((a, b) => Date.parse(b.published) - Date.parse(a.published))[0]; return { t: Date.now(), subs: c.subs, views: c.views, videos: c.videos, lastId: last?.id || '', lastTitle: last?.title || '', lastAt: last?.published || '', best: [...c.recent].sort((a, b) => b.outlier - a.outlier).slice(0, 3).map((v) => ({ id: v.id, title: v.title, outlier: +v.outlier.toFixed(1) })) }; }
export async function trackerCheck(onEach = () => {}) {
  const l = await trackerList(); const news = [];
  for (const x of l) {
    try {
      const c = await channelLookup(x.id); const s = snap(c); const prev = x.snaps.at(-1);
      if (prev && s.lastId && s.lastId !== prev.lastId) news.push({ ch: x.title, title: s.lastTitle, id: s.lastId });
      x.snaps.push(s); x.snaps = x.snaps.slice(-60); x.title = c.title; onEach(x);
    } catch (e) { x.err = e.message; }
  }
  await trackerSave(l); return news;
}
export async function trackerRemove(id) { await trackerSave((await trackerList()).filter((x) => x.id !== id)); }
export function growth(x) {
  const a = x.snaps[0], b = x.snaps.at(-1); const days = Math.max(1 / 24, (b.t - a.t) / 864e5);
  return { subs: b.subs - a.subs, views: b.views - a.views, videos: b.videos - a.videos, days, subsDay: (b.subs - a.subs) / days, viewsDay: (b.views - a.views) / days };
}

// ---------- snippets (hooks, CTAs, hashtags, timestamps you reuse) ----------
const STARTER = [
  { k: 'Hook', t: 'Nobody talks about this, but…' },
  { k: 'Hook', t: 'In 60 seconds, here is everything you need to know about {topic}.' },
  { k: 'CTA', t: 'Subscribe for one story like this every day.' },
  { k: 'CTA', t: 'Which one surprised you most? Tell me in the comments.' },
  { k: 'Chapters', t: '0:00 Intro\n0:30 The story\n3:00 The twist\n6:30 What it means' },
];
export async function snippets() { const s = await kvGet('snippets'); return s || STARTER; }
export async function saveSnippets(list) { await kvSet('snippets', list); }
export { isoDaysAgo };
