// Record: a teleprompter that scrolls your script, with camera, screen or voice recording on the
// same screen (like Loom and Hippo Video, built into the app). Recordings stay on this device.
import { $, esc, toast, download, uid } from '../util.js';
import { S, save, byId } from '../store.js';
import { blobSet } from '../db.js';

let stream = null, rec = null, chunks = [], raf = 0, playing = false, pos = 0, last = 0;
export function destroy() { stopAll(); }
function stopAll() { cancelAnimationFrame(raf); playing = false; try { rec?.state === 'recording' && rec.stop(); } catch { /* ignore */ } stream?.getTracks().forEach((t) => t.stop()); stream = null; }

export async function render(main) {
  const pre = sessionStorage.getItem('ms-prompter'); sessionStorage.removeItem('ms-prompter');
  const vids = S.videos.filter((v) => v.scenes?.length);
  const st = Object.assign({ speed: 40, size: 44, mirror: false }, S.settings.prompter || {});
  main.innerHTML = `<div class="view-head"><div><h1>Record</h1><p class="dim">Read your script from the teleprompter while you record your camera, your screen or just your voice.</p></div></div>
  <div class="rec">
    <div class="rec-stage"><div class="prompter ${st.mirror ? 'mirror' : ''}" id="pr"><div id="prt" style="font-size:${st.size}px"></div></div><div class="guide"></div>
      <video id="cam" autoplay muted playsinline></video><div id="recdot" class="recdot" hidden>REC</div></div>
    <aside class="rec-side card">
      <label class="fld">Script<select id="src"><option value="">Paste my own</option>${vids.map((v) => `<option value="${v.id}" ${v.id === pre ? 'selected' : ''}>${esc(v.title || '(untitled)')}</option>`).join('')}</select></label>
      <textarea id="txt" rows="5" placeholder="Paste or type the words to read"></textarea>
      <div class="kv" style="grid-template-columns:70px 1fr 40px"><span>Speed</span><input type="range" id="spd" aria-label="Teleprompter speed" min="10" max="140" value="${st.speed}"><b id="spv">${st.speed}</b></div>
      <div class="kv" style="grid-template-columns:70px 1fr 40px"><span>Text size</span><input type="range" id="sz" aria-label="Text size" min="24" max="90" value="${st.size}"><b id="szv">${st.size}</b></div>
      <label class="row small"><input type="checkbox" id="mir" ${st.mirror ? 'checked' : ''}> Mirror text (for a glass teleprompter)</label>
      <div class="row"><button class="pri" id="play">Start scrolling</button><button id="top">Back to top</button></div>
      <h3>Record</h3>
      <div class="row"><button id="rcam">Camera</button><button id="rscr">Screen</button><button id="rmic">Voice only</button></div>
      <button class="danger" id="stop" hidden>Stop recording</button>
      <div id="out"></div>
      <p class="dim small">Space starts and pauses the scroll. Recordings stay on this device until you save or download them.</p>
    </aside>
  </div>`;
  const txt = $('#txt'), prt = $('#prt'), pr = $('#pr');
  const load = () => { const v = byId('videos', $('#src').value); if (v) txt.value = v.scenes.map((s) => s.vo).filter(Boolean).join('\n\n'); show(); };
  const show = () => { prt.innerHTML = esc(txt.value || 'Your script appears here.').replace(/\n/g, '<br>'); };
  const keep = () => { S.settings.prompter = { speed: +$('#spd').value, size: +$('#sz').value, mirror: $('#mir').checked }; import('../store.js').then((m) => m.saveSettings()); };
  $('#src').onchange = load; txt.oninput = show; load();
  $('#spd').oninput = (e) => { $('#spv').textContent = e.target.value; keep(); };
  $('#sz').oninput = (e) => { $('#szv').textContent = e.target.value; prt.style.fontSize = e.target.value + 'px'; keep(); };
  $('#mir').onchange = (e) => { pr.classList.toggle('mirror', e.target.checked); keep(); };
  const tick = (t) => { if (!playing) return; const dt = last ? (t - last) / 1000 : 0; last = t; pos += dt * +$('#spd').value; pr.scrollTop = pos; if (pr.scrollTop + pr.clientHeight >= pr.scrollHeight - 2) { playing = false; $('#play').textContent = 'Start scrolling'; return; } raf = requestAnimationFrame(tick); };
  const toggle = () => { playing = !playing; $('#play').textContent = playing ? 'Pause' : 'Start scrolling'; if (playing) { pos = pr.scrollTop; last = 0; raf = requestAnimationFrame(tick); } else cancelAnimationFrame(raf); };
  $('#play').onclick = toggle; $('#top').onclick = () => { pos = 0; pr.scrollTop = 0; };
  main.onkeydown = (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); toggle(); } };
  document.onkeydown = (e) => { if (location.hash.startsWith('#record') && e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); toggle(); } };

  const start = async (kind) => {
    try {
      if (kind === 'screen') {
        const scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
        let mic = null; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { /* no mic */ }
        stream = new MediaStream([...scr.getVideoTracks(), ...(mic ? mic.getAudioTracks() : scr.getAudioTracks())]);
        scr.getVideoTracks()[0].onended = () => finish();
      } else stream = await navigator.mediaDevices.getUserMedia(kind === 'mic' ? { audio: { echoCancellation: true, noiseSuppression: true } } : { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) { return toast(e.name === 'NotAllowedError' ? 'The browser was not allowed to record. Allow the camera, microphone or screen and try again.' : 'Recording could not start: ' + e.message, 7000); }
    $('#cam').srcObject = kind === 'mic' ? null : stream; $('#cam').hidden = kind !== 'cam';
    const types = kind === 'mic' ? ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'] : ['video/mp4;codecs=avc1,mp4a', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = types.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
    chunks = []; rec = new MediaRecorder(stream, mimeType ? { mimeType } : {}); rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); rec.onstop = done; rec.start(1000);
    rec.kind = kind; $('#recdot').hidden = false; $('#stop').hidden = false; ['rcam', 'rscr', 'rmic'].forEach((id) => ($('#' + id).disabled = true));
    if (!playing && txt.value) toggle();
  };
  const finish = () => { try { rec?.state === 'recording' && rec.stop(); } catch { /* ignore */ } };
  const done = async () => {
    const kind = rec.kind; const blob = new Blob(chunks, { type: rec.mimeType || chunks[0]?.type || 'video/webm' });
    stream?.getTracks().forEach((t) => t.stop()); stream = null; $('#cam').srcObject = null; $('#recdot').hidden = true; $('#stop').hidden = true; ['rcam', 'rscr', 'rmic'].forEach((id) => ($('#' + id).disabled = false));
    if (playing) toggle();
    const ext = /mp4/.test(blob.type) ? '.mp4' : kind === 'mic' ? '.webm' : '.webm';
    const url = URL.createObjectURL(blob); const name = `recording-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}${ext}`;
    $('#out').innerHTML = `<div class="card" style="margin-top:10px">${kind === 'mic' ? `<audio src="${url}" controls style="width:100%"></audio>` : `<video src="${url}" controls style="width:100%;border-radius:8px"></video>`}<div class="row" style="margin-top:6px"><button class="sm pri" id="dl">Download</button>${$('#src').value ? '<button class="sm" id="keep">Save with this video</button>' : ''}</div></div>`;
    $('#dl').onclick = () => download(blob, name);
    $('#keep') && ($('#keep').onclick = async () => { const v = byId('videos', $('#src').value); const id = uid('rec_'); await blobSet(id, blob); v.recordings = [...(v.recordings || []), { id, kind, at: Date.now(), type: blob.type }]; await save('videos', v); toast('Saved with the video. In the Studio choose Add, then A recording from Record.', 6000); });
  };
  $('#rcam').onclick = () => start('cam'); $('#rscr').onclick = () => start('screen'); $('#rmic').onclick = () => start('mic'); $('#stop').onclick = finish;
  if (!navigator.mediaDevices?.getDisplayMedia) $('#rscr').hidden = true;
}
