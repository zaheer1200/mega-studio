// Add-ons: send app events to your own automations (Zapier, Make, n8n, Pipedream, IFTTT and the like).
// Each hook is an https address you paste; the app sends a small JSON note when the event happens.
// No keys, tokens or video files are ever sent, only titles, times, captions and status.
import { S, saveSettings } from './store.js';

export const EVENTS = [
  ['video.exported', 'A video finished exporting'],
  ['post.approved', 'A post was approved'],
  ['post.posted', 'A post went live'],
  ['post.shared', 'A post was shared to an app'],
  ['idea.saved', 'An idea was saved'],
];
export const hooks = () => (S.settings.hooks ||= []);
export async function addHook(url, events, name = '') {
  const u = new URL(url); if (u.protocol !== 'https:') throw new Error('Use an https address.');
  hooks().push({ id: 'h_' + Date.now().toString(36), name: name || u.hostname, url: u.href, events, on: true });
  await saveSettings();
}
export async function removeHook(id) { S.settings.hooks = hooks().filter((h) => h.id !== id); await saveSettings(); }
const brandName = (id) => S.channels.find((c) => c.id === id)?.name || '';
export function videoInfo(v) { return v && { id: v.id, title: v.title, brand: brandName(v.channelId), format: v.format, stage: v.stage }; }
export function postInfo(p, acc) { return p && { at: p.at, status: p.status, caption: (p.caption || '').slice(0, 2200), account: acc?.name, platform: acc?.platform }; }
export async function emit(event, data = {}) {
  const list = hooks().filter((h) => h.on && h.url && h.events.includes(event)); if (!list.length) return;
  const body = JSON.stringify({ app: 'Mega Studio', event, at: new Date().toISOString(), ...data });
  await Promise.allSettled(list.map((h) => fetch(h.url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body, referrerPolicy: 'no-referrer' })));
}
