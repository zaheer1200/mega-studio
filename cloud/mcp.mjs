// Mega Studio for Claude: a small MCP server (Model Context Protocol, Streamable HTTP, answers in plain JSON).
// Add its address in Claude (Settings > Connectors > Add custom connector) and Claude can read your plan and
// add ideas or draft videos to it. Claude can't approve, upload or post anything: there is no tool for that.
// What Claude adds lands in an inbox the app picks up on its next sync, as ideas and drafts for you to check.
import * as G from './google.mjs';

const VERSION = '1.0.0';
const brandOf = (rec, name) => { const n = String(name || '').trim().toLowerCase(); return (rec.channels || []).find((b) => b.name.toLowerCase() === n) || (rec.channels || []).find((b) => b.name.toLowerCase().includes(n)); };
const when = (v) => v.publishAt ? String(v.publishAt) : '';
const vidLine = (v, rec) => ({ title: v.title || '(untitled)', brand: (rec.channels || []).find((b) => b.id === v.channelId)?.name || '', format: v.format, stage: v.stage, publish_at: when(v), youtube: v.ytId ? 'https://youtu.be/' + v.ytId : '', in_cloud: !!v.cloud?.fileId && !v.ytId });

const TOOLS = [
  { name: 'plan_overview', description: 'Brands, how many videos are at each stage, what is planned for the next 14 days, unused ideas per brand, and when the cloud runner last ran.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true, title: 'Plan overview' } },
  { name: 'list_videos', description: 'Videos in Mega Studio, newest first. Optional brand name and stage (idea, script, voice, edit, thumbnail, ready, scheduled, published).', inputSchema: { type: 'object', properties: { brand: { type: 'string' }, stage: { type: 'string' }, limit: { type: 'number' } } }, annotations: { readOnlyHint: true, title: 'List videos' } },
  { name: 'get_video', description: 'One video by its exact title: scenes (voiceover and on-screen words), description, tags and schedule.', inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] }, annotations: { readOnlyHint: true, title: 'Get a video' } },
  { name: 'list_ideas', description: 'Ideas in the idea bank, highest priority first. Optional brand name; unused_only skips ideas already made into videos.', inputSchema: { type: 'object', properties: { brand: { type: 'string' }, unused_only: { type: 'boolean' }, limit: { type: 'number' } } }, annotations: { readOnlyHint: true, title: 'List ideas' } },
  { name: 'add_ideas', description: 'Add ideas to a brand\'s idea bank. They arrive in the app on its next sync. Up to 30 at a time.', inputSchema: { type: 'object', properties: { brand: { type: 'string' }, ideas: { type: 'array', maxItems: 30, items: { type: 'object', properties: { idea: { type: 'string' }, format: { type: 'string', enum: ['short', 'long'] }, note: { type: 'string' } }, required: ['idea'] } } }, required: ['brand', 'ideas'] }, annotations: { title: 'Add ideas', destructiveHint: false } },
  { name: 'add_video_draft', description: 'Add a draft video with a title and scenes. For two-friends brands, start voiceover lines with "A:" or "B:". It arrives in the app\'s Writer as a script for you to check, voice and build. Mark unsure facts with [check].', inputSchema: { type: 'object', properties: { brand: { type: 'string' }, title: { type: 'string' }, format: { type: 'string', enum: ['short', 'long'] }, description: { type: 'string' }, scenes: { type: 'array', maxItems: 80, items: { type: 'object', properties: { vo: { type: 'string' }, screen: { type: 'string' }, visual: { type: 'string', enum: ['text', 'map', 'chapter', 'counter', 'image'] }, country: { type: 'string' } }, required: ['vo'] } } }, required: ['brand', 'title', 'scenes'] }, annotations: { title: 'Add a draft video', destructiveHint: false } },
  { name: 'edit_draft', description: 'Change a video that is still an idea or a script (not yet voiced): its title, description, tags, or all of its scenes. Find it by its exact current title. The change arrives in the app on its next sync; if you have edited that video in the app since, the app keeps your version and skips this change.', inputSchema: { type: 'object', properties: { title: { type: 'string', description: 'The video\'s current title' }, new_title: { type: 'string' }, description: { type: 'string' }, tags: { type: 'string', description: 'Comma-separated' }, scenes: { type: 'array', maxItems: 80, items: { type: 'object', properties: { vo: { type: 'string' }, screen: { type: 'string' }, visual: { type: 'string', enum: ['text', 'map', 'chapter', 'counter', 'image'] }, country: { type: 'string' } }, required: ['vo'] } } }, required: ['title'] }, annotations: { title: 'Edit a draft video', destructiveHint: false } },
  { name: 'cloud_status', description: 'What the cloud runner did recently, and which videos are waiting in the cloud to upload.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true, title: 'Cloud status' } },
];

