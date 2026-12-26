# Mega Studio

One app, on your own device, for the whole YouTube job across many channels:
research, ideas, scripts, voice, editing, motion graphics, maps, captions, sound effects,
thumbnails, a Buffer-style queue and calendar, upload, scheduling and analytics.
No paid software, no paid service and no server. No music is ever added.

## What is inside

| Part | What it does | File |
| --- | --- | --- |
| Home | Today for every channel: slots, what is made, next steps, payout progress, tip of the day | js/views/home.js |
| Channels | Unlimited channels, each with niche, rules, brand colours and font, voice, posting slots, daily targets, YouTube link, playlist | js/views/channels.js |
| Research | Breakouts (views ÷ channel average, small channels only), trending by country and category, keyword expansion from YouTube autocomplete, rival channel's best uploads, viewer questions from comments, niche table and scorer | js/views/research.js, js/youtube.js |
| Ideas | Idea bank with keyword, angle, pillar, format, priority; one press to start a video | js/views/ideas.js |
| Writer | Scenes (voice text, on-screen words, map country, route, sound), templates (long, Short, daily Dawn recap, sleep documentary), hooks, live checks (AI-sounding words, greetings, long sentences, length, missing visuals, music), score out of 100, voices for every scene, one-press Build video, titles scored 1-10, description with chapters, tags, thumbnail, upload settings, role checklists | js/views/writer.js |
| Studio | Timeline with tracks, drag, trim, split, duplicate, snapping, markers, lock/hide/mute; keyframes with easing on every number; animate in/out presets; text presets (word-by-word, typewriter, karaoke, counter, highlight, glitch, wave, shake); shapes that draw on (arrow, line, ring, bar, countdown timer, callout); adjustment layer (grade, vignette, shake, letterbox, grain); masks, blend modes, filters; maps; captions; voice, recording, sound effects; undo/redo; export | js/views/studio.js, js/engine.js |
| Maps | Real Natural Earth borders, camera fly-to with keyframes, flags inside countries, raise with shadow, flash, pulse, labels, routes along great circles, pins, dim others, tilt, 5 map styles | js/map.js |
| Sound | 21 sound effects made in code, mixer with fades and pan, loudness levelling to -14 LUFS (BS.1770 measurement, soft limiter), free neural voice (Kokoro, runs on the device), microphone recording | js/audio.js |
| Export | Renders every frame with the same engine as the preview and encodes on the device (WebCodecs): MP4 H.264 + AAC where the device has those encoders, otherwise WebM VP9 + Opus. Still frames and thumbnails as JPG under 2 MB, captions as SRT | js/export.js |
| Thumbnails | 1280×720 designs in the same layer editor, four templates, variants, phone-size check | js/views/thumbs.js |
| Queue | Board by stage, week calendar of every channel's slots, Ready to upload, upload log, Autopilot that makes the day's videos | js/views/queue.js |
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
5. Optional: a free AI key (Google AI Studio Gemini, or an OpenAI-compatible free tier) for drafted
   scripts and Autopilot. Everything else works without it.

Until Google audits your Cloud project, API uploads stay private: switch them to public in
YouTube Studio. Google sets a daily upload limit per project.

## Where data lives

Everything (channels, scripts, projects, media, exports, keys) is in the browser's IndexedDB on
your device. Settings → Save backup writes a JSON file; Backup with all media includes clips.

## Licences of included parts

Mediabunny (MPL-2.0), topojson-client (ISC), world-atlas / Natural Earth (ISC; data public domain),
flag-icons (MIT), kokoro-js and the Kokoro-82M voice model (Apache 2.0, model downloaded at first
use), fonts Inter, Oswald, Bebas Neue, Anton, Montserrat, Noto Nastaliq Urdu (SIL OFL 1.1).
Licence texts are in lib/, data/, flags/ and fonts/.

## Tests

`tests/engine-test.html` renders and exports a sample map video. It is not needed to run the app.
