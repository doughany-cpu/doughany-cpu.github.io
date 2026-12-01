/* Renderer: draws one frame of the verse video for any time t (pure function of the project and t). */
(function () {
'use strict';
const AR = '"AmiriQ", "Amiri Quran", serif', EN = '"NunitoS", "Nunito", system-ui, sans-serif';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const easeOutBack = u => { u = clamp(u, 0, 1); const c = 1.6; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
const hexA = (hex, a) => { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

class Renderer {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d'); this.bg = null; this.icons = {}; }
  setSize(W, H) { this.cv.width = W; this.cv.height = H; this.W = W; this.H = H; this.bg = null; this.layoutCache = {}; }

  // ---------- assets ----------
  async loadIcon(key, svgText) {
    if (this.icons[key]) return this.icons[key];
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const img = new Image(); img.src = url;
    await img.decode().catch(() => {});
    return (this.icons[key] = img);
  }

  background() {
    if (this.bg) return this.bg;
    const { W, H } = this, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120c33'); g.addColorStop(0.32, '#2a1763'); g.addColorStop(0.62, '#1f1d6a'); g.addColorStop(1, '#0e1747');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    [[0.25, 0.28, 0.6, 'rgba(126,64,200,0.30)'], [0.85, 0.55, 0.55, 'rgba(60,70,190,0.28)'], [0.4, 0.95, 0.7, 'rgba(40,90,200,0.22)']].forEach(([x, y, r, col]) => {
      const rg = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
    });
    let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    this.stars = Array.from({ length: 260 }, () => ({ x: rnd() * W, y: rnd() * H, r: (0.4 + rnd() * 1.3) * W / 1080, a: 0.2 + rnd() * 0.6, f: 0.5 + rnd() * 2, p: rnd() * 6.28 }));
    return (this.bg = cv);
  }

  // ---------- text layout ----------
  layoutWords(words, font, maxW, gap) {
    const c = this.c; c.font = font;
    const ws = words.map(w => c.measureText(w).width);
    const total = ws.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
    let lines = [words.map((_, i) => i)];
    if (total > maxW && words.length > 1) {
      // split into the fewest balanced lines
      const n = Math.ceil(total / maxW);
      lines = []; let cur = [], acc = 0, target = total / n;
      words.forEach((_, i) => { if (cur.length && acc + ws[i] > target * 1.08 && lines.length < n - 1) { lines.push(cur); cur = []; acc = 0; } cur.push(i); acc += ws[i] + gap; });
      lines.push(cur);
    }
    return { ws, lines };
  }

  // ---------- frame ----------
  render(P, t) {
    const { W, H, c } = this, S = W / 1080, k = Math.min(W / 1080, H / 1920) ;
    const portrait = H >= W;
    c.drawImage(this.background(), 0, 0);
    // twinkling stars
    this.stars.forEach(st => { const a = st.a * (0.6 + 0.4 * Math.sin(t * st.f + st.p)); c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.arc(st.x, st.y, st.r, 0, 6.283); c.fill(); });
    const words = P.words, nW = words.length;
    let wi = -1; for (let i = 0; i < nW; i++) { if (words[i].start <= t) wi = i; else break; }
    const phrases = P.phrases;
    let pi = 0; for (let i = 0; i < phrases.length; i++) if (phrases[i][0] <= Math.max(wi, 0)) pi = i;
    const ph = phrases[pi], phStart = words[ph[0]].start;
    const fadeIn = wi < 0 ? ease((t - (phStart - 0.6)) / 0.4) : ease((t - phStart + 0.25) / 0.35);
    const u = k;     // unit scale
    const cx = W / 2;
    // --- header ---
    let y = (portrait ? 70 : 50) * u;
    if (P.look.logoImg) { const im = P.look.logoImg, lh = 110 * u, lw = lh * im.width / im.height; c.drawImage(im, 34 * u, 40 * u, lw, lh); }
    else if (P.look.logoText) { c.font = `${50 * u}px ${AR}`; c.fillStyle = 'rgba(255,255,255,0.92)'; c.textAlign = 'left'; c.direction = 'auto'; c.fillText(P.look.logoText, 40 * u, 110 * u); }
    c.textAlign = 'center'; c.direction = 'rtl';
    c.font = `${52 * u}px ${AR}`; c.fillStyle = '#F2C14E'; c.fillText('سُورَةُ ' + P.surahAr, cx, y + 40 * u);
    c.direction = 'ltr'; c.font = `800 ${25 * u}px ${EN}`; c.fillStyle = 'rgba(255,255,255,0.85)';
    c.letterSpacing = `${2 * u}px`; c.fillText(P.refLabel, cx, y + 82 * u); c.letterSpacing = '0px';
    // phrase progress dashes
    const nd = phrases.length, dw = Math.min(34 * u, (W * 0.6) / nd - 8 * u), dg = Math.min(10 * u, dw * 0.4), dTot = nd * dw + (nd - 1) * dg;
    for (let i = 0; i < nd; i++) { c.fillStyle = i <= pi && wi >= 0 ? '#F2C14E' : 'rgba(255,255,255,0.28)'; c.fillRect(cx - dTot / 2 + i * (dw + dg), y + 100 * u, dw, 4 * u); }
    // --- verse phrase ---
    const arSize = (portrait ? 78 : 66) * u, arFont = `${arSize}px ${AR}`;
    const arWords = ph.map(i => words[i].ar);
    const L = this.layoutWords(arWords, arFont, W * 0.9, 22 * u);
    let ay = y + 230 * u;
    c.font = arFont; c.direction = 'rtl'; c.textAlign = 'right';
    const cardOf = P.cardOfWord;
    L.lines.forEach((line, li) => {
      const lw = line.reduce((a, j) => a + L.ws[j], 0) + 22 * u * (line.length - 1);
      let x = cx + lw / 2;
      line.forEach(j => {
        const gi = ph[j], card = cardOf[gi], col = card ? P.cats[card.cat].color : '#F2C14E';
        let fill, glow = 0;
        if (gi < wi) fill = 'rgba(255,255,255,0.96)';
        else if (gi === wi) { fill = col; glow = 1; }
        else fill = 'rgba(255,255,255,0.36)';
        if (gi === wi && t - words[gi].start < 0.18) { const kk = (t - words[gi].start) / 0.18; fill = col; glow = kk; }
        c.globalAlpha = fadeIn;
        if (glow) { c.shadowColor = hexA(col, 0.85); c.shadowBlur = 26 * u * glow; }
        c.fillStyle = fill; c.fillText(words[gi].ar, x, ay + li * arSize * 1.45);
        c.shadowBlur = 0; x -= L.ws[j] + 22 * u;
      });
    });
    const arBottom = ay + (L.lines.length - 1) * arSize * 1.45;
    // --- English gloss (word by word, same highlight) ---
    c.direction = 'ltr'; c.textAlign = 'left';
    let enY = arBottom + 64 * u;
    if (P.look.english === 'gloss' && ph.every(i => words[i].gloss)) {
      const enSize = 34 * u, enFont = (w) => `${w} ${enSize}px ${EN}`;
      const gl = ph.map(i => words[i].gloss + (i === ph[ph.length - 1] ? '' : ''));
      const LE = this.layoutWords(gl, enFont(800), W * 0.88, 16 * u);
      LE.lines.forEach((line, li) => {
        const lw = line.reduce((a, j) => a + LE.ws[j], 0) + 16 * u * (line.length - 1);
        let x = cx - lw / 2;
        line.forEach(j => {
          const gi = ph[j];
          c.font = enFont(gi <= wi ? 800 : 600);
          c.fillStyle = gi < wi ? 'rgba(255,255,255,0.92)' : gi === wi ? '#ffffff' : 'rgba(255,255,255,0.38)';
          c.fillText(words[gi].gloss, x, enY + li * enSize * 1.35); x += LE.ws[j] + 16 * u;
        });
      });
      enY += (LE.lines.length - 1) * enSize * 1.35;
    } else if (P.look.english !== 'none') {
      // verse translation, revealed in proportion to the words recited in this verse
      const v = words[Math.max(0, wi)].verse, vw = words.filter(w => w.verse === v);
      const done = vw.filter(w => w.start <= t).length / vw.length;
      const txt = P.translations[v] || '';
      c.font = `600 ${28 * u}px ${EN}`;
      const parts = txt.split(' '), cut = Math.round(parts.length * done);
      const LT = this.layoutWords(parts, c.font, W * 0.86, 8 * u);
      LT.lines.slice(0, 4).forEach((line, li) => {
        const lw = line.reduce((a, j) => a + LT.ws[j], 0) + 8 * u * (line.length - 1);
        let x = cx - lw / 2;
        line.forEach(j => { c.fillStyle = j < cut ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.34)'; c.fillText(parts[j], x, enY + li * 38 * u); x += LT.ws[j] + 8 * u; });
      });
      enY += Math.min(3, LT.lines.length - 1) * 38 * u;
    }
    c.globalAlpha = 1;
    // --- counter & columns ---
    const cards = P.cards, total = cards.length;
    if (total && P.cats.length) {
      const arrived = cards.map(cd => this.cardState(P, cd, t));
      const got = arrived.filter(s => s.inColumn).length;
      const colTop = Math.max(enY + 120 * u, H * (portrait ? 0.43 : 0.5));
      c.textAlign = 'center'; c.font = `800 ${30 * u}px ${EN}`; c.fillStyle = '#fff';
      c.fillText(`${got} of ${total} ${P.look.counter}`, cx, colTop - 40 * u);
      for (let i = 0; i < 5; i++) { c.fillStyle = i < 3 ? '#F2C14E' : 'rgba(242,193,78,0.5)'; c.fillRect(cx - 62 * u + i * 26 * u, colTop - 26 * u, 18 * u, 3 * u); }
      const nC = P.cats.length, gap = 14 * u, margin = 18 * u, cw = (W - margin * 2 - gap * (nC - 1)) / nC;
      const rowH = 46 * u, headH = 86 * u;
      const maxRows = Math.max(...P.cats.map((_, ci) => cards.filter(cd => cd.cat === ci).length));
      this.slots = [];
      P.cats.forEach((cat, ci) => {
        const x = W - margin - (ci + 1) * cw - ci * gap;    // right-to-left
        const items = cards.map((cd, i) => ({ cd, i, s: arrived[i] })).filter(o => o.cd.cat === ci);
        const shown = items.filter(o => o.s.inColumn);
        const h = headH + Math.max(1, Math.max(shown.length, Math.min(maxRows, 2))) * (rowH + 8 * u) + 12 * u;
        const pulse = Math.max(0, ...items.map(o => o.s.arriveAge >= 0 && o.s.arriveAge < 0.6 ? 1 - o.s.arriveAge / 0.6 : 0));
        c.save();
        rr(c, x, colTop, cw, h, 14 * u); c.fillStyle = 'rgba(18,18,58,0.62)'; c.fill();
        if (pulse) { c.shadowColor = hexA(cat.color, 0.8); c.shadowBlur = 40 * u * pulse; }
        c.strokeStyle = hexA(cat.color, 0.25 + 0.5 * pulse); c.lineWidth = 1.5 * u; c.stroke(); c.shadowBlur = 0;
        c.beginPath(); c.moveTo(x + 14 * u, colTop); c.lineTo(x + cw - 14 * u, colTop); c.strokeStyle = cat.color; c.lineWidth = 4 * u; c.stroke();
        c.restore();
        c.textAlign = 'left'; c.font = `800 ${20 * u}px ${EN}`; c.fillStyle = hexA(cat.color, 0.95); c.fillText(`${shown.length}/${items.length}`, x + 12 * u, colTop + 32 * u);
        c.textAlign = 'right'; c.direction = 'rtl'; c.font = `${32 * u}px ${AR}`; c.fillStyle = cat.color; c.fillText(cat.ar || '', x + cw - 12 * u, colTop + 38 * u);
        c.direction = 'ltr'; c.font = `700 ${18 * u}px ${EN}`; c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillText(cat.en, x + cw - 12 * u, colTop + 66 * u);
        items.forEach((o, ri) => {
          const ry = colTop + headH + ri * (rowH + 8 * u);
          this.slots[o.i] = { x: x + 8 * u, y: ry, w: cw - 16 * u, h: rowH };
          if (!o.s.inColumn) return;
          const a = clamp(o.s.arriveAge / 0.25, 0, 1);
          c.globalAlpha = a;
          rr(c, x + 8 * u, ry, cw - 16 * u, rowH, 9 * u); c.fillStyle = hexA(cat.color, 0.16); c.fill(); c.strokeStyle = hexA(cat.color, 0.55); c.lineWidth = 1.2 * u; c.stroke();
          const ic = this.icons[o.cd.iconKey]; const isz = rowH * 0.72;
          c.fillStyle = '#F7EBD0'; c.beginPath(); c.arc(x + 8 * u + rowH / 2, ry + rowH / 2, isz / 2 + 2 * u, 0, 6.283); c.fill();
          if (ic) c.drawImage(ic, x + 8 * u + rowH / 2 - isz * 0.4, ry + rowH / 2 - isz * 0.4, isz * 0.8, isz * 0.8);
          c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = '#fff';
          let fs = 26 * u; c.font = `${fs}px ${AR}`;
          const maxw = cw - 16 * u - rowH - 14 * u; while (c.measureText(o.cd.ar).width > maxw && fs > 12 * u) { fs -= 1 * u; c.font = `${fs}px ${AR}`; }
          c.fillText(o.cd.ar, x + cw - 18 * u, ry + rowH * 0.68); c.direction = 'ltr';
          c.globalAlpha = 1;
        });
      });
      // --- flying / shown cards ---
      arrived.forEach((s, i) => { if (s.visible) this.drawCard(P, cards[i], i, s, t); });
    }
  }

  cardState(P, cd, t) {
    const ta = cd.t0, tf = cd.tFly, fly = 0.5;
    if (t < ta) return { visible: false, inColumn: false, arriveAge: -1 };
    if (t < tf) return { visible: true, phase: 'show', age: t - ta, inColumn: false, arriveAge: -1 };
    if (t < tf + fly) return { visible: true, phase: 'fly', u: (t - tf) / fly, inColumn: false, arriveAge: -1 };
    return { visible: false, inColumn: true, arriveAge: t - tf - fly };
  }

  drawCard(P, cd, idx, s, t) {
    const { W, H, c } = this, u = Math.min(W / 1080, H / 1920), portrait = H >= W;
    const cat = P.cats[cd.cat];
    const cw = (portrait ? 370 : 330) * u, ch = cw * 1.22;
    const homeX = W / 2, homeY = H - ch / 2 - (portrait ? 120 : 40) * u;
    let x = homeX, y = homeY, sc = 1, alpha = 1, rot = 0;
    if (s.phase === 'show') { const e = easeOutBack(s.age / 0.5); y = homeY + (1 - e) * 260 * u; sc = 0.75 + 0.25 * e; alpha = clamp(s.age / 0.2, 0, 1); rot = (1 - e) * -0.05; }
    else {
      const slot = this.slots[idx]; const e = ease(s.u);
      const tx = slot ? slot.x + slot.w / 2 : W / 2, ty = slot ? slot.y + slot.h / 2 : H * 0.5;
      const mx = (homeX + tx) / 2, my = Math.min(homeY, ty) - 60 * u;
      x = (1 - e) * (1 - e) * homeX + 2 * (1 - e) * e * mx + e * e * tx;
      y = (1 - e) * (1 - e) * homeY + 2 * (1 - e) * e * my + e * e * ty;
      sc = 1 - e * 0.82; alpha = 1 - ease((s.u - 0.75) / 0.25);
    }
    const ncat = P.cards.filter(o => o.cat === cd.cat), nIn = ncat.indexOf(cd) + 1;
    c.save(); c.globalAlpha = alpha; c.translate(x, y); c.rotate(rot); c.scale(sc, sc);
    c.shadowColor = hexA(cat.color, 0.55); c.shadowBlur = 50 * u;
    rr(c, -cw / 2, -ch / 2, cw, ch, 22 * u); c.fillStyle = '#FBF6EA'; c.fill(); c.shadowBlur = 0;
    c.save(); rr(c, -cw / 2, -ch / 2, cw, ch, 22 * u); c.clip(); c.fillStyle = cat.color; c.fillRect(-cw / 2, -ch / 2, cw, 7 * u); c.restore();
    c.textAlign = 'left'; c.direction = 'ltr'; c.font = `700 ${19 * u}px ${EN}`; c.fillStyle = '#6b6f7b';
    c.fillText(`${cat.en} · ${nIn} of ${ncat.length}`, -cw / 2 + 22 * u, -ch / 2 + 42 * u);
    c.fillStyle = cat.color; c.beginPath(); c.arc(cw / 2 - 34 * u, -ch / 2 + 35 * u, 17 * u, 0, 6.283); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `800 ${18 * u}px ${EN}`; c.fillText(String(idx + 1), cw / 2 - 34 * u, -ch / 2 + 41 * u);
    const ic = this.icons[cd.iconKey], isz = cw * 0.5;
    if (ic) c.drawImage(ic, -isz / 2, -ch / 2 + 70 * u, isz, isz);
    c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#2a2b33';
    let fs = 46 * u; c.font = `${fs}px ${AR}`; while (c.measureText(cd.ar).width > cw - 40 * u && fs > 20 * u) { fs -= 2 * u; c.font = `${fs}px ${AR}`; }
    c.fillText(cd.ar, 0, ch / 2 - 74 * u);
    c.direction = 'ltr'; fs = 23 * u; c.font = `600 ${fs}px ${EN}`; c.fillStyle = '#6b6f7b';
    while (c.measureText(cd.en).width > cw - 36 * u && fs > 12 * u) { fs -= 1 * u; c.font = `600 ${fs}px ${EN}`; }
    c.fillText(cd.en, 0, ch / 2 - 32 * u);
    c.restore();
  }
}
window.VerseRenderer = Renderer;
})();
