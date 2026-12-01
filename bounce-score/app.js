/* Studio UI: load a song (transcribe with Basic Pitch) or a MIDI file, analyse, preview, export MP4. */
{
const V = window.V, MC = window.MusicCore;
const $ = id => document.getElementById(id);
const view = $('view');
const engine = new window.Engine(view);
const PREV = [540, 960];
const st = { notes: [], audio: null, duration: 0, source: 'demo', name: 'Demo — Bach, Prelude in C (BWV 846), bars 1–8', bp: null, bpCache: null, midiExact: false, bpm: 66, offset: 0 };
let actx = null;
const AC = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());

function status(msg, pct) {
  $('status').textContent = msg;
  const bar = $('bar'); if (pct == null) bar.hidden = true; else { bar.hidden = false; bar.value = pct; }
}
const fmt = t => { t = Math.max(0, t); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); };

// ---------------- demo: Bach Prelude in C, bars 1-8 (public domain) ----------------
function demoNotes() {
  const bars = [[60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76],
    [60, 64, 69, 76, 81], [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72]];
  const bpm = 66, s16 = 60 / bpm / 4, out = [];
  bars.forEach((n, bi) => { for (let half = 0; half < 2; half++) {
    const k0 = bi * 16 + half * 8;
    out.push({ p: n[0], k: k0, l: 8, h: 1 }, { p: n[1], k: k0 + 1, l: 7, h: 1 });
    [2, 3, 4, 2, 3, 4].forEach((j, i) => out.push({ p: n[j], k: k0 + 2 + i, l: 1, h: 0 }));
  } });
  return { bpm, notes: out.map(o => ({ p: o.p, t: o.k * s16, d: o.l * s16 * 0.98, b: o.k / 4, bd: o.l / 4, h: o.h, v: 0.7 })) };
}

// ---------------- simple piano synth (for MIDI / demo) ----------------
async function synth(notes, dur) {
  const sr = 44100, len = Math.ceil((dur + 2.5) * sr);
  const oc = new OfflineAudioContext(2, len, sr);
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(oc.destination);
  const bus = oc.createGain(); bus.gain.value = 0.32; bus.connect(comp);
  notes.forEach(n => {
    const f = 440 * Math.pow(2, (n.p - 69) / 12), t0 = n.t, vel = 0.35 + 0.65 * (n.v ?? 0.7);
    const tau = 0.35 + 2.2 * Math.max(0, (96 - n.p) / 60), end = t0 + Math.max(0.08, n.d), rel = 0.18;
    const g = oc.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vel, t0 + 0.004);
    g.gain.setTargetAtTime(vel * 0.25, t0 + 0.004, tau * 0.35); g.gain.setTargetAtTime(0, end, rel / 3);
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(16000, f * 9), t0); lp.frequency.setTargetAtTime(Math.min(9000, f * 3), t0, 0.25);
    const pan = oc.createStereoPanner(); pan.pan.value = Math.max(-0.6, Math.min(0.6, (n.p - 64) / 40));
    g.connect(lp); lp.connect(pan); pan.connect(bus);
    [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]].forEach(([m, a]) => {
      if (f * m > 18000) return;
      const o = oc.createOscillator(); o.frequency.value = f * m * (1 + 0.0004 * m * m); o.detune.value = (m % 2 ? 1 : -1) * 2;
      const ga = oc.createGain(); ga.gain.value = a; o.connect(ga); ga.connect(g); o.start(t0); o.stop(end + rel * 4);
    });
  });
  return oc.startRendering();
}

