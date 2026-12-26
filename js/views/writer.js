// Writer: script scenes with visual cues, templates, hooks, live checks against the house rules,
// a score out of 100, voices for every scene, one-press "Build video", and the upload package
// (titles, description with chapters, tags, thumbnail).
import { $, $$, esc, uid, toast, modal, words, spokenText, fmtTime, copyText, confirmBox, parseLocalDT, localDT } from '../util.js';
import { S, save, remove, byId, channelOf, newVideo, STAGES, STAGE_LABEL } from '../store.js';
import { SCRIPT_TEMPLATES, templateFor, HOOKS, TITLE_PATTERNS, HOOKS_BIZ, TITLE_PATTERNS_BIZ, AI_WORDS, BANNED_OPENERS, DESCRIPTION_TEMPLATE, ROLES } from '../knowledge.js';
import { aiReady, draftScript, draftPackage } from '../ai.js';
import { sceneSeconds, buildProject } from '../autobuild.js';
import { speakToWav, secondVoice, durationOf, readAloud, stopReading, startRecording, stopRecording, isRecording, KOKORO_VOICES } from '../audio.js';
import { blobSet, blobGet } from '../db.js';
import { loadMap, countryNames, findCountry, fitCamera } from '../map.js';
import { newProject, newClip } from '../engine.js';
import { nextSlot } from './queue.js';
import { go } from '../app.js';
import { PLATFORMS, planPosts, accountById, checkPost, hasYouTube } from '../platforms.js';
import { postNow, markPosted } from '../publish.js';
import { editPost, statusChip } from './postedit.js';
import { seoScore, suggestTags, readability, snippets, saveSnippets } from '../seo.js';

export async function render(main, arg) {
  if (arg === 'new') { const nv = newVideo({ stage: 'idea' }); await save('videos', nv); location.replace('#writer-' + nv.id); return; }
  const v = arg && byId('videos', arg);
  if (!v) return list(main);
  // Country names for the scene list come from a 10 KB file; the full world map loads only in the Studio.
  fetch('data/countries.json').then((r) => r.json()).then((l) => { const dl = $('#cn'); if (dl && !dl.options.length) dl.innerHTML = [...new Set(l.map((c) => c.name))].sort().map((n) => `<option value="${esc(n)}">`).join(''); }).catch(() => {});
  draw(main, v);
}

function list(main) {
  const vids = [...S.videos].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  main.innerHTML = `<div class="view-head"><div><h1>Writer</h1><p class="dim">Scripts with scene-by-scene visuals, checked against your channel rules, then built into a video in one press.</p></div><span class="sp"></span><button class="pri" id="nv">New video</button><button id="paste">Paste a script</button></div>
  ${vids.length ? `<div class="list">${vids.map((v) => `<button class="wcard" data-open="${v.id}"><span class="vfmt ${v.format === 'long' ? 'long' : ''}">${v.format === 'long' ? '16:9' : '9:16'}</span><span class="sp"><b>${esc(v.title || '(untitled)')}</b><span class="dim small">${esc(channelOf(v)?.name || '')} · ${fmtTime(v.scenes.reduce((s, sc) => s + sceneSeconds(sc, v.format), 0))} · ${v.scenes.length} scenes</span></span><span class="chip">${STAGE_LABEL[v.stage]}</span></button>`).join('')}</div>` : '<div class="empty">No videos yet. Start one here, from an idea, or from Trends.</div>'}`;
  main.onclick = (e) => { const tr = e.target.closest('[data-open]'); if (tr) go('writer', tr.dataset.open); };
  $('#nv').onclick = async () => { const v = newVideo({ title: '', stage: 'script' }); await save('videos', v); go('writer', v.id); };
  $('#paste').onclick = async () => {
    const txt = await modal({ title: 'Paste a script', body: '<p class="dim">Each paragraph becomes a scene. Lines starting with [screen] set the on-screen words; [map] Country sets the map.</p><textarea id="ps" rows="12"></textarea>', actions: [{ label: 'Cancel', value: null }, { label: 'Make video', primary: true, value: (w) => $('#ps', w).value }] });
    if (!txt) return; const v = newVideo({ stage: 'script', scenes: parsePasted(txt), title: txt.split('\n')[0].slice(0, 80) }); await save('videos', v); go('writer', v.id);
  };
}
export function parsePasted(txt) {
  return txt.split(/\n\s*\n/).map((para) => {
    const sc = { id: uid('s_'), vo: '', screen: '', visual: 'text', country: '', sfx: 'none' };
    for (const line of para.split('\n')) {
      const m = line.match(/^\s*\[(screen|map|sfx|visual|route)\]\s*(.*)$/i);
      if (m) { const k = m[1].toLowerCase(); if (k === 'map') { sc.country = m[2].trim(); sc.visual = 'map'; } else if (k === 'route') { sc.country2 = m[2].trim(); } else sc[k] = m[2].trim(); }
      else sc.vo += (sc.vo ? ' ' : '') + line.trim();
    }
    return sc;
  }).filter((s) => s.vo || s.screen);
}

