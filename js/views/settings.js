// Settings: your free keys, voice, sound levels, backups, storage, hosting and licences.
import { $, esc, toast, download, fmtBytes, pickFile, confirmBox } from '../util.js';
import { S, saveSettings, load, ACCENTS } from '../store.js';
import { exportAll, importAll } from '../db.js';
import { KOKORO_VOICES, speakToWav, durationOf } from '../audio.js';
import { pickCodecs } from '../export.js';
import { syncReady, syncAccount, syncSignInRedirect, syncSignOut, syncNow } from '../sync.js';
import { syncError } from '../oauth.js';

export async function render(main) {
  const s = S.settings; const est = await navigator.storage?.estimate?.().catch(() => null);
  const codecs = await pickCodecs(1920, 1080, 30).catch(() => null);
  main.innerHTML = `<div class="view-head"><div><h1>Settings</h1><p class="dim">Everything is stored on this device. Keys never leave it except to call Google or the AI service you pick. Turn on sync to share your work with your phone or computer.</p></div></div>
  <div class="card" id="synccard"><h2 style="margin-top:0">Sync your phone and computer</h2>
    <p class="dim" style="font-size:14px">Keeps brands, accounts, ideas, scripts, plans and projects the same on every device you sign in on, through a hidden file in your own Google Drive that only this app can open. Video files, voices and pictures stay on each device. Keys and sign-ins never sync. Use the same Google account on both devices.</p>
    <p style="margin:6px 0">${syncReady() ? `<span class="chip ok">On</span> ${esc(syncAccount())}${S.settings.lastSync ? ` · last synced ${new Date(S.settings.lastSync).toLocaleString()}` : ''}` : `<span class="chip">Off</span>${S.settings.lastSync ? ` Last synced ${new Date(S.settings.lastSync).toLocaleString()}. Sign in again to keep syncing.` : ''}`}</p>
    <div class="row">${syncReady() ? '<button class="pri" id="syncgo">Sync now</button><button class="ghost" id="syncout">Turn off on this device</button>' : '<button class="pri" id="syncin">Sign in with Google to sync</button>'}</div></div>

  <div class="grid">
  <div class="card" id="cloudcard"><h2 style="margin-top:0">Cloud and Claude</h2>
    <p class="dim" style="font-size:14px;margin-top:0">Two free extras that keep working while your phone and computer are off. The <b>cloud runner</b> (GitHub, every 15 minutes) uploads the videos you send to it from Queue, Ready to upload, Upload from the cloud. <b>Mega Studio for Claude</b> (Vercel) lets every Claude chat read your plan, add ideas and draft videos, and edit scripts; Claude can't approve, voice, upload or post. Both use your own Google sign-in and need Sync on.</p>
    <p style="font-size:14px">${S.settings.cloudLastRun ? `<span class="chip ok">Cloud runner works</span> Last run ${esc(new Date(S.settings.cloudLastRun.at).toLocaleString())}: ${esc(S.settings.cloudLastRun.text || '')}` : `<span class="chip">Not set up yet</span> After setup, the last run shows here once Sync runs.`}</p>
    <h3>Your Claude key</h3><p class="dim" style="font-size:14px;margin-top:0">A long random key, made on this device, that only lets someone with your connector address in. Keep it private.</p>
    ${S.settings.mcpKey ? `<div class="g2"><label>Your Vercel address<input id="mcphost" placeholder="mega-studio-yourname.vercel.app" value="${esc(S.settings.mcpHost || '')}"></label><label>Key (MCP_KEY in Vercel)<input readonly value="${esc(S.settings.mcpKey)}"></label></div>
      <p style="font-size:14px">Connector address for Claude:<br><code id="mcpurl" style="word-break:break-all">https://${esc(S.settings.mcpHost || 'your-vercel-address')}/api/mcp?k=${esc(S.settings.mcpKey)}</code></p>
      <div class="row"><button id="mcpcopy">Copy connector address</button><button class="sm ghost" id="mcpkeycopy">Copy key</button><button class="sm ghost" id="mcpnew">Make a new key</button></div>` : '<button class="pri" id="mcpnew">Make my Claude key</button>'}
    <p style="font-size:14px"><a href="https://github.com/zaheer1200/mega-studio#cloud-runner-and-claude" target="_blank" rel="noopener">Setup steps (about 15 minutes, once)</a></p></div>
  <div class="card"><h2 style="margin-top:0">YouTube</h2>
    <label class="fld">YouTube Data API key (research)<input id="apiKey" value="${esc(s.apiKey)}" autocomplete="off"></label>
    <label class="fld">OAuth client ID (upload and analytics)<input id="oauthClientId" value="${esc(s.oauthClientId)}" autocomplete="off" placeholder="....apps.googleusercontent.com"></label>
    <label class="fld">Research region (2 letters)<input id="region" value="${esc(s.region)}" maxlength="2"></label>
    <details><summary>How to get both, free (about 10 minutes, once)</summary><ol style="font-size:14px">
      <li>Open console.cloud.google.com with the Google account that owns your channel. Create a project (any name).</li>
      <li>APIs and Services → Library: enable <b>YouTube Data API v3</b> and <b>YouTube Analytics API</b>.</li>
      <li>Credentials → Create credentials → <b>API key</b>. Paste it above. Restrict it to the YouTube Data API.</li>
      <li>OAuth consent screen: External, add your Google account(s) as test users.</li>
      <li>Credentials → Create credentials → <b>OAuth client ID</b> → Web application. Under "Authorized JavaScript origins" add this app's address: <code>${esc(location.origin)}</code>. Paste the client ID above.</li>
      <li>Under Authorized redirect URIs add <code>${esc(location.origin + location.pathname.replace(/index\.html$/, ''))}</code>.</li><li>Open Connect and press Continue with Google for each channel.</li></ol>
      <p class="dim">Until Google audits your project, API uploads stay private; switch them to public in YouTube Studio. Google also sets a daily upload limit per project.</p></details></div>
  <div class="card"><h2 style="margin-top:0">Voice and sound</h2>
    <label class="fld">Default voice<select id="kv">${Object.entries(KOKORO_VOICES).map(([k, l]) => `<option value="${k}" ${k === s.voice.kokoroVoice ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld">Voice speed<input id="vs" type="number" step="0.05" min="0.6" max="1.5" value="${s.voice.speed}"></label>
    <div class="row"><button id="vtest">Download and test the voice</button><span id="vst" class="dim"></span></div>
    <p class="dim" style="font-size:13px">Kokoro (Apache 2.0) runs on this device. The model (about 90 MB) downloads once from Hugging Face, then works offline.</p>
    <div class="g2"><label class="fld">Loudness target (LUFS)<input id="loud" type="number" value="${s.loudness}"></label><label class="fld">Peak ceiling (dB)<input id="peak" type="number" step="0.1" value="${s.peak}"></label></div>
    <div class="g2"><label class="fld">Words a minute, long<input id="wpm" type="number" value="${s.wpm}"></label><label class="fld">Words a minute, Shorts<input id="swpm" type="number" value="${s.shortWpm}"></label></div>
    <p class="dim" style="font-size:13px">No music is ever added: voice and sound effects only.</p></div>
  <div class="card"><h2 style="margin-top:0">Instagram and Facebook (Meta)</h2><p><a class="btn" href="#connect">Open Connect</a> <span class="dim" style="font-size:13px">Connect has a button and guided steps for each account.</span></p>
    <label class="fld">Meta app ID<input id="metaAppId" value="${esc(s.metaAppId || '')}" autocomplete="off" placeholder="15-16 digit number"></label>
    <details><summary>How to set it up, free (once)</summary><ol style="font-size:14px">
      <li>In the Instagram app, switch the account to a professional account (Creator or Business) and link it to a Facebook Page you manage.</li>
      <li>Open developers.facebook.com, register as a developer, Create app → type Business. Add the products <b>Facebook Login for Business</b> and <b>Instagram</b>.</li>
      <li>In Facebook Login settings add <code>${esc(location.origin + location.pathname.replace(/index\.html$/, ''))}</code> as a Valid OAuth Redirect URI and turn on Client OAuth login and Web OAuth login. Add <code>${esc(location.host)}</code> to App Domains.</li>
      <li>Paste the App ID above, then in Connect press Continue with Facebook.</li></ol>
      <p class="dim">While the Meta app is in development mode it posts only to accounts of people who have a role on the app, which includes you. Instagram's API has no scheduled publishing, so Instagram posts go out when you press Post at the planned time; Facebook Page Reels can be scheduled. Instagram needs MP4 (H.264 + AAC) files.</p></details>
    <h3>TikTok and the others</h3><p class="dim" style="font-size:14px">TikTok's posting API keeps posts private until TikTok audits the app and needs a server for its secret, so the app sends the video to the TikTok app on your phone with the caption copied. Threads, X, WhatsApp and LinkedIn work the same way.</p></div>
  <div class="card"><h2 style="margin-top:0">Look</h2><p class="dim" style="font-size:14px;margin-top:0">Accent colour for buttons and highlights.</p><div class="row" id="accents">${Object.entries(ACCENTS).map(([k, [c]]) => `<button class="swatch ${(S.settings.accent || 'red') === k ? 'on' : ''}" data-acc="${k}" style="--sw:${c}" aria-label="${k}" title="${k}"></button>`).join('')}</div></div>
  <div class="card"><h2 style="margin-top:0">Approvals by email</h2>
    <p class="dim" style="font-size:14px">Accounts marked "Ask me by email" (WhatsApp channels by default) wait for your OK. The app sends you an email from your own Gmail with Approve and Reject links, and posts nothing until you approve.</p>
    <label class="fld">Send approval emails to<input id="apm" type="email" value="${esc(s.approvalEmail || '')}" placeholder="you@gmail.com"></label>
    <div class="row"><span class="dim" id="gms"></span><span class="sp"></span><button class="sm" id="gmon">Connect Gmail</button><button class="sm ghost" id="gmoff">Disconnect Gmail</button></div>
    <p class="dim" style="font-size:12px">Needs the Gmail API turned on in your Google project. The app asks only for permission to send email.</p></div>
  <div class="card"><h2 style="margin-top:0">Privacy and security</h2><ul style="font-size:14px;padding-left:18px;margin:4px 0 10px">
    <li>Your videos, scripts, keys and sign-ins are saved only in this browser on this device. The app has no server of its own. If you set up the cloud runner or Mega Studio for Claude, they run on your own GitHub and Vercel accounts and read only your Sync copy.</li>
    <li>Sign-ins expire on their own (Google and Facebook in about an hour; an Instagram token in 60 days) and are never put in backup files. Your API and AI keys are left out of backups too.</li>
    <li>The app talks only to Google, YouTube, Meta, the AI service you pick and the free font, map and voice files it loads.</li>
    <li>It asks for the fewest permissions that work: YouTube upload and your own videos, read-only analytics, Facebook Pages and Instagram posting, and Gmail send-only.</li></ul>
    <button class="danger" id="outall">Sign out of everything on this device</button></div>
  <div class="card"><h2 style="margin-top:0">Reminders</h2><p class="dim" style="font-size:14px">While Mega Studio is open (even in a background tab), it reminds you when a planned post's time comes. Allow device notices to see them while you are in another app or tab.</p><p><span class="pill">${!window.Notification ? 'This browser has no notices' : Notification.permission === 'granted' ? 'Device notices on' : Notification.permission === 'denied' ? 'Blocked in browser settings' : 'In the app only'}</span></p>${window.Notification && Notification.permission === 'default' ? '<button id="nallow">Allow device notices</button>' : ''}</div>
  <div class="card"><h2 style="margin-top:0">AI tools</h2><p class="dim" style="font-size:14px">Connect Claude, Gemini, ChatGPT models, Groq, OpenRouter, a model on this computer and more on the <a href="#tools">AI &amp; add-ons</a> page.</p></div>
  <div class="card" hidden><h2 style="margin-top:0">Optional AI writing key</h2>
    <p class="dim" style="font-size:14px">Off by default. The templates, hooks, checks and scoring work without it. With a free key from Google AI Studio (Gemini) or an OpenAI-compatible service (for example Groq's free tier), the Writer and Autopilot can draft scripts, titles and descriptions.</p>
    <label class="fld">Service<select id="aip"><option value="none">None</option><option value="gemini" ${s.ai.provider === 'gemini' ? 'selected' : ''}>Google Gemini (AI Studio key)</option><option value="openai" ${s.ai.provider === 'openai' ? 'selected' : ''}>OpenAI-compatible</option></select></label>
    <label class="fld">Key<input id="aik" value="${esc(s.ai.key)}" autocomplete="off"></label>
    <label class="fld">Model (optional)<input id="aim" value="${esc(s.ai.model)}" placeholder="gemini-2.5-flash or llama-3.3-70b-versatile"></label>
    <label class="fld">Base URL (OpenAI-compatible only)<input id="aib" value="${esc(s.ai.base)}" placeholder="https://api.groq.com/openai/v1"></label></div>
  <div class="card"><h2 style="margin-top:0">This device</h2>
    <p>Storage used: ${est ? fmtBytes(est.usage) + ' of about ' + fmtBytes(est.quota) : 'unknown'}</p>
    <p>Video export: ${codecs ? `${codecs.container.toUpperCase()} with ${codecs.v} video and ${codecs.a || 'no'} audio` : 'real-time recording (this browser has no WebCodecs encoder)'}</p>
    <div class="row"><button id="bk">Save backup (settings and scripts)</button><button id="bkm">Backup with all media</button><button id="rs">Restore backup</button></div>
    ${window.__install ? '<button class="pri" id="inst" style="margin-top:8px">Install as an app</button>' : '<p class="dim" style="font-size:13px">To install: in Chrome on Android, open the menu and choose "Add to Home screen" or "Install app".</p>'}
    <details class="more" style="margin-top:6px"><summary class="small">Want an APK file instead?</summary><p class="dim small">PWABuilder (free, by Microsoft) turns this app's address into an Android app file: open pwabuilder.com, paste <code>${esc(location.origin + location.pathname)}</code>, choose Package for stores, then Android, and download. The APK opens this same app, so updates still arrive by themselves.</p></details>
    <button class="sm" id="persist" style="margin-top:8px">Ask the browser to keep this data</button></div>
  </div>
  <details class="card more" style="margin-top:16px"><summary><b>Run it on your own web address</b> <span class="dim small">(this copy runs at ${esc(location.host)})</span></summary><div><ol><li>Download the app's zip and unzip it.</li><li>On github.com, create a new public repository (for example <code>mega-studio</code>) and upload all the unzipped files (Add file → Upload files).</li><li>Settings → Pages → Source: Deploy from a branch → <code>main</code>, folder <code>/</code>. Save.</li><li>After a minute your app is at <code>https://YOUR-NAME.github.io/mega-studio/</code>. Open it in Chrome on your phone and install it.</li><li>Add that address to your OAuth client's "Authorized JavaScript origins".</li></ol><p class="dim">Cloudflare Pages or Netlify (drag the folder in) work the same way. The app has no server: your videos, keys and scripts stay on your device.</p></div></details>
  <details class="card more"><summary><b>Licences</b></summary><p class="dim" style="font-size:13px">Mediabunny (MPL-2.0), topojson-client (ISC), world-atlas / Natural Earth borders (public domain), flag-icons (MIT), kokoro-js (Apache 2.0) and the Kokoro-82M voice (Apache 2.0), fonts Inter, Oswald, Bebas Neue, Anton, Montserrat, Noto Nastaliq Urdu (SIL Open Font License). Sound effects are generated in code by this app.</p></details>`;
  const set = async (fn) => { fn(); await saveSettings(); toast('Saved'); };
  $('#apm').onchange = (e) => set(() => (s.approvalEmail = e.target.value.trim()));
  import('../gmail.js').then((g) => { $('#gms').textContent = g.gmailReady() ? 'Gmail connected' + (g.gmailAddress() ? ': ' + g.gmailAddress() : '') : 'Gmail not connected'; $('#gmon').onclick = () => { try { g.gmailSignInRedirect('settings'); } catch (er) { toast(er.message, 6000); } }; $('#gmoff').onclick = async () => { await g.gmailSignOut(); toast('Gmail disconnected'); render(main); }; });
  $('#outall').onclick = async () => {
    if (!(await confirmBox('Sign out of everything on this device?', 'YouTube, Facebook, Gmail and Drive sync sign-ins are removed and Google is asked to cancel them. Instagram tokens are removed from your accounts. Your videos and settings stay.', 'Sign out', true))) return;
    const yt = await import('../youtube.js'); const me = await import('../meta.js'); const g = await import('../gmail.js'); const st = await import('../store.js');
    await yt.signOutAll(); await me.metaSignOut(); await g.gmailSignOut(); await syncSignOut();
    for (const a of st.S.accounts.filter((x) => x.igToken)) { Object.assign(a, { igToken: '', igTokenAt: 0, igTokenExp: 0, method: a.pageId ? 'api' : 'share' }); if (!a.pageId) a.igId = ''; await st.save('accounts', a); }
    toast('Signed out everywhere on this device'); render(main);
  };
  $('#metaAppId').onchange = (e) => set(() => (s.metaAppId = e.target.value.trim()));
  for (const id of ['apiKey', 'oauthClientId', 'region']) $('#' + id).onchange = (e) => set(() => (s[id] = id === 'region' ? e.target.value.toUpperCase() : e.target.value.trim()));
  $('#kv').onchange = (e) => set(() => (s.voice.kokoroVoice = e.target.value)); $('#vs').onchange = (e) => set(() => (s.voice.speed = +e.target.value));
  $('#loud').onchange = (e) => set(() => (s.loudness = +e.target.value)); $('#peak').onchange = (e) => set(() => (s.peak = +e.target.value));
  $('#wpm').onchange = (e) => set(() => (s.wpm = +e.target.value)); $('#swpm').onchange = (e) => set(() => (s.shortWpm = +e.target.value));
  $('#aip').onchange = (e) => set(() => (s.ai.provider = e.target.value)); $('#aik').onchange = (e) => set(() => (s.ai.key = e.target.value.trim()));
  $('#aim').onchange = (e) => set(() => (s.ai.model = e.target.value.trim())); $('#aib').onchange = (e) => set(() => (s.ai.base = e.target.value.trim()));
  $('#vtest').onclick = async () => { $('#vst').textContent = 'Loading…'; try { const w = await speakToWav('This is your channel voice. No music, just a clear voice and sound effects.', s.voice.kokoroVoice, s.voice.speed, (p) => { if (p.status === 'progress') $('#vst').textContent = `Downloading ${p.file || ''} ${Math.round(p.progress || 0)}%`; }); $('#vst').textContent = `Ready (${(await durationOf(w)).toFixed(1)} s)`; new Audio(URL.createObjectURL(w)).play(); } catch (e) { $('#vst').textContent = 'Failed: ' + e.message; } };
  $('#nallow') && ($('#nallow').onclick = async () => { await Notification.requestPermission(); render(main); });
  $('#syncin') && ($('#syncin').onclick = () => { try { syncSignInRedirect('settings'); } catch (e) { toast(e.message, 8000); } });
  $('#mcpnew') && ($('#mcpnew').onclick = async () => { if (S.settings.mcpKey && !(await confirmBox('Make a new key?', 'The old connector address stops working. You then put the new key in Vercel and the new address in Claude.', 'Make a new key'))) return; const b = new Uint8Array(24); crypto.getRandomValues(b); S.settings.mcpKey = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); await saveSettings(); render(main); });
  $('#mcphost') && ($('#mcphost').onchange = async (e) => { S.settings.mcpHost = e.target.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); e.target.value = S.settings.mcpHost; await saveSettings(); $('#mcpurl').textContent = `https://${S.settings.mcpHost || 'your-vercel-address'}/api/mcp?k=${S.settings.mcpKey}`; });
  $('#mcpcopy') && ($('#mcpcopy').onclick = async () => { if (!S.settings.mcpHost) { toast('Type your Vercel address first'); return; } await navigator.clipboard.writeText($('#mcpurl').textContent).catch(() => {}); toast('Copied. Paste it in Claude: Settings, Connectors, Add custom connector.'); });
  $('#mcpkeycopy') && ($('#mcpkeycopy').onclick = async () => { await navigator.clipboard.writeText(S.settings.mcpKey).catch(() => {}); toast('Key copied. Paste it in Vercel as MCP_KEY.'); });
  $('#syncgo') && ($('#syncgo').onclick = async (e) => { e.target.textContent = 'Syncing…'; try { const r = await syncNow(); await saveSettings(); toast(`Synced. ${r.got} items came in, ${r.sent} are in your Drive copy.`, 6000); } catch (err) { toast(syncError(err), 12000); } render(main); });
  $('#syncout') && ($('#syncout').onclick = async () => { await syncSignOut(); toast('Sync is off on this device'); render(main); });
  $('#accents').onclick = async (e) => { const k = e.target.dataset.acc; if (!k) return; S.settings.accent = k; await saveSettings(); render(main); };
  const mark = async () => { S.settings.lastBackup = Date.now(); await saveSettings(); };
  $('#bk').onclick = async () => { await mark(); download(new Blob([JSON.stringify(await exportAll(false))], { type: 'application/json' }), `mega-studio-backup-${new Date().toISOString().slice(0, 10)}.json`); };
  $('#bkm').onclick = async () => { await mark(); toast('Packing media…'); download(new Blob([JSON.stringify(await exportAll(true))], { type: 'application/json' }), `mega-studio-full-${new Date().toISOString().slice(0, 10)}.json`); };
  $('#rs').onclick = async () => { const f = await pickFile('application/json'); if (!f) return; if (!(await confirmBox('Restore this backup?', 'Records with the same id are replaced by the backup copy.', 'Restore'))) return; await importAll(JSON.parse(await f.text())); await load(); toast('Restored'); render(main); };
  $('#inst') && ($('#inst').onclick = () => window.__install.prompt());
  $('#persist').onclick = async () => toast((await navigator.storage?.persist?.()) ? 'The browser will keep this data' : 'The browser did not promise to keep it; save backups');
}
