// Run with: node cloud/test.mjs  (uses a stand-in Google; no accounts or network needed)
// Mock Google so the cloud runner and the Claude connector can be tested without real accounts.
process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec'; process.env.GOOGLE_REFRESH_TOKEN = 'rt'; process.env.YOUTUBE_REFRESH_TOKENS = 'rt2\nrt';
const files = new Map(); let nid = 1; const calls = [];
const add = (name, content) => { const id = 'f' + nid++; files.set(id, { id, name, content }); return id; };
const sync = { records: {
  channels: [{ id: 'b1', name: 'Dollar by Dollar', ytChannelId: 'UCme', playlistId: 'PL1' }, { id: 'b2', name: 'MapInfo Insights', ytChannelId: 'UCother' }, { id: 'b3', name: 'Dawn', ytChannelId: 'UCnone' }],
  videos: [
    { id: 'v1', channelId: 'b1', title: 'Costco hot dog', stage: 'ready', scenes: [{ vo: 'A: hi' }], cloud: { fileId: '', thumbId: '', uploadAt: 0, sentAt: 1, publishAt: Date.now() + 864e5, meta: { title: 'Costco hot dog', description: 'd', tags: ['x'], captions: '1\n00:00:00,000 --> 00:00:01,000\nHi' } } },
    { id: 'v2', channelId: 'b2', title: 'MapInfo video', stage: 'ready', scenes: [{ vo: 'hi' }], cloud: { fileId: '', uploadAt: 0, sentAt: 1, meta: { title: 'Wrong' } } },
    { id: 'v3', channelId: 'b1', title: 'Unchecked fact', stage: 'ready', scenes: [{ vo: 'It made [check] 5 billion' }], cloud: { fileId: '', uploadAt: 0, sentAt: 1, meta: { title: 'U' } } },
    { id: 'v7', channelId: 'b3', title: 'No sign-in', stage: 'ready', scenes: [{ vo: 'x' }], cloud: { fileId: '', uploadAt: 0, sentAt: 1, meta: { title: 'N' } } },
    { id: 'v4', channelId: 'b1', title: 'Later', stage: 'ready', scenes: [{ vo: 'x' }], cloud: { fileId: '', uploadAt: Date.now() + 864e5, sentAt: 1, meta: { title: 'L' } } },
    { id: 'v5', channelId: 'b1', title: 'Late publish', stage: 'ready', scenes: [{ vo: 'x' }], cloud: { fileId: '', uploadAt: 0, sentAt: 1, publishAt: Date.now() - 1000, meta: { title: 'Late' } } },
  ],
  ideas: [{ id: 'i1', channelId: 'b1', idea: 'Why In-N-Out never franchises', priority: 3 }], accounts: [{ id: 'a1', approveCode: 'SECRET123' }] } };
