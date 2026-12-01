/* Music analysis: tempo, key, hand split, quantisation, notation events.  Pure functions, no DOM. */
(function () {
'use strict';
const M = {};

// ---------------- tempo & phase from onsets ----------------
M.estimateTempo = function (onsets, weights) {
  if (onsets.length < 4) return { bpm: 100, offset: onsets[0] || 0 };
  const res = 0.01, T = onsets[onsets.length - 1] + 1, n = Math.ceil(T / res);
  const env = new Float32Array(n);
  onsets.forEach((t, i) => { const k = Math.round(t / res); if (k < n) env[k] += weights ? weights[i] : 1; });
  // smooth
  const sm = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -2; j <= 2; j++) { const k = i + j; if (k >= 0 && k < n) s += env[k] * (3 - Math.abs(j)); } sm[i] = s; }
  let best = { score: -1, bpm: 100 };
  for (let bpm = 50; bpm <= 200; bpm += 0.5) {
    const lag = 60 / bpm / res;
    // autocorrelation at beat lag and half-beat lag
    let s = 0;
    for (const L of [lag, lag * 2, lag / 2]) {
      const l = Math.round(L), w = L === lag ? 1 : 0.5;
      let a = 0; for (let i = 0; i + l < n; i++) a += sm[i] * sm[i + l];
      s += w * a;
    }
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 105) / 0.6, 2));
    s *= prior;
    if (s > best.score) best = { score: s, bpm };
  }
  // refine bpm + phase on an eighth-note grid
  let bestP = { score: -1 };
  for (let bpm = best.bpm * 0.97; bpm <= best.bpm * 1.03; bpm += best.bpm * 0.0025) {
    const per = 60 / bpm / 2;
    for (let ph = 0; ph < per; ph += per / 24) {
      let s = 0;
      onsets.forEach((t, i) => { const d = ((t - ph) / per) % 1; const e = Math.min(d, 1 - d) * per; s += (weights ? weights[i] : 1) * Math.exp(-(e * e) / (2 * 0.025 * 0.025)); });
      if (s > bestP.score) bestP = { score: s, bpm, ph };
    }
  }
  // choose which eighth is the downbeat: the one with more energy on beats
  const per = 60 / bestP.bpm;
  let a = 0, b = 0;
  onsets.forEach((t, i) => { const d = ((t - bestP.ph) / (per / 2)); const k = Math.round(d); if (Math.abs(d - k) < 0.2) { (k % 2 === 0 ? (a += 1) : (b += 1)); } });
  let off = bestP.ph + (b > a ? per / 2 : 0);
  while (off > onsets[0] + 1e-3) off -= per;
  return { bpm: Math.round(bestP.bpm * 10) / 10, offset: off };
};

// ---------------- key (Krumhansl-Schmuckler) ----------------
const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const FIFTHS_OF_MAJOR = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
M.estimateKey = function (notes) {
  const h = new Array(12).fill(0);
  notes.forEach(n => h[n.p % 12] += Math.min(n.d, 2) * (0.5 + (n.v || 0.7)));
  const corr = (prof, r) => { let mx = 0, mp = 0; for (let i = 0; i < 12; i++) { mx += h[i]; mp += prof[i]; } mx /= 12; mp /= 12; let a = 0, b = 0, c = 0; for (let i = 0; i < 12; i++) { const x = h[(i + r) % 12] - mx, y = prof[i] - mp; a += x * y; b += x * x; c += y * y; } return a / Math.sqrt(b * c + 1e-9); };
  let best = { s: -2 };
  for (let r = 0; r < 12; r++) {
    const s1 = corr(KMAJ, r), s2 = corr(KMIN, r);
    if (s1 > best.s) best = { s: s1, tonic: r, minor: false };
    if (s2 > best.s) best = { s: s2, tonic: r, minor: true };
  }
  const rel = best.minor ? (best.tonic + 3) % 12 : best.tonic;
  let f = FIFTHS_OF_MAJOR[rel]; if (f === -6) f = 6;
  return { fifths: f, name: NAMES[best.tonic] + (best.minor ? ' minor' : ' major') };
};
M.keyName = function (f) {
  const maj = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
  return maj[f + 7] + ' major / relative minor';
};