// ---------------- analysis ----------------
function analyze(rebuildOnly) {
  const notes = st.notes;
  if (!notes.length) { status('No notes found. Try a higher sensitivity, or a MIDI file.'); return; }
  const num = +$('ts').value.split('/')[0], den = +$('ts').value.split('/')[1];
  if (!st.midiExact) {
    if ($('bpmAuto').checked || !rebuildOnly) {
      const ons = [], w = [];
      const s = notes.slice().sort((a, b) => a.t - b.t);
      s.forEach(n => { if (!ons.length || n.t - ons[ons.length - 1] > 0.04) { ons.push(n.t); w.push(n.v ?? 0.7); } else w[w.length - 1] += 0.3; });
      if ($('bpmAuto').checked) { const est = MC.estimateTempo(ons, w); st.bpm = est.bpm; st.offset = est.offset; $('bpm').value = st.bpm; $('off').value = st.offset.toFixed(3); }
    }
    st.bpm = +$('bpm').value || st.bpm; st.offset = +$('off').value || 0;
    notes.forEach(n => { n.b = (n.t - st.offset) * st.bpm / 60; n.bd = n.d * st.bpm / 60; });
  } else { $('bpm').value = Math.round(st.bpm * 10) / 10; }
  if (!st.handsFixed) MC.splitHands(notes, $('split').value);
  const key = $('key').value === 'auto' ? MC.estimateKey(notes) : { fifths: +$('key').value, name: MC.keyName(+$('key').value) };
  const events = MC.buildEvents(notes, { num, den, fifths: key.fifths });
  st.score = { notes, bpm: st.bpm, num, den, fifths: key.fifths, events, duration: st.duration };
  engine.build(st.score);
  $('stats').innerHTML = '';
  [['Notes', notes.length], ['Tempo', st.bpm + ' bpm'], ['Key', key.name], ['Bars', events.bars], ['Length', fmt(st.duration)]]
    .forEach(([k, v]) => { const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('b'); b.textContent = v; d.append(a, b); $('stats').append(d); });
  $('scrub').max = st.duration; draw(cur());
}

// ---------------- loading ----------------
async function loadDemo() {
  stop(); const d = demoNotes();
  st.notes = d.notes; st.midiExact = true; st.handsFixed = true; st.bpm = d.bpm; st.offset = 0; st.source = 'demo';
  st.duration = Math.max(...d.notes.map(n => n.t + n.d)) + 1.2; st.name = 'Demo — Bach, Prelude in C (BWV 846), bars 1–8';
  $('ts').value = '4/4'; $('key').value = 'auto'; $('srcName').textContent = st.name; $('sens').disabled = true;
  analyze(); status('Rendering the piano sound…');
  st.audio = await synth(st.notes, st.duration); status('Demo loaded. Press play, or load your own song.');
}

async function loadMidi(file) {
  stop(); status('Reading MIDI…');
  const midi = new V.Midi(await file.arrayBuffer()), ppq = midi.header.ppq;
  const tracks = midi.tracks.filter(t => t.notes.length && t.channel !== 9);
  const notes = [];
  tracks.forEach((tr, ti) => tr.notes.forEach(n => notes.push({ p: n.midi, t: n.time, d: n.duration, b: n.ticks / ppq, bd: n.durationTicks / ppq, v: n.velocity, tr: ti })));
  if (!notes.length) { status('That MIDI file has no notes.'); return; }
  st.handsFixed = false;
  if (tracks.length === 2) {
    const mean = i => { const a = notes.filter(n => n.tr === i); return a.reduce((s, n) => s + n.p, 0) / a.length; };
    const rh = mean(0) >= mean(1) ? 0 : 1; notes.forEach(n => n.h = n.tr === rh ? 0 : 1); st.handsFixed = true;
  }
  st.notes = notes; st.midiExact = true;
  st.bpm = midi.header.tempos.length ? midi.header.tempos[0].bpm : 120; st.offset = 0;
  const ts = midi.header.timeSignatures[0]; if (ts) { const v = ts.timeSignature.join('/'); if ([...$('ts').options].some(o => o.value === v)) $('ts').value = v; }
  st.duration = Math.max(...notes.map(n => n.t + n.d)) + 1.5; st.source = 'midi'; st.name = file.name;
  $('srcName').textContent = file.name; $('sens').disabled = true;
  analyze(); status('Rendering the piano sound…');
  st.audio = await synth(notes, st.duration);
  status(`Loaded ${notes.length} notes from MIDI (exact timing). ${st.handsFixed ? 'Hands taken from its two tracks.' : 'Hands split by register.'}`);
}

