// Two simple, original cartoon friends drawn in the app, for brands that have no pictures yet.
// Each is a PNG with a clear background, sized like a half-body portrait.
const INK = '#1b1b1b';
function friend(kind, shirt, open = false) {
  const c = document.createElement('canvas'); c.width = 400; c.height = 520; const x = c.getContext('2d');
  x.lineWidth = 7; x.strokeStyle = INK; x.lineJoin = 'round'; x.lineCap = 'round';
  const skin = kind === 'A' ? '#f2c38f' : '#b97a4f', hair = kind === 'A' ? '#3b2a20' : '#151515';
  // shirt and shoulders
  x.fillStyle = shirt; x.beginPath(); x.moveTo(40, 520); x.bezierCurveTo(40, 380, 110, 350, 200, 350); x.bezierCurveTo(290, 350, 360, 380, 360, 520); x.closePath(); x.fill(); x.stroke();
  // collar
  x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(160, 352); x.lineTo(200, 400); x.lineTo(240, 352); x.closePath(); x.fill(); x.stroke();
  // neck
  x.fillStyle = skin; x.beginPath(); x.roundRect(172, 290, 56, 70, 14); x.fill(); x.stroke();
  // hair behind the head (B has long curly hair)
  if (kind === 'B') { x.fillStyle = hair; for (const [cx, cy, r] of [[110, 170, 52], [290, 170, 52], [100, 240, 46], [300, 240, 46], [118, 300, 40], [282, 300, 40]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.stroke(); } }
  // head
  x.fillStyle = skin; x.beginPath(); x.ellipse(200, 200, 108, 120, 0, 0, 7); x.fill(); x.stroke();
  // ears
  for (const ex of [92, 308]) { x.beginPath(); x.ellipse(ex, 212, 16, 24, 0, 0, 7); x.fill(); x.stroke(); }
  // hair on top
  x.fillStyle = hair;
  if (kind === 'A') { x.beginPath(); x.ellipse(200, 196, 114, 126, 0, Math.PI * 1.02, Math.PI * 1.98); x.bezierCurveTo(290, 140, 240, 150, 200, 128); x.bezierCurveTo(170, 150, 130, 156, 92, 186); x.closePath(); x.fill(); x.stroke(); }
  else { for (const [cx, cy, r] of [[130, 120, 44], [175, 96, 46], [225, 96, 46], [270, 120, 44], [200, 118, 40]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); } }
  // eyes
  for (const ex of [160, 240]) { x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(ex, 205, 22, 26, 0, 0, 7); x.fill(); x.lineWidth = 5; x.stroke(); x.fillStyle = INK; x.beginPath(); x.arc(ex + 4, 210, 10, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(ex + 8, 205, 3.5, 0, 7); x.fill(); }
  // brows
  x.lineWidth = 7; for (const [a, b] of [[138, 170], [218, 170]]) { x.beginPath(); x.moveTo(a, b + (kind === 'A' ? 2 : 6)); x.quadraticCurveTo(a + 22, b - 8, a + 44, b + 2); x.stroke(); }
  // nose and smile
  x.lineWidth = 5; x.beginPath(); x.moveTo(200, 222); x.quadraticCurveTo(192, 248, 206, 250); x.stroke();
  x.lineWidth = 7; x.fillStyle = '#7a1f1f';
  if (open) { x.beginPath(); x.ellipse(200, 284, 30, 24, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#e86a6a'; x.beginPath(); x.ellipse(200, 296, 16, 8, 0, 0, 7); x.fill(); }
  else { x.beginPath(); x.moveTo(158, 272); x.quadraticCurveTo(200, kind === 'A' ? 312 : 304, 242, 272); x.closePath(); x.fill(); x.stroke(); }
  // cheeks
  x.fillStyle = 'rgba(255,110,110,.35)'; for (const ex of [130, 270]) { x.beginPath(); x.ellipse(ex, 255, 18, 11, 0, 0, 7); x.fill(); }
  return new Promise((res) => c.toBlob(res, 'image/png'));
}
export async function drawnFriends(accent = '#22c55e') {
  return { A: await friend('A', accent), B: await friend('B', '#3b82f6'), Ao: await friend('A', accent, true), Bo: await friend('B', '#3b82f6', true) };
}
// A brand using drawn friends that has synced without its pictures gets them drawn again under the same ids.
export async function ensureDrawnFriends(br, color) {
  if (!br?.charDrawn) return; const { blobGet, blobSet } = await import('./db.js'); const miss = [];
  for (const k of ['A', 'B', 'Ao', 'Bo']) if (br['char' + k] && !(await blobGet(br['char' + k]).catch(() => null))) miss.push(k);
  if (miss.length) { const fr = await drawnFriends(br.accent || color || '#22c55e'); for (const k of miss) await blobSet(br['char' + k], fr[k]); }
}
