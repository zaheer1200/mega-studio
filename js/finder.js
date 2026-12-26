// Find anything: screens, videos, ideas and brands in one search box (Ctrl+K or / on a computer, Search on a phone).
import { S } from './store.js';
import { esc } from './util.js';

export function openFinder(routes, go) {
  if (document.querySelector('.finder-wrap')) return;
  const w = document.createElement('div'); w.className = 'finder-wrap';
  w.innerHTML = `<div class="finder" role="dialog" aria-label="Find anything"><input id="fq" placeholder="Find a screen, video, idea or brand" autocomplete="off" aria-label="Search"><div class="fres" id="fres"></div><div class="dim small fhint">Enter opens · Esc closes</div></div>`;
  document.body.appendChild(w);
  const q = w.querySelector('#fq'), res = w.querySelector('#fres'); let items = [], sel = 0;
  const close = () => w.remove();
  const all = () => [
    ...routes.map(([r, l]) => ({ kind: 'Screen', label: l, go: () => go(r) })),
    { kind: 'Do', label: 'New video', go: () => go('writer', 'new') },
    { kind: 'Do', label: 'Add an idea', go: () => go('ideas') },
    { kind: 'Do', label: 'Plan the week', sub: 'fill free posting times with your best ideas', go: () => go('queue', 'plan') },
    { kind: 'Do', label: 'Make written videos', sub: 'voices, video and file for every finished script', go: () => go('queue', 'up') },
    { kind: 'Do', label: 'Answer comments', sub: 'Analytics, Comments', go: () => go('analytics') },
    { kind: 'Do', label: 'Free up space', sub: 'Queue, Upload log', go: () => go('queue', 'log') },
    { kind: 'Do', label: 'Turn on sync', sub: 'phone and computer', go: () => go('settings') },
    { kind: 'Do', label: 'Connect an AI tool', go: () => go('tools') },
    ...S.videos.map((v) => ({ kind: 'Video', label: v.title || '(untitled video)', sub: S.channels.find((c) => c.id === v.channelId)?.name, extra: v.keyword || '', go: () => go('writer', v.id) })),
    ...S.ideas.map((i) => ({ kind: 'Idea', label: i.idea, sub: S.channels.find((c) => c.id === i.channelId)?.name, extra: `${i.keyword || ''} ${i.pillar || ''}`, go: () => go('ideas') })),
    ...S.channels.map((c) => ({ kind: 'Brand', label: c.name, sub: c.niche, go: () => go('channels') })),
  ];
  const score = (it, words) => { const t = (it.label + ' ' + (it.sub || '') + ' ' + (it.extra || '')).toLowerCase(); let s = 0; for (const w of words) { const i = t.indexOf(w); if (i < 0) return -1; s += i === 0 ? 3 : 1; } return s + (it.kind === 'Screen' ? 2 : it.kind === 'Do' ? 1.5 : 0); };
  const draw = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    items = words.length ? all().map((it) => [score(it, words), it]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, it]) => it) : all().filter((it) => it.kind === 'Screen' || it.kind === 'Do').slice(0, 14);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    res.innerHTML = items.length ? items.map((it, i) => `<button class="fitem ${i === sel ? 'on' : ''}" data-i="${i}"><span class="chip">${it.kind}</span><span class="sp">${esc(it.label)}${it.sub ? `<span class="dim small"> · ${esc(it.sub)}</span>` : ''}</span></button>`).join('') : '<p class="dim" style="padding:10px">Nothing found.</p>';
  };
  const pick = (i) => { const it = items[i]; if (!it) return; close(); it.go(); };
  q.oninput = () => { sel = 0; draw(); };
  q.onkeydown = (e) => { if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') pick(sel); else if (e.key === 'Escape') close(); };
  res.onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); };
  w.onclick = (e) => { if (e.target === w) close(); };
  draw(); q.focus();
}
