// Built-in knowledge: the channel team's roles, rules, checklists, tips, hooks and data.
// Gathered from the owner's projects (YouTube growth skill, niche report Dec 2026,
// map animation video skill, Dawn Brief format, channel notes). Edit freely.

export const HOUSE_RULES = [
  ['No music, ever', 'Voiceover and sound effects only. Effects sit about 6 dB under the voice.'],
  ['Honest money talk', 'Never promise a fixed income or date. Give ranges with a source and date. Ad money needs YouTube Partner Program approval first.'],
  ['Original every time', 'YouTube refuses to pay "inauthentic content": mass-produced templates, slideshows or scrolling text with little narration, unrelated AI clips, reused content without commentary, and AI personas giving medical, legal, financial or political advice. Every video needs its own idea, script and point of view.'],
  ['Label realistic AI', 'Use YouTube\'s altered or synthetic content setting for realistic AI scenes of things that never happened. Say "AI voice" in the description when the narrator is AI.'],
  ['Audience country sets the pay', 'The same niche earns roughly 10x more per view from US, UK, Canada or Australia viewers than from Pakistan or India viewers. Publish in English for tier-1 countries when the goal is ad income.'],
  ['Free tools only', 'Everything from search to upload runs in this app. No paid software, no paid credits.'],
  ['You press upload', 'Nothing goes to YouTube until you check the package (title, description, tags, thumbnail, privacy, time) and press Upload.'],
  ['Loudness', 'Final mix about -14 LUFS, true peak under -1.5 dB. The exporter does this for you.'],
];

export const YPP = {
  checked: '26 Dec 2026 (check YouTube Help again before quoting)',
  before: { until: '2027-01-31', subs: 1000, hours: 4000, shorts: 10_000_000, note: '4,000 watch hours in 12 months or 10M Shorts views in 90 days' },
  after: { from: '2027-02-01', subs: 1000, hours: 8000, shorts: 20_000_000, note: '8,000 watch hours in 365 days or 20M Shorts views in 90 days (new applicants)' },
  fan: { subs: 500, uploads: 3, hours: 3000, shorts: 3_000_000, note: 'Memberships, Super Thanks, Shopping: 500 subs, 3 uploads in 90 days, and 3,000 hours or 3M Shorts views' },
  extra: ['From 1 Feb 2027, Shorts ad revenue each month needs 10M qualified Shorts views in the last 90 days, even inside YPP.', 'Shorts feed views do not count toward watch hours.'],
};

