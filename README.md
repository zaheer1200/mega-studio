# Mega Studio

One app, on your own device, for the whole YouTube job across many channels:
research, ideas, scripts, voice, editing, motion graphics, maps, captions, sound effects,
thumbnails, a Buffer-style queue and calendar, upload, scheduling and analytics.
No paid software, no paid service and no server. No music is ever added.

## What is inside

| Part | What it does | File |
| --- | --- | --- |
| Home | Today for every channel: slots, what is made, next steps, payout progress, tip of the day | js/views/home.js |
| Accounts | Unlimited brands, each with its YouTube channel (niche, rules, brand look, voice, slots, daily targets, playlist) plus its other accounts: Instagram, Facebook Page, TikTok, Threads, X, WhatsApp channel, LinkedIn, each with the formats it takes and its posting times; routes per brand say which video or cut goes to which account and how long after YouTube | js/views/accounts.js, js/views/channels.js, js/platforms.js |
| Posting to other accounts | Each video gets a "Where it goes" plan from the routes. Instagram Reels and Facebook Page Reels post through Meta's free Graph API with your own Meta app (Facebook schedules its Reels itself; Instagram's API has no scheduling, so Instagram posts go out when you press Post at the planned time). TikTok, Threads, X, WhatsApp and LinkedIn go through the phone's share sheet with the caption copied, because TikTok's API keeps unaudited apps' posts private | js/meta.js, js/publish.js |
| Research | Breakouts (views ÷ channel average, small channels only), trending by country and category, keyword expansion from YouTube autocomplete, rival channel's best uploads, viewer questions from comments, niche table and scorer | js/views/research.js, js/youtube.js |
| Ideas | Idea bank with keyword, angle, pillar, format, priority; one press to start a video | js/views/ideas.js |
| Writer | Scenes (voice text, on-screen words, map country, route, sound), templates (long, Short, daily Dawn recap, sleep documentary), hooks, live checks (AI-sounding words, greetings, long sentences, length, missing visuals, music), score out of 100, voices for every scene, one-press Build video, titles scored 1-10, description with chapters, tags, thumbnail, upload settings, role checklists | js/views/writer.js |
| Studio | Vertical cut (a 9:16 teaser from any part of a long video, re-laid for the tall frame), timeline with tracks, drag, trim, split, duplicate, snapping, markers, lock/hide/mute; keyframes with easing on every number; animate in/out presets; text presets (word-by-word, typewriter, karaoke, counter, highlight, glitch, wave, shake); shapes that draw on (arrow, line, ring, bar, countdown timer, callout); adjustment layer (grade, vignette, shake, letterbox, grain); masks, blend modes, filters; maps; captions; voice, recording, sound effects; undo/redo; export | js/views/studio.js, js/engine.js |
| Maps | Satellite look from NASA Blue Marble (public domain) or flat styles, real Natural Earth borders, camera fly-to with keyframes, flags inside countries, raise with shadow, flash, pulse, labels, routes along great circles, pins, dim others, tilt, 5 map styles | js/map.js |
| Sound | 21 sound effects made in code, mixer with fades and pan, loudness levelling to -14 LUFS (BS.1770 measurement, soft limiter), free neural voice (Kokoro, runs on the device), microphone recording | js/audio.js |
| Export | Renders every frame with the same engine as the preview and encodes on the device (WebCodecs): MP4 H.264 + AAC where the device has those encoders, otherwise WebM VP9 + Opus. Still frames and thumbnails as JPG under 2 MB, captions as SRT | js/export.js |
| Thumbnails | 1280×720 designs in the same layer editor, four templates, variants, phone-size check | js/views/thumbs.js |
| Queue | Board by stage, week calendar of every channel's slots and every account's posts, a list of posts for other accounts with what is due now, Ready to upload, upload log, Autopilot that makes the day's videos | js/views/queue.js |
| Upload | Resumable upload in 8 MB pieces, scheduled publishing (YouTube publishes it at the time, phone off or on), thumbnail, playlist, captions; every upload by your press | js/youtube.js |
| Analytics | 28-day views, watch hours, subscribers, top videos, 12-month hours toward the payout bar, earnings and watch-hour maths | js/views/analytics.js |
| Guide | The eight-role channel team, house rules, payout rules, every tip, shortcuts | js/views/guide.js, js/knowledge.js |

## Run it

The app is plain HTML, CSS and JavaScript with no build step. It needs to be served from a web
address (browsers do not run modules from a file on disk).

**Free hosting on GitHub Pages**
1. Create a public repository on github.com, for example `mega-studio`.
2. Upload every file and folder from this zip (Add file → Upload files).
3. Settings → Pages → Deploy from a branch → `main` / root → Save.
4. Open `https://YOUR-NAME.github.io/mega-studio/` in Chrome. On Android: menu → Install app.

