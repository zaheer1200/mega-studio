// Finishes a same-tab sign-in when Google or Facebook sends the page back with an access token
// in the address. Runs before the app draws, then removes the token from the address.
import { toast } from './util.js';
import { S, save, byId } from './store.js';

export async function finishSignIn() {
  const h = location.hash.slice(1);
  if (!/(^|&)(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h);
  let pending = null; try { pending = JSON.parse(sessionStorage.getItem('ms-oauth') || 'null'); } catch { /* none */ }
  sessionStorage.removeItem('ms-oauth');
  const back = pending?.back || 'connect';
  history.replaceState(null, '', location.pathname + location.search + '#' + back);
  if (!pending || p.get('state') !== pending.state) { toast('That sign-in did not start here, so it was ignored.', 6000); return null; }
  try {
    if (pending.kind === 'yt') {
      const { acceptGoogleReturn, myChannel } = await import('./youtube.js');
      const tok = await acceptGoogleReturn(p, pending);
      const b = byId('channels', pending.chId); const me = await myChannel(tok);
      if (!me) { toast('That Google account has no YouTube channel. Sign in with the account that owns the channel.', 8000); return pending; }
      if (b) { b.ytChannelId = me.id; b.ytTitle = me.snippet.title; b.stats = { ...(b.stats || {}), subs: +me.statistics?.subscriberCount || 0, updated: new Date().toISOString() }; await save('channels', b); }
      toast(`${b?.name || 'Channel'} is linked to YouTube: ${me.snippet.title}`, 6000);
    } else if (pending.kind === 'gmail') {
      const { acceptGmailReturn } = await import('./gmail.js'); const t = await acceptGmailReturn(p);
      const { saveSettings } = await import('./store.js'); await saveSettings();
      toast(`Gmail connected${t.email ? ' (' + t.email + ')' : ''}. Approval emails can go out now.`, 6000);
    } else if (pending.kind === 'meta') {
      const { acceptMetaReturn } = await import('./meta.js');
      await acceptMetaReturn(p);
      sessionStorage.setItem('ms-resume', JSON.stringify({ platform: pending.want, brandId: pending.brandId }));
      toast('Signed in with Facebook. Pick the account to connect.');
    }
  } catch (e) { toast(e.message, 9000); }
  return pending;
}
export { S };
