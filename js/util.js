// Small helpers shared by every part of the app.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const deep = (o) => JSON.parse(JSON.stringify(o));
export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

export function fmtTime(s, frac = false) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), sec = s - m * 60;
  const h = Math.floor(m / 60);
  const ss = frac ? sec.toFixed(1).padStart(4, '0') : String(Math.floor(sec)).padStart(2, '0');
  return h ? `${h}:${String(m % 60).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
export function fmtBytes(n) { if (!n) return '0 B'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < 3) { n /= 1024; i++; } return n.toFixed(i ? 1 : 0) + ' ' + u[i]; }
export function localDate(d = new Date()) { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
export function localDT(d = new Date()) { const p = (n) => String(n).padStart(2, '0'); return `${localDate(d)}T${p(d.getHours())}:${p(d.getMinutes())}`; }
export function parseLocalDT(s) { if (!s) return null; const [d, t = '00:00'] = s.split('T'); const [y, m, dd] = d.split('-').map(Number); const [hh, mm] = t.split(':').map(Number); return new Date(y, m - 1, dd, hh, mm); }
export const words = (t) => (String(t || '').trim().match(/\S+/g) || []).length;

// In a Claude artifact frame, files are offered through its downloads capability;
// everywhere else (your own web address, installed app) a normal download is used.
export async function download(blob, name) {
  if (window.claude?.use) {
    try {
      const d = await window.claude.use('downloads');
      if (d) { const ok = /\.(gif|png|jpe?g|webp|mp4|webm|txt|json|md|csv|zip|mp3|m4a)$/i.test(name); await d.save({ filename: ok ? name : name + '.txt', data: blob }); return; }
    } catch (e) { if (e?.code === 'declined') return; toast('Saving is not available in this view: ' + (e?.message || e?.code || '')); return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Copy was blocked here. Select the text and copy it.'); } }

let toastT;
export function toast(msg, ms = 2600) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}

// Modal dialog built into the page (alert/confirm are blocked in some frames).
export function modal({ title = '', body = '', actions = [{ label: 'Close', value: null }], wide = false, onOpen } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><div class="modal-body"></div><div class="modal-actions"></div></div>`;
    const b = $('.modal-body', wrap);
    if (typeof body === 'string') b.innerHTML = body; else b.appendChild(body);
    const acts = $('.modal-actions', wrap);
    const close = (v) => { wrap.remove(); resolve(v); };
    actions.forEach((a) => {
      const btn = document.createElement('button');
      btn.textContent = a.label; if (a.primary) btn.className = 'pri'; if (a.danger) btn.className = 'danger';
      btn.onclick = () => close(typeof a.value === 'function' ? a.value(wrap) : a.value);
      acts.appendChild(btn);
    });
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(null); });
    document.body.appendChild(wrap);
    onOpen?.(wrap, close);
    ($('input,textarea,select', b) || $('button', acts))?.focus();
  });
}
export const confirmBox = (title, body, yes = 'Confirm', danger = false) =>
  modal({ title, body: `<p>${body}</p>`, actions: [{ label: 'Cancel', value: false }, { label: yes, value: true, primary: !danger, danger }] });
export async function promptBox(title, label, value = '', multiline = false) {
  return modal({
    title,
    body: `<label class="fld">${esc(label)}${multiline ? `<textarea id="pb" rows="6">${esc(value)}</textarea>` : `<input id="pb" value="${esc(value)}">`}</label>`,
    actions: [{ label: 'Cancel', value: null }, { label: 'OK', primary: true, value: (w) => $('#pb', w).value }],
  });
}

export function pickFile(accept = '*/*', multiple = false) {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res(multiple ? [...i.files] : i.files[0] || null);
    i.click();
  });
}
export function hexToRgb(h) { h = (h || '#000').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
export function rgba(h, a) { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`; }

// Two-speaker scripts: a line that starts with "A:" or "B:" names its speaker. Captions and word counts use the words only.
export const SPEAKER = /^\s*([AB])\s*:\s*/i;
// What the voice says and the captions show: no A:/B: labels and no [check] notes.
export const spokenText = (t) => String(t || '').split('\n').map((l) => l.replace(SPEAKER, '')).join(' ').replace(/\[check\]/gi, '').replace(/\s+([.,!?;:])/g, '$1').replace(/\s+/g, ' ').trim();

// This device's HH:MM for an hour in New York today.
export function nyHour(h, zone = 'America/New_York') { try { for (let k = 0; k < 24; k++) { const d = new Date(); d.setHours(k, 0, 0, 0); if (+d.toLocaleString('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }) === h) return d.toTimeString().slice(0, 5); } } catch { /* no time zone data */ } return ''; }
