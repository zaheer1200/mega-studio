// Vercel function: https://<your-project>.vercel.app/api/mcp?k=<your key>
// The key is the MCP_KEY you set in Vercel (Mega Studio makes one for you: Settings > Cloud and Claude).
import crypto from 'node:crypto';
import { handle } from '../cloud/mcp.mjs';

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export default async function handler(req, res) {
  const key = (process.env.MCP_KEY || '').trim();
  if (!key || key.length < 24) return res.status(503).json({ error: 'Mega Studio for Claude is not set up yet: add MCP_KEY (24 characters or more) in Vercel.' });
  const url = new URL(req.url, 'http://x'); if (!same(url.searchParams.get('k') || '', key)) return res.status(401).json({ error: 'Wrong or missing key' });
  if (req.method !== 'POST') return res.status(405).setHeader('Allow', 'POST').json({ error: 'Use POST' });
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); } }
  const list = Array.isArray(body) ? body : [body];
  const out = (await Promise.all(list.map((m) => handle(m)))).filter(Boolean);
  if (!out.length) return res.status(202).end();
  res.setHeader('Content-Type', 'application/json');
  return res.status(200).send(JSON.stringify(Array.isArray(body) ? out : out[0]));
}
