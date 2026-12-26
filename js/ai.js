// Optional writing helper. Off by default. If you paste your own key for a free AI tier
// (for example Google AI Studio's Gemini key, or any OpenAI-compatible service such as Groq),
// the Writer can draft scripts, titles and descriptions. Everything else works without it.
import { S } from './store.js';
import { HOUSE_RULES, SCRIPT_TEMPLATES } from './knowledge.js';

export const aiReady = () => S.settings.ai.provider !== 'none' && !!S.settings.ai.key;
export async function ask(prompt, { system = '', json = false } = {}) {
  const a = S.settings.ai;
  if (!aiReady()) throw new Error('No AI key set. Add one in Settings, or write by hand with the templates.');
  if (a.provider === 'gemini') {
    const model = a.model || 'gemini-2.5-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(a.key)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: system ? { parts: [{ text: system }] } : undefined, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: json ? { responseMimeType: 'application/json' } : {} }),
    });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'AI error');
    return j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  }
  const base = (a.base || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
  const r = await fetch(base + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.key },
    body: JSON.stringify({ model: a.model || 'llama-3.3-70b-versatile', messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }], ...(json ? { response_format: { type: 'json_object' } } : {}) }),
  });
  const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'AI error');
  return j.choices?.[0]?.message?.content || '';
}
const parseJSON = (t) => { const m = String(t).match(/\{[\s\S]*\}|\[[\s\S]*\]/); return JSON.parse(m ? m[0] : t); };
const rules = () => HOUSE_RULES.map(([a, b]) => `- ${a}: ${b}`).join('\n');

export async function draftScript(video, channel, templateKey) {
  const tpl = SCRIPT_TEMPLATES[templateKey] || SCRIPT_TEMPLATES[video.format === 'long' ? 'long' : 'short'];
  const words = video.format === 'long' ? 1150 : 110;
  const sys = `You are the scriptwriter for the YouTube channel "${channel?.name}" (${channel?.niche}). Channel instructions: ${channel?.instructions}\nHouse rules:\n${rules()}\nWrite natural, plain spoken English with short sentences, numbers written as spoken, "you" voice. Avoid words like delve, tapestry, testament, realm, crucial, moreover. No greetings, no channel intro, no music cues. Check facts; mark any fact you are not sure of with [check].`;
  const prompt = `Write a ${video.format === 'long' ? 'long video (about 8 minutes)' : 'YouTube Short (35-50 seconds)'} script about: "${video.title || video.keyword}".\nAngle: ${video.angle || 'your best original angle'}. Target keyword: ${video.keyword || ''}.\nAbout ${words} words in total. Follow this structure, one scene per part (you may split long parts into several scenes of 1-3 sentences):\n${tpl.map(([n, d]) => `- ${n}: ${d}`).join('\n')}\nReturn JSON: {"scenes":[{"vo":"narration","screen":"1-4 big on-screen words","visual":"map|text|chapter|counter|image","country":"country name to show on the map, if any","country2":"second country for a route, if any","sfx":"whoosh|pop|thud|impact|ping|ticks|riser|soft|none"}],"titles":["10 titles under 60 characters"],"sources":["sources to check"]}`;
  return parseJSON(await ask(prompt, { system: sys, json: true }));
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
