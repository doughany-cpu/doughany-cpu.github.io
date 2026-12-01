/* Verse Cards Studio - app logic */
{
const $ = id => document.getElementById(id);
const R = new window.VerseRenderer($('view'));
const PREV = [540, 960];
const WAQF = /[ۖ-ۜ]/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
let INDEX = null, P = null, audio = null, peaks = null, actx = null, sel = -1;
const AC = () => actx || (actx = new (window.AudioContext || window.webkitAudioContext)());
const status = (m, pct) => { $('status').textContent = m; const b = $('bar'); if (pct == null) b.hidden = true; else { b.hidden = false; b.value = pct; } };
const fmt = t => { t = Math.max(0, t); return Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0'); };
const DEFAULT_COLORS = ['#F2C14E', '#2EC4A6', '#5AA9F0', '#B48CF2'];

// ---------------- data ----------------
const surahCache = {};
async function getSurah(n) {
  if (surahCache[n]) return surahCache[n];
  const r = await fetch(`data/s/${String(n).padStart(3, '0')}.json`); if (!r.ok) throw new Error('Could not load surah ' + n);
  return (surahCache[n] = await r.json());
}
function weight(ar) {
  const base = ar.replace(/[ً-ٰٟۖ-ۭـ]/g, '').length;
  return 1 + base + 2.6 * (ar.match(/ٓ/g) || []).length + 0.9 * (ar.match(/[ٰۥۦۧ]/g) || []).length + (WAQF.test(ar) ? 1 : 0);
}

async function newProject(n, from, to) {
  const s = await getSurah(n); to = Math.max(from, Math.min(to, s.v.length, from + 14));
  const words = [], translations = {};
  for (let v = from; v <= to; v++) {
    const V = s.v[v - 1]; translations[v] = V.en;
    V.w.forEach((ar, i) => words.push({ ar, gloss: V.g ? V.g[i][0] : '', tr: V.g ? V.g[i][1] : '', verse: v, i, brk: false, start: 0, end: 0 }));
    if (!V.g) words.filter(w => w.verse === v).forEach(w => w.gloss = '');
  }
  defaultBreaks(words);
  const p = { surah: n, from, to, surahAr: s.ar, surahTr: s.tr, words, translations, cats: [], cards: [],
    look: { counter: 'key words', logoText: '', logoImg: null, english: 'gloss', hold: 2.5 } };
  paceTiming(p.words, 1);
  return p;
}
function defaultBreaks(words) {
  words.forEach((w, i) => { w.brk = WAQF.test(w.ar) || !words[i + 1] || words[i + 1].verse !== w.verse; });
  // split long runs into balanced phrases of at most 5 words
  let run = [];
  words.forEach((w, i) => { run.push(i); if (w.brk) { const n = Math.ceil(run.length / 4); if (n > 1) { const per = run.length / n; for (let k = 1; k < n; k++) words[run[Math.round(per * k) - 1]].brk = true; } run = []; } });
}
function paceTiming(words, rate) {
  let t = 0.6;
  words.forEach(w => { const d = (0.22 + 0.075 * weight(w.ar)) / rate; w.start = t; w.end = t + d; t += d + (w.brk ? 0.45 / rate : 0.04); });
}

function prepare() {
  const p = P, words = p.words;
  p.phrases = []; let cur = [];
  words.forEach((w, i) => { cur.push(i); if (w.brk || i === words.length - 1) { p.phrases.push(cur); cur = []; } });
  p.cards.sort((a, b) => a.a - b.a);
  p.cardOfWord = {};
  p.cards.forEach((cd, i) => {
    for (let j = cd.a; j <= cd.b; j++) p.cardOfWord[j] = cd;
    cd.t0 = words[cd.a].start;
    const nx = p.cards[i + 1];
    cd.tFly = Math.max(cd.t0 + 0.55, Math.min(cd.t0 + 2.2, nx ? words[nx.a].start - 0.08 : Infinity));
    cd.iconKey = cd.svg ? 'custom:' + hash(cd.svg) : 'icon:' + (cd.icon || 'medallion');
  });
  const r = p.from === p.to ? `${p.from}` : `${p.from}–${p.to}`;
  p.refLabel = `${p.surahTr.toUpperCase()}  ${p.surah} : ${r}`;
  p.duration = Math.max(audio ? audio.duration : 0, words[words.length - 1].end + (+p.look.hold || 0));
  $('scrub').max = p.duration;
  return Promise.all(p.cards.map(cd => R.loadIcon(cd.iconKey, cd.svg || window.ICONS.svg(cd.icon))));
}
function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

// ---------------- demo: Al-Baqarah 2:177 ----------------
async function loadDemo() {
  P = await newProject(2, 177, 177);
  P.cats = [{ en: 'Faith', ar: 'الإيمان', color: '#F2C14E' }, { en: 'Giving', ar: 'الإنفاق', color: '#2EC4A6' }, { en: 'Worship', ar: 'العبادة', color: '#5AA9F0' }, { en: 'Character', ar: 'الأخلاق', color: '#B48CF2' }];
  const C = (a, b, cat, en, icon) => ({ a, b, cat, en, icon, ar: P.words.slice(a, b + 1).map(w => w.ar).join(' ') });
  P.cards = [C(12, 12, 0, 'Allah', 'star'), C(13, 14, 0, 'The Last Day', 'hourglass'), C(15, 15, 0, 'The angels', 'light'), C(16, 16, 0, 'The Book', 'book'), C(17, 17, 0, 'The prophets', 'sun'),
    C(22, 23, 1, 'Relatives', 'house'), C(24, 24, 1, 'Orphans', 'sprout'), C(25, 25, 1, 'The needy', 'bowl'), C(26, 27, 1, 'The traveller', 'road'), C(28, 28, 1, 'Those who ask', 'ask'), C(29, 30, 1, 'Freeing captives', 'chain'),
    C(31, 32, 2, 'Establishing prayer', 'prayer'), C(33, 34, 2, 'Giving zakah', 'zakah'),
    C(35, 38, 3, 'Keeping promises', 'handshake'), C(39, 41, 3, 'Patience in poverty', 'drop'), C(42, 42, 3, 'Patience in hardship', 'mountain'), C(43, 44, 3, 'Patience in battle', 'shield')];
  P.look.counter = 'qualities';
  audio = null; peaks = null; verseSpans = null;
  await afterLoad('Demo: Al-Baqarah 2:177 with 17 cards. Timing is a reading pace until you add a recitation.');
}
async function afterLoad(msg) {
  $('surah').value = P.surah; $('from').value = P.from; $('to').value = P.to;
  $('counter').value = P.look.counter; $('logoText').value = P.look.logoText; $('english').value = P.look.english; $('hold').value = P.look.hold;
  await prepare(); renderWords(); renderCats(); renderSel(); drawTL(); draw(0); $('scrub').value = 0;
  $('verseRef').textContent = `${P.surahTr} ${P.surah}:${P.from}${P.to > P.from ? '–' + P.to : ''} · ${P.words.length} words`;
  status(msg); updateReciterLink();
}

// ---------------- alignment ----------------
function computePeaks(buf) {
  const d = buf.getChannelData(0), hop = Math.round(buf.sampleRate * 0.01), n = Math.floor(d.length / hop), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) s += d[j] * d[j]; out[i] = Math.sqrt(s / hop); }
  return out;  // RMS per 10 ms
}
let verseSpans = null;   // [{verse, t0, t1}] when one audio file per verse was added
function autoAlign() {
  if (!audio) { paceTiming(P.words, +$('pace').value); return 'Timed at reading pace — no recitation loaded yet.'; }
  const verses = [...new Set(P.words.map(w => w.verse))];
  if (verseSpans && verseSpans.length === verses.length) {
    let K = 0; verseSpans.forEach(sp => { K += alignWords(P.words.filter(w => w.verse === sp.verse), sp.t0, sp.t1); });
    return `Aligned each verse to its own recording (${verses.length} files, ${K} breath groups). Play it back; drag box edges or use Tap to sync to fine-tune.`;
  }
  const K = alignWords(P.words, 0, audio.duration);
  let msg = `Aligned ${P.words.length} words to ${K} breath groups.`;
  if (verses.length > 1) msg += ` This passage has ${verses.length} verses but you added one audio file. If that file only holds the first verse, add one file per verse (select them all together).`;
  return msg + ' Drag box edges or use Tap to sync to fine-tune.';
}
function alignWords(W, tA, tB) {
  const f0 = Math.floor(tA * 100), f1 = Math.min(peaks.length, Math.ceil(tB * 100)), n = f1 - f0;
  const db = Array.from(peaks.subarray(f0, f1), v => 20 * Math.log10(v + 1e-6));
  const sorted = db.slice().sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.1)], top = sorted[Math.floor(n * 0.95)];
  const th = floor + 0.3 * (top - floor);
  let segs = [], inS = false, s0 = 0;
  for (let i = 0; i <= n; i++) { const sp = i < n && db[i] > th; if (sp && !inS) { s0 = i; inS = true; } else if (!sp && inS) { segs.push([s0, i]); inS = false; } }
  const merged = []; segs.forEach(s => { const L = merged[merged.length - 1]; if (L && s[0] - L[1] < 22) L[1] = s[1]; else merged.push(s.slice()); });
  segs = merged.filter(s => s[1] - s[0] > 8);
  const nW = W.length;
  if (!segs.length) segs = [[0, n]];
  while (segs.length > Math.max(1, Math.floor(nW / 2))) { let bi = 0, bg = 1e9; for (let i = 0; i < segs.length - 1; i++) { const g = segs[i + 1][0] - segs[i][1]; if (g < bg) { bg = g; bi = i; } } segs[bi][1] = segs[bi + 1][1]; segs.splice(bi + 1, 1); }
  const w = W.map(o => weight(o.ar));
  const K = segs.length, durs = segs.map(s => (s[1] - s[0]) / 100), totalW = w.reduce((a, b) => a + b, 0), totalD = durs.reduce((a, b) => a + b, 0), rate = totalD / totalW;
  const pref = [0]; w.forEach(x => pref.push(pref[pref.length - 1] + x));
  const bonus = j => (WAQF.test(W[j].ar) || (W[j + 1] && W[j + 1].verse !== W[j].verse)) ? 0 : 0.5;
  const INF = 1e18, dp = Array.from({ length: K + 1 }, () => new Float64Array(nW + 1).fill(INF)), bk = Array.from({ length: K + 1 }, () => new Int32Array(nW + 1));
  dp[0][0] = 0;
  for (let k = 1; k <= K; k++) for (let j = k; j <= nW - (K - k); j++) for (let i = k - 1; i < j; i++) {
    if (dp[k - 1][i] >= INF) continue;
    const c = dp[k - 1][i] + Math.pow(Math.log(durs[k - 1] / ((pref[j] - pref[i]) * rate)), 2) + (k < K ? bonus(j - 1) : 0);
    if (c < dp[k][j]) { dp[k][j] = c; bk[k][j] = i; }
  }
  const cuts = [nW]; for (let k = K, j = nW; k > 0; k--) { j = bk[k][j]; cuts.unshift(j); }
  for (let k = 0; k < K; k++) {
    const a = cuts[k], b = cuts[k + 1], t0 = (f0 + segs[k][0]) / 100, t1 = (f0 + segs[k][1]) / 100, sw = pref[b] - pref[a];
    let acc = 0;
    for (let j = a; j < b; j++) { W[j].start = t0 + (t1 - t0) * acc / sw; acc += w[j]; W[j].end = t0 + (t1 - t0) * acc / sw; }
  }
  return K;
}