async function plan() { const s = await G.readJson(G.SYNC_FILE); if (!s?.records) throw new Error('No synced plan yet. Turn on Sync in the app (Settings) with the same Google account as this connector.'); return s.records; }
async function addToInbox(items) {
  const inbox = await G.readJson(G.INBOX_FILE, null) || { v: 1, items: [] };
  inbox.items = [...(inbox.items || []), ...items].slice(-500); await G.writeJson(G.INBOX_FILE, inbox); return inbox.items.length;
}
const id = () => 'cl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function call(name, a = {}) {
  if (name === 'plan_overview') {
    const rec = await plan(); const cloud = await G.readJson(G.CLOUD_FILE, null); const soon = Date.now() + 14 * 864e5;
    return {
      brands: (rec.channels || []).map((b) => ({ name: b.name, niche: b.niche || '', youtube: b.ytTitle || '', videos_by_stage: (rec.videos || []).filter((v) => v.channelId === b.id).reduce((o, v) => (o[v.stage] = (o[v.stage] || 0) + 1, o), {}), unused_ideas: (rec.ideas || []).filter((i) => i.channelId === b.id && !i.used).length })),
      next_14_days: (rec.videos || []).filter((v) => v.publishAt && Date.parse(v.publishAt) < soon && Date.parse(v.publishAt) > Date.now() - 864e5).sort((x, y) => when(x).localeCompare(when(y))).map((v) => vidLine(v, rec)),
      cloud_last_run: cloud?.lastRun ? { at: new Date(cloud.lastRun.at).toISOString(), text: cloud.lastRun.text } : 'The cloud runner has not run yet.',
    };
  }
  if (name === 'list_videos') {
    const rec = await plan(); const b = a.brand ? brandOf(rec, a.brand) : null; if (a.brand && !b) return { error: `No brand called "${a.brand}". Brands: ${(rec.channels || []).map((x) => x.name).join(', ')}` };
    return (rec.videos || []).filter((v) => (!b || v.channelId === b.id) && (!a.stage || v.stage === a.stage)).sort((x, y) => (y.updated || 0) - (x.updated || 0)).slice(0, Math.min(100, a.limit || 30)).map((v) => vidLine(v, rec));
  }
  if (name === 'get_video') {
    const rec = await plan(); const t = String(a.title || '').trim().toLowerCase(); const v = (rec.videos || []).find((x) => (x.title || '').toLowerCase() === t) || (rec.videos || []).find((x) => (x.title || '').toLowerCase().includes(t));
    if (!v) return { error: 'No video with that title.' };
    return { ...vidLine(v, rec), description: v.description || '', tags: v.tags || '', scenes: (v.scenes || []).map((s) => ({ vo: s.vo || '', screen: s.screen || '', visual: s.visual || 'text', country: s.country || '' })) };
  }
  if (name === 'list_ideas') {
    const rec = await plan(); const b = a.brand ? brandOf(rec, a.brand) : null; if (a.brand && !b) return { error: `No brand called "${a.brand}".` };
    return (rec.ideas || []).filter((i) => (!b || i.channelId === b.id) && (!a.unused_only || !i.used)).sort((x, y) => (y.priority || 0) - (x.priority || 0)).slice(0, Math.min(200, a.limit || 40)).map((i) => ({ idea: i.idea, brand: (rec.channels || []).find((x) => x.id === i.channelId)?.name || '', format: i.format || '', pillar: i.pillar || '', priority: i.priority || 0, used: !!i.used }));
  }
  if (name === 'add_ideas') {
    const rec = await plan(); const b = brandOf(rec, a.brand); if (!b) return { error: `No brand called "${a.brand}". Brands: ${(rec.channels || []).map((x) => x.name).join(', ')}` };
    const items = (a.ideas || []).slice(0, 30).filter((x) => String(x?.idea || '').trim()).map((x) => ({ id: id(), kind: 'idea', at: Date.now(), brandId: b.id, idea: String(x.idea).slice(0, 300), format: x.format === 'long' ? 'long' : x.format === 'short' ? 'short' : '', note: String(x.note || '').slice(0, 1000) }));
    const n = await addToInbox(items); return { added: items.length, brand: b.name, note: 'They appear in the app\'s Ideas on its next sync (when it is open and Sync is on).', inbox_size: n };
  }
  if (name === 'add_video_draft') {
    const rec = await plan(); const b = brandOf(rec, a.brand); if (!b) return { error: `No brand called "${a.brand}".` };
    const scenes = (a.scenes || []).slice(0, 80).filter((s) => String(s?.vo || '').trim()).map((s) => ({ vo: String(s.vo).slice(0, 2000), screen: String(s.screen || '').slice(0, 120), visual: ['text', 'map', 'chapter', 'counter', 'image'].includes(s.visual) ? s.visual : 'text', country: String(s.country || '').slice(0, 60) }));
    if (!scenes.length) return { error: 'A draft needs at least one scene with voiceover.' };
    await addToInbox([{ id: id(), kind: 'video', at: Date.now(), brandId: b.id, title: String(a.title || '').slice(0, 100), format: a.format === 'long' ? 'long' : 'short', description: String(a.description || '').slice(0, 4900), scenes }]);
    return { added: 1, brand: b.name, note: 'It appears in the app\'s Writer as a draft on its next sync. Nothing is voiced, built or uploaded until you do it there.' };
  }
  if (name === 'edit_draft') {
    const rec = await plan(); const t = String(a.title || '').trim().toLowerCase(); const v = (rec.videos || []).find((x) => (x.title || '').toLowerCase() === t);
    if (!v) return { error: 'No video with exactly that title. Use list_videos to see titles.' };
    if (!['idea', 'script'].includes(v.stage) || v.ytId) return { error: `"${v.title}" is at the ${v.stage} stage. Only ideas and scripts can be changed from Claude; later stages are changed in the app.` };
    const ch = {}; if (a.new_title) ch.title = String(a.new_title).slice(0, 100); if (a.description != null) ch.description = String(a.description).slice(0, 4900); if (a.tags != null) ch.tags = String(a.tags).slice(0, 500);
    if (Array.isArray(a.scenes) && a.scenes.length) ch.scenes = a.scenes.slice(0, 80).filter((x) => String(x?.vo || '').trim()).map((x) => ({ vo: String(x.vo).slice(0, 2000), screen: String(x.screen || '').slice(0, 120), visual: ['text', 'map', 'chapter', 'counter', 'image'].includes(x.visual) ? x.visual : 'text', country: String(x.country || '').slice(0, 60) }));
    if (!Object.keys(ch).length) return { error: 'Nothing to change.' };
    await addToInbox([{ id: id(), kind: 'edit', at: Date.now(), videoId: v.id, base: v.updated || 0, brandId: v.channelId, changes: ch }]);
    return { changed: Object.keys(ch), video: v.title, note: 'It applies in the app on its next sync, unless the video was edited there since.' };
  }
  if (name === 'cloud_status') {
    const [rec, cloud] = await Promise.all([plan(), G.readJson(G.CLOUD_FILE, null)]);
    return { last_run: cloud?.lastRun ? { at: new Date(cloud.lastRun.at).toISOString(), text: cloud.lastRun.text } : 'Not run yet', waiting_in_cloud: (rec.videos || []).filter((v) => v.cloud?.fileId && !v.ytId && cloud?.jobs?.[v.id]?.state !== 'done').map((v) => ({ title: v.title, publish_at: when(v), state: cloud?.jobs?.[v.id]?.state || 'waiting', problem: cloud?.jobs?.[v.id]?.error || '' })), recent: Object.values(cloud?.jobs || {}).filter((j) => j.state === 'done').sort((x, y) => (y.at || 0) - (x.at || 0)).slice(0, 10).map((j) => ({ title: j.title, youtube: 'https://youtu.be/' + j.ytId, at: new Date(j.at).toISOString() })) };
  }
  throw Object.assign(new Error('Unknown tool: ' + name), { code: -32602 });
}

