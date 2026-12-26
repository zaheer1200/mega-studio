// Optional writing helper. Off by default. If you paste your own key for a free AI tier
// (for example Google AI Studio's Gemini key, or any OpenAI-compatible service such as Groq),
// the Writer can draft scripts, titles and descriptions. Everything else works without it.
import { S } from './store.js';
import { HOUSE_RULES, SCRIPT_TEMPLATES } from './knowledge.js';

// Any AI tool can be connected with your own key: Claude, Gemini, OpenAI, Groq, OpenRouter, Mistral,
// DeepSeek, Together, xAI, a model running on this computer (Ollama, LM Studio) or any OpenAI-compatible service.
// Keys stay on this device, are left out of backups, and are sent only to the service they belong to.
export const AI_KINDS = {
  anthropic: { label: 'Claude (Anthropic)', proto: 'anthropic', base: 'https://api.anthropic.com/v1', model: 'claude-opus-5-6', keyUrl: 'https://platform.claude.com/settings/keys', note: 'Paid per use. Claude Opus 5.6 keeps requests for 30 days under Anthropic\'s usual data rules.' },
  gemini: { label: 'Google Gemini', proto: 'gemini', model: 'gemini-2.5-flash', keyUrl: 'https://aistudio.google.com/apikey', note: 'Has a free tier.' },
  openai: { label: 'OpenAI (ChatGPT models)', proto: 'openai', base: 'https://api.openai.com/v1', model: '', keyUrl: 'https://platform.openai.com/api-keys', note: 'Paid per use. Type the model name you want.' },
  groq: { label: 'Groq', proto: 'openai', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys', note: 'Has a free tier and is very fast.' },
  openrouter: { label: 'OpenRouter (hundreds of models)', proto: 'openai', base: 'https://openrouter.ai/api/v1', model: '', keyUrl: 'https://openrouter.ai/keys', note: 'One key for many models; some are free.' },
  mistral: { label: 'Mistral', proto: 'openai', base: 'https://api.mistral.ai/v1', model: '', keyUrl: 'https://console.mistral.ai/api-keys', note: '' },
  deepseek: { label: 'DeepSeek', proto: 'openai', base: 'https://api.deepseek.com/v1', model: '', keyUrl: 'https://platform.deepseek.com/api_keys', note: '' },
  together: { label: 'Together AI', proto: 'openai', base: 'https://api.together.xyz/v1', model: '', keyUrl: 'https://api.together.ai/settings/api-keys', note: '' },
  xai: { label: 'xAI (Grok)', proto: 'openai', base: 'https://api.x.ai/v1', model: '', keyUrl: 'https://console.x.ai', note: '' },
  ollama: { label: 'Ollama on this computer', proto: 'openai', base: 'http://localhost:11434/v1', model: '', noKey: true, note: 'Free and private. Start Ollama with OLLAMA_ORIGINS set to this site.' },
  lmstudio: { label: 'LM Studio on this computer', proto: 'openai', base: 'http://localhost:1234/v1', model: '', noKey: true, note: 'Free and private. Turn on CORS in LM Studio\'s server settings.' },
  custom: { label: 'Other (OpenAI-compatible)', proto: 'openai', base: '', model: '', note: 'Any service with an OpenAI-style /chat/completions address.' },
};
export const aiTools = () => {
  const s = S.settings; if (!Array.isArray(s.aiTools)) s.aiTools = [];
  // Older setups kept one tool in settings.ai: move it into the list once.
  if (!s.aiTools.length && s.ai?.provider && s.ai.provider !== 'none' && s.ai.key) {
    const kind = s.ai.provider === 'gemini' ? 'gemini' : /groq/.test(s.ai.base || 'groq') ? 'groq' : 'custom';
    s.aiTools.push({ id: 'ai_' + Date.now().toString(36), kind, name: AI_KINDS[kind].label, key: s.ai.key, model: s.ai.model, base: s.ai.base || AI_KINDS[kind].base });
  }
  return s.aiTools;
};
const usable = (t) => t && (t.key || AI_KINDS[t.kind]?.noKey) && (t.model || AI_KINDS[t.kind]?.model);
export const activeTool = () => { const l = aiTools(); return l.find((t) => t.id === S.settings.aiActive && usable(t)) || l.find(usable); };
export const aiReady = () => !!activeTool();

async function callTool(t, prompt, { system = '', json = false, maxTokens = 8000 } = {}) {
  const k = AI_KINDS[t.kind] || AI_KINDS.custom; const model = t.model || k.model;
  const base = (t.base || k.base || '').replace(/\/$/, '');
  if (k.proto === 'anthropic') {
    const r = await fetch(base + '/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': t.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system: system + (json ? '\nReply with only the JSON, no other words.' : ''), messages: [{ role: 'user', content: prompt }], output_config: { effort: 'medium' }, fallbacks: 'default' }),
    });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Claude error ${r.status}`);
    if (j.stop_reason === 'refusal') throw new Error('Claude declined this request.');
    return (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  if (k.proto === 'gemini') {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': t.key },
      body: JSON.stringify({ systemInstruction: system ? { parts: [{ text: system }] } : undefined, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: json ? { responseMimeType: 'application/json' } : {} }),
    });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `Gemini error ${r.status}`);
    return j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  }
  if (!base) throw new Error('Add the service address (Base URL) for this AI tool.');
  const r = await fetch(base + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(t.key ? { Authorization: 'Bearer ' + t.key } : {}) },
    body: JSON.stringify({ model, messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
  });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || `AI error ${r.status}`);
  return j.choices?.[0]?.message?.content || '';
}
// Uses the chosen tool first; if it fails (limit reached, service down), tries your other tools in order.
export async function ask(prompt, opts = {}) {
  const first = activeTool();
  if (!first) throw new Error('No AI tool connected. Add one under AI tools, or write by hand with the templates.');
  const order = [first, ...aiTools().filter((t) => t !== first && usable(t))];
  let err;
  for (const t of order) { try { return await callTool(t, prompt, opts); } catch (e) { err = e; if (!opts.fallback && opts.fallback !== undefined) break; } }
  throw err;
}
export async function testTool(t) { const out = await callTool(t, 'Reply with the single word: ready', { maxTokens: 200 }); return out.trim().slice(0, 60) || '(empty reply)'; }
const parseJSON = (t) => { const m = String(t).match(/\{[\s\S]*\}|\[[\s\S]*\]/); return JSON.parse(m ? m[0] : t); };
const rules = () => HOUSE_RULES.map(([a, b]) => `- ${a}: ${b}`).join('\n');

export async function draftScript(video, channel, templateKey) {
  const tpl = SCRIPT_TEMPLATES[templateKey] || SCRIPT_TEMPLATES[video.format === 'long' ? 'long' : 'short'];
  const words = video.format === 'long' ? 1150 : 110;
  const talk = /^story/.test(templateKey || '') ? '\nThis channel is two friends talking. Write each scene as a short exchange, every line starting with "A:" or "B:", one asking what the viewer wonders and one explaining. Put [check] after any number or date you are not sure of, and say "reported" for claims that are not proven.' + (channel?.brand?.nameA && channel?.brand?.nameB ? ` A is ${channel.brand.nameA} and B is ${channel.brand.nameB}; they may call each other by name now and then.` : '') : '';
  const sys = `You are the scriptwriter for the YouTube channel "${channel?.name}" (${channel?.niche}). Channel instructions: ${channel?.instructions}\nHouse rules:\n${rules()}\nWrite natural, plain spoken English with short sentences, numbers written as spoken, "you" voice. Avoid words like delve, tapestry, testament, realm, crucial, moreover. No greetings, no channel intro, no music cues. Check facts; mark any fact you are not sure of with [check].`;
  const prompt = `Write a ${video.format === 'long' ? 'long video (about 8 minutes)' : 'YouTube Short (35-50 seconds)'} script about: "${video.title || video.keyword}".\nAngle: ${video.angle || 'your best original angle'}. Target keyword: ${video.keyword || ''}.\nAbout ${words} words in total. Follow this structure, one scene per part (you may split long parts into several scenes of 1-3 sentences):\n${tpl.map(([n, d]) => `- ${n}: ${d}`).join('\n')}\nReturn JSON: {"scenes":[{"vo":"narration","screen":"1-4 big on-screen words","visual":"map|text|chapter|counter|image","country":"country name to show on the map, if any","country2":"second country for a route, if any","sfx":"whoosh|pop|thud|impact|ping|ticks|riser|soft|none"}],"titles":["10 titles under 60 characters"],"sources":["sources to check"]}`;
  return parseJSON(await ask(prompt + talk, { system: sys, json: true }));
}
export async function draftPackage(video, channel) {
  const vo = video.scenes.map((s) => s.vo).join(' ');
  const prompt = `For this YouTube ${video.format === 'long' ? 'video' : 'Short'} on the channel "${channel?.name}", write: 10 titles under 60 characters (question, contrast, number, why, how, curiosity gap; keyword "${video.keyword}" near the front when natural), a description whose first two lines say what the viewer learns and include the search words, then a question for the comments, then 3 hashtags; 6-10 tags; a pinned comment question; a thumbnail brief (one focal subject, 1-3 words).\nScript: ${vo.slice(0, 6000)}\nReturn JSON {"titles":[],"description":"","tags":[],"pinned":"","thumb":""}`;
  return parseJSON(await ask(prompt, { system: `House rules:\n${rules()}`, json: true }));
}
export async function ideasFor(channel, seeds = '') {
  const prompt = `Suggest 15 original video ideas for the YouTube channel "${channel.name}" (${channel.niche}). ${seeds ? 'Use these trending searches as signals: ' + seeds : ''} Mix Shorts and long videos. Return JSON {"ideas":[{"idea":"","keyword":"","angle":"","format":"short|long"}]}`;
  return parseJSON(await ask(prompt, { system: `Channel instructions: ${channel.instructions}\nHouse rules:\n${rules()}`, json: true })).ideas || [];
}