// ---------------- word & card editing ----------------
function renderWords() {
  const box = $('words'); box.innerHTML = '';
  P.words.forEach((w, i) => {
    const b = document.createElement('button'); b.className = 'chip' + (i === sel ? ' sel' : '') + (w.brk ? ' brk' : '');
    const cd = P.cardOfWord[i]; if (cd) b.style.setProperty('--cc', P.cats[cd.cat]?.color || '#888');
    if (cd) b.classList.add('card');
    const a = document.createElement('span'); a.className = 'ar'; a.textContent = w.ar;
    const g = document.createElement('span'); g.className = 'gl'; g.textContent = w.gloss || '·';
    b.append(a, g); b.title = `${w.verse}:${w.i + 1}`;
    b.addEventListener('click', () => { sel = i; renderWords(); renderSel(); seek(w.start + 0.01); });
    box.append(b);
  });
}
function renderSel() {
  const el = $('selBox');
  if (sel < 0 || !P.words[sel]) { el.innerHTML = '<p class="hint">Select a word above to set a phrase break or make it a card.</p>'; return; }
  const w = P.words[sel], cd = P.cardOfWord[sel];
  el.innerHTML = `
    <div class="selhead"><span class="ar big">${esc(w.ar)}</span><span>${esc(w.gloss)}<br><small>${esc(w.tr)} · ${w.verse}:${w.i + 1} · ${w.start.toFixed(2)}–${w.end.toFixed(2)} s</small></span></div>
    <label class="inline"><input type="checkbox" id="brk" ${w.brk ? 'checked' : ''}> New phrase after this word</label>
    <label>Card<select id="cardCat"><option value="-1">No card</option>${P.cats.map((c, i) => `<option value="${i}" ${cd && cd.cat === i ? 'selected' : ''}>${esc(c.en)}</option>`).join('')}</select></label>
    ${cd ? `<div class="row"><label>Card covers words<span class="span"><button id="spL" title="Add the next word">+ next</button><button id="spR" title="Add the previous word">+ previous</button><button id="spS" title="Only this word">only this</button></span></label></div>
    <label>Arabic on the card (from the verse)<input id="cdAr" dir="rtl" class="arin" value="${esc(cd.ar)}"></label>
    <label>English on the card<input id="cdEn" value="${esc(cd.en)}"></label>
    <div class="icons" id="icons">${window.ICONS.names.map(nm => `<button class="ic ${!cd.svg && cd.icon === nm ? 'on' : ''}" data-ic="${nm}" title="${nm}"><img alt="${nm}" src="data:image/svg+xml;utf8,${encodeURIComponent(window.ICONS.svg(nm))}"></button>`).join('')}${cd.svg ? `<button class="ic on" title="custom"><img alt="custom" src="data:image/svg+xml;utf8,${encodeURIComponent(cd.svg)}"></button>` : ''}</div>
    <div class="exprow"><button id="draw" class="claude" hidden>Draw a custom illustration with Claude</button><span id="drawMsg" class="hint"></span></div>` : ''}`;
  $('brk').onchange = e => { w.brk = e.target.checked; changed(); };
  $('cardCat').onchange = e => {
    const v = +e.target.value;
    if (v < 0) { if (cd) P.cards.splice(P.cards.indexOf(cd), 1); }
    else if (cd) cd.cat = v;
    else { const en = w.gloss.replace(/[()\[\]]/g, '').trim(); P.cards.push({ a: sel, b: sel, cat: v, ar: w.ar, en: en ? en[0].toUpperCase() + en.slice(1) : '', icon: window.ICONS.guess(en) }); }
    changed(true);
  };
  if (!cd) return;
  const span = (a, b) => { a = Math.max(0, a); b = Math.min(P.words.length - 1, b); if (P.cards.some(o => o !== cd && o.a <= b && o.b >= a)) { status('That would overlap another card.'); return; } cd.a = a; cd.b = b; cd.ar = P.words.slice(a, b + 1).map(x => x.ar).join(' '); changed(true); };
  $('spL').onclick = () => span(cd.a, cd.b + 1); $('spR').onclick = () => span(cd.a - 1, cd.b); $('spS').onclick = () => span(sel, sel);
  $('cdAr').oninput = e => { cd.ar = e.target.value; changed(); };
  $('cdEn').oninput = e => { cd.en = e.target.value; changed(); };
  $('icons').querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { cd.icon = b.dataset.ic; delete cd.svg; changed(true); });
  if (sampleFn) { $('draw').hidden = false; $('draw').onclick = () => drawWithClaude(cd); }
}
function renderCats() {
  const box = $('cats'); box.innerHTML = '';
  P.cats.forEach((c, i) => {
    const d = document.createElement('div'); d.className = 'catrow';
    d.innerHTML = `<input type="color" value="${esc(c.color)}" aria-label="Colour"><input value="${esc(c.en)}" aria-label="English name" placeholder="English"><input dir="rtl" class="arin" value="${esc(c.ar)}" aria-label="Arabic name" placeholder="عربي"><button aria-label="Remove group">✕</button>`;
    const [col, en, ar, del] = d.children;
    col.oninput = () => { c.color = col.value; changed(); }; en.oninput = () => { c.en = en.value; changed(); }; ar.oninput = () => { c.ar = ar.value; changed(); };
    del.onclick = () => { P.cards = P.cards.filter(o => o.cat !== i).map(o => (o.cat > i && o.cat--, o)); P.cats.splice(i, 1); renderCats(); changed(true); };
    box.append(d);
  });
  $('addCat').disabled = P.cats.length >= 4;
}
let saveT = 0;
async function changed(full) {
  await prepare(); if (full) { renderWords(); renderSel(); }
  drawTL(); draw(+$('scrub').value);
  clearTimeout(saveT); saveT = setTimeout(save, 600);
}
function save() { try { const { look, ...rest } = P; localStorage.setItem('verse-cards-project', JSON.stringify({ ...rest, look: { ...look, logoImg: null }, cardOfWord: undefined, phrases: undefined })); } catch (e) {} }