// ---------- checks ----------
export function lint(v) {
  const out = []; const all = v.scenes.map((s) => s.vo).join(' '); const low = all.toLowerCase();
  for (const w of AI_WORDS) if (low.includes(w)) out.push(['warn', `Sounds machine-made: "${w}"`]);
  for (const b of BANNED_OPENERS) if (low.includes(b)) out.push(['bad', `Cut "${b}": no greetings or channel intros`]);
  v.scenes.forEach((s, i) => { for (const sen of s.vo.split(/(?<=[.!?])\s+/)) if (words(sen) > 26) out.push(['warn', `Scene ${i + 1}: a ${words(sen)}-word sentence; split it`]); });
  if (/\d{3,}/.test(all)) out.push(['tip', 'Numbers in digits: write them as spoken ("nineteen ninety one") so the voice reads them right']);
  if (/♪|music|soundtrack/i.test(all)) out.push(['bad', 'Mentions music: your videos use voice and sound effects only']);
  const t = v.scenes.reduce((s, sc) => s + sceneSeconds(sc, v.format), 0);
  if (v.format !== 'long' && t > 59) out.push(['bad', `Short runs ${Math.round(t)} s; keep it under 59 s (30-50 s is best)`]);
  if (v.format === 'long' && t < 480) out.push(['tip', `Long video is ${fmtTime(t)}; 8:00 or more allows mid-roll ads`]);
  const gaps = v.scenes.filter((s) => !s.screen && !s.country && s.visual !== 'chapter').length; if (gaps) out.push(['warn', `${gaps} scene${gaps > 1 ? 's have' : ' has'} no visual cue`]);
  if (v.scenes[0] && !/[?!]/.test(v.scenes[0].vo) && words(v.scenes[0].vo) > 30) out.push(['warn', 'Hook: open with a short claim or question']);
  if (v.scenes.some((s) => /\[check\]/i.test(s.vo))) out.push(['bad', 'Some facts are marked [check]: verify them in two sources']);
  if (v.scenes.some((s) => /\[(year|date)\]/i.test(s.vo))) out.push(['bad', 'Fill in the [year] or [date] in your hook with the real one']);
  const mixed = v.scenes.filter((s) => /^\s*A\s*:/im.test(s.vo) && /^\s*B\s*:/im.test(s.vo)).length;
  if (mixed) out.push(['tip', `${mixed} scene${mixed > 1 ? 's have' : ' has'} both A: and B: lines. Each friend still shows for their share; for exact timing, press One scene per speaker line`]);
  const ch = channelOf(v); const said = v.scenes.filter((s) => s.vo.trim()).length;
  if (/skin|beauty|makeup|ugc|cosmetic/i.test(`${ch?.niche || ''} ${ch?.name || ''}`)) {
    const claim = low.match(/\b(cures?|heals?|treats? (acne|eczema|rosacea)|guaranteed|clinically proven|permanent(ly)? remov\w*|miracle|anti-?aging cure)\b/);
    if (claim) out.push(['bad', `"${claim[0]}" is a medical or absolute claim; use the brand's own approved wording`]);
    if (said >= 1) out.push(['tip', 'Paid or gifted product? Say so in the video and the caption (#ad), and tick Paid promotion for it in YouTube Studio']);
  }
  if (said >= 3 && /^story/.test(templateFor(ch, v.format)) && !v.scenes.some((s) => /^\s*B\s*:/im.test(s.vo))) out.push(['tip', 'Two friends: start lines with A: or B: so each friend gets their own voice']);
  return out;
}
export function score(v) {
  const L = lint(v); let s = 100; for (const [k] of L) s -= k === 'bad' ? 15 : k === 'warn' ? 5 : 1;
  const t = v.scenes.reduce((a, sc) => a + sceneSeconds(sc, v.format), 0);
  const cad = t / Math.max(1, v.scenes.filter((x) => x.screen || x.country).length); if (cad > (v.format === 'long' ? 10 : 4)) s -= 8;
  if (!v.title) s -= 6; if (!v.keyword) s -= 4; if (!v.scenes.length) s = 0;
  return Math.max(0, Math.min(100, Math.round(s)));
}
function titleScore(t, kw) {
  let s = 5; const L = t.length; if (L <= 60) s += 1.5; if (L > 70) s -= 2; if (L < 25) s -= 1;
  if (kw && t.toLowerCase().includes(kw.toLowerCase().split(' ')[0])) s += 1.2; if (kw && t.toLowerCase().indexOf(kw.toLowerCase().split(' ')[0]) < 15) s += 0.5;
  if (/\?|why|how|what if|secret|strange|nobody|never|truth|day/i.test(t)) s += 1; if (/\d/.test(t)) s += 0.5; if (/!!|SHOCKING|YOU WON'T BELIEVE/i.test(t)) s -= 2;
  return Math.max(1, Math.min(10, +s.toFixed(1)));
}

// ---------- page ----------
function draw(main, v) {
  const ch = channelOf(v); const total = v.scenes.reduce((s, sc) => s + sceneSeconds(sc, v.format), 0); const L = lint(v); const sc = score(v);
  main.innerHTML = `
  <div class="view-head"><div style="flex:1;min-width:240px"><textarea id="title" rows="1" class="wtitle" placeholder="Working title">${esc(v.title)}</textarea></div>
    <button id="back">All videos</button><button class="danger" id="delv">Delete</button></div>
  <details class="vdetails" ${innerWidth > 700 ? 'open' : ''}><summary>${esc(channelOf(v)?.name || 'Brand')} · ${v.format === 'long' ? 'Long video' : 'Short'} · ${STAGE_LABEL[v.stage] || ''}<span class="dim"> · edit details</span></summary>
  <div class="g3" style="margin:10px 0">
    <label class="fld">Brand<select id="ch">${S.channels.map((c) => `<option value="${c.id}" ${c.id === v.channelId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label class="fld">Format<select id="fmt"><option value="short" ${v.format !== 'long' ? 'selected' : ''}>Short (9:16)</option><option value="long" ${v.format === 'long' ? 'selected' : ''}>Long (16:9)</option></select></label>
    <label class="fld">Stage<select id="stage">${STAGES.map((s) => `<option value="${s}" ${s === v.stage ? 'selected' : ''}>${STAGE_LABEL[s]}</option>`).join('')}</select></label>
    <label class="fld">Target keyword<input id="kw" value="${esc(v.keyword)}"></label>
    <label class="fld" style="grid-column:span 2">Angle (your own point of view)<input id="angle" value="${esc(v.angle)}"></label>
    <label class="fld" style="grid-column:1/-1">Notes and sources<textarea id="vnotes" rows="${Math.min(10, 2 + (v.notes || '').split('\n').length)}" placeholder="Paste source links here: they go into the description. Also sources to check, AI angles, reminders">${esc(v.notes || '')}</textarea></label>
  </div></details>
  <div class="tabs" id="wtabs"><button data-t="script" class="on">Script</button><button data-t="pack">Titles and description</button>${hasYouTube(channelOf(v)) ? '<button data-t="upload">Upload settings</button>' : ''}<button data-t="posts">Where it goes${(v.posts || []).length ? ` (${v.posts.length})` : ''}</button><button data-t="check">Checklists</button></div>
  <section id="t-script">
    <div class="row" style="margin-bottom:8px">
      <span class="pill">${v.scenes.length} scenes · ${words(v.scenes.map((s) => spokenText(s.vo)).join(' '))} words · ${fmtTime(total)}</span>
      <span class="pill" style="color:${sc >= 80 ? 'var(--ok)' : sc >= 60 ? 'var(--warn)' : 'var(--acc)'}">Script score ${sc}/100</span>
      <span class="sp"></span>
      <select id="tpl" style="width:auto"><option value="">Template…</option>${Object.keys(SCRIPT_TEMPLATES).map((k) => `<option value="${k}">${{ long: 'Long video (8 min)', short: 'Short (30-50 s)', dawn: 'Daily Dawn recap (60 s)', sleep: 'Sleep documentary', story: 'Business story, two friends (8 min)', storyShort: 'Business Short, two friends (40 s)', compare: 'Size comparison (3D)' }[k] || k}</option>`).join('')}</select>
      <button id="hook">Hooks</button><button id="snip">Snippets</button><button id="prompter">Teleprompter</button>
      ${aiReady() ? '<button id="ai">Draft with AI</button>' : '<a class="btn ghost" href="#tools" title="Connect a free AI tool such as Gemini or Groq to draft scripts">Connect AI to draft</a>'}
      <button id="listen">Listen</button><button id="copyscript" title="Copy the whole script as text">Copy script</button><button id="dupv" title="A new video with the same script, to try another angle or brand">Make a copy</button><button id="peek" title="See a few moments of the video before you build it">Preview</button>
    </div>
    <datalist id="cn"></datalist>
    <div id="scenes">${v.scenes.map((s, i) => sceneRow(s, i, v)).join('') || '<div class="empty">No scenes yet. Pick a template, paste a script, or add a scene.</div>'}</div>
    <div class="row" style="margin:10px 0"><button id="addsc">+ Scene</button><button id="voices">Make all voices</button>${v.scenes.some((x) => /^\s*A\s*:/im.test(x.vo) && /^\s*B\s*:/im.test(x.vo)) ? '<button id="splitab" title="Each A: or B: line becomes its own scene, so each friend shows while they talk">One scene per speaker line</button>' : ''}${v.format === 'long' && v.scenes.filter((x) => x.vo).length >= 3 ? '<button id="toshort" title="A Short with the hook, one surprise and a line that points to this video">Make a Short from this</button>' : ''}<span class="sp"></span><button class="pri" id="build">${v.projectId ? 'Rebuild video' : 'Build video'}</button>${v.projectId ? '<button id="open">Open in Studio</button>' : ''}</div>
    <div class="card"><h3 style="margin-top:0">Checks</h3><ul class="lint">${L.map(([k, t]) => `<li style="color:${k === 'bad' ? '#ff8a80' : k === 'warn' ? 'var(--warn)' : 'var(--dim)'}">${esc(t)}</li>`).join('') || (v.scenes.length ? '<li style="color:var(--ok)">Nothing to fix.</li>' : '<li style="color:var(--dim)">Add scenes, and the checks appear here.</li>')}</ul>${readHtml(v)}</div>
  </section>
  <section id="t-pack" hidden>${packTab(v)}</section>
  <section id="t-upload" hidden>${uploadTab(v)}</section>
  <section id="t-posts" hidden>${postsTab(v)}</section>
  <section id="t-check" hidden>${checkTab(v)}</section>`;
  bind(main, v);
}
function sceneRow(s, i, v) {
  const secs = sceneSeconds(s, v.format);
  return `<div class="scene" data-i="${i}"><div class="n">${i + 1}</div>
    <div><textarea data-f="vo" rows="3" placeholder="What the voice says">${esc(s.vo)}</textarea>
      <div class="row" style="margin-top:4px;font-size:12px"><span class="dim">${words(spokenText(s.vo))} words · ${secs.toFixed(1)} s</span>${s.voiceBlobId ? '<span class="pill" style="color:var(--ok)">voice ready</span><button class="sm" data-a="playv">▶</button>' : ''}
      <button class="sm" data-a="tts">${s.voiceBlobId ? 'Remake voice' : 'Make voice'}</button><button class="sm" data-a="rec">${isRecording() ? 'Stop' : 'Record'}</button><span class="sp"></span>
      <button class="sm ghost" data-a="up" title="Move up">↑</button><button class="sm ghost" data-a="down" title="Move down">↓</button><button class="sm ghost" data-a="del" title="Remove">×</button></div></div>
    <div><input data-f="screen" value="${esc(s.screen || '')}" placeholder="On-screen words" style="margin-bottom:4px">
      <div class="g2"><select data-f="visual">${['text', 'map', 'chapter', 'counter', 'image'].map((x) => `<option ${x === s.visual ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select data-f="sfx">${['none', 'whoosh', 'pop', 'thud', 'impact', 'ping', 'ticks', 'riser', 'soft', 'glitch', 'ding'].map((x) => `<option ${x === s.sfx ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      ${s.country || s.country2 || s.visual === 'map' || /map|geograph|countr|border|history/i.test(`${channelOf(v)?.niche || ''} ${channelOf(v)?.name || ''}`) ? `<div class="g2" style="margin-top:4px"><input data-f="country" list="cn" value="${esc(s.country || '')}" placeholder="Map country"><input data-f="country2" list="cn" value="${esc(s.country2 || '')}" placeholder="Route to"></div>` : ''}</div></div>`;
}
function packTab(v) {
  const ch = channelOf(v); const kw = v.keyword || v.title || 'this';
  const gen = (/^story/.test(templateFor(ch, v.format)) ? TITLE_PATTERNS_BIZ : TITLE_PATTERNS).map((p) => p.replace('{K}', kw.replace(/\b\w/g, (c) => c.toUpperCase())).replace('{n}', v.format === 'long' ? '8' : '60'));
  const titles = [...new Set([...(v.titles || []), ...gen])];
  const seo = seoScore(v);
  return `<div class="card seocard"><div class="ring" style="--p:${seo.score}"><b>${seo.score}</b></div><div class="sp"><h3 style="margin:0">SEO score</h3><p class="dim small" style="margin:2px 0 6px">How well the title, description and tags match your keyword "${esc(v.keyword || 'not set')}".</p>
    ${seo.fix.length ? `<ul class="lint">${seo.fix.map((t) => `<li style="color:var(--warn)">${esc(t)}</li>`).join('')}</ul>` : '<p class="ok small">Everything checks out.</p>'}<details><summary class="small">What is already good (${seo.good.length})</summary><ul class="lint">${seo.good.map((t) => `<li class="ok">${esc(t)}</li>`).join('')}</ul></details></div></div>
    <div class="row"><button id="aipack" ${aiReady() ? '' : 'hidden'}>Write titles and description with AI</button><button id="desc">Build description</button><button id="thumb">Make thumbnail</button></div>
    <h3>Titles (scored 1-10: length, keyword, curiosity, honesty)</h3>
    <table><tbody>${titles.slice(0, 16).map((t) => `<tr><td>${esc(t)}</td><td style="width:60px"><b>${titleScore(t, v.keyword)}</b></td><td style="width:70px">${t.length} ch</td><td style="width:70px"><button class="sm" data-usetitle="${esc(t)}">Use</button></td></tr>`).join('')}</tbody></table>
    <label class="fld" style="margin-top:12px">Description<textarea id="descr" rows="12">${esc(v.description || '')}</textarea></label>
    <label class="fld">Tags (comma separated, a few only)<input id="tags" value="${esc(v.tags || '')}"></label>
    <label class="fld">Pinned comment<input id="pinned" value="${esc(v.pinned || '')}"></label>
    <label class="fld">Thumbnail idea (one subject, 1-3 words)<input id="thumbBrief" value="${esc(v.thumbBrief || '')}"></label>
    <div class="row"><button id="findtags" class="pri">Find tags</button><button id="copyd">Copy description</button><button id="copyt">Copy tags</button></div>`;
}
function uploadTab(v) {
  return `<div class="g2">
    <label class="fld">Privacy<select id="priv">${['private', 'unlisted', 'public'].map((p) => `<option ${p === v.privacy ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
    <label class="fld">Publish time (leave empty to publish on upload)<input type="datetime-local" id="pub" value="${esc(v.publishAt || '')}"></label>
    <label class="fld">Category<select id="cat"><option value="27">Education</option><option value="22" ${v.categoryId === '22' ? 'selected' : ''}>People & Blogs</option><option value="24" ${v.categoryId === '24' ? 'selected' : ''}>Entertainment</option><option value="28" ${v.categoryId === '28' ? 'selected' : ''}>Science & Technology</option><option value="25" ${v.categoryId === '25' ? 'selected' : ''}>News & Politics</option></select></label>
    <label class="fld">Language<input id="lang" value="${esc(v.lang || 'en')}"></label>
  </div>
  <label class="row"><input type="checkbox" id="kids" ${v.madeForKids ? 'checked' : ''}> Made for kids</label>
  <label class="row"><input type="checkbox" id="synth" ${v.synthetic ? 'checked' : ''}> Contains realistic altered or synthetic content (YouTube label)</label>
  <label class="row"><input type="checkbox" id="caps" ${v.uploadCaptions !== false ? 'checked' : ''}> Upload captions from the voice text</label>
  <div class="row" style="margin-top:10px"><button id="slot">Use next free slot</button><button class="pri" id="toQueue">Go to the upload queue</button></div>
  <p class="dim">A publish time uploads the video as private and YouTube makes it public at that time, even when this app is closed.</p>`;
}
let tabNow = 'script';
function postsTab(v) {
  const posts = v.posts || [];
  const st = { planned: ['Planned', 'var(--dim)'], shared: ['Shared to app', 'var(--warn)'], posted: ['Posted', 'var(--ok)'], scheduled: ['Scheduled', 'var(--ok)'] };
  return `<p class="dim">${hasYouTube(channelOf(v)) ? 'YouTube is this video\'s own upload (Upload settings and the Queue). These are the other accounts it goes to, from the brand\'s routes.' : 'This brand has no YouTube channel. These are the accounts this video goes to, from the brand\'s routes.'}</p>
    <div class="row" style="margin-bottom:8px"><button class="pri" id="plan">${posts.length ? 'Refresh the plan' : 'Make the plan'}</button>${v.format === 'long' ? `<button id="teaser">${v.teaserProjectId ? 'Open the vertical teaser' : 'Make a vertical teaser'}</button>` : ''}</div>
    ${posts.length ? posts.map((p, i) => { const a = accountById(p.accountId); const P = PLATFORMS[a?.platform] || PLATFORMS.other; const iss = checkPost(v, p); const s2 = st[p.status] || st.planned;
      return `<div class="card" style="margin-bottom:8px;border-left:3px solid ${P.color}"><div class="row"><b>${esc(a?.name || 'Removed account')}</b><span class="pill">${esc(p.cut === 'teaser' ? 'Vertical teaser' : 'Main video')}</span>${statusChip(p)}<span class="sp"></span>
        <input type="datetime-local" data-pi="${i}" data-pk="at" value="${esc(p.at || '')}" style="width:auto"></div>
        <textarea data-pi="${i}" data-pk="caption" rows="3" style="margin-top:6px;font-size:14px">${esc(p.caption || '')}</textarea>
        ${iss.length ? `<ul style="color:var(--warn);font-size:13px;margin:4px 0">${iss.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${p.note ? `<p class="dim" style="font-size:12px">${esc(p.note)}</p>` : ''}
        <div class="row" style="margin-top:6px"><button class="sm" data-pedit="${i}">Edit, hold or cancel</button><button class="sm pri" data-post="${i}">${a && a.method === 'api' && (a.igId || a.pageId) ? 'Post' : 'Share to app'}</button>${p.status === 'shared' ? `<button class="sm" data-done="${i}">Mark posted</button>` : ''}<button class="sm ghost" data-rmp="${i}">Remove</button></div></div>`; }).join('') : '<div class="empty">No plan yet. Press "Make the plan" to list every account this video should go to.</div>'}`;
}
function checkTab(v) {
  v.checklist ||= {};
  return ROLES.filter((r) => ['script', 'pack', 'edit', 'upload'].includes(r.id)).map((r) => `<div class="card" style="margin-bottom:10px"><h3 style="margin-top:0">${esc(r.name)}</h3><ul class="check">${r.check.map((c, i) => { const k = r.id + i; return `<li><label class="row" style="align-items:flex-start"><input type="checkbox" data-ck="${k}" ${v.checklist[k] ? 'checked' : ''}> <span>${esc(c)}</span></label></li>`; }).join('')}</ul></div>`).join('');
}

function bind(main, v) {
  const persist = async () => { await save('videos', v); };
  const refresh = () => draw(main, v);
  $('#back').onclick = () => go('writer');
  $('#delv').onclick = async () => { if (await confirmBox('Delete this video?', 'Its script and settings are removed from this device, and its idea goes back to the idea bank. A built project stays in the Studio.', 'Delete', true)) { for (const i of S.ideas.filter((x) => x.used === v.id)) { i.used = null; await save('ideas', i); } await remove('videos', v.id); go('writer'); } };
  $('#vnotes').onchange = (e) => { v.notes = e.target.value; persist(); };
  const tt = $('#title'); const fit = () => { tt.style.height = 'auto'; tt.style.height = tt.scrollHeight + 'px'; }; fit(); tt.oninput = fit; tt.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); tt.blur(); } };
  tt.onchange = (e) => { v.title = e.target.value.replace(/\s*\n\s*/g, ' '); persist(); };
  $('#ch').onchange = (e) => { v.channelId = e.target.value; persist(); };
  $('#fmt').onchange = (e) => { v.format = e.target.value; persist(); refresh(); };
  $('#stage').onchange = (e) => { v.stage = e.target.value; persist(); };
  $('#kw').onchange = (e) => { v.keyword = e.target.value; persist(); };
  $('#angle').onchange = (e) => { v.angle = e.target.value; persist(); };
  $$('#wtabs button').forEach((b) => (b.onclick = () => { $$('#wtabs button').forEach((x) => x.classList.toggle('on', x === b)); for (const s of ['script', 'pack', 'upload', 'posts', 'check']) $('#t-' + s).hidden = s !== b.dataset.t; tabNow = b.dataset.t; }));
  // scenes
  $('#scenes').addEventListener('change', (e) => { const row = e.target.closest('.scene'); if (!row) return; const s = v.scenes[+row.dataset.i]; const f = e.target.dataset.f; if (!f) return; s[f] = e.target.value; if (f === 'vo' && s.voiceBlobId) { s.voiceStale = true; } if (f === 'country' && e.target.value && s.visual === 'text') s.visual = 'map'; persist(); if (f === 'vo' || f === 'visual' || f === 'country') refresh(); });
  $('#scenes').addEventListener('click', async (e) => {
    const a = e.target.dataset.a; if (!a) return; const row = e.target.closest('.scene'); const i = +row.dataset.i; const s = v.scenes[i];
    if (a === 'del') { v.scenes.splice(i, 1); await persist(); refresh(); }
    if (a === 'up' && i > 0) { [v.scenes[i - 1], v.scenes[i]] = [v.scenes[i], v.scenes[i - 1]]; await persist(); refresh(); }
    if (a === 'down' && i < v.scenes.length - 1) { [v.scenes[i + 1], v.scenes[i]] = [v.scenes[i], v.scenes[i + 1]]; await persist(); refresh(); }
    if (a === 'playv') { const b = await blobGet(s.voiceBlobId); if (b) new Audio(URL.createObjectURL(b)).play(); }
    if (a === 'tts') { await voiceFor([s], v); refresh(); }
    if (a === 'rec') { if (isRecording()) { const b = await stopRecording(); const id = uid('a_'); await blobSet(id, b); s.voiceBlobId = id; s.voiceDur = await durationOf(b); s.voiceStale = false; await persist(); refresh(); } else { try { await startRecording(); e.target.textContent = 'Stop'; toast('Recording… press Stop when done'); } catch (er) { toast('Microphone not available: ' + er.message); } } }
  });
  $('#addsc').onclick = async () => { v.scenes.push({ id: uid('s_'), vo: '', screen: '', visual: 'text', sfx: 'none' }); await persist(); refresh(); };
  $('#tpl').onchange = async (e) => {
    const k = e.target.value; if (!k) return;
    if (v.scenes.some((s) => s.vo) && !(await confirmBox('Replace the scenes?', 'The template replaces the current scenes.', 'Replace'))) return;
    v.scenes = SCRIPT_TEMPLATES[k].map(([n, d, vis]) => ({ id: uid('s_'), vo: '', hint: d, screen: n === 'Chapter 1' ? '' : '', title: n, visual: vis, sfx: 'none', placeholder: `${n}: ${d}` }));
    if (k === 'long' || k === 'sleep') v.format = 'long'; else v.format = 'short';
    await persist(); refresh();
    $$('#scenes textarea').forEach((t, i) => (t.placeholder = v.scenes[i].placeholder));
  };
  $('#hook').onclick = async () => {
    const topic = v.keyword || v.title || 'this';
    const biz = /^story/.test(templateFor(channelOf(v), v.format));
    const opts = Object.entries(biz ? HOOKS_BIZ : HOOKS).flatMap(([k, arr]) => arr.map((h) => (biz ? 'A: ' : '') + h.replace(/\{topic\}/g, topic).replace(/\{Topic\}/g, topic[0].toUpperCase() + topic.slice(1)).replace('{n}', '5').replace('{year}', '[year]').replace('{date}', '[date]').replace('{a}', 'the borders').replace('{b}', 'the people')));
    const pick = await modal({ title: 'Hooks', wide: true, body: `<p class="dim">Pick one, then make it yours: fill any [year] or [date] with the real one. A claim or question before second 5, answered only at the end.</p>${opts.map((o, i) => `<div class="row" style="border-bottom:1px solid var(--line);padding:6px 0"><span style="flex:1">${esc(o)}</span><button class="sm" data-h="${i}">Use</button></div>`).join('')}`, actions: [{ label: 'Close', value: null }], onOpen: (w, close) => (w.onclick = (e) => { if (e.target.dataset.h != null) close(opts[+e.target.dataset.h]); }) });
    if (pick) { if (!v.scenes.length) v.scenes.push({ id: uid('s_'), vo: '', visual: 'text', sfx: 'none' }); v.scenes[0].vo = pick + (v.scenes[0].vo ? ' ' + v.scenes[0].vo : ''); await persist(); refresh(); }
  };
  $('#ai') && ($('#ai').onclick = async () => {
    const tplKey = templateFor(channelOf(v), v.format);
    const b = $('#ai'); b.disabled = true; b.textContent = 'Writing…';
    try { const r = await draftScript(v, channelOf(v), tplKey); v.scenes = (r.scenes || []).map((s) => ({ id: uid('s_'), vo: s.vo || '', screen: s.screen || '', visual: s.visual || 'text', country: s.country || '', country2: s.country2 || '', sfx: s.sfx || 'none' })); v.titles = r.titles || v.titles; v.sources = r.sources; if (!v.title && v.titles?.[0]) v.title = v.titles[0]; v.stage = 'script'; await persist(); refresh(); toast('Draft ready. Read it, fix facts marked [check], and make it yours.'); }
    catch (e) { toast('AI draft failed: ' + e.message, 6000); b.disabled = false; b.textContent = 'Draft with AI'; }
  });
  $('#listen').onclick = (e) => { if (e.target.textContent === 'Stop') { stopReading(); e.target.textContent = 'Listen'; return; } if (readAloud(v.scenes.map((s) => s.vo).join(' '), v.format === 'long' ? 1 : 1.1)) e.target.textContent = 'Stop'; else toast('This browser has no read-aloud voice'); };
  $('#voices').onclick = async () => { await voiceFor(v.scenes.filter((s) => s.vo && (!s.voiceBlobId || s.voiceStale)), v); refresh(); };
  $('#build').onclick = async () => {
    const missing = v.scenes.filter((s) => s.vo && (!s.voiceBlobId || s.voiceStale)).length;
    if (missing && !(await confirmBox('Build without all voices?', `${missing} scene${missing > 1 ? 's have' : ' has'} no up-to-date voice. The video is timed by word count and the voice clips stay empty until you make them. Make the voices first for exact timing.`, 'Build anyway'))) return;
    const p = await buildProject(v, channelOf(v));
    if (v.projectId) p.id = v.projectId; await save('projects', p); v.projectId = p.id; if (['idea', 'script', 'voice'].includes(v.stage)) v.stage = 'edit'; await persist(); go('studio', p.id);
  };
  $('#open') && ($('#open').onclick = () => go('studio', v.projectId));
  // package tab
  main.addEventListener('click', async (e) => { const t = e.target.dataset.usetitle; if (t) { v.title = t; await persist(); $('#title').value = t; toast('Title set'); } });
  $('#aipack').onclick = async () => { try { const r = await draftPackage(v, channelOf(v)); v.titles = r.titles; v.description = r.description; v.tags = (r.tags || []).join(', '); v.pinned = r.pinned; v.thumbBrief = r.thumb; await persist(); refresh(); $$('#wtabs button')[1].click(); } catch (er) { toast('AI failed: ' + er.message, 6000); } };
  $('#peek').onclick = async (e) => {
    if (!v.scenes.length) return toast('Add a scene first'); const b = e.target; b.disabled = true; b.textContent = 'Drawing…';
    try { const { buildProject } = await import('../autobuild.js'); const { exportStill } = await import('../export.js');
      const p = await buildProject(v, channelOf(v)); let t = 0; const mids = v.scenes.map((x) => { const d = sceneSeconds(x, v.format); const m = t + d * 0.6; t += d; return m; });
      const pick = [...new Set([0, Math.floor(mids.length / 3), Math.floor(mids.length * 2 / 3), mids.length - 1])].filter((i) => i < mids.length);
      const urls = []; for (const i of pick) urls.push([i, URL.createObjectURL(await exportStill(p, Math.min(mids[i], t - 0.05)))]);
      await modal({ title: 'Preview', wide: true, body: `<p class="dim small">${urls.length > 1 ? urls.length + ' moments' : 'One moment'} of the video as it would be built now. Voices are not played here.</p><div class="g2">${urls.map(([i, u]) => `<figure style="margin:0"><img src="${u}" alt="Scene ${i + 1}" style="width:100%;border-radius:8px;background:#000"><figcaption class="dim small">Scene ${i + 1}</figcaption></figure>`).join('')}</div>` });
      urls.forEach(([, u]) => URL.revokeObjectURL(u));
    } catch (err) { toast('Preview failed: ' + err.message, 6000); }
    b.disabled = false; b.textContent = 'Preview';
  };
  $('#dupv').onclick = async () => {
    const c = structuredClone(v); Object.assign(c, { id: uid('v_'), title: `${v.title || 'Untitled'} (copy)`, publishAt: '', posts: [], stage: v.stage === 'published' || v.stage === 'scheduled' || v.stage === 'ready' ? 'edit' : v.stage, created: Date.now() });
    for (const k of ['ytId', 'exportBlobId', 'projectId', 'thumbBlobId', 'uploadedAt', 'planBatch']) delete c[k];
    c.scenes = c.scenes.map((x) => ({ ...x, id: uid('s_') }));
    await save('videos', c); toast('Copy made: same script, not scheduled'); go('writer', c.id);
  };
  $('#copyscript').onclick = async () => { await copyText(v.scenes.map((x) => x.vo).filter((t) => t.trim()).join('\n\n')); };
  $('#splitab') && ($('#splitab').onclick = async () => {
    const out = [];
    for (const sc of v.scenes) {
      const lines = sc.vo.split('\n').filter((l) => l.trim());
      if (!(lines.length > 1 && lines.some((l) => /^\s*A\s*:/i.test(l)) && lines.some((l) => /^\s*B\s*:/i.test(l)))) { out.push(sc); continue; }
      // Lines without a label stay with the speaker before them.
      const groups = []; for (const l of lines) { if (/^\s*[AB]\s*:/i.test(l) || !groups.length) groups.push([l]); else groups[groups.length - 1].push(l); }
      groups.forEach((g, k) => out.push(k === 0 ? { ...sc, vo: g.join('\n'), voiceBlobId: '', voiceDur: 0, voiceStale: true } : { id: uid('s_'), vo: g.join('\n'), visual: sc.visual === 'chapter' ? 'text' : sc.visual, screen: '', sfx: 'none', country: sc.country || '', country2: '' }));
    }
    const added = out.length - v.scenes.length; v.scenes = out; await persist(); refresh(); toast(`${added} scene${added === 1 ? '' : 's'} added: one per speaker line. Make the voices again for these scenes.`, 6000);
  });
  // A Short cut from this long video: its hook, its biggest surprise and a closing line that points to the full video.
  $('#toshort') && ($('#toshort').onclick = async () => {
    const said = v.scenes.filter((x) => x.vo);
    const surprise = said.find((x, i) => i > 0 && /surprise|twist|nobody|secret|actually/i.test(`${x.title || ''} ${x.placeholder || ''} ${x.vo}`)) || said[Math.floor(said.length / 2)];
    const pick = [said[0], surprise].filter((x, i, a) => a.indexOf(x) === i).map((x) => ({ ...structuredClone(x), id: uid('s_'), voiceBlobId: '', voiceDur: 0, voiceStale: true }));
    pick.push({ id: uid('s_'), vo: 'The full story is on the channel. Watch it next.', visual: 'text', screen: 'Full video on the channel', sfx: 'none' });
    const sv = newVideo({ channelId: v.channelId, format: 'short', stage: 'script', title: v.title, keyword: v.keyword, angle: `Short cut from the long video "${v.title}". Link the full video as the Short's related video.`, scenes: pick, notes: `From long video ${v.id}.` });
    await save('videos', sv); toast('Short made from this video. Trim it to under 50 seconds.', 6000); go('writer', sv.id);
  });
  $('#desc').onclick = async () => { v.description = buildDescription(v); await persist(); $('#descr').value = v.description; };
  $('#descr').onchange = (e) => { v.description = e.target.value; persist(); };
  $('#tags').onchange = (e) => { v.tags = e.target.value; persist(); };
  $('#pinned').onchange = (e) => { v.pinned = e.target.value; persist(); };
  $('#thumbBrief').onchange = (e) => { v.thumbBrief = e.target.value; persist(); };
  $('#copyd').onclick = () => copyText(v.description || ''); $('#copyt').onclick = () => copyText(v.tags || '');
  $('#findtags').onclick = async () => { const k = v.keyword || v.title; if (!k) return toast('Set a target keyword first'); $('#findtags').textContent = 'Finding…'; try { const t = await suggestTags(k, v.title); const cur = String(v.tags || '').split(',').map((x) => x.trim()).filter(Boolean); v.tags = [...new Set([...cur, ...t])].join(', ').slice(0, 495); await persist(); $('#tags').value = v.tags; toast(`${t.length} tags found`); } catch (er) { toast(er.message, 6000); } $('#findtags').textContent = 'Find tags'; };
  $('#snip').onclick = () => openSnippets(v, persist, refresh);
  $('#prompter').onclick = () => { sessionStorage.setItem('ms-prompter', v.id); go('record'); };
  $('#thumb').onclick = async () => { const p = await thumbProject(v); go('studio', p.id); };
  // upload tab
  const up = { priv: 'privacy', pub: 'publishAt', cat: 'categoryId', lang: 'lang' };
  for (const [id, k] of Object.entries(up)) $('#' + id).onchange = (e) => { v[k] = e.target.value; persist(); };
  $('#kids').onchange = (e) => { v.madeForKids = e.target.checked; persist(); };
  $('#synth').onchange = (e) => { v.synthetic = e.target.checked; persist(); };
  $('#caps').onchange = (e) => { v.uploadCaptions = e.target.checked; persist(); };
  $('#slot').onclick = async () => { const s = nextSlot(channelOf(v), v.format); if (!s) return toast('This channel has no posting slots for this format. Add them in Channels.'); v.publishAt = localDT(s); await persist(); $('#pub').value = v.publishAt; toast('Slot set: ' + s.toLocaleString()); };
  $('#toQueue').onclick = () => go('queue');
  // where it goes
  $('#t-posts').onchange = async (e) => { const i = e.target.dataset.pi; if (i == null) return; v.posts[+i][e.target.dataset.pk] = e.target.value; await persist(); };
  $('#t-posts').onclick = async (e) => {
    const d = e.target.dataset;
    if (e.target.id === 'plan') { v.posts = planPosts(v); await persist(); if (!v.posts.length) toast('No routes for this brand and format. Add accounts in Accounts.'); refreshKeep(); }
    if (e.target.id === 'teaser') { if (v.teaserProjectId && byId('projects', v.teaserProjectId)) return go('studio', v.teaserProjectId); if (!v.projectId) return toast('Build the long video first'); const { verticalCut } = await import('./studio.js'); const p = await verticalCut(byId('projects', v.projectId), 0, 45, v); go('studio', p.id); }
    if (d.post != null) { await postNow(v, v.posts[+d.post]); refreshKeep(); }
    if (d.pedit != null) { if (await editPost(v, v.posts[+d.pedit])) refreshKeep(); }
    if (d.done != null) { await markPosted(v, v.posts[+d.done]); refreshKeep(); }
    if (d.rmp != null) { v.posts.splice(+d.rmp, 1); await persist(); refreshKeep(); }
  };
  const refreshKeep = () => { refresh(); $$('#wtabs button').find((b) => b.dataset.t === 'posts')?.click(); };
  if (tabNow !== 'script') $$('#wtabs button').find((b) => b.dataset.t === tabNow)?.click();
  // checklists
  $('#t-check').onchange = (e) => { const k = e.target.dataset.ck; if (k) { v.checklist[k] = e.target.checked; persist(); } };
}

export async function voiceFor(scenes, v) {
  if (!scenes.length) return toast('Every scene already has a voice');
  const ch = channelOf(v); const voice = ch?.voice || S.settings.voice.kokoroVoice;
  const wrap = document.createElement('div'); wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal"><h2>Making voices</h2><p class="dim">Voice: ${esc(KOKORO_VOICES[voice] || voice)}${scenes.some((s) => /^\s*B\s*:/im.test(s.vo)) ? `, and ${esc(KOKORO_VOICES[secondVoice(voice)] || '')} for lines marked B:` : ''}. The first time, the free voice model (about 90 MB) downloads once and is then kept on this device.</p><div class="bar" style="height:12px"><i id="vb" style="width:0%"></i></div><p id="vt" class="dim"></p></div>`;
  document.body.appendChild(wrap);
  try {
    let i = 0;
    for (const s of scenes) {
      $('#vt', wrap).textContent = `Scene ${++i} of ${scenes.length}`;
      const wav = await speakToWav(s.vo, voice, (v.format === 'long' ? 0.97 : 1.1) * (S.settings.voice.speed || 1), (p) => { if (p.status === 'progress' && p.file) { $('#vt', wrap).textContent = `Downloading the voice model: ${p.file} ${Math.round(p.progress || 0)}%`; } });
      const id = uid('a_'); await blobSet(id, wav); s.voiceBlobId = id; s.voiceDur = await durationOf(wav); s.voiceStale = false; s.voiceMarks = wav.marks || null;
      $('#vb', wrap).style.width = Math.round(i / scenes.length * 100) + '%';
    }
    if (v.stage === 'script') v.stage = 'voice';
    await save('videos', v); toast('Voices ready');
  } catch (e) { toast('Voice failed: ' + e.message + '. Check the internet connection the first time (the model downloads once).', 8000); }
  finally { wrap.remove(); }
}

export function buildDescription(v) {
  const ch = channelOf(v); let t = 0; const chapters = [];
  v.scenes.forEach((s, i) => { if (i === 0 || s.visual === 'chapter') chapters.push(`${fmtTime(t)} ${s.visual === 'chapter' ? (s.screen || s.title || 'Chapter') : 'Intro'}`); t += sceneSeconds(s, v.format); });
  const first = spokenText(v.scenes[0]?.vo || ''); const hook = (v.angle ? `${first.split(/(?<=[.!?])\s/)[0]} ${v.angle}.` : first.split(/(?<=[.!?])\s/).slice(0, 2).join(' ')).trim();
  const tags = (v.keyword || v.title || '').toLowerCase().split(/\s+/).filter((w) => w.length > 3).slice(0, 3).map((w) => '#' + w.replace(/[^a-z0-9]/g, ''));
  return DESCRIPTION_TEMPLATE.replace('{hook}', hook || v.title)
    .replace('{question}', /^story/.test(templateFor(ch, v.format)) ? 'Which company should we break down next? Tell us in the comments.' : /map|geograph|atlas/i.test(`${ch?.name} ${ch?.niche}`) ? 'What should we map next? Tell us in the comments.' : 'What should we cover next? Tell us in the comments.')
    .replace(/^Credits: borders from Natural Earth \(public domain\); flags from flag-icons \(MIT\); /m, v.scenes.some((s) => s.country || s.visual === 'map') ? 'Credits: borders from Natural Earth (public domain); flags from flag-icons (MIT); ' : 'Credits: ')
    .replace('Chapters\n{chapters}\n\n', v.format === 'long' && chapters.length >= 3 ? `Chapters\n${chapters.join('\n')}\n\n` : '')
    .replace('{sources}', (v.sources?.length ? v.sources : [...new Set((v.notes || '').match(/https?:\/\/[^\s)]+/g) || [])]).join('; ') || 'add your sources here')
    .replace('{voice}', v.scenes.some((s) => s.voiceBlobId) ? 'AI voice (Kokoro, Apache 2.0)' : 'my own voice')
    .replace('{hashtags}', tags.join(' ')) + (ch?.contact ? `\n\nBusiness: ${ch.contact}` : '');
}

export async function thumbProject(v, template = 'map') {
  await loadMap().catch(() => {});
  const ch = channelOf(v); const br = ch?.brand || {};
  const p = newProject({ format: 'thumb', kind: 'thumb', name: (v.title || 'Thumbnail') + ' (thumbnail)', channelId: v.channelId, videoId: v.id });
  const T = (n) => p.tracks.find((t) => t.name === n); const W = p.w, H = p.h;
  const biz = /business|compan|dollar|startup|founder/i.test(`${ch?.name} ${ch?.niche}`);
  // Business thumbnails: the company plus the story's money figure (from the on-screen words), else the title's key words.
  const STOPW = /^(why|how|what|the|a|an|of|to|in|on|for|and|is|was|its|it|does|did|so|still|sells|sell|makes|make|from|with|really|this|that)$/i;
  const fig = biz && v.scenes.map((x) => x.screen || '').join(' ').match(/\$\s?[\d.,]+\s?(?:[KMB]|billion|million)?/i)?.[0].replace(/\s+/g, '');
  const subj = (v.keyword || v.title || '').split(/\s+/).find((w) => w.length > 2 && !STOPW.test(w)) || '';
  const words3 = (v.thumbBrief || (biz ? (fig ? `${subj} ${fig}` : (v.title || '').split(/\s+/).filter((w) => !STOPW.test(w)).slice(0, 3).join(' ')) : '') || v.scenes[0]?.screen || v.title || 'TITLE').split(/\s+/).slice(0, 3).join(' ').toUpperCase();
  T('Background').clips.push(newClip('solid', p, { start: 0, dur: 1, fill: { a: br.bg2 || '#1c2430', b: br.bg || '#0e1116', grad: 'radial' } }));
  const country = v.scenes.find((s) => s.country && findCountry(s.country))?.country;
  if (country && template === 'map') {
    const cam = fitCamera(country, W, H, 0.08); cam.zoom += Math.log2(0.6); const m = newClip('map', p, { start: 0, dur: 1, map: { style: 'satellite dark', hl: [{ name: findCountry(country).name, fill: 'flag', at: -1, raise: true, pulse: false }], dim: true } });
    Object.assign(m.props, cam, { x: W * 0.68 }); m.anim = { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } }; T('Media').clips.push(m);
  }
  // Business stories without a map get a rising arrow on the right in the brand's accent colour.
  if (!country && /business|compan|dollar|startup|founder/i.test(`${ch?.name} ${ch?.niche}`)) T('Graphics').clips.push(newClip('shape', p, { start: 0, dur: 1, shape: { kind: 'arrow', fill: br.accent || '#2ecc71', stroke: br.accent || '#2ecc71', strokeW: 30 }, props: { x: W * 0.76, y: H * 0.45, w: 420, h: 110, rot: -35 }, anim: { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } } }));
  T('Text').clips.push(newClip('text', p, { start: 0, dur: 1, text: { value: words3.replace(/^(\S+)/, '*$1*'), font: 'Anton', size: 150, color: '#ffffff', accent: br.accent || '#ffcc00', strokeW: 14, stroke: '#000000', shadow: 1, align: 'left', maxW: 0.5, lineH: 1 }, props: { x: W * 0.06, y: H * 0.5 }, anim: { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } } }));
  if (biz && br.charA) { // the brand's friend on the right, like the business thumbnail template
    if (br.charDrawn) await (await import('../friends.js')).ensureDrawnFriends(br, ch.color);
    const { blobGet } = await import('../db.js'); if (await blobGet(br.charA).catch(() => null)) { T('Media').clips.push(newClip('image', p, { start: 0, dur: 1, name: 'Friend A', blobId: br.charA, fit: 'contain', props: { x: W * 0.84, y: H * 0.7, scale: 0.85 }, anim: { in: { type: 'none', dur: 0 }, out: { type: 'none', dur: 0 } } }));
      const ar = T('Graphics').clips.find((c) => c.shape?.kind === 'arrow'); if (ar) Object.assign(ar.props, { x: W * 0.6, y: H * 0.3 }); } }
  T('Graphics').clips.push(newClip('adjust', p, { start: 0, dur: 1, fx: { vignette: 0.45, sat: 1.15, contrast: 1.08 } }));
  await save('projects', p); v.thumbProjectId = p.id; await save('videos', v);
  return p;
}