export const ROLES = [
  { id: 'niche', name: 'Niche researcher', job: 'Pick a niche that is growing, pays well per view, fits your skills and passes the monetization policy.',
    steps: ['Read your skills, language, past channels and rules.', 'Pull current RPM by niche and country (two or three sources, note dates).', 'Find breakouts: search the niche for the last 90 days ordered by views; keep videos from channels under 50,000 subscribers with 3x or more their channel average (the Research tab does this).', 'Check rising demand with YouTube autocomplete (Research tab, Keywords).', 'Score each candidate 1 to 5 on growth, RPM, competition, fit, effort per video, policy risk and watch-hour speed. Weight watch-hour speed and fit highest.', 'Pick one niche and one backup, with evidence.'],
    check: ['At least 5 candidates compared with sources and dates', 'Each RPM given as a range, with the audience country', 'Small channels (under 50K subs) break out in the chosen niche', 'The niche can be made original, not template content', 'No AI persona advice on health, money, law or politics'] },
  { id: 'seo', name: 'Keyword and SEO strategist', job: 'Find what people search and turn it into ideas the channel can win.',
    steps: ['Seed 5 to 10 phrases from the niche. Expand each with autocomplete, adding a to z and "why", "how", "what if".', 'Rank by how many top results come from small channels with strong views (proven demand, low competition).', 'Cluster keywords into 3 to 5 pillars (series), 10+ ideas each.', 'For each idea check the top 5 results: all huge and old means sharpen the angle; small channels ranking means a good target.', 'Save to the idea bank: idea, keyword, angle, pillar, long or Short, priority.'],
    check: ['30+ ideas grouped into pillars', 'Each idea has one main keyword and a clear angle', 'First 10 chosen for low competition plus proven outliers'] },
  { id: 'script', name: 'Scriptwriter', job: 'Write scripts that hold viewers, in your voice, that YouTube sees as original.',
    steps: ['Watch 2 or 3 outliers on the topic only to learn what viewers liked. Never copy lines.', 'Research facts from primary or reliable sources; keep a source list per script.', 'Long (8 to 15 min, about 145 words a minute): hook 0-30 s, context up to 1 min, 3 to 5 beats each ending with a small open question, payoff that answers the title, one-line close that leads to the next video.', 'Shorts (30 to 59 s): one fact or question, answer by second 45, last line loops to the first.', 'Mark visuals per line: map moves, labels, B-roll, sound effects.', 'Read it aloud (Writer, Listen). Cut AI-sounding words. Check names, dates and numbers.'],
    check: ['Title promise answered in the script', 'Hook under 30 seconds, no "welcome back" or channel intro', 'Every fact has a source', 'A visual cue every 5 to 10 seconds', 'Original angle or opinion stated at least once'] },
  { id: 'pack', name: 'Title and thumbnail designer', job: 'Make people click, honestly.',
    steps: ['Write 10 titles under 60 characters: question, contrast, number, "why", "how", curiosity gap. Keyword near the front when natural.', 'Compare your best 5 with the top 10 outliers; keep the clearer, more surprising promises.', 'Thumbnail: one focal subject, 3 words or fewer, high contrast, readable on a phone. Map channels: a bold map, one highlighted country or line, short label.', 'Check it at phone size beside rivals (Thumbnail tab, Phone check).', 'Prepare 2 or 3 title and thumbnail pairs for YouTube Test & Compare.'],
    check: ['Title and thumbnail tell one story together without repeating each other', 'No clickbait the video does not pay off', 'Readable at phone size', '2 to 3 variants ready'] },
  { id: 'edit', name: 'Editor and producer', job: 'Turn the script into a finished video in this app. Voiceover plus sound effects only.',
    steps: ['Voice: generate each scene with the neural voice, or record your own, or import audio. Approve the voice on one paragraph first.', 'Build the video from the script (Writer, Build video), then refine in the Studio.', 'Maps and visuals: fly to countries, highlights, routes, labels, counters, chapter cards; a new picture every 1.5 to 3 seconds on Shorts, 3 to 7 on long.', 'Sound effects at each cut and reveal (whoosh, pop, thud, tick), about 6 dB under the voice.', 'Captions on Shorts.', 'Preview, then export. The exporter levels loudness to -14 LUFS.', 'Cut 2 or 3 vertical Shorts from each long video, each with its own hook.'],
    check: ['Voice approved on a test paragraph', 'Visual change every 3 to 7 seconds; captions on Shorts', 'No music; effects under the voice', 'Loudness about -14 LUFS, peak under -1.5 dB', 'Every image and sound has a free licence noted', 'Realistic AI scenes noted for the synthetic content label'] },
  { id: 'upload', name: 'Upload manager', job: 'Get the file onto YouTube with full metadata through the free YouTube Data API, after your yes.',
    steps: ['Package: title, description (hook in the first 2 lines, chapters, sources, disclosures), tags, category 27 Education, playlist, thumbnail, made for kids no, synthetic content answer, privacy and time.', 'Check the package in the Queue and press Upload or Schedule.', 'Scheduled videos upload as private with a publish time; YouTube publishes them even when your phone is off.', 'Thumbnail and playlist are set right after the upload.', 'If your Google Cloud project is not yet audited, videos stay private: switch them to public in YouTube Studio.'],
    check: ['Title, description, chapters, tags, hashtags ready', 'Thumbnail 1280x720 under 2 MB', 'Playlist chosen', 'Made for kids and synthetic content answered', 'Privacy and time chosen', 'You checked this exact package'] },
  { id: 'analytics', name: 'Analytics reviewer', job: 'Learn from every upload and change the next one.',
    steps: ['Check each video 48 hours, 7 days and 28 days after upload, and the channel weekly (Analytics tab).', 'Click-through rate (YouTube Studio): under 3% means packaging; 5% to 10% is healthy for a new channel.', 'Average view duration and retention: a drop in the first 30 s means the hook; a mid-video cliff means a slow beat.', 'Traffic sources: search vs browse vs suggested vs Shorts feed.', 'Write 3 actions for the next video: one packaging, one script, one topic.', 'Track progress to the YPP bar.'],
    check: ['One row per video: views, average view duration, subs gained', '3 actions written and carried into the next script', 'YPP progress updated'] },
  { id: 'money', name: 'Monetization manager', job: 'Get the first real money as early as possible, then grow it. Ads are one path and usually not the first.',
    steps: ['Sell a service the channel shows off (days): map animations, AI UGC, short-form editing for brands. Contact line in the description and About.', 'Affiliate links (week 1, small): tools used in the video. Check each program pays to your country and payout method (Payoneer, Wise or bank). Disclose links.', 'Digital products (weeks): templates, map packs, guides.', 'Sponsorships (usually after 5K to 10K subs): read rival descriptions for sponsors; prepare a one-page media kit.', 'Fan funding (500 subs, 3,000 hours or 3M Shorts views).', 'YPP ad revenue. Long videos with strong retention reach watch hours fastest.'],
    check: ['At least one non-ad path live from week 1', 'Affiliate programs checked for your country and payouts', 'Earnings shown as low, middle, high with the RPM source and date', 'YPP date and bar noted'] },
];

