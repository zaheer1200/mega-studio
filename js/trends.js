// Trends: what is taking off right now, from free sources only.
// YouTube (your free API key): most popular by country and category, plus fast risers in a niche (last 7 days).
// No key needed: Wikipedia's most-read pages, Reddit hot posts, Hacker News front page, Google/YouTube autocomplete.
// TikTok, Instagram and Google Trends have no free feed a web app may read, so they open in a new tab instead.
import { S } from './store.js';
import { trending, breakouts, hasKey, suggest, channelStats } from './youtube.js';

const memo = new Map();
async function cached(key, fn, mins = 15) {
  const hit = memo.get(key); if (hit && Date.now() - hit.at < mins * 60000) return hit.v;
  const v = await fn(); memo.set(key, { at: Date.now(), v }); return v;
}
const ageDays = (iso) => Math.max(0.25, (Date.now() - Date.parse(iso)) / 864e5);

export const COUNTRIES = [['US', 'United States'], ['GB', 'United Kingdom'], ['PK', 'Pakistan'], ['IN', 'India'], ['CA', 'Canada'], ['AU', 'Australia'], ['AE', 'UAE'], ['SA', 'Saudi Arabia'], ['DE', 'Germany'], ['FR', 'France'], ['BR', 'Brazil'], ['NG', 'Nigeria'], ['PH', 'Philippines'], ['ID', 'Indonesia'], ['TR', 'Turkey'], ['MX', 'Mexico']];

// A niche's words pick sensible YouTube categories and subreddits. Both can be changed on the page.
const NICHE_MAP = [
  [/map|geograph|country|countries|border|history|atlas/i, { cat: '27', subs: ['MapPorn', 'geography', 'history'], news: 'border territory map' }],
  [/business|money|finance|dollar|brand|startup|company|econom/i, { cat: '25', subs: ['Entrepreneur', 'business', 'economy'], news: 'company business brand' }],
  [/news|dawn|current affairs|css|pms|politic|pakistan/i, { cat: '25', subs: ['worldnews', 'pakistan', 'geopolitics'], news: 'pakistan' }],
  [/english|grammar|language|learn|study|exam/i, { cat: '27', subs: ['EnglishLearning', 'languagelearning', 'GetStudying'], news: 'education exam' }],
  [/3d|animation|blender|tower|game|gaming/i, { cat: '20', subs: ['blender', 'gaming', 'oddlysatisfying'], news: 'skyscraper tower engineering' }],
  [/tech|ai|software|phone|gadget/i, { cat: '28', subs: ['technology', 'artificial', 'gadgets'], news: 'technology' }],
  [/beauty|skin|makeup|lifestyle|fashion/i, { cat: '26', subs: ['SkincareAddiction', 'MakeupAddiction', 'femalefashionadvice'], news: 'skincare beauty' }],
  [/fitness|gym|workout|health/i, { cat: '17', subs: ['Fitness', 'loseit', 'bodyweightfitness'], news: 'fitness' }],
];
export function nichePreset(text = '') {
  const hit = NICHE_MAP.find(([re]) => re.test(text));
  return hit ? hit[1] : { cat: '', subs: ['popular'], news: '' };
}

export async function ytPopular(region, cat) {
  if (!hasKey()) throw new Error('Sign in to YouTube on Connect, or add a free API key there, to see YouTube trends.');
  return cached(`pop:${region}:${cat}`, async () => {
    let list;
    try { list = await trending({ region, category: cat, max: 50 }); }
    catch (e) { if (cat && /category|not found|invalid/i.test(e.message)) list = await trending({ region, category: '', max: 50 }); else throw e; }
    let ch = new Map(); try { ch = await channelStats(list.map((v) => v.channelId)); } catch {}
    return list.map((v) => { const c = ch.get(v.channelId) || {}; const avg = c.videos ? c.views / c.videos : 0;
      return { src: 'youtube', id: v.id, title: v.title, by: v.channel, url: `https://youtu.be/${v.id}`, thumb: v.thumb, views: v.views, perDay: Math.round(v.views / ageDays(v.published)), outlier: avg ? v.views / avg : 0, subs: c.subs, short: v.secs > 0 && v.secs <= 61, when: v.published, tags: v.tags }; });
  });
}