Cloudflare Pages and Netlify (drag the folder in) also work. On a computer you can test with any
static server, for example `npx http-server` in this folder, then open http://localhost:8080.

## Your one-time setup (free)

1. Google Cloud project → enable YouTube Data API v3 and YouTube Analytics API.
2. Create an API key (research) and an OAuth client ID of type Web application, with your app's
   address under Authorized JavaScript origins (upload and analytics). Paste both in Settings.
3. In Channels, press Link YouTube on each channel.
4. Settings → Download and test the voice (about 90 MB once; then offline).
5. For Instagram and Facebook: a professional Instagram account linked to a Facebook Page, and a free Meta developer app (type Business) with this site's address in its App Domains; paste the App ID in Settings and link the accounts in Accounts.
6. Optional: a free AI key (Google AI Studio Gemini, or an OpenAI-compatible free tier) for drafted
   scripts and Autopilot. Everything else works without it.

Until Google audits your Cloud project, API uploads stay private: switch them to public in
YouTube Studio. Google sets a daily upload limit per project.

## Where data lives

Everything (channels, scripts, projects, media, exports, keys) is in the browser's IndexedDB on
your device. Settings → Save backup writes a JSON file; Backup with all media includes clips.

## Licences of included parts

Mediabunny (MPL-2.0), topojson-client (ISC), world-atlas / Natural Earth (ISC; data public domain),
flag-icons (MIT), NASA Blue Marble imagery (public domain, via three-globe's example files), kokoro-js and the Kokoro-82M voice model (Apache 2.0, model downloaded at first
use), fonts Inter, Oswald, Bebas Neue, Anton, Montserrat, Noto Nastaliq Urdu (SIL OFL 1.1).
Licence texts are in lib/, data/, flags/ and fonts/.

## Tests

`tests/engine-test.html` renders and exports a sample map video. It is not needed to run the app.

## Connect your accounts (new)
Open **Connect** (or the setup guide that opens on first use). Each platform has a card:
- **YouTube:** press Continue with Google next to each channel. You sign in on Google's own page in the same tab and come straight back. Your OAuth client needs this app's address under Authorized redirect URIs.
- **Instagram:** Continue with Facebook (professional account linked to a Facebook Page), or paste a token from your Meta app. A token stays on this device, renews itself and is never put in backups.
- **Facebook Page:** Continue with Facebook and pick the Page.
- **TikTok, Threads, X, WhatsApp, LinkedIn:** add the account; posts go out with Share from your phone, caption copied.
Brands without a YouTube channel (like an Instagram page) are supported: untick "Has a YouTube channel" in the setup guide or the brand's settings.

## Growth tools (new)
- **Research, Keyword score:** demand against competition (0 to 100), related searches, the tags top videos use, words in their titles, and the top results by views a day.
- **Research, Competitors:** follow channels; each check saves a snapshot, so you see their subscriber and view growth and their new uploads.
- **Writer:** an SEO score with a fix list, Find tags, readability checks for the script, and a Snippets library for hooks, endings and chapter lists.
- **Record:** a teleprompter with camera, screen or voice recording; saved recordings can be added in the Studio.
- **Approvals by email:** accounts marked "Ask me by email" (WhatsApp channels by default) get an email from your own Gmail with Approve and Reject links. Nothing posts until you approve, and then you post with one tap. WhatsApp has no official API for Channels, so the app never posts there by itself. Turn on the Gmail API in your Google project for this.