// ---------------- timeline ----------------
const tl = $('tl'), tlc = tl.getContext('2d');
let pxps = 90, drag = null;
function drawTL() {
  if (!P) return;
  const dur = P.duration, W = Math.min(16000, Math.max(tl.parentElement.clientWidth, Math.ceil(dur * pxps))), H = 132;
  if (tl.width !== W) tl.width = W; tl.height = H;
  const c = tlc; c.fillStyle = '#101225'; c.fillRect(0, 0, W, H);
  const X = t => t / dur * W;
  if (peaks) { c.fillStyle = 'rgba(160,170,220,0.35)'; const mx = Math.max(...peaks) || 1; for (let x = 0; x < W; x++) { const i0 = Math.floor(x / W * peaks.length), i1 = Math.max(i0 + 1, Math.floor((x + 1) / W * peaks.length)); let m = 0; for (let i = i0; i < i1; i++) m = Math.max(m, peaks[i]); const h = m / mx * 50; c.fillRect(x, 92 - h, 1, h * 2 > 0 ? h : 0); c.fillRect(x, 92, 1, h * 0.6); } }
  c.fillStyle = 'rgba(255,255,255,0.4)'; c.font = '11px system-ui'; for (let s = 0; s < dur; s += pxps > 60 ? 1 : 5) { c.fillRect(X(s), 0, 1, 6); c.fillText(s + 's', X(s) + 3, 12); }
  P.words.forEach((w, i) => {
    const x0 = X(w.start), x1 = X(w.end), cd = P.cardOfWord[i];
    const col = cd ? P.cats[cd.cat]?.color || '#888' : '#7f86b8';
    c.fillStyle = i === sel ? col : (cd ? col + '99' : 'rgba(127,134,184,0.35)'); c.fillRect(x0, 22, Math.max(1, x1 - x0 - 1), 40);
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.strokeRect(x0 + 0.5, 22.5, Math.max(1, x1 - x0 - 1), 39);
    if (w.brk) { c.fillStyle = '#F2C14E'; c.fillRect(x1 - 2, 18, 2, 48); }
    if (x1 - x0 > 26) { c.save(); c.beginPath(); c.rect(x0, 22, x1 - x0, 40); c.clip(); c.fillStyle = '#fff'; c.font = '17px AmiriQ, serif'; c.textAlign = 'center'; c.direction = 'rtl'; c.fillText(w.ar, (x0 + x1) / 2, 48); c.restore(); }
  });
  const t = +$('scrub').value; c.fillStyle = '#ff5a6e'; c.fillRect(X(t) - 1, 0, 2, H);
}
function tlTime(ev) { const r = tl.getBoundingClientRect(); return (ev.clientX - r.left) / r.width * P.duration; }
tl.addEventListener('pointerdown', ev => {
  const t = tlTime(ev), tol = 6 / tl.getBoundingClientRect().width * P.duration;
  let best = null;
  P.words.forEach((w, i) => { if (Math.abs(w.start - t) < tol) best = { i, edge: 's' }; if (Math.abs(w.end - t) < tol) best = { i, edge: 'e' }; });
  if (best) { drag = best; tl.setPointerCapture(ev.pointerId); return; }
  const wi = P.words.findIndex(w => t >= w.start && t <= w.end);
  if (wi >= 0) { sel = wi; renderWords(); renderSel(); }
  seek(t);
});
tl.addEventListener('pointermove', ev => {
  if (!drag) { const t = tlTime(ev), tol = 6 / tl.getBoundingClientRect().width * P.duration; tl.style.cursor = P.words.some(w => Math.abs(w.start - t) < tol || Math.abs(w.end - t) < tol) ? 'ew-resize' : 'pointer'; return; }
  const W = P.words, t = tlTime(ev), w = W[drag.i];
  if (drag.edge === 's') { const lo = drag.i ? W[drag.i - 1].start + 0.05 : 0; w.start = Math.min(Math.max(t, lo), w.end - 0.05); if (drag.i && W[drag.i - 1].end > w.start - 0.001) W[drag.i - 1].end = w.start; }
  else { const hi = W[drag.i + 1] ? W[drag.i + 1].end - 0.05 : P.duration; w.end = Math.max(Math.min(t, hi), w.start + 0.05); if (W[drag.i + 1] && W[drag.i + 1].start < w.end + 0.001) W[drag.i + 1].start = w.end; }
  prepare(); drawTL(); draw(w.start + 0.01);
});
tl.addEventListener('pointerup', () => { if (drag) { drag = null; changed(true); } });