export async function ytRisers(topic, region) {
  if (!hasKey()) throw new Error('Sign in to YouTube on Connect, or add a free API key there, to find fast risers.');
  if (!topic) throw new Error('Type a topic or pick a brand to see what is rising in that niche.');
  return cached(`rise:${region}:${topic}`, async () => (await breakouts(topic, { days: 7, region, max: 30 }))
    .map((v) => ({ src: 'rising', id: v.id, title: v.title, by: v.channel, url: `https://youtu.be/${v.id}`, thumb: v.thumb, views: v.views, perDay: Math.round(v.perDay), outlier: v.outlier, subs: v.subs, short: v.secs > 0 && v.secs <= 61, when: v.published }))
    .sort((a, b) => (b.outlier || 0) * Math.log10(b.perDay + 10) - (a.outlier || 0) * Math.log10(a.perDay + 10)), 30);
}

export async function wikiTop(lang = 'en') {
  return cached(`wiki:${lang}`, async () => {
    for (const back of [1, 2]) {
      const d = new Date(Date.now() - back * 864e5); const p = (n) => String(n).padStart(2, '0');
      const r = await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${lang}.wikipedia/all-access/${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}`);
      if (!r.ok) continue;
      const j = await r.json();
      return (j.items?.[0]?.articles || []).filter((a) => !/^(Main_Page|Special:|Wikipedia:|Portal:|File:|Help:|-$|Cleopatra$)/.test(a.article) && !a.article.includes(':'))
        .filter((a) => SAFE(a.article.replace(/_/g, ' '))).slice(0, 40).map((a) => ({ src: 'wiki', title: a.article.replace(/_/g, ' '), url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(a.article)}`, views: a.views, perDay: a.views }));
    }
    throw new Error('Wikipedia did not answer. Try again in a minute.');
  }, 60);
}

export async function redditHot(subs = ['popular']) {
  const list = subs.filter(Boolean).slice(0, 4);
  return cached(`reddit:${list.join('+')}`, async () => {
    const r = await fetch(`https://www.reddit.com/r/${list.map(encodeURIComponent).join('+')}/hot.json?limit=40&raw_json=1`).catch(() => ({ ok: false }));
    if (!r.ok) throw new Error('Reddit did not answer this time. It often blocks web apps, so the link below opens these communities directly.');
    const j = await r.json();
    return (j.data?.children || []).map((c) => c.data).filter((d) => !d.stickied && !d.over_18 && SAFE(d.title))
      .map((d) => ({ src: 'reddit', title: d.title, by: 'r/' + d.subreddit, url: 'https://www.reddit.com' + d.permalink, thumb: /^https:/.test(d.thumbnail || '') ? d.thumbnail : '', views: d.score, comments: d.num_comments, perDay: Math.round(d.score / ageDays(new Date(d.created_utc * 1000).toISOString())), when: new Date(d.created_utc * 1000).toISOString() }))
      .sort((a, b) => b.perDay - a.perDay);
  });
}

export async function hnTop() {
  return cached('hn', async () => {
    const r = await fetch('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30');
    if (!r.ok) throw new Error('Hacker News did not answer.');
    const j = await r.json();
    return j.hits.filter((h) => SAFE(h.title)).map((h) => ({ src: 'hn', title: h.title, by: 'Hacker News', url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, views: h.points, comments: h.num_comments, perDay: Math.round(h.points / ageDays(h.created_at)), when: h.created_at }));
  });
}