let bpModel = null;
async function loadSong(file) {
  stop(); status('Decoding audio…', 0);
  const buf = await AC().decodeAudioData(await file.arrayBuffer());
  st.audio = buf; st.duration = buf.duration; st.name = file.name; $('srcName').textContent = file.name;
  // resample to 22050 Hz mono for Basic Pitch
  const oc = new OfflineAudioContext(1, Math.ceil(buf.duration * 22050), 22050);
  const src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start();
  const mono = (await oc.startRendering()).getChannelData(0);
  status('Loading the transcription model…', 2);
  if (!bpModel) { try { await V.tf.setBackend('webgl'); } catch (e) { await V.tf.setBackend('cpu'); } const raw = atob(window.BP_WEIGHTS), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    const art = Object.assign({}, window.BP_MODEL, { weightData: u8.buffer });
    bpModel = new V.BasicPitch(V.tf.loadGraphModel(V.tf.io.fromMemory(art))); }
  const frames = [], onsets = [], contours = [];
  const t0 = performance.now();
  await bpModel.evaluateModel(mono, (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
    p => { const el = (performance.now() - t0) / 1000; status(`Transcribing notes… ${Math.round(p * 100)}%` + (p > 0.05 ? ` · about ${Math.max(1, Math.round(el / p - el))} s left` : ''), 2 + p * 96); });
  st.bpCache = { frames, onsets, contours };
  st.midiExact = false; st.handsFixed = false; st.source = 'audio'; $('sens').disabled = false; $('bpmAuto').checked = true;
  notesFromCache(); analyze();
  status(`Transcribed ${st.notes.length} notes. Check tempo and time signature below — they set how the notes are written.`);
}
function notesFromCache() {
  const { frames, onsets, contours } = st.bpCache, s = +$('sens').value;   // 0..1
  const onT = 0.75 - s * 0.5, frT = 0.5 - s * 0.32;
  const ev = V.noteFramesToTime(V.addPitchBendsToNoteEvents(contours, V.outputToNotesPoly(frames, onsets, onT, frT, 5)));
  st.notes = ev.filter(n => n.pitchMidi >= 21 && n.pitchMidi <= 108 && n.durationSeconds > 0.03)
    .map(n => ({ p: n.pitchMidi, t: n.startTimeSeconds, d: n.durationSeconds, v: Math.min(1, n.amplitude * 1.4) }))
    .sort((a, b) => a.t - b.t);
}
async function useAsSoundtrack(file) {
  stop(); status('Decoding audio…');
  st.audio = await AC().decodeAudioData(await file.arrayBuffer());
  st.duration = Math.max(st.duration, st.audio.duration); $('scrub').max = st.duration;
  status('Soundtrack replaced. If notes and sound drift, adjust Sync.');
}

function onFile(file, mode) {
  if (!file) return;
  const isMidi = /\.(mid|midi)$/i.test(file.name) || /midi/.test(file.type);
  const run = mode === 'track' ? useAsSoundtrack(file) : isMidi ? loadMidi(file) : loadSong(file);
  run.catch(e => { console.error(e); status('Could not read that file: ' + (e.message || e)); });
}

// ---------------- playback ----------------
let playing = false, srcNode = null, startCtx = 0, startPos = 0, raf = 0;
const cur = () => playing ? Math.min(st.duration, AC().currentTime - startCtx + startPos) : +$('scrub').value;
function draw(t) { engine.renderAt(t); $('time').textContent = fmt(t) + ' / ' + fmt(st.duration); }
function play() {
  if (!st.audio) return;
  const ctx = AC(); ctx.resume();
  startPos = +$('scrub').value; if (startPos >= st.duration - 0.05) startPos = 0;
  srcNode = ctx.createBufferSource(); srcNode.buffer = st.audio; srcNode.connect(ctx.destination);
  startCtx = ctx.currentTime + 0.05; srcNode.start(startCtx, startPos);
  playing = true; $('play').textContent = 'Pause'; $('play').setAttribute('aria-pressed', 'true');
  const loop = () => { const t = cur(); $('scrub').value = t; draw(t); if (t >= st.duration) { stop(); return; } raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}
function stop() {
  if (srcNode) { try { srcNode.stop(); } catch (e) {} srcNode = null; }
  if (playing) $('scrub').value = cur();
  playing = false; cancelAnimationFrame(raf); $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false');
}

// ---------------- export ----------------
let lastExport = null;
async function pickVideoCodec(W, H, fps) {
  const cands = ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.640028', 'avc1.4D0034', 'avc1.42E034'];
  for (const codec of cands) {
    const cfg = { codec, width: W, height: H, bitrate: Math.round(W * H * fps * 0.16), framerate: fps, avc: { format: 'avc' } };
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return cfg; } catch (e) {}
  }
  return null;
}
async function exportVideo() {
  if (!('VideoEncoder' in window)) { status('This browser cannot encode video. Use Chrome or Edge on a computer.'); return; }
  stop();
  const [W, H] = $('size').value.split('x').map(Number), fps = +$('fps').value;
  let t0 = 0, t1 = st.duration;
  if ($('range').value === 'custom') { t0 = Math.max(0, +$('r0').value || 0); t1 = Math.min(st.duration, +$('r1').value || st.duration); }
  if ($('range').value === '30') t1 = Math.min(st.duration, 30);
  if (t1 - t0 < 0.5) { status('The export range is too short.'); return; }
  const vcfg = await pickVideoCodec(W, H, fps);
  if (!vcfg) { status('H.264 encoding is not available in this browser at that size. Try 720×1280.'); return; }
  $('exp').disabled = true; $('save').hidden = true; $('result').hidden = true;
  // audio: resample the range to 48 kHz stereo
  let acfg = null, abuf = null;
  if (st.audio) {
    const n = Math.ceil((t1 - t0) * 48000), oc = new OfflineAudioContext(2, n, 48000);
    const s = oc.createBufferSource(); s.buffer = st.audio; s.connect(oc.destination); s.start(0, t0, t1 - t0);
    abuf = await oc.startRendering();
    for (const c of [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }]) {
      const cfg = { codec: c.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) { acfg = { cfg, mux: c.mux }; break; } } catch (e) {}
    }
  }
  const target = new V.ArrayBufferTarget();
  const muxer = new V.Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset',
    video: { codec: 'avc', width: W, height: H, frameRate: fps },
    audio: acfg ? { codec: acfg.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined });
  let err = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => err = e });
  venc.configure(vcfg);
  if (acfg) {
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => err = e });
    aenc.configure(acfg.cfg);
    const L = abuf.getChannelData(0), R = abuf.getChannelData(1), CH = 1024;
    for (let i = 0; i < abuf.length; i += CH) {
      const n = Math.min(CH, abuf.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n), 0); d.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data: d });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush();
  }
  engine.setSize(W, H);
  const N = Math.round((t1 - t0) * fps), tStart = performance.now();
  try {
    for (let f = 0; f < N; f++) {
      if (err) throw err;
      engine.renderAt(t0 + f / fps);
      const vf = new VideoFrame(view, { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: f % (fps * 2) === 0 }); vf.close();
      while (venc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 1));
      if (f % 6 === 0) { const el = (performance.now() - tStart) / 1000, p = (f + 1) / N; status(`Exporting frame ${f + 1} of ${N} · about ${Math.max(1, Math.round(el / p - el))} s left`, p * 100); await new Promise(r => setTimeout(r, 0)); }
    }
    await venc.flush(); muxer.finalize();
    lastExport = new Blob([target.buffer], { type: 'video/mp4' });
    const name = (st.name || 'score').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'score';
    lastExport.fname = `${name} - bounce score ${W}x${H}.mp4`;
    status(`Video ready: ${(lastExport.size / 1048576).toFixed(1)} MB, ${fmt(t1 - t0)} at ${fps} fps.`);
    $('result').src = URL.createObjectURL(lastExport); $('result').hidden = false;
    $('save').hidden = false;
  } catch (e) { console.error(e); status('Export failed: ' + (e.message || e)); }
  engine.setSize(...PREV); draw(+$('scrub').value); $('exp').disabled = false;
}
async function saveExport() {
  if (!lastExport) return;
  try {
    const dl = window.claude ? await window.claude.use('downloads') : null;
    if (!dl) { status('Saving is not available in this view. Right-click the preview video and choose “Save video as…”.'); return; }
    await dl.save({ filename: lastExport.fname, data: lastExport });
    status('Saved ' + lastExport.fname);
  } catch (e) { status(e && e.code === 'declined' ? 'Save cancelled.' : 'Could not save: ' + (e.message || e.code || e)); }
}
window.studio = { st, engine, exportVideo, loadSong, loadMidi, loadDemo, analyze, draw };