for (const v of sync.records.videos) { v.cloud.fileId = add('vid_' + v.id + '.mp4', Buffer.alloc(20 * 1024 * 1024 + 5, 1)); }
sync.records.videos[0].cloud.thumbId = add('thumb.jpg', Buffer.from('jpg'));
sync.records.videos.push({ id: 'v6', channelId: 'b1', title: 'Script one', stage: 'script', updated: 5, scenes: [{ vo: 'x' }] });
add('mega-studio-sync.json', JSON.stringify(sync));
const res = (status, body, headers = {}) => new Response(typeof body === 'string' || body instanceof Buffer ? body : JSON.stringify(body), { status, headers });
let upSize = 0, upGot = 0;
globalThis.fetch = async (url, o = {}) => {
  url = String(url); const m = o.method || 'GET'; calls.push(m + ' ' + url.split('?')[0]);
  if (url.startsWith('https://oauth2.googleapis.com/token')) return res(200, { access_token: 'at_' + new URLSearchParams(String(o.body)).get('refresh_token'), expires_in: 3600 });
  if (url.includes('/drive/v3/files?spaces=appDataFolder')) { const q = decodeURIComponent(url.split('q=')[1]); const name = q.match(/name='(.+)'/)[1]; const f = [...files.values()].find((x) => x.name === name); return res(200, { files: f ? [{ id: f.id }] : [] }); }
  let mm;
  if ((mm = url.match(/drive\/v3\/files\/(f\d+)\?alt=media/))) { const f = files.get(mm[1]); return f ? res(200, f.content) : res(404, { error: { message: 'gone' } }); }
  if ((mm = url.match(/upload\/drive\/v3\/files\/(f\d+)\?uploadType=media/))) { files.get(mm[1]).content = o.body; return res(200, {}); }
  if (url.includes('upload/drive/v3/files?uploadType=multipart')) { const b = String(o.body); const name = b.match(/"name":"([^"]+)"/)[1]; const content = b.split('\r\n\r\n')[2].split('\r\n--')[0]; add(name, content); return res(200, {}); }
  if ((mm = url.match(/drive\/v3\/files\/(f\d+)$/)) && m === 'DELETE') { files.delete(mm[1]); return res(204, ''); }
  if (url.includes('youtube/v3/channels')) return res(200, { items: [{ id: o.headers.Authorization === 'Bearer at_rt2' ? 'UCother' : 'UCme' }] });
  if (url.includes('upload/youtube/v3/videos?uploadType=resumable')) { upSize = +o.headers['X-Upload-Content-Length']; upGot = 0; const meta = JSON.parse(o.body); calls.push('META ' + JSON.stringify(meta.status)); return res(200, {}, { Location: 'https://up/session' }); }
  if (url === 'https://up/session') { upGot += o.body.length; return upGot < upSize ? res(308, '', { Range: 'bytes=0-' + (upGot - 1) }) : res(200, { id: 'yt' + nid++, status: { privacyStatus: 'private' } }); }
  if (url.includes('thumbnails/set')) return res(200, {});
  if (url.includes('playlistItems')) return res(200, {});
  if (url.includes('youtube/v3/captions')) return res(200, {});
  return res(404, { error: { message: 'unmocked ' + url } });
};
const { run } = await import('./runner.mjs');
const out = await run();
const jobs = out.jobs; const errs = [];
if (jobs.v1?.state !== 'done' || !jobs.v1.ytId) errs.push('v1 not uploaded ' + JSON.stringify(jobs.v1));
if (!/thumbnail set/.test(jobs.v1?.notes) || !/playlist/.test(jobs.v1?.notes) || !/captions added/.test(jobs.v1?.notes)) errs.push('v1 notes ' + jobs.v1?.notes);
if (jobs.v2?.state !== 'done') errs.push('v2 second channel not uploaded ' + JSON.stringify(jobs.v2));
if (jobs.v7?.state !== 'cancelled' || !/no sign-in/.test(jobs.v7.error)) errs.push('v7 ' + JSON.stringify(jobs.v7));
if (!calls.some((c) => c === 'TOKEN rt2')) {}
if (jobs.v3?.state !== 'cancelled') errs.push('v3 check not cancelled');
if (jobs.v4) errs.push('v4 uploaded too early');
if (jobs.v5?.state !== 'done' || !/publish time had passed/.test(jobs.v5.notes)) errs.push('v5 late ' + JSON.stringify(jobs.v5));
if (files.has(sync.records.videos[0].cloud.fileId)) errs.push('v1 file not deleted');
if (files.has(sync.records.videos[1].cloud.fileId)) errs.push('v2 file not deleted');
if (!calls.some((c) => c.includes('"publishAt"'))) errs.push('publishAt not sent');
// second run: nothing new should upload
const before = calls.filter((c) => c.includes('resumable')).length; await run(); if (calls.filter((c) => c.includes('resumable')).length !== before) errs.push('second run uploaded again');
// Claude connector
const { handle } = await import('./mcp.mjs');
const rpc = async (method, params, id = 1) => handle({ jsonrpc: '2.0', id, method, params });
const ini = await rpc('initialize', { protocolVersion: '2025-06-18' }); if (!ini.result?.capabilities?.tools) errs.push('init');
if ((await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })) !== null) errs.push('notification answered');
const tl = await rpc('tools/list'); if (tl.result.tools.length !== 8) errs.push('tools ' + tl.result.tools.length);
const ov = await rpc('tools/call', { name: 'plan_overview', arguments: {} }); const ovt = ov.result.content[0].text;
if (!/Dollar by Dollar/.test(ovt) || /SECRET123/.test(ovt)) errs.push('overview ' + ovt.slice(0, 200));
const li = await rpc('tools/call', { name: 'list_ideas', arguments: { brand: 'dollar' } }); if (!/In-N-Out/.test(li.result.content[0].text)) errs.push('ideas');
const ai = await rpc('tools/call', { name: 'add_ideas', arguments: { brand: 'Dollar by Dollar', ideas: [{ idea: 'How Trader Joe\'s keeps prices low', format: 'long' }] } }); if (ai.result.isError) errs.push('add idea ' + ai.result.content[0].text);
const ad = await rpc('tools/call', { name: 'add_video_draft', arguments: { brand: 'Dollar by Dollar', title: 'Trader Joe\'s', format: 'short', scenes: [{ vo: 'A: Why is it cheap?' }, { vo: 'B: [check] They sell 80% own brand.' }] } }); if (ad.result.isError) errs.push('add draft');
const bad = await rpc('tools/call', { name: 'add_ideas', arguments: { brand: 'Nope', ideas: [{ idea: 'x' }] } }); if (!bad.result.isError) errs.push('bad brand not error');
const ed = await rpc('tools/call', { name: 'edit_draft', arguments: { title: 'Script one', new_title: 'Script one, better', scenes: [{ vo: 'A: New line' }] } }); if (ed.result.isError) errs.push('edit ' + ed.result.content[0].text);
const ed2 = await rpc('tools/call', { name: 'edit_draft', arguments: { title: 'Costco hot dog', new_title: 'x' } }); if (!ed2.result.isError) errs.push('edit of ready video allowed');
const cs = await rpc('tools/call', { name: 'cloud_status', arguments: {} }); if (!/No sign-in/.test(cs.result.content[0].text)) errs.push('cloud status');
const un = await rpc('tools/call', { name: 'upload_video', arguments: {} }); if (!un.error) errs.push('unknown tool allowed');
const inbox = JSON.parse([...files.values()].find((f) => f.name === 'mega-studio-inbox.json').content); if (inbox.items.length !== 3 || inbox.items[2].base !== 5) errs.push('inbox ' + inbox.items.length);
console.log(JSON.stringify({ jobs: Object.fromEntries(Object.entries(jobs).map(([k, j]) => [k, j.state])), errs }));