## Trends, AI and add-ons (new)
- **Trends**: what is taking off now. YouTube most popular by country and category (with a channel-average score), the fastest Shorts, risers in your niche over 7 days, what people search right now, Reddit hot posts, Wikipedia's most-read pages and the Hacker News front page. The words that show up most are one tap from a niche search. Make a video opens any item in the Writer. TikTok, Instagram and Google Trends open as links, because they have no free feed a web app may read.
- **YouTube research without a key**: any YouTube sign-in made on Connect also powers research. An API key still works and lasts longer.
- **AI & add-ons**: connect Claude, Gemini, OpenAI, Groq, OpenRouter, Mistral, DeepSeek, Together, xAI, Ollama or LM Studio on your computer, or any OpenAI-compatible service, with your own key. The first one writes; if it fails, the next takes over. Ask AI gives hooks, titles, scripts, captions, replies and Urdu translations with your brand's rules included.
- **Automations**: webhooks to Zapier, Make, n8n, Pipedream or IFTTT when a video is exported, a post is approved, shared or goes live, or an idea is saved. Only titles, times, captions and status are sent.
- **Sync phone and computer**: Settings > Sync. A hidden file in your own Google Drive (app data folder, only this app can open it) keeps brands, accounts, ideas, scripts, plans and projects the same on every device. Video files, voices and pictures stay on each device; keys and sign-ins never sync. Needs the Google Drive API turned on in your Google Cloud project. The first sync on a new device matches repeated starter brands and ideas by name instead of doubling them, after saving a copy of that device's data.
- **News in Trends**: the last 24 hours of English news on your topic, from the free GDELT index. If it is slow, a Google News link opens the same topic.
- **Use top idea**: on Home, every free posting time today has a button that turns the brand's best unused idea (priority first, then demand score) into a video planned for that time.
- **Analytics notes**: Pull from YouTube now also shows where viewers are, how they find the videos (Shorts feed, search, suggested and more) and up to three plain notes for the next video.
- **Comments**: Analytics > Comments lists the newest viewer comments on a YouTube brand's videos. Reply in the app, with an AI draft if a tool is connected; a reply posts only when you press Post reply.
- **Plan the week**: Queue > Plan the week gives every free posting time in the next 7 days the brand's best unused idea, with its script template ready. Nothing is written, voiced or posted.
- **Add brand**: pick a kind (business stories, maps, 3D comparisons, daily news recap or empty). The brand is saved only when you press Save, and starts with the matching idea pack.
- **Two voices**: in a script, start lines with A: or B: and each friend gets a voice (B uses a second voice). The labels never show in captions.
- **Make a Short from this**: in the Writer, a long video with a script makes a Short draft from its hook, its biggest surprise and a line pointing to the full video.
- **Reminders**: while the app is open, a planned post's time brings a reminder; allow device notices in Settings > Reminders to see it from another tab or app.
- **Two-friends pictures**: Brands > Edit > Two friends: names and pictures takes a picture of friend A and friend B. In the Writer, One scene per speaker line splits A:/B: exchanges, and Build video shows each friend while they talk.
- **Storage**: Home warns when this device is nearly full; Queue > Upload log removes exported files of videos already uploaded.
- **Undo plan**: right after Plan the week, Queue offers Undo plan. It removes the planned videos you have not written yet and returns their ideas; videos you started stay.
- **Beauty and skincare brands**: Add brand > Beauty and skincare (UGC) starts with 12 short-video ideas. The Writer flags medical or absolute claims ("cures", "clinically proven") and reminds you to disclose paid or gifted products.
- **Second voice**: B lines use a voice with the same accent and gender as the brand voice (Adam with Michael, Heart with Bella, Emma with Isabella).
- **Find shortcuts**: Find also runs Plan the week, Answer comments, Free up space, Turn on sync and Connect an AI tool.
- **Add to my calendar**: Queue > Calendar saves the next 30 days of planned videos and posts as a calendar file, with a reminder 30 minutes before each. Open it on your phone or import it into Google Calendar.
- **Drawn friends**: no pictures yet? Brands > Edit > Two friends: names and pictures > Use two simple drawn friends. The app draws two original cartoon friends in your brand colour, free to use. Their mouths move while they talk.
- **[check] marks**: put [check] after any fact you still need to verify. The voice and captions skip it, the Writer shows it in red, Upload warns you, and Upload all skips that video.
- **Two-friends captions**: friend B's words light up in blue, friend A's in your caption colour.
- **Make written videos**: Queue > Ready to upload makes every finished script into a file in one go: missing voices, the video, then the file. Nothing is uploaded until you press Upload.
- **Week goal**: Home shows videos ready for this Monday to Sunday against your brands' daily targets.
- **Two-friends look**: each friend shows (with a name tag the first time) while their own lines are spoken, their mouth moves, and they stand behind a subtle desk. Long two-friends videos get captions too, in each friend's colour.
- **Draft thumbnails**: Make written videos and Autopilot add a draft thumbnail; business ones show the company, its money figure and friend A. Change it any time in Thumbnails.
- **US posting times**: for a brand with a US audience, Brands shows when 2 PM in New York and Los Angeles falls in your time. New US brands start with US afternoon and evening times.
- **Safety nets**: a video already on YouTube asks before a second upload, a post that went out can't be sent twice, and deleting a video returns its idea to the bank.
- **Look**: pick the accent colour in Settings.
- **Find anything**: Ctrl+K or / on a computer, Find in the phone's More sheet.
- **Editable posts after scheduling**: Queue > Other accounts. Edit the caption, time or file, approve, hold or cancel any post until it goes out.

## Cloud runner and Claude

Two free extras keep your plan moving while your phone and computer are off, like Windsor or Buffer do in their cloud, but on your own accounts.

