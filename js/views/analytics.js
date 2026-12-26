// Analytics: per channel, last 28 days from the YouTube Analytics API (your own sign-in),
// top videos, progress to the payout bar, earnings math, and the 3 actions for the next video.
import { $, esc, toast, localDate } from '../util.js';
import { S, save, byId } from '../store.js';
import { signIn, tokenFor, analytics, myChannel, videoTitles } from '../youtube.js';
import { YPP, earnings, viewsForHours } from '../knowledge.js';

let chId = '';
export async function render(main) {
  chId ||= S.channels[0]?.id; const ch = byId('channels', chId);
  main.innerHTML = `<div class="view-head"><div><h1>Analytics</h1><p class="dim">Check each video at 48 hours, 7 days and 28 days. Under 3% click-through (in YouTube Studio) means packaging; a drop in the first 30 seconds means the hook.</p></div><span class="sp"></span>
    <select id="ch" style="width:auto">${S.channels.map((c) => `<option value="${c.id}" ${c.id === chId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="pri" id="pull">Pull from YouTube</button></div>
    <div id="data">${ch?.lastReport ? report(ch.lastReport) : '<div class="empty">Press "Pull from YouTube" and sign in to the Google account of this channel.</div>'}</div>
    <h2>Earnings math</h2><div class="card"><div class="g3"><label class="fld">Long-form views a month<input id="ev" type="number" value="100000"></label><label class="fld">RPM low ($)<input id="el" type="number" step="0.1" value="2.5"></label><label class="fld">RPM high ($)<input id="eh" type="number" step="0.1" value="5.5"></label></div><p id="eo" style="font-size:18px"></p>
    <div class="g3"><label class="fld">Watch hours needed<input id="hh" type="number" value="${new Date() >= new Date(YPP.after.from) ? 8000 : 4000}"></label><label class="fld">Average minutes watched per view<input id="am" type="number" step="0.5" value="7"></label></div><p id="ho" style="font-size:18px"></p>
    <p class="dim" style="font-size:13px">RPM ranges for map history from the December 2026 niche report (CookStudio measured middle half, Returbe estimate). Ad money starts only after YouTube Partner Program approval. ${esc(YPP.before.note)} until 31 Jan 2027; ${esc(YPP.after.note)} from 1 Feb 2027.</p></div>
    <h2>Lessons for the next video</h2><div class="card"><textarea id="lessons" rows="5" placeholder="One packaging action, one script action, one topic action">${esc(ch?.lessons || '')}</textarea></div>`;
  $('#ch').onchange = (e) => { chId = e.target.value; render(main); };
  const calc = () => { const r = earnings({ views: +$('#ev').value, rpmLow: +$('#el').value, rpmHigh: +$('#eh').value }); $('#eo').textContent = `About $${r.low.toFixed(0)} to $${r.high.toFixed(0)} a month (middle $${r.mid.toFixed(0)}).`; $('#ho').textContent = `${viewsForHours(+$('#hh').value, +$('#am').value).toLocaleString()} views reach ${(+$('#hh').value).toLocaleString()} watch hours at ${$('#am').value} minutes a view. Sleep-length editions (about 30 minutes a view) need ${viewsForHours(+$('#hh').value, 30).toLocaleString()}.`; };
  main.oninput = (e) => { if (e.target.id !== 'lessons') calc(); }; calc();
  $('#lessons').onchange = async (e) => { ch.lessons = e.target.value; await save('channels', ch); };
  $('#pull').onclick = async () => {
    try {
      const tok = tokenFor(ch.id) || await signIn(ch.id);
      const end = localDate(); const start = localDate(new Date(Date.now() - 28 * 864e5)); const yStart = localDate(new Date(Date.now() - 365 * 864e5));
      const [days, top, year, me] = await Promise.all([
        analytics(tok, { start, end }),
        analytics(tok, { start, end, dims: 'video', metrics: 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained', sort: '-views', max: 15 }),
        analytics(tok, { start: yStart, end, dims: '', metrics: 'estimatedMinutesWatched,views' }),
        myChannel(tok),
      ]);
      const titles = await videoTitles(tok, top.map((t) => t.video));
      ch.stats = { ...(ch.stats || {}), subs: +me?.statistics?.subscriberCount || ch.stats?.subs || 0, hours: Math.round((year[0]?.estimatedMinutesWatched || 0) / 60), updated: new Date().toISOString() };
      ch.lastReport = { at: Date.now(), days, top: top.map((t) => ({ ...t, title: titles[t.video]?.snippet?.title || t.video })), subs: ch.stats.subs, hours: ch.stats.hours };
      await save('channels', ch); $('#data').innerHTML = report(ch.lastReport);
    } catch (e) { toast(e.message, 7000); }
  };
}
function report(r) {
  const sum = (k) => r.days.reduce((s, d) => s + (+d[k] || 0), 0);
  const max = Math.max(1, ...r.days.map((d) => d.views));
  return `<p class="dim">Pulled ${new Date(r.at).toLocaleString()}</p>
  <div class="g3"><div class="card"><div class="dim">Views, 28 days</div><div class="big">${sum('views').toLocaleString()}</div></div><div class="card"><div class="dim">Watch hours, 28 days</div><div class="big">${Math.round(sum('estimatedMinutesWatched') / 60).toLocaleString()}</div></div><div class="card"><div class="dim">Subscribers gained</div><div class="big">${sum('subscribersGained').toLocaleString()}</div></div>
  <div class="card"><div class="dim">Subscribers now</div><div class="big">${(r.subs || 0).toLocaleString()}</div></div><div class="card"><div class="dim">Watch hours, 12 months</div><div class="big">${(r.hours || 0).toLocaleString()}</div></div></div>
  <h3>Views per day</h3><div class="card" style="display:flex;align-items:flex-end;gap:2px;height:140px">${r.days.map((d) => `<i title="${esc(d.day)}: ${d.views}" style="flex:1;background:var(--acc);height:${Math.max(2, d.views / max * 100)}%;border-radius:2px 2px 0 0"></i>`).join('')}</div>
  <h3>Top videos</h3><div class="scroll"><table><thead><tr><th>Video</th><th>Views</th><th>Avg view</th><th>Avg %</th><th>Subs</th></tr></thead><tbody>${r.top.map((t) => `<tr><td><a href="https://youtu.be/${esc(t.video)}" target="_blank" rel="noopener">${esc(t.title)}</a></td><td>${(+t.views).toLocaleString()}</td><td>${Math.floor(t.averageViewDuration / 60)}:${String(Math.round(t.averageViewDuration % 60)).padStart(2, '0')}</td><td>${(+t.averageViewPercentage).toFixed(0)}%</td><td>${t.subscribersGained}</td></tr>`).join('')}</tbody></table></div>`;
}