export const NICHES = [
  { n: 'Map-animated history and geography explainers', growth: 'Top new-channel niche (32 new channels, median 9,300 views/day, autotube 21 Dec 2026); 29 of 40 new history channels broke out (CookStudio)', rpm: '$2.5-$4.3 measured; about $5.50 estimate', comp: 'Medium-high; animated maps are your edge', effort: 'Medium', risk: 'Low', first: 'Services in days; YPP 3-9 months' },
  { n: 'Sleep documentaries (calm narrated history, 1-3 h)', growth: '24 of 38 new channels broke out (CookStudio, 28 Nov)', rpm: '$9.1-$18 middle half', comp: 'Medium', effort: 'Low per minute', risk: 'Medium if narration is templated', first: 'Best watch-hour engine' },
  { n: 'AI and tech stories, AI tools explained', growth: 'Breakouts at 16.5x channel average (Returbe, 4 Dec)', rpm: 'About $8 estimate; $2.33 measured tech median', comp: 'High', effort: 'Medium', risk: 'Medium (repeated tutorials)', first: 'Affiliate links from week 1' },
  { n: 'Mythology, folklore, ancient civilizations', growth: '25 of 29 new channels broke out (CookStudio)', rpm: '$2.6-$6.6', comp: 'Medium', effort: 'Medium', risk: 'Low', first: 'YPP path like maps' },
  { n: 'True crime and mysteries', growth: '29 of 40 breakouts (CookStudio)', rpm: '$3.4-$6.7', comp: 'High', effort: 'High', risk: 'Medium (graphic detail limits ads)', first: 'Slow' },
  { n: 'Beauty and skincare science', growth: 'Slow, 0.4% a month (Returbe)', rpm: '$3-$9 estimate', comp: 'High', effort: 'Low', risk: 'AI persona skin advice not monetized', first: 'Client portfolio' },
  { n: 'Facts and "what if" Shorts', growth: 'Huge Shorts views (Veedio, 22 Dec)', rpm: 'Shorts pay 3%-14% of long-form RPM', comp: 'Very high', effort: 'Low', risk: 'Medium (templated)', first: 'Funnel only' },
  { n: 'Personal finance', growth: 'Slow, 0.4% a month (Returbe)', rpm: '$12-$14 estimate', comp: 'High', effort: 'High', risk: 'High for AI narrators giving advice', first: 'Not for a new channel' },
];
export const NICHE_SOURCES = 'Sources read 26 Dec 2026: AIR Media-Tech via ReachMath, TubeMind, autotube, CookStudio 2026 and 2027 reports, Returbe, FameX, Veedio, YouTube Help (YPP and monetization policy).';