- **Cloud runner** (GitHub Actions, free on this public repository, every 15 minutes): uploads to YouTube the videos you send to it from the app (Queue, Ready to upload, **Upload from the cloud**). Sending a video there, after seeing its package, is your yes for that exact video. The file waits in your own Google Drive's hidden app folder, and the runner deletes it after the upload. It skips a video whose channel it has no sign-in for, and any video with a fact still marked [check]. At most 3 uploads a run and 5 a day across all channels (YouTube's free daily limit is about 6 uploads for the whole Google Cloud project).
- **Mega Studio for Claude** (a small MCP server on Vercel's free plan): Add it once in Claude's settings and every Claude chat can use it, on the web, the desktop app and your phone. Claude can read your brands, plan, ideas and cloud uploads, add ideas and draft videos, and edit videos that are still ideas or scripts. Changes arrive in the Writer on the app's next sync, marked as Claude's; if you edited that video in the app since, your version stays. There is no tool to approve, voice, upload or post.

Both read the plan the app keeps in your Drive, so **Sync must be on** (Settings, Sync). Your keys live only in GitHub's and Vercel's encrypted secrets, never in this code.

### Setup, once (about 15 minutes)

**A. One cloud sign-in (Google)**
1. Google Cloud console, your Mega Studio project: Google Auth Platform (or OAuth consent screen), Audience, **Publish app** (In production). In Testing, Google ends cloud sign-ins after 7 days. Google then shows an "unverified app" warning when you sign in; it is your own app, so you can press Continue.
2. Credentials, OAuth client **Mega Studio web**: add the authorised redirect URI `https://developers.google.com/oauthplayground`, save, and copy its Client ID and Client secret. Keep the secret private.
3. Open https://developers.google.com/oauthplayground, press the gear (top right), tick **Use your own OAuth credentials** and paste the ID and secret.
4. In **Input your own scopes**, paste:
   `https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.force-ssl`
   then press **Authorize APIs**. Choose the Google account you use for Sync in the app (and the Dollar by Dollar channel if Google asks), and allow.
5. Press **Exchange authorization code for tokens** and copy the **Refresh token**.
   For each of your other YouTube channels (for example MapInfo Insights), press Authorize APIs again, choose that channel's account and channel, and exchange again. Keep those extra refresh tokens together, one per line, for `YOUTUBE_REFRESH_TOKENS`. The cloud matches each brand to its channel by the channel it is linked to in the app (Connect), so link every brand there first.

**B. Cloud runner (GitHub)**
6. This repository, Settings, Secrets and variables, Actions, **New repository secret**, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `YOUTUBE_REFRESH_TOKENS` if you have other channels.
7. Actions tab, **Mega Studio cloud**, **Run workflow**. A green tick means it works; it then runs by itself every 15 minutes. After the app's next sync, Settings, Cloud and Claude shows the last run.
   GitHub pauses scheduled runs after 60 days without a change to the repository. If that happens, open Actions and turn it on again.

**C. Mega Studio for Claude (Vercel)**
8. In the app: Settings, Cloud and Claude, **Make my Claude key**, then **Copy key**.
9. vercel.com, sign up with GitHub (free Hobby plan), Add New, Project, import **mega-studio**. Before Deploy, open Environment Variables and add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` and `MCP_KEY` (the key from step 8). Deploy.
10. Copy the project's address (like `mega-studio-abc.vercel.app`) into Settings, Cloud and Claude, **Your Vercel address**, then **Copy connector address**.
11. Claude (on the web or the desktop app): Settings, Connectors, **Add custom connector**, name it Mega Studio and paste the address. You add it once; every chat can then use it, also on your phone. If a chat doesn't use it, turn Mega Studio on in that chat's tools menu. Then ask Claude, for example, "What's planned on Mega Studio this week?" or "Add five Dollar by Dollar ideas about fast food chains."

Files: `cloud/runner.mjs` (the runner), `cloud/mcp.mjs` (Claude's tools), `cloud/google.mjs` (Google calls), `api/mcp.js` (Vercel address), `.github/workflows/cloud.yml` (the schedule). No packages to install. Test it with a stand-in Google, no accounts needed: `node cloud/test.mjs`.

## Security
- No server: videos, keys and sign-ins live only in this browser. Sign-ins expire (about an hour; Instagram tokens 60 days and renew) and are never written to backups; API and AI keys are left out of backups.
- A Content Security Policy limits scripts to this app, Google and Facebook sign-in, YouTube autocomplete and the jsDelivr fallbacks.
- Fewest permissions: YouTube upload and force-ssl (your own videos, playlists, thumbnails, captions), Analytics read-only, Facebook Pages and Instagram posting, Gmail send-only.
- Settings has "Sign out of everything on this device"; Connect has Sign out per channel and Disconnect per account.
