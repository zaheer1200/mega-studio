// Trends: one clean list of what is taking off now, with "Make a video" on every item.
import { $, $$, esc, toast, uid } from '../util.js';
import { S, save, newVideo, saveSettings, similar } from '../store.js';
import { hasKey, CATEGORIES, signInRedirect } from '../youtube.js';
import { COUNTRIES, nichePreset, ytPopular, ytRisers, wikiTop, redditHot, hnTop, searchesNow, newsNow, LINKS, hotWords } from '../trends.js';
import { go } from '../app.js';

const SOURCES = [
  ['youtube', 'YouTube', 'Most watched in this country right now'],
  ['shorts', 'Shorts', 'Fastest Shorts in the most-popular list'],
  ['rising', 'Rising in niche', 'Videos from the last 7 days beating their channel average'],
  ['search', 'Searches now', 'What people type about this topic today'],
  ['news', 'News', 'News on this topic from the last 24 hours'],
  ['reddit', 'Reddit', 'Hot posts in your niche communities'],
  ['wiki', 'Wikipedia', 'Most-read pages worldwide yesterday'],
  ['hn', 'Tech news', 'Hacker News front page'],
];
const st = { src: 'youtube', brand: '', topic: '', geo: '', cat: null, subs: null, items: [] };

export async function render(main) {
  if (!st.geo) st.geo = S.settings.region || 'US';
  if (!st.brand && S.channels[0]) st.brand = S.channels[0].id;
  const brand = S.channels.find((c) => c.id === st.brand);
  const preset = nichePreset(`${brand?.niche || ''} ${brand?.name || ''} ${st.topic}`);
  if (st.cat == null) st.cat = preset.cat;
  if (st.subs == null) st.subs = preset.subs.join(', ');
  const needsKey = ['youtube', 'shorts', 'rising'].includes(st.src) && !hasKey();
  main.innerHTML = `<div class="view-head"><div><h1>Trends</h1><p class="dim">What is taking off right now. Pick one, press Make a video, and it opens in the Writer.</p></div></div>
  <div class="card trendbar">
    <div class="row wrap">
      <select id="tb" aria-label="Brand">${S.channels.map((c) => `<option value="${c.id}" ${c.id === st.brand ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <input id="tt" placeholder="Topic (optional), e.g. world maps" value="${esc(st.topic)}">
      <select id="tg" aria-label="Country">${COUNTRIES.map(([k, n]) => `<option value="${k}" ${k === st.geo ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </div>
    <div class="seg srcs" role="tablist">${SOURCES.map(([k, l]) => `<button data-s="${k}" class="${k === st.src ? 'on' : ''}">${l}</button>`).join('')}</div>
    <details class="more"><summary>Fine-tune</summary><div class="row wrap" style="margin-top:8px">
      <label class="fld" style="flex:1;min-width:160px">YouTube category<select id="tc">${Object.entries(CATEGORIES).map(([k, n]) => `<option value="${k}" ${String(k) === String(st.cat) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="fld" style="flex:2;min-width:200px">Reddit communities<input id="tr" value="${esc(st.subs)}" placeholder="MapPorn, geography"></label></div></details>
  </div>
  <p class="dim small" id="tdesc">${esc(SOURCES.find(([k]) => k === st.src)[2])}</p>
  ${needsKey ? `<div class="card" style="border-color:var(--warn)"><b>To see YouTube trends, sign in to YouTube once on <a href="#connect">Connect</a></b> (Continue with Google), or add a free API key there. Searches now, News, Reddit, Wikipedia and Tech news work without it.${S.settings.oauthClientId ? ' <button class="sm pri" id="tsign">Sign in with Google</button>' : ''}</div>` : '<div id="tlist" class="list"><p class="dim">Loading…</p></div>'}
  <div class="card" style="margin-top:16px"><h3 style="margin-top:0">Also check</h3><div class="list">${LINKS(st.geo).map(([n, u, d]) => `<div class="litem"><div class="sp"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><b>${esc(n)}</b></a><div class="dim small">${esc(d)}</div></div></div>`).join('')}</div></div>`;

  const rerender = () => render(main);
  $('#tb').onchange = (e) => { st.brand = e.target.value; st.cat = null; st.subs = null; rerender(); };
  $('#tt').onchange = (e) => { st.topic = e.target.value.trim(); rerender(); };
  $('#tg').onchange = async (e) => { st.geo = e.target.value; S.settings.region = st.geo; await saveSettings(); rerender(); };
  $('#tc').onchange = (e) => { st.cat = e.target.value; rerender(); };
  $('#tr').onchange = (e) => { st.subs = e.target.value; rerender(); };
  $$('.srcs button').forEach((b) => (b.onclick = () => { st.src = b.dataset.s; rerender(); }));
  $('#tsign') && ($('#tsign').onclick = () => { const b = S.channels.find((c) => c.id === st.brand && c.yt !== false) || S.channels.find((c) => c.yt !== false); try { signInRedirect(b.id, '', 'trends', ''); } catch (e) { toast(e.message); } });
  if (needsKey) return;

  const topic = st.topic || brand?.niche || brand?.name || '';
  const listEl = $('#tlist'); const mySrc = st.src;
  let items;
  try {
    items = await ({
      youtube: () => ytPopular(st.geo, st.cat).then((l) => l.filter((v) => !v.short).sort((a, b) => b.perDay - a.perDay)),
      shorts: () => ytPopular(st.geo, st.cat).then((l) => l.filter((v) => v.short).sort((a, b) => b.perDay - a.perDay)),
      rising: () => ytRisers(st.topic || brand?.niche?.split(/[,.;]/)[0] || brand?.name || '', st.geo),
      search: () => searchesNow(st.topic || brand?.niche?.split(/[,.;]/)[0] || ''),
      news: () => newsNow(st.topic || preset.news || brand?.niche?.split(/[,.;]/)[0] || '', st.geo),
      reddit: () => redditHot(st.subs.split(/[\s,]+/).map((s) => s.replace(/^r\//, ''))),
      wiki: () => wikiTop('en'),
      hn: () => hnTop(),
    })[st.src]();
  } catch (e) {
    if (!listEl.isConnected || st.src !== mySrc) return;
    $('#tlist').innerHTML = `<div class="card"><p style="margin:0">${esc(e.message)}</p>${st.src === 'news' ? `<p class="small" style="margin:8px 0 0"><a href="https://news.google.com/search?q=${encodeURIComponent(st.topic || preset.news || brand?.name || '')}&hl=en-${esc(st.geo)}&gl=${esc(st.geo)}" target="_blank" rel="noopener noreferrer">Open this topic on Google News</a></p>` : ''}${st.src === 'reddit' ? `<p class="small" style="margin:8px 0 0"><a href="https://www.reddit.com/r/${esc(st.subs.split(/[\s,]+/).join('+'))}/hot" target="_blank" rel="noopener noreferrer">Open these communities on Reddit</a></p>` : ''}</div>`;
    return;
  }
  if (!listEl.isConnected || st.src !== mySrc) return; // the page changed while this list was loading
  st.items = items;
  if (!items.length) { $('#tlist').innerHTML = `<div class="empty">Nothing here right now. ${st.src === 'shorts' ? 'Try the YouTube tab, or another category under Fine-tune.' : 'Try another topic or country.'}</div>`; return; }
  const max = Math.max(...items.map((i) => i.perDay || 0), 1);
  const words = hotWords(items);
  const wordsHtml = words.length > 2 ? `<div class="hotwords"><span class="dim small">Words showing up most:</span>${words.map((w) => `<button class="chip" data-word="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : '';
  $('#tlist').innerHTML = wordsHtml + items.map((it, i) => `<div class="trow">
    ${it.thumb ? `<img src="${esc(it.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<div class="tnum">${i + 1}</div>`}
    <div class="sp"><a href="${esc(/^https?:\/\//.test(it.url || '') ? it.url : '#')}" target="_blank" rel="noopener noreferrer" class="ttl">${esc(it.title)}</a>
      <div class="dim small">${[it.by, it.views != null ? metric(it) : '', it.outlier ? `<b class="ok">${it.outlier.toFixed(1)}× channel average</b>` : '', it.when ? ago(it.when) : ''].filter(Boolean).map((x) => x.startsWith('<') ? x : esc(x)).join(' · ')}</div>
      ${it.perDay ? `<div class="heat"><span style="width:${Math.max(4, Math.round(100 * Math.sqrt(it.perDay / max)))}%"></span></div>` : ''}</div>
    <div class="tbtns"><button class="sm pri" data-make="${i}">Make a video</button><button class="sm ghost" data-idea="${i}">Save idea</button></div></div>`).join('');
  $('#tlist').onclick = async (e) => {
    const w = e.target.dataset.word; if (w) { st.topic = w; st.src = 'rising'; render(main); return; }
    const m = e.target.dataset.make, d = e.target.dataset.idea; if (m == null && d == null) return;
    const it = st.items[+(m ?? d)]; const fmt = st.src === 'shorts' || it.short ? 'short' : (brand?.dailyLong ? 'long' : 'short');
    const src = SOURCES.find(([k]) => k === st.src)[1];
    if (d != null) { if (similar(it.title, st.brand, '')) { toast('Already in your ideas'); return; } await save('ideas', { id: uid('i_'), channelId: st.brand, idea: it.title, keyword: st.topic || '', angle: `Trending on ${src}: ${it.url || ''}`, format: fmt, source: 'Trends · ' + src, created: Date.now() }); toast('Saved to ideas'); return; }
    const v = newVideo({ channelId: st.brand, title: it.title, keyword: st.topic || it.title, angle: `Trending on ${src} (${new Date().toLocaleDateString()}). Find your own angle; check every fact.`, format: fmt, notes: `Source: ${it.url || ''}` });
    v.scenes = (await import('../knowledge.js')).scenesFor(S.channels.find((c) => c.id === st.brand), fmt, uid);
    await save('videos', v); toast('Opening the Writer'); go('writer', v.id);
    // With an AI tool connected, three angles for this brand arrive in the video's notes a moment later.
    const ai = await import('../ai.js');
    if (ai.aiReady()) ai.ask(`Trending now on ${src}: "${it.title}". Give 3 original video angles for the brand "${brand?.name}" (${brand?.niche}). One line each, with a hook of under 12 words. Say which one you would pick.`, { system: `Brand rules: ${brand?.instructions || ''}. No music in any video. Mark unsure facts with [check].` })
      .then(async (txt) => { v.notes = `${v.notes || ''}\n\nAI angles:\n${txt}`.trim(); await save('videos', v); toast('Three angles from AI are in the video notes'); }).catch(() => {});
  };
}
function metric(it) {
  const n = (x) => x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? Math.round(x / 1e3) + 'K' : String(x);
  if (it.src === 'wiki') return `${n(it.views)} reads yesterday`;
  if (it.src === 'reddit' || it.src === 'hn') return `${n(it.views)} points · ${n(it.comments || 0)} comments`;
  return `${n(it.views)} views${it.perDay ? ` · ${n(it.perDay)}/day` : ''}`;
}
function ago(iso) { const h = (Date.now() - Date.parse(iso)) / 36e5; return h < 1 ? 'just now' : h < 48 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`; }