// ---------------- spelling ----------------
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];           // C D E F G A B
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];          // F C G D A E B (letter index)
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];           // B E A D G C F
M.keyAlters = function (f) {
  const a = [0, 0, 0, 0, 0, 0, 0];
  if (f > 0) for (let i = 0; i < f; i++) a[SHARP_ORDER[i]] = 1;
  if (f < 0) for (let i = 0; i < -f; i++) a[FLAT_ORDER[i]] = -1;
  return a;
};
// returns {d: diatonic number (C0=0), letter, alter}
M.spell = function (p, f) {
  const ka = M.keyAlters(f), pc = ((p % 12) + 12) % 12, oct = Math.floor(p / 12) - 1;
  for (let L = 0; L < 7; L++) {               // diatonic in key?
    const q = (LETTER_PC[L] + ka[L] + 12) % 12;
    if (q === pc) { let o = oct; if (LETTER_PC[L] + ka[L] < 0) o += 1; if (LETTER_PC[L] + ka[L] > 11) o -= 1; return { d: o * 7 + L, letter: L, alter: ka[L] }; }
  }
  const useSharp = f >= 0;
  for (let L = 0; L < 7; L++) {
    const alt = useSharp ? 1 : -1;
    if ((LETTER_PC[L] + alt + 12) % 12 === pc) {
      let o = oct; if (LETTER_PC[L] + alt < 0) o += 1; if (LETTER_PC[L] + alt > 11) o -= 1;
      return { d: o * 7 + L, letter: L, alter: alt };
    }
  }
  for (let L = 0; L < 7; L++) if (LETTER_PC[L] === pc) return { d: oct * 7 + L, letter: L, alter: 0 };
};

// ---------------- hand split ----------------
M.splitHands = function (notes, mode) {
  if (mode !== 'auto') { const sp = +mode; notes.forEach(n => n.h = n.p >= sp ? 0 : 1); return; }
  const sorted = notes.slice().sort((a, b) => a.t - b.t);
  sorted.forEach(n => {
    // local register: notes within +-1.5 s
    let lo = 127, hi = 0;
    for (const m of sorted) { if (m.t < n.t - 1.5) continue; if (m.t > n.t + 1.5) break; lo = Math.min(lo, m.p); hi = Math.max(hi, m.p); }
    let sp = (lo + hi) / 2;
    if (hi - lo < 10) sp = (lo + hi) / 2 >= 60 ? Math.min(lo, 60) - 0.5 : Math.max(hi, 59) + 0.5;  // one hand only nearby
    sp = Math.max(48, Math.min(72, sp));
    n.h = n.p >= sp ? 0 : 1;
  });
};

// ---------------- notation events ----------------
// notes: {p,t,d,b,bd,h,v}. opts: {num, den, fifths}
const VALUES = [16, 12, 8, 6, 4, 3, 2, 1];
M.buildEvents = function (notes, opts) {
  const per16 = 4 / opts.den * 4 / 4;  // sixteenths per beat-unit: beats are quarter notes
  const barLen = Math.round(opts.num * 16 / opts.den);
  const groupLen = (opts.den === 8 && opts.num % 3 === 0) ? 6 : (opts.den === 2 ? 8 : 4);
  const out = { staves: [], barLen, groupLen, bars: 0 };
  for (let h = 0; h < 2; h++) {
    const hn = notes.filter(n => n.h === h).sort((a, b) => a.b - b.b || a.p - b.p);
    // chords by quantised 16th
    const chords = [];
    hn.forEach(n => {
      const k = Math.max(0, Math.round(n.b * 4));
      const dq = Math.max(1, Math.round(n.bd * 4));
      let c = chords[chords.length - 1];
      if (!c || c.k !== k) { c = { k, notes: [], dq: 0, t: n.t }; chords.push(c); }
      if (!c.notes.some(m => m.p === n.p)) c.notes.push(n);
      c.dq = Math.max(c.dq, dq); c.t = Math.min(c.t, n.t);
    });
    const events = [];
    const measAcc = {};  // bar -> {d: alter}
    const ka = M.keyAlters(opts.fifths);
    for (let i = 0; i < chords.length; i++) {
      const c = chords[i], next = chords[i + 1];
      let L = c.dq; if (next) L = Math.min(L, next.k - c.k);
      L = Math.max(1, L);
      const heads = c.notes.map(n => { const s = M.spell(n.p, opts.fifths); return { n, d: s.d, letter: s.letter, alter: s.alter }; }).sort((a, b) => a.d - b.d);
      // dedupe same diatonic position with different alters (keep both, rare)
      let pos = c.k, rem = L, first = true;
      while (rem > 0) {
        const bar = Math.floor(pos / barLen), barEnd = (bar + 1) * barLen;
        let seg = Math.min(rem, barEnd - pos);
        // inside the bar: split at beat boundaries for readability when it starts off-beat
        const v = VALUES.find(x => x <= seg && (x <= groupLen
          ? Math.floor(pos / groupLen) === Math.floor((pos + x - 1) / groupLen)
          : pos % groupLen === 0)) || 1;
        const ev = { k: pos, v, bar, chord: c, first, tieNext: rem - v > 0, heads: [] };
        const acc = measAcc[bar] || (measAcc[bar] = {});
        ev.heads = heads.map(hd => {
          let show = null;
          if (first) {
            const cur = (hd.d in acc) ? acc[hd.d] : ka[hd.letter];
            if (cur !== hd.alter) { show = hd.alter; acc[hd.d] = hd.alter; }
          } else {
            const cur = (hd.d in acc) ? acc[hd.d] : ka[hd.letter];
            if (cur !== hd.alter) { acc[hd.d] = hd.alter; }
          }
          return { n: hd.n, d: hd.d, alter: hd.alter, acc: show };
        });
        events.push(ev);
        pos += v; rem -= v; first = false;
      }
    }
    // rests in gaps
    const rests = [];
    const lastK = events.length ? events[events.length - 1].k + events[events.length - 1].v : 0;
    out.bars = Math.max(out.bars, Math.ceil(lastK / barLen));
    out.staves.push({ events, rests, chords });
  }
  for (let h = 0; h < 2; h++) {
    const st = out.staves[h], occ = new Uint8Array(out.bars * barLen + 1);
    st.events.forEach(e => { for (let i = e.k; i < e.k + e.v && i < occ.length; i++) occ[i] = 1; });
    for (let bar = 0; bar < out.bars; bar++) {
      const b0 = bar * barLen;
      let full = true; for (let i = b0; i < b0 + barLen; i++) if (occ[i]) { full = false; break; }
      if (full) { st.rests.push({ k: b0, v: 16, whole: true }); continue; }
      let i = b0;
      while (i < b0 + barLen) {
        if (occ[i]) { i++; continue; }
        let j = i; while (j < b0 + barLen && !occ[j]) j++;
        // split gap [i,j) at group boundaries, then greedy
        let p = i;
        while (p < j) {
          const gEnd = Math.min(j, (Math.floor(p / groupLen) + 1) * groupLen);
          let len = gEnd - p;
          // merge whole empty groups into half rests when aligned (4/4: beats 1-2 or 3-4)
          if (groupLen === 4 && p % 8 === 0 && j - p >= 8 && (p - b0) % 8 === 0) { st.rests.push({ k: p, v: 8 }); p += 8; continue; }
          while (len > 0) { const v = [4, 2, 1].find(x => x <= len && p % x === 0) || 1; st.rests.push({ k: p, v }); p += v; len -= v; }
        }
        i = j;
      }
    }
  }
  return out;
};