export const TIPS = {
  'Business stories (two friends)': [
    'One company per video, and one question that friend B asks at the start and friend A answers at the end.',
    'B asks what the viewer wonders; A explains. Switch speaker every one to three lines.',
    'Every number gets a source: the company\'s own annual report or investor page for money, a news report for events. Mark anything unchecked with [check].',
    'Say "reported" or "according to" for claims you cannot prove, and never present a rumour as fact.',
    'Shorts: one surprising fact, 35 to 45 seconds, with the last line looping back to the first.',
    'Long videos: before, the problem, the bet, a surprise near minute 3, the growth, a second surprise near minute 6, today, the lesson.',
  ],
  'Hooks and retention': [
    'The first frame is already the subject and already moving. No logo, no greeting.',
    'Say a claim or question before second 5; answer it only at the end.',
    'One idea at a time: one thing lights up, holds, then the next.',
    'A new picture every 1.5 to 3 seconds on Shorts, every 3 to 7 seconds on long videos.',
    'The voice drives the picture: show a country on the word that names it; count a number up as it is said.',
    'Long videos: 5 to 8 chapters of 60 to 90 seconds, a surprise near minutes 3 and 6, the basic answer within 30 seconds.',
    'The last line returns to the first, so Shorts loop.',
    'Shorts: 30 to 50 seconds, one idea, no end card.',
    'End each beat with a small open question that pulls into the next.',
    'Never open with "welcome back", "in today\'s video" or a channel intro.',
  ],
  'Map videos': [
    'Dark map, 2 or 3 bright colours with meaning; flags inside countries for "who is who".',
    'White flash, then fill; raise the hero country with a shadow; rolling year counter for time.',
    'Use real borders (Natural Earth). Viewers correct wrong borders in the comments.',
    'Draw historical borders correctly for the year (for example Crimea with Ukraine in 1991).',
    'Colour grade by chapter: sepia for old times, red for crisis, cold for decline, dark for the end.',
    'History on the map beats geography facts; current politics tends to do worse.',
    'A flag stretched over a country wider than the screen turns into stripes: use a colour instead.',
    'Do not zoom past about 7 on a huge country; the screen fills with one colour.',
  ],
  'Scripts': [
    'About 145 words a minute for long videos, 160 to 170 for Shorts.',
    'Write numbers as spoken ("thirty five", "the eleventh of March").',
    'Short sentences. Say "you".',
    'Check every date and number in two sources; keep a sources list.',
    'State your own angle or opinion at least once; that is what makes it original.',
    'Long recipe: hook (2 lines), scale of the thing, basic answer plus bigger question plus tease, 6 to 8 chapters, aftermath, today, question for comments.',
    'Short recipe: strange true sentence, question, 3 to 5 fast beats, payoff number or name, question that loops back.',
  ],
  'Packaging': [
    'Titles under 60 characters; keyword near the front when natural.',
    'Thumbnail: one big familiar shape, 1 to 3 words, readable at phone size.',
    'Title and thumbnail say different parts of the same story.',
    'Score each title 1-10 on clear promise, curiosity, search words, length, fit with thumbnail, rival overlap.',
    'Make 3 thumbnails from clean frames and test them with Test & Compare.',
    'Description: first two lines say what the viewer learns and include the search words; then chapters, sources, credits, 3 hashtags.',
    'Tags carry little weight: a few only.',
  ],
  'Sound': [
    'Pop on each reveal, thud when a country is raised, ticks on a rolling date or counter.',
    'Whoosh on big camera moves and chapter cards, with a low impact under the chapter card.',
    'Riser under a route line; flutter for a flag swap.',
    'Effects about 6 dB under the voice. No music.',
  ],
  'Publishing and analytics': [
    'Post at your chosen slot; after 3 videos, choose times from your own analytics.',
    'Judge each video after 3 days and write the lesson down.',
    'Under 3% click-through rate means packaging, not the video.',
    'A drop in the first 30 seconds means the hook.',
    'Long videos with strong retention reach watch hours fastest; sleep-length editions need far fewer views per hour.',
  ],
  'Dawn Brief format': [
    'Same format every day: a 60-second recap of Dawn highlights with an on-screen 60-second timer.',
    'Smooth soft transitions, no harsh sounds.',
    'English with Urdu, an editorial word of the day, a map or graph where it fits.',
    'Pitch at PPSC and FPSC level; exam-paper style; name the source of each part.',
    'End with "join my WhatsApp channel English with Zaheer".',
  ],
};

export const HOOKS = {
  question: ['Why does {topic} look like this?', 'What if {topic} never happened?', 'How did {topic} really start?', 'Why does nobody talk about {topic}?'],
  surprise: ['This is the strangest {topic} on Earth.', '{Topic} should not exist. But it does.', 'In {year}, {topic} changed overnight.', 'Almost everything you know about {topic} is wrong.'],
  number: ['{n} facts about {topic} in under a minute.', '1 map that explains {topic}.', 'In {n} days, {topic} changed forever.'],
  story: ['On {date}, something happened that changed {topic} forever.', 'It started with one decision about {topic}.', 'Nobody expected {topic} to end like this.'],
  contrast: ['{topic} is tiny. Its story is not.', 'Everyone looks at {a}. The real story is {b}.'],
};

