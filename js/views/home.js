// Home: today for every channel, what to do next, progress to the payout bar.
import { $, esc, localDate, parseLocalDT } from '../util.js';
import { S, channelOf, STAGE_LABEL } from '../store.js';
import { YPP, TIPS } from '../knowledge.js';
import { slotsOn } from './queue.js';
import { go } from '../app.js';
import { dueNow, PLATFORMS } from '../platforms.js';

export async function render(main) {
  const today = localDate(); const now = new Date();
  const afterFeb = now >= new Date(YPP.after.from); const bar = afterFeb ? YPP.after : YPP.before;
  const allTips = Object.entries(TIPS).flatMap(([k, a]) => a.map((t) => [k, t]));
  const tip = allTips[Math.floor(now.getTime() / 864e5) % allTips.length];
  const next = S.videos.filter((v) => !['published', 'scheduled'].includes(v.stage)).sort((a, b) => (a.publishAt || '9').localeCompare(b.publishAt || '9')).slice(0, 6);
  const step = (v) => ({ idea: 'Write the script', script: 'Make the voices', voice: 'Build the video', edit: 'Export the video', thumbnail: 'Make the thumbnail', ready: 'Upload' }[v.stage]);
  main.innerHTML = `
  <div class="view-head"><div><h1>Today</h1><p class="dim">${now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })} · ${S.channels.length} channels</p></div><span class="sp"></span><button class="pri" data-go="queue">Open the queue</button><button data-go="research">Find ideas</button></div>
  <div class="grid">${S.channels.map((ch) => {
    const slots = [...slotsOn(ch, now, 'long').map((s) => [s, 'long']), ...slotsOn(ch, now, 'short').map((s) => [s, 'short'])].sort((a, b) => a[0] - b[0]);
    const vids = S.videos.filter((v) => v.channelId === ch.id && (v.publishAt || '').startsWith(today));
    const done = vids.filter((v) => ['scheduled', 'published'].includes(v.stage)).length;
    const goal = (+ch.dailyLong || 0) + (+ch.dailyShort || 0);
    const st = ch.stats || {}; const hrsP = Math.min(100, (st.hours || 0) / bar.hours * 100), subP = Math.min(100, (st.subs || 0) / bar.subs * 100), shP = Math.min(100, (st.shortsViews || 0) / bar.shorts * 100);
    return `<div class="card" style="border-top:3px solid ${esc(ch.color)}"><div class="row"><h3 style="margin:0">${esc(ch.name)}</h3><span class="sp"></span><span class="pill">${done}/${goal} today</span></div>
      <p class="dim" style="font-size:13px">${esc(ch.niche)}</p>
      ${slots.map(([s, f]) => { const v = vids.find((x) => parseLocalDT(x.publishAt).getTime() === s.getTime()); return `<div class="row" style="font-size:13px;border-bottom:1px solid var(--line);padding:4px 0"><b style="width:46px">${s.toTimeString().slice(0, 5)}</b><span>${f}</span><span class="sp"></span>${v ? `<a href="#writer-${v.id}">${esc(v.title || '(untitled)')}</a> <span class="pill">${STAGE_LABEL[v.stage]}</span>` : '<span class="dim">empty</span>'}</div>`; }).join('') || '<p class="dim">No posting slots set.</p>'}
      <h3>Payout bar (${afterFeb ? 'from 1 Feb 2027' : 'until 31 Jan 2027'})</h3>
      <div style="font-size:12px" class="dim">Subscribers ${(st.subs || 0).toLocaleString()} / ${bar.subs.toLocaleString()}</div><div class="bar"><i style="width:${subP}%"></i></div>
      <div style="font-size:12px;margin-top:4px" class="dim">Watch hours ${(st.hours || 0).toLocaleString()} / ${bar.hours.toLocaleString()}</div><div class="bar"><i style="width:${hrsP}%;background:var(--acc2)"></i></div>
      <div style="font-size:12px;margin-top:4px" class="dim">or Shorts views ${(st.shortsViews || 0).toLocaleString()} / ${(bar.shorts / 1e6)}M</div><div class="bar"><i style="width:${shP}%;background:var(--blue)"></i></div>
    </div>`;
  }).join('')}</div>
  ${(() => { const due = dueNow(90); return due.length ? `<div class="card" style="border-color:var(--acc);margin-top:14px"><h3 style="margin-top:0">${due.length} post${due.length > 1 ? 's are' : ' is'} due on other accounts</h3>${due.map(({ v, p, acc }) => `<div class="row" style="font-size:14px;padding:3px 0"><span class="dot" style="background:${(PLATFORMS[acc?.platform] || PLATFORMS.other).color}"></span><b>${esc(p.at.slice(11))}</b> ${esc(acc?.name || '')}: ${esc(v.title)}</div>`).join('')}<button class="pri sm" data-go="queue" style="margin-top:6px">Open the posts</button></div>` : ''; })()}
  <h2>Next steps</h2>
  ${next.length ? `<table><tbody>${next.map((v) => `<tr style="cursor:pointer" data-v="${v.id}"><td><b>${esc(step(v) || '')}</b></td><td>${esc(v.title || '(untitled)')}</td><td class="dim">${esc(channelOf(v)?.name || '')}</td><td>${v.publishAt ? parseLocalDT(v.publishAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nothing in progress. Press Autopilot in the Queue, or start from an idea.</div>'}
  <div class="card" style="margin-top:16px"><span class="pill">${esc(tip[0])}</span><p style="font-size:17px;margin-top:8px">${esc(tip[1])}</p></div>`;
  main.onclick = (e) => { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); const v = e.target.closest('[data-v]'); if (v) go(v.dataset.v ? 'writer' : 'home', v.dataset.v); };
}