// tap to sync
let tapping = false, tapIdx = 0;
function tapStart() {
  if (!audio) { status('Load a recitation first, then tap along with it.'); return; }
  tapIdx = sel > 0 ? sel : 0;
  tapping = true; $('tap').textContent = 'Stop tapping'; $('tap').classList.add('live');
  $('scrub').value = tapIdx ? Math.max(0, P.words[tapIdx - 1].start - 0.2) : 0; play(); tapNext();
  status(tapIdx ? `Tapping from word ${tapIdx + 1}. Press Space as each word begins; Backspace to undo.` : 'Press Space as each word begins; Backspace to undo the last tap.');
}
function tapNext() { $('tapNext').textContent = tapIdx < P.words.length ? 'Next: ' + P.words[tapIdx].ar + '  (' + (tapIdx + 1) + '/' + P.words.length + ')' : 'Done'; draw(cur()); }
function tap() {
  if (!tapping) return;
  const t = cur(), W = P.words;
  if (tapIdx < W.length) { W[tapIdx].start = t; if (tapIdx) W[tapIdx - 1].end = Math.max(W[tapIdx - 1].start + 0.05, t); tapIdx++; tapNext(); }
  if (tapIdx >= W.length) { W[W.length - 1].end = Math.min(audio.duration, W[W.length - 1].start + Math.max(0.4, (audio.duration - W[W.length - 1].start) * 0.8)); tapEnd(); }
}
function tapEnd() { tapping = false; $('tap').textContent = 'Tap to sync'; $('tap').classList.remove('live'); $('tapNext').textContent = ''; stop(); changed(true); status('Tap timing saved. Fine-tune by dragging box edges.'); }