// Business-story hooks and titles (Dollar by Dollar style): only {topic}, so no invented dates or numbers.
export const HOOKS_BIZ = {
  money: ['{Topic} makes most of its money from something you never see.', '{Topic} loses money on purpose. And it works.', 'One decision made {topic} worth billions.'],
  question: ['How does {topic} actually make money?', 'Why is {topic} so cheap, and who pays for it?', 'Why did {topic} almost go bankrupt?'],
  story: ['It started in one small place, with almost no money.', 'Everyone said {topic} would fail. They were wrong.', 'The founders of {topic} made one strange bet.'],
  contrast: ['You think {topic} sells products. It sells something else.', '{Topic} looks simple. The business behind it is not.'],
};
export const TITLE_PATTERNS_BIZ = [
  'How {K} Really Makes Money', 'The Genius Business Model of {K}', 'Why {K} Is So Cheap', 'How {K} Became a Billion-Dollar Company',
  'The Rise and Fall of {K}', 'Why {K} Almost Went Bankrupt', 'The Secret Behind {K}', '{K}: The Business Nobody Explains',
  'Why {K} Loses Money on Purpose', 'How {K} Beat Everyone', 'The Real Reason {K} Works', 'What Happened to {K}?',
];
export const TITLE_PATTERNS = [
  'Why {K} Looks Like This', 'How {K} Really Happened', 'The Day {K} Changed Forever', '{K} Explained in {n} Minutes',
  'What If {K} Never Happened?', 'The Strange Story of {K}', '{K}: The Map Nobody Shows You', 'Why Nobody Talks About {K}',
  'How 1 {K} Became {n}', 'The Truth About {K}', '{K} Is Not What You Think', 'The Rise and Fall of {K}',
];

export const SCRIPT_TEMPLATES = {
  long: [
    ['Hook', 'Strange true claim or question about the topic. Promise the payoff.', 'map'],
    ['Scale', 'How big, how many, how long. Make it concrete.', 'counter'],
    ['Basic answer + bigger question', 'Give the short answer, then the question it opens. Tease the ending.', 'text'],
    ['Chapter 1', 'Where it began. End with a small open question.', 'chapter'],
    ['Chapter 2', 'The first turn. End with a small open question.', 'chapter'],
    ['Chapter 3', 'The surprise (around minute 3).', 'chapter'],
    ['Chapter 4', 'The fast part: events in quick order.', 'chapter'],
    ['Chapter 5', 'The second surprise (around minute 6).', 'chapter'],
    ['Aftermath', 'What it left behind.', 'map'],
    ['Today', 'How it looks now, your view on it.', 'map'],
    ['Close', 'Answer the title fully. One question for the comments. One line that leads to the next video.', 'text'],
  ],
  short: [
    ['Strange true sentence', 'One line that stops the scroll.', 'map'],
    ['Question', 'The question the viewer now has.', 'text'],
    ['Beat 1', 'Fast fact with a visual.', 'map'],
    ['Beat 2', 'Fast fact with a visual.', 'map'],
    ['Beat 3', 'Fast fact with a visual.', 'map'],
    ['Payoff', 'The number or name that answers it (by second 45).', 'counter'],
    ['Loop line', 'A question that leads back to the first line.', 'text'],
  ],
  dawn: [
    ['Timer + headline', 'Today\'s top Dawn story in one line (60-second timer starts).', 'text'],
    ['Story 1', 'What happened, why it matters for the exam.', 'text'],
    ['Story 2', 'What happened, why it matters for the exam.', 'map'],
    ['Story 3', 'What happened, why it matters for the exam.', 'text'],
    ['Editorial', 'The editorial\'s main argument in two lines.', 'text'],
    ['Word of the day', 'Editorial word, meaning in English and Urdu, one example sentence.', 'text'],
    ['Close', 'Join my WhatsApp channel English with Zaheer.', 'text'],
  ],
  story: [
    ['Cold open', 'The most surprising number or moment in the story. Start each line with A: or B: so each friend gets their own voice.', 'counter'],
    ['The question', 'The second friend asks what everyone wonders. Promise the answer by the end.', 'text'],
    ['Before', 'Who started it, where, with how little money.', 'chapter'],
    ['The problem', 'What was broken in the market that they saw.', 'chapter'],
    ['The bet', 'The risky choice they made, and what it cost.', 'chapter'],
    ['First surprise', 'The moment it nearly failed or suddenly worked (around minute 3).', 'chapter'],
    ['The growth', 'The fast part: stores, users or sales, year by year.', 'counter'],
    ['Second surprise', 'The twist most people never heard (around minute 6).', 'chapter'],
    ['Today', 'How big it is now, with one number checked in two sources.', 'counter'],
    ['The lesson', 'One business lesson the friends argue about in plain words.', 'text'],
    ['Close', 'Answer the question fully. One question for the comments. Point to the next story.', 'text'],
  ],
  storyShort: [
    ['Hook', 'A: says the most surprising number or fact in one line (first 2 seconds).', 'counter'],
    ['The question', 'B: asks the question every viewer has. Short and natural.', 'text'],
    ['The answer', 'A: gives the real reason in one or two short lines.', 'chapter'],
    ['The twist', 'B: reacts, then A: adds the detail nobody expects.', 'counter'],
    ['Close', 'B: sums it up in one line that loops back to the hook. Ask one question for the comments.', 'text'],
  ],
  compare: [
    ['Smallest first', 'Start with something everyone knows, at real scale.', 'counter'],
    ['Step up', 'The next one, side by side, with its size in numbers.', 'counter'],
    ['Step up', 'Keep growing; one surprising fact per step.', 'counter'],
    ['Step up', 'The one that breaks expectations.', 'counter'],
    ['The giant', 'The biggest, slowly revealed from the bottom up.', 'counter'],
    ['Close', 'One line on what is coming next, and a question for the comments.', 'text'],
  ],
  sleep: [
    ['Soft opening', 'Calm welcome to the story, slow pace, no hook tricks.', 'map'],
    ['Part 1', 'Long, gentle narration of the first era.', 'map'],
    ['Part 2', 'The next era.', 'map'],
    ['Part 3', 'The next era.', 'map'],
    ['Part 4', 'The next era.', 'map'],
    ['Gentle close', 'Slow ending, no call to action.', 'text'],
  ],
};