// One JSON-RPC message in, one answer out (null for notifications).
export async function handle(msg) {
  const ok = (result) => ({ jsonrpc: '2.0', id: msg.id, result }); const fail = (code, message) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(-32600, 'Invalid request');
  if (msg.id === undefined) return null; // notifications need no answer
  switch (msg.method) {
    case 'initialize': return ok({ protocolVersion: msg.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'mega-studio', title: 'Mega Studio', version: VERSION }, instructions: 'Mega Studio is Muhammad\'s own video planning app. You can read his brands, plan, ideas and cloud uploads, add ideas and draft videos, and edit videos that are still ideas or scripts. Write scripts in simple US English, mark unsure facts with [check], and use A:/B: lines for two-friends brands. There is no music in his videos. You cannot approve, voice, upload or post; he does that in the app.' });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call': {
      try { const out = await call(msg.params?.name, msg.params?.arguments || {}); return ok({ content: [{ type: 'text', text: JSON.stringify(out, null, 1) }], isError: !!out?.error }); }
      catch (e) { if (e.code) return fail(e.code, e.message); return ok({ content: [{ type: 'text', text: 'Mega Studio: ' + e.message.replace(/^setup: /, 'not set up yet: ') }], isError: true }); }
    }
    default: return fail(-32601, 'Method not found: ' + msg.method);
  }
}
export { TOOLS };
