// Idea bank: every idea with its keyword, angle, pillar and format, per channel.
import { $, esc, uid, toast, modal } from '../util.js';
import { S, save, remove, byId, newVideo } from '../store.js';
import { aiReady, ideasFor } from '../ai.js';
import { go } from '../app.js';

let filter = '';
export async function render(main) {
  const list = S.ideas.filter((i) => !filter || i.channelId === filter).sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.created - a.created);
  const groups = new Map(); for (const i of list) { const k = i.pillar || 'No pillar yet'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  const brand = byId('channels', filter);
  main.innerHTML = `<div class="view-head"><div><h1>Ideas</h1><p class="dim">${list.length} ideas${brand ? ' for ' + esc(brand.name) : ''}, best first. Press Make a video to start one in the Writer.</p></div><span class="sp"></span>
    <select id="f" style="width:auto"><option value="">All brands</option>${S.channels.map((c) => `<option value="${c.id}" ${c.id === filter ? 'selected' : ''}>${esc(c.name)} (${S.ideas.filter((x) => x.channelId === c.id).length})</option>`).join('')}</select>
    <button class="pri" id="add">Add idea</button><details class="menu"><summary class="btn">More</summary><div class="menu-pop">${aiReady() ? '<button id="ai">Suggest 15 with AI</button>' : ''}<button id="bulk">Paste many</button><button id="pack">Add starter ideas${brand ? ' for ' + esc(brand.name) : ''}</button><a class="btn" href="#trends">Find trending topics</a></div></details></div>
  ${list.length ? [...groups].map(([pillar, items]) => `<h3 class="pillar-h">${esc(pillar)} <span class="dim small">${items.length}</span></h3><div class="list">${items.map((i) => `<div class="icard ${i.used ? 'used' : ''}">
      <div class="sp"><div class="ititle">${esc(i.idea)}</div>
        <div class="dim small">${[filter ? '' : esc(byId('channels', i.channelId)?.name || ''), i.keyword ? 'Keyword: ' + esc(i.keyword) : '', esc(i.angle || '')].filter(Boolean).join(' · ')}</div>
        <div class="row" style="gap:6px;margin-top:6px"><span class="chip">${i.format === 'long' ? 'Long video' : 'Short'}</span>${i.used ? '<span class="chip ok">Made</span>' : ''}<label class="prio" title="Priority">Priority <select data-pr="${i.id}">${[0, 1, 2, 3, 4, 5].map((n) => `<option ${n === (i.priority || 0) ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div></div>
      <div class="ibtns"><button class="sm pri" data-make="${i.id}">${i.used ? 'Open video' : 'Make a video'}</button><button class="sm" data-edit="${i.id}">Edit</button><button class="sm ghost" data-del="${i.id}" aria-label="Delete idea">Delete</button></div></div>`).join('')}</div>`).join('')
    : '<div class="empty">No ideas yet. Press More, then Add starter ideas, or open Trends to find what is taking off.</div>'}`;
  $('#pack').onclick = async () => { const { fillIdeaPacks } = await import('../store.js'); const before = S.ideas.length; for (const c of brand ? [brand] : S.channels) await fillIdeaPacks(c); toast(`${S.ideas.length - before} ideas added`); render(main); };
  $('#f').onchange = (e) => { filter = e.target.value; render(main); };
  $('#add').onclick = () => edit({ id: uid('i_'), channelId: filter || S.channels[0]?.id, idea: '', keyword: '', angle: '', format: 'short', source: 'Mine', created: Date.now() }, main);
  $('#bulk').onclick = async () => { const t = await modal({ title: 'Paste ideas, one per line', body: '<p class="dim">Optional: idea | keyword | angle | short or long</p><textarea id="b" rows="10"></textarea>', actions: [{ label: 'Cancel', value: null }, { label: 'Add', primary: true, value: (w) => $('#b', w).value }] }); if (!t) return; for (const line of t.split('\n').filter((l) => l.trim())) { const [idea, keyword = '', angle = '', format = 'short'] = line.split('|').map((x) => x.trim()); await save('ideas', { id: uid('i_'), channelId: filter || S.channels[0]?.id, idea, keyword, angle, format: /long/i.test(format) ? 'long' : 'short', source: 'Pasted', created: Date.now() }); } render(main); };
  $('#ai') && ($('#ai').onclick = async () => { const ch = byId('channels', filter) || S.channels[0]; try { toast('Thinking…'); const r = await ideasFor(ch); for (const i of r) await save('ideas', { id: uid('i_'), channelId: ch.id, idea: i.idea, keyword: i.keyword, angle: i.angle, format: i.format === 'long' ? 'long' : 'short', source: 'AI suggestion', created: Date.now() }); render(main); } catch (e) { toast(e.message, 6000); } });
  main.onchange = async (e) => { const id = e.target.dataset.pr; if (id) { const i = byId('ideas', id); i.priority = +e.target.value; await save('ideas', i); } };
  main.onclick = async (e) => {
    const d = e.target.dataset;
    if (d.del) { const { confirmBox } = await import('../util.js'); if (await confirmBox('Delete this idea?')) { await remove('ideas', d.del); render(main); } }
    if (d.edit) edit(byId('ideas', d.edit), main);
    if (d.make) { const i = byId('ideas', d.make); if (i.used && byId('videos', i.used)) return go('writer', i.used); const v = newVideo({ channelId: i.channelId, title: i.idea, keyword: i.keyword, angle: i.angle, format: i.format || 'short', stage: 'script' }); await save('videos', v); i.used = v.id; await save('ideas', i); go('writer', v.id); }
  };
}
async function edit(i, main) {
  const r = await modal({ title: 'Idea', body: `<label class="fld">Idea<input id="a" value="${esc(i.idea)}"></label><label class="fld">Keyword<input id="b" value="${esc(i.keyword)}"></label><label class="fld">Angle<input id="c" value="${esc(i.angle)}"></label><label class="fld">Pillar (series)<input id="p" value="${esc(i.pillar || '')}"></label>
    <div class="g2"><label class="fld">Channel<select id="ch">${S.channels.map((c) => `<option value="${c.id}" ${c.id === i.channelId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label><label class="fld">Format<select id="f"><option value="short">Short</option><option value="long" ${i.format === 'long' ? 'selected' : ''}>Long</option></select></label></div>`,
    actions: [{ label: 'Cancel', value: null }, { label: 'Save', primary: true, value: (w) => w }] });
  if (!r) return; Object.assign(i, { idea: $('#a', r).value, keyword: $('#b', r).value, angle: $('#c', r).value, pillar: $('#p', r).value, channelId: $('#ch', r).value, format: $('#f', r).value }); await save('ideas', i); render(main);
}