function readHtml(v) {
  const r = readability(v.scenes.map((s) => s.vo).join('\n')); if (!r) return '';
  const tone = r.flesch >= 65 ? 'ok' : r.flesch >= 50 ? '' : 'bad';
  return `<h3>Readability</h3><p class="small"><span class="chip ${tone === 'ok' ? 'ok' : tone === 'bad' ? 'warn' : ''}">${esc(r.grade)} · ${r.flesch}</span> ${r.wps} words a sentence on average (aim for 8 to 16 when spoken).</p>
    <ul class="lint">${r.long.slice(0, 4).map((x) => `<li style="color:var(--warn)">Long sentence: "${esc(x.slice(0, 90))}${x.length > 90 ? '…' : ''}"</li>`).join('')}${r.passive.slice(0, 3).map((x) => `<li style="color:var(--dim)">Passive voice: "${esc(x.slice(0, 80))}"</li>`).join('')}${r.repeated.map(([w, c]) => `<li style="color:var(--dim)">"${esc(w)}" is used ${c} times</li>`).join('')}${r.doubles.map((d) => `<li style="color:var(--bad)">Repeated word: "${esc(d)}"</li>`).join('')}</ul>`;
}
async function openSnippets(v, persist, refresh) {
  let list = await snippets();
  await modal({ title: 'Snippets', wide: true, body: '<p class="dim small">Hooks, endings, hashtags and chapter lists you reuse. Tap Copy, or Add to script to put one in a new scene.</p><div id="snl"></div><div class="g2" style="margin-top:10px"><input id="snk" placeholder="Label, e.g. Hook"><textarea id="snt" rows="2" placeholder="Text"></textarea></div><button class="sm" id="sna" style="margin-top:6px">Save snippet</button>',
    actions: [{ label: 'Done', primary: true, value: null }],
    onOpen: (w) => {
      const draw = () => { w.querySelector('#snl').innerHTML = list.map((x, i) => `<div class="lrow"><span class="chip">${esc(x.k)}</span><div class="sp" style="white-space:pre-wrap;font-size:14px">${esc(x.t)}</div><button class="sm" data-cp="${i}">Copy</button><button class="sm" data-in="${i}">Add to script</button><button class="sm ghost" data-del="${i}">×</button></div>`).join(''); };
      draw();
      w.onclick = async (e) => { const d = e.target.dataset;
        if (d.cp) copyText(list[+d.cp].t);
        if (d.in) { v.scenes.push({ id: uid('s_'), vo: list[+d.in].t.replace('{topic}', v.keyword || 'this'), screen: '', visual: 'text', sfx: 'none' }); await persist(); toast('Added as a new scene'); }
        if (d.del) { list.splice(+d.del, 1); await saveSnippets(list); draw(); }
        if (e.target.id === 'sna') { const t = w.querySelector('#snt').value.trim(); if (!t) return; list.push({ k: w.querySelector('#snk').value.trim() || 'Note', t }); await saveSnippets(list); w.querySelector('#snt').value = ''; draw(); } };
    } });
  refresh();
}
