// AI & add-ons: connect any AI tool with your own key, ask it for anything, and send events to your automations.
import { $, $$, esc, toast, uid, modal, copyText, confirmBox } from '../util.js';
import { S, save, saveSettings, newVideo } from '../store.js';
import { AI_KINDS, aiTools, activeTool, testTool, ask } from '../ai.js';
import { EVENTS, hooks, addHook, removeHook, emit } from '../integrations.js';
import { HOUSE_RULES } from '../knowledge.js';
import { go } from '../app.js';

const QUICK = [
  ['Hook', 'Write 5 opening lines (under 12 words each) for a video about: '],
  ['Titles', 'Write 10 YouTube titles under 60 characters for a video about: '],
  ['Script', 'Write a 45-second Short script, plain spoken English, about: '],
  ['Caption', 'Write an Instagram caption with 3 hashtags for: '],
  ['Reply', 'Write a friendly, short reply to this comment: '],
  ['Urdu', 'Translate into natural Urdu: '],
];
let lastOut = '';

export async function render(main) {
  const list = aiTools(); const act = activeTool();
  main.innerHTML = `<div class="view-head"><div><h1>AI &amp; add-ons</h1><p class="dim">Connect any AI tool with your own key, and send app events to the automations you already use. Keys stay on this device.</p></div></div>
  <div class="card"><div class="row"><h2 style="margin:0">AI tools</h2><span class="sp"></span><button class="pri" id="addAi">Connect an AI tool</button></div>
    <p class="dim small">The one marked In use writes first. If it fails or hits its limit, the next one takes over.</p>
    ${list.length ? `<div class="list">${list.map((t) => `<div class="litem"><div class="sp"><b>${esc(t.name || AI_KINDS[t.kind]?.label)}</b> ${t === act ? '<span class="chip ok">In use</span>' : ''}<div class="dim small">${esc(AI_KINDS[t.kind]?.label || 'AI')} · ${esc(t.model || AI_KINDS[t.kind]?.model || 'no model set')}${t.key ? ' · key saved' : ''}</div></div>
      <div class="row" style="gap:6px">${t === act ? '' : `<button class="sm" data-use="${t.id}">Use first</button>`}<button class="sm" data-test="${t.id}">Test</button><button class="sm" data-edit="${t.id}">Edit</button><button class="sm ghost" data-rm="${t.id}">Remove</button></div></div>`).join('')}</div>`
      : '<div class="empty">No AI tool yet. Everything else works without one. Gemini and Groq have free tiers; a model on this computer with Ollama is free and private.</div>'}
  </div>
  <div class="card"><h2 style="margin-top:0">Ask AI</h2>
    <div class="row wrap"><select id="ab" style="width:auto">${S.channels.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select><div class="seg">${QUICK.map(([l], i) => `<button data-q="${i}">${l}</button>`).join('')}</div></div>
    <textarea id="aq" rows="4" placeholder="${act ? 'Ask for anything: a script, titles, a caption, a reply, a plan…' : 'Connect an AI tool above first.'}" style="margin-top:8px"></textarea>
    <div class="row" style="margin-top:8px"><button class="pri" id="ago" ${act ? '' : 'disabled'}>Ask</button><span class="dim small">Uses ${act ? esc(act.name || AI_KINDS[act.kind]?.label) : 'no tool yet'}. Your brand's rules (no music, voice style) are included.</span></div>
    <div id="aout"></div></div>
  <div class="card"><div class="row"><h2 style="margin:0">Automations</h2><span class="sp"></span><button id="addHook">Add a webhook</button></div>
    <p class="dim small">Paste a webhook address from Zapier, Make, n8n, Pipedream or IFTTT. Mega Studio sends a short note (title, brand, time, caption, status) when the events you pick happen. Never keys, sign-ins or video files.</p>
    ${hooks().length ? `<div class="list">${hooks().map((h) => `<div class="litem"><div class="sp"><b>${esc(h.name)}</b><div class="dim small">${h.events.map((e) => esc(EVENTS.find(([k]) => k === e)?.[1] || e)).join(' · ')}</div></div><div class="row" style="gap:6px"><button class="sm" data-hping="${h.id}">Send a test</button><button class="sm ghost" data-hrm="${h.id}">Remove</button></div></div>`).join('')}</div>` : ''}
  </div>
  <div class="card"><h2 style="margin-top:0">Improve the app with any tool</h2><p class="dim small" style="margin-bottom:0">Mega Studio's full code is in your GitHub (zaheer1200/mega-studio). Any coding tool, such as Claude Code, can open it, change a screen and push; the app updates itself on the next open. Your data never lives in the code: it stays on each device, and Settings has Backup to move it.</p></div>`;

  $('#addAi').onclick = () => editTool(null, main);
  $('#addHook').onclick = () => newHook(main);
  $$('[data-q]').forEach((b) => (b.onclick = () => { const t = $('#aq'); t.value = QUICK[+b.dataset.q][1] + t.value.replace(/^.*?: /, ''); t.focus(); }));
  $('#ago').onclick = async () => {
    const q = $('#aq').value.trim(); if (!q) return; const ch = S.channels.find((c) => c.id === $('#ab').value);
    $('#aout').innerHTML = '<p class="dim">Thinking…</p>';
    try {
      lastOut = await ask(q, { system: `You help the creator of "${ch?.name}" (${ch?.niche}). Brand rules: ${ch?.instructions || ''}\nHouse rules: ${HOUSE_RULES.map(([a, b]) => a + ': ' + b).join('; ')}\nWrite plain, natural English unless asked otherwise. Mark any fact you are unsure of with [check].`, fallback: true });
      $('#aout').innerHTML = `<div class="aiout"><pre>${esc(lastOut)}</pre><div class="row"><button class="sm" id="acp">Copy</button><button class="sm" id="aidea">Save as idea</button><button class="sm pri" id="avid">New video from this</button></div></div>`;
      $('#acp').onclick = () => { copyText(lastOut); toast('Copied'); };
      $('#aidea').onclick = async () => { await save('ideas', { id: uid('i_'), channelId: ch.id, idea: lastOut.split('\n').find((l) => l.trim())?.replace(/^[\d.\-*\s"]+/, '').slice(0, 140) || q.slice(0, 140), keyword: '', angle: '', format: 'short', source: 'Ask AI', created: Date.now() }); toast('Saved to ideas'); emit('idea.saved', { brand: ch.name }); };
      $('#avid').onclick = async () => { const v = newVideo({ channelId: ch.id, title: q.replace(/^.*?: /, '').slice(0, 90), notes: lastOut, stage: 'script' }); await save('videos', v); go('writer', v.id); };
    } catch (e) { $('#aout').innerHTML = `<p style="color:#ff8a80">${esc(e.message)}</p>`; }
  };
  main.onclick = async (e) => {
    const d = e.target.dataset; const t = aiTools().find((x) => x.id === (d.use || d.test || d.edit || d.rm));
    if (d.use) { S.settings.aiActive = d.use; await saveSettings(); render(main); }
    if (d.edit) editTool(t, main);
    if (d.rm && await confirmBox('Remove this AI tool?', 'Its key is deleted from this device.')) { S.settings.aiTools = aiTools().filter((x) => x !== t); await saveSettings(); render(main); }
    if (d.test) { e.target.textContent = 'Testing…'; try { const r = await testTool(t); toast(`It works: "${r}"`, 5000); } catch (err) { toast('Not working: ' + err.message, 9000); } e.target.textContent = 'Test'; }
    if (d.hrm && await confirmBox('Remove this webhook?')) { await removeHook(d.hrm); render(main); }
    if (d.hping) { const h = hooks().find((x) => x.id === d.hping); const keep = h.events; h.events = ['test']; await emit('test', { note: 'Test from Mega Studio' }); h.events = keep; toast('Test sent. Check your automation tool.'); }
  };
}

async function editTool(t, main) {
  const cur = t || { id: uid('ai_'), kind: 'gemini', name: '', key: '', model: '', base: '' };
  const kindOpts = Object.entries(AI_KINDS).map(([k, v]) => `<option value="${k}" ${k === cur.kind ? 'selected' : ''}>${esc(v.label)}</option>`).join('');
  const r = await modal({ title: t ? 'Edit AI tool' : 'Connect an AI tool', body: `<label class="fld">Service<select id="k">${kindOpts}</select></label>
    <p class="dim small" id="kn"></p>
    <label class="fld" id="kf">API key<input id="key" type="password" autocomplete="off" value="${esc(cur.key)}" placeholder="Paste the key from the service"></label>
    <label class="fld">Model<input id="model" value="${esc(cur.model)}"></label>
    <label class="fld">Service address (Base URL)<input id="base" value="${esc(cur.base)}"></label>
    <label class="fld">Name (optional)<input id="nm" value="${esc(cur.name)}" placeholder="e.g. Gemini free"></label>`,
    onOpen: (w) => { const sync = () => { const k = AI_KINDS[$('#k', w).value]; $('#kn', w).innerHTML = `${esc(k.note || '')}${k.keyUrl ? ` <a href="${k.keyUrl}" target="_blank" rel="noopener noreferrer">Get a key</a>` : ''}`; $('#kf', w).hidden = !!k.noKey; $('#model', w).placeholder = k.model || 'Type the model name'; $('#base', w).placeholder = k.base || ''; }; $('#k', w).onchange = sync; sync(); },
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => ({ kind: $('#k', w).value, key: $('#key', w).value.trim(), model: $('#model', w).value.trim(), base: $('#base', w).value.trim(), name: $('#nm', w).value.trim() }) }] });
  if (!r) return;
  const k = AI_KINDS[r.kind]; Object.assign(cur, r, { name: r.name || k.label, base: r.base || k.base || '' });
  if (!k.noKey && !cur.key) return toast('Add the API key first.');
  if (!t) aiTools().push(cur); if (!S.settings.aiActive) S.settings.aiActive = cur.id;
  await saveSettings(); render(main);
  try { const out = await testTool(cur); toast(`Connected. It answered: "${out}"`, 5000); } catch (e) { toast('Saved, but the test failed: ' + e.message, 9000); }
}

async function newHook(main) {
  const r = await modal({ title: 'Add a webhook', body: `<label class="fld">Webhook address (https)<input id="hu" placeholder="https://hooks.zapier.com/..."></label><label class="fld">Name (optional)<input id="hn" placeholder="e.g. Notify me on Telegram"></label>
    <p class="dim small" style="margin-bottom:4px">Send when:</p>${EVENTS.map(([k, l]) => `<label class="row" style="gap:8px"><input type="checkbox" value="${k}" ${k === 'post.posted' ? 'checked' : ''}> ${esc(l)}</label>`).join('')}`,
    actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: (w) => ({ url: $('#hu', w).value.trim(), name: $('#hn', w).value.trim(), events: [...w.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value) }) }] });
  if (!r) return;
  try { if (!r.events.length) throw new Error('Pick at least one event.'); await addHook(r.url, r.events, r.name); toast('Webhook added'); render(main); } catch (e) { toast(e.message, 6000); }
}
