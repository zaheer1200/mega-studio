// Idea bank: every idea with its keyword, angle, pillar and format, per channel.
import { $, esc, uid, toast, modal } from '../util.js';
import { S, save, remove, byId, newVideo } from '../store.js';
import { aiReady, ideasFor } from '../ai.js';
import { go } from '../app.js';

let filter = '';
export async function render(main) {
  const list = S.ideas.filter((i) => !filter || i.channelId === filter).sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.created - a.created);
  main.innerHTML = `<div class="view-head"><div><h1>Ideas</h1><p class="dim">${S.ideas.length} ideas. Aim for 30 or more per channel, grouped into 3 to 5 pillars.</p></div><span class="sp"></span>
    <select id="f" style="width:auto"><option value="">All channels</option>${S.channels.map((c) => `<option value="${c.id}" ${c.id === filter ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <button class="pri" id="add">Add idea</button>${aiReady() ? '<button id="ai">Suggest 15 with my AI key</button>' : ''}<button id="bulk">Paste many</button></div>
  ${list.length ? `<div class="scroll"><table><thead><tr><th>Idea</th><th>Keyword</th><th>Angle</th><th>Pillar</th><th>Format</th><th>Priority</th><th></th></tr></thead><tbody>${list.map((i) => `<tr><td>${esc(i.idea)}${i.used ? ' <span class="pill">used</span>' : ''}<div class="dim" style="font-size:12px">${esc(byId('channels', i.channelId)?.name || '')} · ${esc(i.source || '')}</div></td><td>${esc(i.keyword)}</td><td>${esc(i.angle)}</td><td>${esc(i.pillar || '')}</td><td>${esc(i.format || 'short')}</td><td><select data-pr="${i.id}" style="width:70px">${[0, 1, 2, 3].map((n) => `<option ${n === (i.priority || 0) ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
    <td class="row" style="flex-wrap:nowrap"><button class="sm pri" data-make="${i.id}">Make video</button><button class="sm" data-edit="${i.id}">Edit</button><button class="sm ghost" data-del="${i.id}">×</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No ideas yet. Find them in Research, or add your own.</div>'}`;
  $('#f').onchange = (e) => { filter = e.target.value; render(main); };
  $('#add').onclick = () => edit({ id: uid('i_'), channelId: filter || S.channels[0]?.id, idea: '', keyword: '', angle: '', format: 'short', source: 'Mine', created: Date.now() }, main);
  $('#bulk').onclick = async () => { const t = await modal({ title: 'Paste ideas, one per line', body: '<p class="dim">Optional: idea | keyword | angle | short or long</p><textarea id="b" rows="10"></textarea>', actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: (w) => $('#b', w).value }] }); if (!t) return; for (const line of t.split('\n').filter((l) => l.trim())) { const [idea, keyword = '', angle = '', format = 'short'] = line.split('|').map((x) => x.trim()); await save('ideas', { id: uid('i_'), channelId: filter || S.channels[0]?.id, idea, keyword, angle, format: /long/i.test(format) ? 'long' : 'short', source: 'Pasted', created: Date.now() }); } render(main); };
  $('#ai') && ($('#ai').onclick = async () => { const ch = byId('channels', filter) || S.channels[0]; try { toast('Thinking…'); const r = await ideasFor(ch); for (const i of r) await save('ideas', { id: uid('i_'), channelId: ch.id, idea: i.idea, keyword: i.keyword, angle: i.angle, format: i.format === 'long' ? 'long' : 'short', source: 'AI suggestion', created: Date.now() }); render(main); } catch (e) { toast(e.message, 6000); } });
  main.onchange = async (e) => { const id = e.target.dataset.pr; if (id) { const i = byId('ideas', id); i.priority = +e.target.value; await save('ideas', i); } };
  main.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.del) { await remove('ideas', d.del); render(main); }
    if (d.edit) edit(byId('ideas', d.edit), main);
    if (d.make) { const i = byId('ideas', d.make); const v = newVideo({ channelId: i.channelId, title: i.idea, keyword: i.keyword, angle: i.angle, format: i.format || 'short', stage: 'script' }); await save('videos', v); i.used = v.id; await save('ideas', i); go('writer', v.id); }
  };
}
async function edit(i, main) {
  const r = await modal({ title: 'Idea', body: `<label class="fld">Idea<input id="a" value="${esc(i.idea)}"></label><label class="fld">Keyword<input id="b" value="${esc(i.keyword)}"></label><label class="fld">Angle<input id="c" value="${esc(i.angle)}"></label><label class="fld">Pillar (series)<input id="p" value="${esc(i.pillar || '')}"></label>
    <div class="g2"><label class="fld">Channel<select id="ch">${S.channels.map((c) => `<option value="${c.id}" ${c.id === i.channelId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><label class="fld">Format<select id="f"><option value="short">Short</option><option value="long" ${i.format === 'long' ? 'selected' : ''}>Long</option></select></label></div>`,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => w }] });
  if (!r) return; Object.assign(i, { idea: $('#a', r).value, keyword: $('#b', r).value, angle: $('#c', r).value, pillar: $('#p', r).value, channelId: $('#ch', r).value, format: $('#f', r).value }); await save('ideas', i); render(main);
}