// ---------------- beaming & stems ----------------
// staff steps: 0 = bottom line, 8 = top line
M.layoutStaff = function (st, staffBaseD, groupLen) {
  const evs = st.events;
  evs.forEach(e => { e.steps = e.heads.map(h => h.d - staffBaseD); e.minS = Math.min(...e.steps); e.maxS = Math.max(...e.steps); });
  // groups
  const groups = []; let cur = null;
  evs.forEach((e, i) => {
    const short = e.v <= 3;
    const prev = evs[i - 1];
    const contiguous = prev && prev.k + prev.v === e.k && Math.floor(prev.k / groupLen) === Math.floor(e.k / groupLen) && prev.v <= 3;
    if (short && cur && contiguous) cur.push(e); else { cur = short ? [e] : null; if (cur) groups.push(cur); }
    if (!short) cur = null;
  });
  evs.forEach(e => { e.group = null; });
  groups.forEach(g => { if (g.length > 1) g.forEach(e => e.group = g); });
  // stem direction
  const dirOf = arr => { let lo = 99, hi = -99; arr.forEach(e => { lo = Math.min(lo, e.minS); hi = Math.max(hi, e.maxS); }); return (4 - lo) >= (hi - 4) ? 1 : -1; }; // 1 = up
  evs.forEach(e => { if (!e.group) e.dir = dirOf([e]); });
  groups.forEach(g => { if (g.length > 1) { const d = dirOf(g); g.forEach(e => e.dir = d); } });
  // displaced heads for seconds
  evs.forEach(e => {
    const s = e.steps.slice().map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
    const disp = new Array(e.steps.length).fill(0);
    if (e.dir === 1) { let prevV = -999, prevD = 1; s.forEach(o => { if (o.v - prevV === 1 && !prevD) { disp[o.i] = 1; prevD = 1; } else prevD = 0; prevV = o.v; }); }
    else { let prevV = 999, prevD = 1; s.slice().reverse().forEach(o => { if (prevV - o.v === 1 && !prevD) { disp[o.i] = -1; prevD = 1; } else prevD = 0; prevV = o.v; }); }
    e.disp = disp;
  });
  return groups.filter(g => g.length > 1);
};

window.MusicCore = M;
})();