// ---------------- wiring ----------------
$('fileSong').addEventListener('change', e => onFile(e.target.files[0]));
$('fileTrack').addEventListener('change', e => onFile(e.target.files[0], 'track'));
$('demo').addEventListener('click', () => loadDemo());
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => onFile(e.dataTransfer.files[0]));
$('play').addEventListener('click', () => playing ? stop() : play());
$('scrub').addEventListener('input', () => { if (playing) { stop(); } draw(+$('scrub').value); });
['ts', 'key', 'split'].forEach(id => $(id).addEventListener('change', () => analyze(true)));
['bpm', 'off'].forEach(id => $(id).addEventListener('change', () => { $('bpmAuto').checked = false; analyze(true); }));
$('bpmAuto').addEventListener('change', () => analyze(true));
$('sens').addEventListener('change', () => { if (st.bpCache) { notesFromCache(); analyze(true); status(`${st.notes.length} notes at this sensitivity.`); } });
const live = { rh: 'rh', lh: 'lh', bloom: 'bloom', light: 'light', sync: 'sync', yaw: 'yaw', elev: 'elev', dist: 'dist', arc: 'arc' };
Object.keys(live).forEach(id => $(id).addEventListener('input', () => {
  const el = $(id); engine.settings[live[id]] = el.type === 'color' ? el.value : +el.value;
  engine.applyColors(); if (!playing) draw(+$('scrub').value);
}));
$('beatW').addEventListener('change', () => { engine.settings.beatW = +$('beatW').value; analyze(true); });
$('kbd').addEventListener('change', () => { engine.settings.keyboard = $('kbd').checked; engine.setSize(...PREV); draw(+$('scrub').value); });
$('range').addEventListener('change', () => { $('custom').hidden = $('range').value !== 'custom'; });
$('exp').addEventListener('click', exportVideo);
$('save').addEventListener('click', saveExport);
document.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); playing ? stop() : play(); } });
for (let p = 48; p <= 72; p += 1) { if ([48, 53, 55, 57, 59, 60, 62, 64, 65, 67, 72].includes(p)) { const o = document.createElement('option'); o.value = p; o.textContent = 'Right hand from ' + ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][p % 12] + (Math.floor(p / 12) - 1); $('split').append(o); } }
const KEYS = [[-6, 'G♭ / E♭m'], [-5, 'D♭ / B♭m'], [-4, 'A♭ / Fm'], [-3, 'E♭ / Cm'], [-2, 'B♭ / Gm'], [-1, 'F / Dm'], [0, 'C / Am'], [1, 'G / Em'], [2, 'D / Bm'], [3, 'A / F♯m'], [4, 'E / C♯m'], [5, 'B / G♯m'], [6, 'F♯ / D♯m']];
KEYS.forEach(([f, n]) => { const o = document.createElement('option'); o.value = f; o.textContent = n; $('key').append(o); });

engine.setSize(...PREV);
(document.fonts ? document.fonts.load('64px NotoMusic', '\u{1D11E}♯') : Promise.resolve()).catch(() => {}).then(() => loadDemo()).catch(e => { console.error(e); status('Startup error: ' + e.message); });
}
