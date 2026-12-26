// Research: breakouts (outlier score = views / channel average), trending, keyword
// expansion from YouTube autocomplete, rival channels, comment questions, niche scoring.
import { $, $$, esc, toast, uid, fmtTime } from '../util.js';
import { S, save } from '../store.js';
import { breakouts, trending, expandKeyword, channelLookup, topComments, CATEGORIES, hasKey } from '../youtube.js';
import { NICHES, NICHE_SOURCES } from '../knowledge.js';

let tab = 'break', last = {};
export async function render(main) {
  main.innerHTML = `<div class="view-head"><div><h1>Research</h1><p class="dim">Find what is breaking out now, from small channels, in your niche. Free with your own YouTube API key.</p></div></div>
  ${hasKey() ? '' : '<div class="card" style="border-color:var(--warn);margin-bottom:12px"><b>Add your free YouTube API key in Settings</b> to search YouTube. Keywords (autocomplete) and the niche table work without it.</div>'}
  <div class="tabs" id="rt">${[['break', 'Breakouts'], ['trend', 'Trending'], ['kw', 'Keywords'], ['spy', 'Rival channel'], ['com', 'Comment questions'], ['niche', 'Niches']].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="rb"></div>`;
  $$('#rt button').forEach((b) => (b.onclick = () => { tab = b.dataset.t; render(main); }));
  ({ break: brk, trend, kw, spy, com, niche })[tab]($('#rb'));
}
const chOpts = () => S.channels.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
async function saveIdea(title, keyword, channelId, format = 'short', source = 'Research') { await save('ideas', { id: uid('i_'), channelId, idea: title, keyword, angle: '', format, source, created: Date.now() }); toast('Saved to ideas'); }
function vidTable(list, withOutlier = true) {
  return `<div class="scroll"><table><thead><tr><th></th><th>Video</th><th>Views</th>${withOutlier ? '<th>× channel avg</th><th>Subs</th>' : ''}<th>Length</th><th></th></tr></thead><tbody>${list.map((v) => `<tr><td style="width:120px">${v.thumb ? `<img src="${esc(v.thumb)}" alt="" style="width:110px;border-radius:6px">` : ''}</td><td><a href="https://youtu.be/${esc(v.id)}" target="_blank" rel="noopener">${esc(v.title)}</a><div class="dim" style="font-size:12px">${esc(v.channel)} · ${new Date(v.published).toLocaleDateString()}</div></td><td>${v.views.toLocaleString()}</td>${withOutlier ? `<td><b style="color:${v.outlier >= 3 ? 'var(--ok)' : 'inherit'}">${v.outlier ? v.outlier.toFixed(1) + '×' : '-'}</b></td><td>${(v.subs || 0).toLocaleString()}</td>` : ''}<td>${fmtTime(v.secs)}</td><td><button class="sm" data-save="${esc(v.title)}" data-fmt="${v.secs > 70 ? 'long' : 'short'}">Save idea</button></td></tr>`).join('')}</tbody></table></div>`;
}
function bindSave(el, kw = '') { el.addEventListener('click', (e) => { const t = e.target.dataset.save; if (t != null) saveIdea(t, kw || $('#q')?.value || '', $('#rch')?.value || S.channels[0]?.id, e.target.dataset.fmt); }); }
function brk(el) {
  el.innerHTML = `<div class="row"><input id="q" placeholder="Niche or topic, e.g. map history" style="flex:2;min-width:180px" value="${esc(last.q || '')}"><select id="days" style="width:auto"><option value="30">30 days</option><option value="90" selected>90 days</option><option value="365">1 year</option></select>
    <select id="dur" style="width:auto"><option value="any">Any length</option><option value="short">Under 4 min</option><option value="medium">4-20 min</option><option value="long">Over 20 min</option></select><label class="row dim" style="font-size:13px"><input type="checkbox" id="small" checked> Channels under 50K subs</label><select id="rch" style="width:auto">${chOpts()}</select><button class="pri" id="go">Search</button></div>
    <p class="dim" style="font-size:13px">Each search uses about 102 of your 10,000 free daily API units.</p><div id="res"></div>`;
  $('#go').onclick = async () => {
    last.q = $('#q').value; if (!last.q) return; $('#res').innerHTML = '<p class="dim">Searching…</p>';
    try { let r = await breakouts(last.q, { days: +$('#days').value, duration: $('#dur').value }); if ($('#small').checked) r = r.filter((v) => (v.subs || 0) < 50000); last.brk = r; $('#res').innerHTML = r.length ? vidTable(r) : '<p class="dim">No small-channel breakouts found. Try a broader topic or a longer window.</p>'; } catch (e) { $('#res').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; }
  };
  if (last.brk) $('#res').innerHTML = vidTable(last.brk);
  bindSave(el);
}
function trend(el) {
  el.innerHTML = `<div class="row"><input id="reg" value="${esc(S.settings.region)}" style="width:80px" maxlength="2"><select id="cat" style="width:auto">${Object.entries(CATEGORIES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><select id="rch" style="width:auto">${chOpts()}</select><button class="pri" id="go">Load trending</button></div><div id="res"></div>`;
  $('#go').onclick = async () => { $('#res').innerHTML = '<p class="dim">Loading…</p>'; try { const r = await trending({ region: $('#reg').value.toUpperCase(), category: $('#cat').value }); $('#res').innerHTML = vidTable(r, false); } catch (e) { $('#res').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; } };
  bindSave(el);
}
function kw(el) {
  el.innerHTML = `<div class="row"><input id="q" placeholder="Seed phrase, e.g. why russia" style="flex:2" value="${esc(last.kwq || '')}"><select id="rch" style="width:auto">${chOpts()}</select><button class="pri" id="go">Expand</button></div><p class="dim" style="font-size:13px">Asks YouTube autocomplete for the seed with "why", "how", "what if", "history of" and a to z. Phrases that come back often are what people type.</p><div id="res"></div>`;
  const show = (r) => { $('#res').innerHTML = `<p class="dim">${r.length} phrases</p><div class="scroll"><table><tbody>${r.map((x) => `<tr><td>${esc(x.k)}</td><td class="dim">${'●'.repeat(Math.min(5, x.c))}</td><td><button class="sm" data-save="${esc(x.k)}">Save idea</button></td></tr>`).join('')}</tbody></table></div>`; };
  $('#go').onclick = async () => { last.kwq = $('#q').value; if (!last.kwq) return; $('#res').innerHTML = '<p class="dim">Asking autocomplete (about 30 requests)…</p>'; try { last.kw = await expandKeyword(last.kwq); show(last.kw); } catch (e) { $('#res').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; } };
  if (last.kw) show(last.kw);
  el.addEventListener('click', (e) => { const t = e.target.dataset.save; if (t) saveIdea(t, t, $('#rch').value); });
}
function spy(el) {
  el.innerHTML = `<div class="row"><input id="q" placeholder="@handle or channel ID" style="flex:2"><select id="rch" style="width:auto">${chOpts()}</select><button class="pri" id="go">Look up</button></div><div id="res"></div>`;
  $('#go').onclick = async () => { $('#res').innerHTML = '<p class="dim">Loading…</p>'; try { const c = await channelLookup($('#q').value); $('#res').innerHTML = `<div class="row" style="margin:10px 0"><span class="pill">${esc(c.title)}</span><span class="pill">${c.subs.toLocaleString()} subs</span><span class="pill">${c.videos} videos</span><span class="pill">${Math.round(c.avg).toLocaleString()} avg views</span></div><p class="dim">Their last 50 uploads, best outliers first: these topics worked for them.</p>` + vidTable(c.recent.sort((a, b) => b.outlier - a.outlier)); } catch (e) { $('#res').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; } };
  bindSave(el);
}
function com(el) {
  el.innerHTML = `<div class="row"><input id="q" placeholder="YouTube video link or ID" style="flex:2"><select id="rch" style="width:auto">${chOpts()}</select><button class="pri" id="go">Read comments</button></div><p class="dim" style="font-size:13px">Shows the questions viewers ask under a video: ready-made ideas. Comments are other people's words; use them as signals only.</p><div id="res"></div>`;
  $('#go').onclick = async () => {
    const id = ($('#q').value.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1] || $('#q').value.trim();
    $('#res').innerHTML = '<p class="dim">Loading…</p>';
    try { const r = await topComments(id, 100); const qs = r.filter((c) => /\?|why|how|what|next|please make|do a video/i.test(c.text)).sort((a, b) => b.likes - a.likes); $('#res').innerHTML = `<p>${qs.length} questions or requests in ${r.length} comments</p><table><tbody>${qs.map((c) => `<tr><td>${esc(c.text.slice(0, 300))}</td><td class="dim">${c.likes} likes</td><td><button class="sm" data-save="${esc(c.text.slice(0, 90))}">Save idea</button></td></tr>`).join('')}</tbody></table>`; } catch (e) { $('#res').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; }
  };
  bindSave(el);
}
function niche(el) {
  const crit = [['Growth signal', 2], ['RPM (tier-1 viewers)', 1.5], ['Low competition', 1], ['Fits your skills', 2], ['Low effort per video', 1], ['Low policy risk', 1.5], ['Watch-hour speed', 2]];
  el.innerHTML = `<p class="dim">${esc(NICHE_SOURCES)}</p><div class="scroll"><table><thead><tr><th>Niche</th><th>Growth evidence</th><th>RPM</th><th>Competition</th><th>Effort</th><th>Policy risk</th><th>First money</th></tr></thead><tbody>${NICHES.map((n) => `<tr><td><b>${esc(n.n)}</b></td><td>${esc(n.growth)}</td><td>${esc(n.rpm)}</td><td>${esc(n.comp)}</td><td>${esc(n.effort)}</td><td>${esc(n.risk)}</td><td>${esc(n.first)}</td></tr>`).join('')}</tbody></table></div>
  <h2>Score a niche</h2><p class="dim">Rate 1 to 5. Watch-hour speed and fit weigh the most for a new channel.</p>
  <div class="card"><input id="nn" placeholder="Niche name" style="margin-bottom:8px">${crit.map(([c, w], i) => `<div class="kv" style="grid-template-columns:200px 1fr 40px"><span>${c} (×${w})</span><input type="range" min="1" max="5" value="3" data-w="${w}" id="c${i}"><b id="v${i}">3</b></div>`).join('')}<div class="row"><span class="score" id="tot"></span><span class="dim">/ 100</span></div></div>`;
  const calc = () => { let s = 0, m = 0; crit.forEach(([, w], i) => { const v = +$('#c' + i).value; $('#v' + i).textContent = v; s += v * w; m += 5 * w; }); $('#tot').textContent = Math.round(s / m * 100); };
  el.oninput = calc; calc();
}