// ---------------- playback ----------------
let playing = false, src = null, startCtx = 0, startPos = 0, raf = 0;
const cur = () => playing ? Math.min(P.duration, (audio ? AC().currentTime - startCtx : (performance.now() / 1000 - startCtx)) + startPos) : +$('scrub').value;
function draw(t) { R.render(P, t); $('time').textContent = fmt(t) + ' / ' + fmt(P.duration); }
function seek(t) { if (playing) stop(); $('scrub').value = t; draw(t); drawTL(); }
function play() {
  startPos = +$('scrub').value; if (startPos >= P.duration - 0.05) startPos = 0;
  if (audio) { const ctx = AC(); ctx.resume(); src = ctx.createBufferSource(); src.buffer = audio; src.connect(ctx.destination); startCtx = ctx.currentTime + 0.05; src.start(startCtx, startPos); }
  else startCtx = performance.now() / 1000;
  playing = true; $('play').textContent = 'Pause';
  let last = 0;
  const loop = () => { const t = cur(); $('scrub').value = t; draw(t); if (performance.now() - last > 120) { drawTL(); last = performance.now(); } if (t >= P.duration) { stop(); if (tapping) tapEnd(); return; } raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
}
function stop() { if (src) { try { src.stop(); } catch (e) {} src = null; } if (playing) $('scrub').value = cur(); playing = false; cancelAnimationFrame(raf); $('play').textContent = 'Play'; }

// ---------------- audio loading ----------------
async function loadAudio(fileList) {
  const files = [...fileList].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
  stop(); status(`Decoding ${files.length > 1 ? files.length + ' recitation files' : 'recitation'}…`);
  const bufs = [];
  for (const f of files) bufs.push(await AC().decodeAudioData(await f.arrayBuffer()));
  const verses = [...new Set(P.words.map(w => w.verse))];
  if (bufs.length === 1) { audio = bufs[0]; verseSpans = verses.length === 1 ? [{ verse: verses[0], t0: 0, t1: audio.duration }] : null; }
  else {
    // join the files in order with a short gap; each file is one verse
    const sr = bufs[0].sampleRate, gap = Math.round(sr * 0.35);
    const res = await Promise.all(bufs.map(b => { if (b.sampleRate === sr && b.numberOfChannels === 2) return b; const oc = new OfflineAudioContext(2, Math.ceil(b.duration * sr), sr); const s = oc.createBufferSource(); s.buffer = b; s.connect(oc.destination); s.start(); return oc.startRendering(); }));
    const len = res.reduce((a, b) => a + b.length + gap, 0);
    audio = AC().createBuffer(2, len, sr);
    let off = 0; const spans = [];
    res.forEach((b, i) => { for (let ch = 0; ch < 2; ch++) audio.getChannelData(ch).set(b.getChannelData(Math.min(ch, b.numberOfChannels - 1)), off); spans.push({ verse: verses[i], t0: off / sr, t1: (off + b.length) / sr }); off += b.length + gap; });
    verseSpans = res.length === verses.length ? spans : null;
    if (!verseSpans) status(`You added ${res.length} files for ${verses.length} verses — add exactly one file per verse.`);
  }
  peaks = computePeaks(audio);
  $('audioName').textContent = files.length > 1 ? `${files.length} files (${files[0].name} …)` : files[0].name;
  const msg = autoAlign(); if (verseSpans || bufs.length === 1) status(msg); await changed(true);
}
function updateReciterLink() {
  const r = $('reciter').value, s3 = String(P.surah).padStart(3, '0'), box = $('recLinks'); box.textContent = '';
  for (let v = P.from; v <= P.to; v++) {
    const a = document.createElement('a'); const name = s3 + String(v).padStart(3, '0') + '.mp3';
    a.href = `https://everyayah.com/data/${r}/${name}`; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `${P.surah}:${v} (${name})`;
    box.append(a, document.createTextNode(' '));
  }
}
// ---------------- Claude: suggest cards / draw icons ----------------
let sampleFn = null;
async function suggest() {
  if (!sampleFn) return;
  const btn = $('suggest'); btn.disabled = true; status('Asking Claude to pick key words, groups and illustrations…');
  const list = P.words.map((w, i) => `${i}\t${w.ar}\t${w.gloss}`).join('\n');
  const tr = Object.entries(P.translations).map(([v, t]) => `${P.surah}:${v} ${t}`).join('\n');
  const prompt = `You help make a short educational video about a Quran passage. The video highlights key words or phrases from the verse as cards, sorted into 1 to 4 thematic groups (for example Faith, Giving, Worship, Character for 2:177).
Passage ${P.surahTr} ${P.surah}:${P.from}${P.to > P.from ? '-' + P.to : ''}. Translation (Sahih International):
${tr}

Words (index, Arabic, word-by-word English):
${list}

Choose the meaningful key words or short phrases a learner should remember (usually 4 to 18; skip particles). Group them into 1-4 themes. For each card give the word index range (from, to inclusive, contiguous), the group index, a short English label (1-4 words, faithful to the translation), and one icon name from this list: ${window.ICONS.names.join(', ')}.
Reply with only JSON: {"counter":"a plural noun for what the cards are, e.g. qualities","groups":[{"en":"Faith","ar":"الإيمان"}],"cards":[{"from":12,"to":12,"group":0,"en":"Allah","icon":"star"}]}`;
  try {
    const res = await sampleFn.json(prompt, { modelTier: 'default' });
    if (!res || !Array.isArray(res.groups) || !Array.isArray(res.cards)) throw { code: 'shape' };
    P.cats = res.groups.slice(0, 4).map((g, i) => ({ en: String(g.en || 'Group ' + (i + 1)).slice(0, 24), ar: String(g.ar || '').slice(0, 24), color: DEFAULT_COLORS[i] }));
    const cards = [];
    res.cards.forEach(o => {
      let a = Math.round(+o.from), b = Math.round(+o.to); if (!(a >= 0 && b >= a && b < P.words.length)) return;
      if (b - a > 5) b = a + 5; const g = Math.round(+o.group); if (!(g >= 0 && g < P.cats.length)) return;
      if (cards.some(c => c.a <= b && c.b >= a)) return;
      cards.push({ a, b, cat: g, en: String(o.en || '').slice(0, 40), icon: window.ICONS.names.includes(o.icon) ? o.icon : window.ICONS.guess(o.en), ar: P.words.slice(a, b + 1).map(w => w.ar).join(' ') });
    });
    P.cards = cards; if (res.counter) { P.look.counter = String(res.counter).slice(0, 24); $('counter').value = P.look.counter; }
    renderCats(); await changed(true);
    status(`Claude suggested ${cards.length} cards in ${P.cats.length} groups. Review them — click a word to change its card.`);
  } catch (e) { status(e && e.code === 'not_granted' ? 'Claude was not allowed for this page.' : 'Claude could not suggest cards right now' + (e && e.code ? ` (${e.code})` : '') + '.'); }
  btn.disabled = false;
}
function sanitizeSvg(text) {
  const m = String(text).match(/<svg[\s\S]*<\/svg>/i); if (!m) return null;
  const doc = new DOMParser().parseFromString(m[0], 'image/svg+xml'), root = doc.documentElement;
  if (root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  const OK = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon', 'defs', 'lineargradient', 'radialgradient', 'stop']);
  const walk = el => { [...el.children].forEach(ch => { if (!OK.has(ch.nodeName.toLowerCase())) ch.remove(); else walk(ch); }); [...el.attributes].forEach(a => { if (/^on/i.test(a.name) || /href/i.test(a.name) || /url\((?!#)/i.test(a.value) || /javascript:/i.test(a.value)) el.removeAttribute(a.name); }); };
  walk(root); root.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); if (!root.getAttribute('viewBox')) root.setAttribute('viewBox', '0 0 100 100');
  root.removeAttribute('width'); root.removeAttribute('height'); root.setAttribute('width', '200'); root.setAttribute('height', '200');
  return new XMLSerializer().serializeToString(root);
}
async function drawWithClaude(cd) {
  const msg = $('drawMsg'); $('draw').disabled = true; msg.textContent = 'Claude is drawing…';
  const prompt = `Draw one simple flat illustration as an SVG icon for an educational Quran video card. The card means: "${cd.en}" (Arabic: ${cd.ar}).
Rules: viewBox="0 0 100 100"; flat shapes only (path, circle, rect, ellipse, polygon, g); 3 to 5 warm friendly colours on a transparent background; bold, readable at small size, centred with a little padding; no text, no letters. Never depict Allah, prophets, angels, people's faces or human figures; use objects, nature or abstract symbols instead.
Reply with only the SVG markup.`;
  try {
    const { text } = await sampleFn(prompt, { modelTier: 'default', cache: false });
    const svg = sanitizeSvg(text); if (!svg) throw { code: 'bad_svg' };
    cd.svg = svg; msg.textContent = ''; await changed(true);
  } catch (e) { msg.textContent = e && e.code === 'not_granted' ? 'Claude is not allowed for this page.' : 'Could not draw it this time.'; }
  const b = $('draw'); if (b) b.disabled = false;
}

// ---------------- export ----------------
let lastExport = null;
async function exportVideo() {
  if (!('VideoEncoder' in window)) { status('This browser cannot encode video. Use Chrome or Edge on a computer.'); return; }
  stop();
  const [W, H] = $('size').value.split('x').map(Number), fps = +$('fps').value, dur = P.duration;
  let vcfg = null;
  for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.64002A', 'avc1.640028', 'avc1.4D0034', 'avc1.42E034']) {
    const cfg = { codec, width: W, height: H, bitrate: Math.round(W * H * fps * 0.12), framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) { vcfg = cfg; break; } } catch (e) {}
  }
  if (!vcfg) { status('H.264 is not available here at that size. Try 720 × 1280.'); return; }
  $('exp').disabled = true; $('save').hidden = true; $('result').hidden = true;
  let acfg = null, abuf = null;
  if (audio) {
    const oc = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000), s = oc.createBufferSource(); s.buffer = audio; s.connect(oc.destination); s.start(0);
    abuf = await oc.startRendering();
    for (const c of [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }]) { const cfg = { codec: c.codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 160000 }; try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) { acfg = { cfg, mux: c.mux }; break; } } catch (e) {} }
  }
  const target = new window.MP4.ArrayBufferTarget();
  const muxer = new window.MP4.Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: acfg ? { codec: acfg.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined });
  let err = null;
  const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => err = e }); venc.configure(vcfg);
  if (acfg) {
    const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => err = e }); aenc.configure(acfg.cfg);
    const L = abuf.getChannelData(0), Rc = abuf.getChannelData(1);
    for (let i = 0; i < abuf.length; i += 1024) { const n = Math.min(1024, abuf.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n)); d.set(Rc.subarray(i, i + n), n); const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48 * 1000), data: d }); aenc.encode(ad); ad.close(); }
    await aenc.flush();
  }
  R.setSize(W, H);
  const N = Math.round(dur * fps), t0 = performance.now();
  try {
    for (let f = 0; f < N; f++) {
      if (err) throw err;
      R.render(P, f / fps);
      const vf = new VideoFrame($('view'), { timestamp: Math.round(f * 1e6 / fps), duration: Math.round(1e6 / fps) });
      venc.encode(vf, { keyFrame: f % (fps * 2) === 0 }); vf.close();
      while (venc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 1));
      if (f % 8 === 0) { const el = (performance.now() - t0) / 1000, p = (f + 1) / N; status(`Rendering frame ${f + 1} of ${N} · about ${Math.max(1, Math.round(el / p - el))} s left`, p * 100); await new Promise(r => setTimeout(r, 0)); }
    }
    await venc.flush(); muxer.finalize();
    lastExport = new Blob([target.buffer], { type: 'video/mp4' });
    lastExport.fname = `${P.surahTr} ${P.surah}-${P.from}${P.to > P.from ? '-' + P.to : ''} verse cards ${W}x${H}.mp4`.replace(/[^\w\- .]+/g, '');
    $('result').src = URL.createObjectURL(lastExport); $('result').hidden = false; $('save').hidden = false;
    status(`Video ready: ${(lastExport.size / 1048576).toFixed(1)} MB, ${fmt(dur)} at ${fps} fps.`);
  } catch (e) { console.error(e); status('Export failed: ' + (e.message || e)); }
  R.setSize(...PREV); draw(+$('scrub').value); $('exp').disabled = false;
}
async function saveExport() {
  if (!lastExport) return;
  try { const dl = window.claude ? await window.claude.use('downloads') : null; if (!dl) { status('Saving is not available in this view.'); return; } await dl.save({ filename: lastExport.fname, data: lastExport }); status('Saved ' + lastExport.fname); }
  catch (e) { status(e && e.code === 'declined' ? 'Save cancelled.' : 'Could not save: ' + (e.message || e.code)); }
}