// What people are typing right now about a topic (Google and YouTube autocomplete, no key).
export async function searchesNow(topic) {
  if (!topic) throw new Error('Type a topic to see what people search for it right now.');
  return cached(`sugg:${topic}`, async () => {
    const words = topic.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^(explainers?|videos?|animated|daily|students|stories|style)$/.test(w));
    const core = topic.split(/\s+/).length <= 3 ? [topic] : [...new Set([words.slice(0, 2).join(' '), ...words.slice(0, 3)])].filter(Boolean);
    const seeds = core.flatMap((c) => [c, `${c} why`, `${c} how`, `${c} vs`]).slice(0, 10);
    const seen = new Set(); const out = [];
    for (const s of seeds) { try { for (const t of await suggest(s, S.settings.lang || 'en')) { const k = t.toLowerCase(); if (!seen.has(k) && k !== topic.toLowerCase()) { seen.add(k); out.push({ src: 'search', title: t, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}` }); } } } catch {} }
    return out.filter((o) => SAFE(o.title)).slice(0, 40);
  });
}

export const LINKS = (geo) => [
  ['Google Trends', `https://trends.google.com/trending?geo=${geo}`, 'What people search on Google in the last 24 hours, by country.'],
  ['TikTok Creative Center', 'https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en', 'Trending hashtags, songs and creators on TikTok. Free, no account needed.'],
  ['Instagram', 'https://www.instagram.com/reels/', 'Instagram has no public trend feed. In the app, Reels shows "Trending" next to rising audio, and Professional dashboard has Trends.'],
  ['YouTube Explore', 'https://www.youtube.com/feed/explore', 'YouTube\'s own trending lists.'],
  ['X (Twitter) Explore', 'https://x.com/explore/tabs/trending', 'What is trending on X.'],
];

// The words that show up most in what is trending: a quick read of today's topics.
const STOP = new Set('the a an and or of to in on for with is are was at by from this that how why what i you my your it its we our new vs official video full episode shorts short live part 2025 2026 2027 ask tell show hn using have has had where when who will into more than they their them been just like make does here there over under not can can\'t don\'t about after before one two all any some most other only also very much many our out up down off film series song season'.split(' '));
// Adult or explicit pages are left out of every list.
export const SAFE = (t) => !/\b(porn|xxx|xnxx|xvideos|xhamster|pornhub|onlyfans|hentai|nude|nudity|sex tape|erotic|camgirl|chaturbate)\b|^\.xxx$/i.test(String(t || ''));
export function hotWords(items, n = 12) {
  const count = new Map();
  for (const it of items) {
    const words = new Set([...(it.tags || []).map((t) => t.toLowerCase()), ...String(it.title).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)]);
    for (const w of words) if (w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)) count.set(w, (count.get(w) || 0) + 1);
  }
  return [...count].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([w]) => w);
}

// News from the last 24 hours on a topic, from GDELT (a free, open news index; no key).
export async function newsNow(topic, geo) {
  const words = String(topic || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^(explainers?|videos?|animated|daily|students|stories|style|recap|highlights)$/.test(w)).slice(0, 3);
  if (!words.length) throw new Error('Type a topic to see the news on it from the last 24 hours.');
  const q = `(${words.join(' OR ')}) sourcelang:english`;
  return cached(`news:${words.join(' ')}`, async () => {
    // One request only: the free index allows about one every five seconds.
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    const r = await fetch(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&maxrecords=60&format=json&sort=hybridrel&timespan=24h`, { signal: ctl.signal }).catch(() => null);
    clearTimeout(t);
    const j = r?.ok ? await r.json().catch(() => null) : null;
    if (j) {
      const seen = new Set();
      const list = (j.articles || []).filter((a) => SAFE(a.title) && /^https?:/.test(a.url) && !seen.has(a.title.toLowerCase()) && seen.add(a.title.toLowerCase()))
        .map((a) => ({ src: 'news', title: a.title, by: a.domain, url: a.url, thumb: /^https:/.test(a.socialimage || '') ? a.socialimage : '', when: a.seendate ? a.seendate.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z') : '' }));
      if (list.length) return list.slice(0, 40);
      if (Array.isArray(j.articles)) return [];
    }
    throw new Error('The free news index did not answer this time. Try again in a minute, or open Google News below.');
  }, 20);
}