// Words and phrases that make writing sound machine-made (from the human-writing skill).
export const AI_WORDS = ['delve', 'tapestry', 'testament', 'realm', 'landscape of', 'navigate the', 'in today\'s fast-paced', 'unlock', 'unleash', 'embark', 'journey', 'elevate', 'seamless', 'robust', 'pivotal', 'crucial', 'moreover', 'furthermore', 'in conclusion', 'it is important to note', 'plays a vital role', 'a rich history', 'stands as', 'nestled', 'vibrant', 'bustling', 'ever-evolving', 'game-changer', 'dive into', 'let\'s dive', 'buckle up', 'fascinating', 'intricate', 'myriad', 'showcase', 'underscore', 'foster', 'harness', 'paradigm', 'holistic', 'synergy', 'leverage'];
export const BANNED_OPENERS = ['welcome back', 'in today\'s video', 'hey guys', 'what\'s up guys', 'don\'t forget to subscribe', 'smash that like', 'before we start', 'make sure to like'];

export const DESCRIPTION_TEMPLATE = `{hook}

{question}

Chapters
{chapters}

Sources: {sources}
Credits: borders from Natural Earth (public domain); flags from flag-icons (MIT); voice: {voice}; sound effects made for this video. No music.

{hashtags}`;

export const UPLOAD_DEFAULTS = { categoryId: '27', madeForKids: false, synthetic: false, license: 'youtube', embeddable: true };

export const SFX_RULES = [
  ['Chapter card', 'whoosh + low impact'], ['Big camera move', 'whoosh'], ['Country revealed', 'pop'], ['Country raised', 'thud'],
  ['Rolling date or counter', 'ticks'], ['Pin dropped', 'ping'], ['Route line', 'riser'], ['Flag swap', 'flutter'], ['Big statement', 'impact'],
];

export function earnings({ views = 0, rpmLow = 2.5, rpmHigh = 5.5 }) {
  const mid = (rpmLow + rpmHigh) / 2;
  return { low: views / 1000 * rpmLow, mid: views / 1000 * mid, high: views / 1000 * rpmHigh };
}
export function viewsForHours(hours, avgMinutes) { return Math.ceil(hours * 60 / Math.max(0.1, avgMinutes)); }

// The script shape for a brand: the daily recap for Dawn, the two-friends story for business brands' long videos.
export const templateFor = (ch, fmt) => (/dawn/i.test(ch?.name || '') ? 'dawn' : /business|compan|dollar|startup|founder/i.test(`${ch?.name} ${ch?.niche}`) ? (fmt === 'long' ? 'story' : 'storyShort') : fmt === 'long' ? 'long' : 'short');
export const scenesFor = (ch, fmt, uid) => SCRIPT_TEMPLATES[templateFor(ch, fmt)].map(([n, d, vis]) => ({ id: uid('s_'), vo: '', placeholder: `${n}: ${d}`, visual: vis, sfx: 'none' }));