// ---------------- wiring ----------------
$('load').onclick = async () => {
  try {
    const n = +$('surah').value, from = Math.max(1, +$('from').value || 1), to = Math.max(from, +$('to').value || from);
    stop(); P = await newProject(n, from, to); audio = null; peaks = null; verseSpans = null; $('audioName').textContent = 'none'; sel = -1;
    await afterLoad(`Loaded ${P.surahTr} ${n}:${from}${to > from ? '–' + P.to : ''}. Add a recitation, then pick cards${sampleFn ? ' or ask Claude to suggest them' : ''}.`);
  } catch (e) { status(String(e.message || e)); }
};
$('surah').onchange = () => { const s = INDEX.find(x => x[0] === +$('surah').value); $('from').max = $('to').max = s[4]; $('ayahs').textContent = `${s[4]} verses`; };
$('reciter').onchange = updateReciterLink;
$('audioFile').onchange = e => e.target.files.length && loadAudio(e.target.files).catch(err => status('Could not read that audio: ' + err.message));
$('align').onclick = async () => { status(autoAlign()); await changed(true); };
$('pace').oninput = async () => { if (!audio) { paceTiming(P.words, +$('pace').value); await changed(); } };
$('tap').onclick = () => tapping ? tapEnd() : tapStart();
$('play').onclick = () => playing ? stop() : play();
$('scrub').oninput = () => { if (playing) stop(); draw(+$('scrub').value); drawTL(); };
$('zoom').oninput = () => { pxps = +$('zoom').value; drawTL(); };
$('resetBreaks').onclick = () => { defaultBreaks(P.words); changed(true); };
$('addCat').onclick = () => { if (P.cats.length < 4) { P.cats.push({ en: 'Group ' + (P.cats.length + 1), ar: '', color: DEFAULT_COLORS[P.cats.length] }); renderCats(); changed(true); } };
$('clearCards').onclick = () => { P.cards = []; changed(true); };
$('counter').oninput = e => { P.look.counter = e.target.value; changed(); };
$('logoText').oninput = e => { P.look.logoText = e.target.value; changed(); };
$('english').onchange = e => { P.look.english = e.target.value; changed(); };
$('hold').onchange = e => { P.look.hold = +e.target.value; changed(); };
$('logoFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const img = new Image(); img.src = URL.createObjectURL(f); await img.decode(); P.look.logoImg = img; changed(); };
$('suggest').onclick = suggest;
$('exp').onclick = exportVideo; $('save').onclick = saveExport;
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  e.preventDefault(); if (tapping) tap(); else (playing ? stop() : play());
});
document.addEventListener('keydown', e => {
  if (tapping && e.code === 'Backspace') { e.preventDefault(); if (tapIdx > 0) { tapIdx--; tapNext(); } }
});
$('tapBtn').onclick = tap;
window.addEventListener('resize', () => drawTL());
window.qs = { get P() { return P; }, R, loadAudio, autoAlign, draw, exportVideo };

(async () => {
  R.setSize(...PREV);
  try { await Promise.all(['64px AmiriQ', '800 20px NunitoS', '600 20px NunitoS', '700 20px NunitoS'].map(f => document.fonts.load(f, 'ابج abc'))); } catch (e) {}
  INDEX = await (await fetch('data/index.json')).json();
  $('surah').innerHTML = INDEX.map(s => `<option value="${s[0]}">${s[0]}. ${esc(s[2])} · ${esc(s[1])}</option>`).join('');
  await loadDemo(); $('surah').onchange();
  try { if (window.claude) { const s = await window.claude.use('sample'); if (s) { sampleFn = s; $('suggest').hidden = false; renderSel(); } } } catch (e) {}
})().catch(e => { console.error(e); status('Startup error: ' + e.message); });
}
