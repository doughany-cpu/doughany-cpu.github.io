/* 3D engine: builds the score as flat notation on a grey surface, two glowing balls that land on every onset,
   a lit keyboard strip, and renders any time t deterministically (so preview, scrubbing and export match). */
(function () {
'use strict';
const { THREE } = window.V;
const MC = window.MusicCore;

const STAFF_Z = [-5, 5];          // bottom-line z of RH (treble) and LH (bass) staff
const BASE_D = [30, 18];          // diatonic number of bottom line: E4, G2
const HEAD_OFF = 1.3, BAR_PAD = 1.6;
const zOf = (h, step) => STAFF_Z[h] - step * 0.5;

// ---------------- glyph textures ----------------
const glyphCache = {};
function glyphFromCanvas(key, cv) {
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.colorSpace = THREE.NoColorSpace;
  return (glyphCache[key] = { tex, aspect: cv.width / cv.height });
}
function textGlyph(key, ch, font, weight = '') {
  if (glyphCache[key]) return glyphCache[key];
  const S = 256, c0 = document.createElement('canvas').getContext('2d');
  c0.font = `${weight} ${S}px ${font}`;
  const m = c0.measureText(ch);
  const L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, A = m.actualBoundingBoxAscent, D = m.actualBoundingBoxDescent;
  const pad = 6, w = Math.max(8, Math.ceil(L + R) + pad * 2), h = Math.max(8, Math.ceil(A + D) + pad * 2);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); c.font = `${weight} ${S}px ${font}`; c.fillStyle = '#fff';
  c.fillText(ch, pad + L, pad + A);
  return glyphFromCanvas(key, cv);
}
function flagGlyph(key, n, down) {
  if (glyphCache[key]) return glyphCache[key];
  const w = 110, h = 300, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); c.fillStyle = '#fff';
  if (down) { c.translate(0, h); c.scale(1, -1); }
  for (let i = 0; i < n; i++) {
    const y = i * 62;
    c.beginPath(); c.moveTo(4, y); c.lineTo(20, y);
    c.bezierCurveTo(30, y + 60, 105, y + 90, 80, y + 200);
    c.bezierCurveTo(95, y + 120, 40, y + 95, 4, y + 80); c.closePath(); c.fill();
  }
  return glyphFromCanvas(key, cv);
}

function arcGeometry() {
  const N = 24, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, s = Math.sin(Math.PI * u), w = 0.035 + 0.11 * s;
    const z = s;                     // bulge (scaled per instance)
    pos.push(u, 0, z - w / 0.9, u, 0, z + w / 0.9);
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

class Inst {   // instance collector
  constructor() { this.m = []; }
  add(x, y, z, sx, sy, sz, ry = 0) { this.m.push([x, y, z, sx, sy, sz, ry]); return this.m.length - 1; }
  build(geo, mat) {
    const n = Math.max(1, this.m.length), mesh = new THREE.InstancedMesh(geo, mat, n);
    const o = new THREE.Object3D();
    if (!this.m.length) { o.scale.set(0, 0, 0); o.updateMatrix(); mesh.setMatrixAt(0, o.matrix); }
    this.m.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.scale.set(a[3], a[4], a[5]); o.rotation.set(0, a[6], 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
    mesh.frustumCulled = false; return mesh;
  }
}

function radialTex(stops) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(s => g.addColorStop(s[0], s[1])); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
function paperTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  const c = cv.getContext('2d'), im = c.createImageData(512, 512);
  for (let i = 0; i < im.data.length; i += 4) { const v = 200 + Math.random() * 55; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  c.putImageData(im, 0, 0); c.filter = 'blur(1px)'; c.drawImage(cv, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, top: { value: 0.75 }, amount: { value: 0.55 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float top; uniform float amount; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 d=vUv-0.5; float v=1.0-amount*dot(d*vec2(1.3,1.0),d*vec2(1.3,1.0))*1.6;
      float t=smoothstep(top,1.0,vUv.y); c.rgb*=v*(1.0-0.93*t); gl_FragColor=c; }`
};

class Engine {
  constructor(outCanvas) {
    this.out = outCanvas; this.ctx = outCanvas.getContext('2d');
    this.glc = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.glc, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c0e);
    this.scene.fog = new THREE.FogExp2(0x0b0c0e, 0.014);
    this.camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.5, 400);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xdde6ff, 0x1a1a1a, 0.55));
    const dl = new THREE.DirectionalLight(0xffffff, 0.55); dl.position.set(-10, 30, 20); this.scene.add(dl);
    this.settings = { rh: '#cfe2ff', lh: '#ff7440', beatW: 6.5, arc: 1, yaw: 28, elev: 32, dist: 54, bloom: 0.9, keyboard: true, light: 1, sync: 0 };
    const { EffectComposer, RenderPass, UnrealBloomPass, ShaderPass, OutputPass } = window.V;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(540, 960), 0.9, 0.55, 0.8); this.composer.addPass(this.bloom);
    this.vig = new ShaderPass(VignetteShader); this.composer.addPass(this.vig);
    this.composer.addPass(new OutputPass());
    this.balls = [0, 1].map(h => {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,255,255,0.9)'], [0.25, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo.scale.set(3.2, 3.2, 1);
      const light = new THREE.PointLight(0xffffff, 30, 0, 2);
      g.add(core, halo); this.scene.add(g, light);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,255,255,0.55)'], [0.4, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      pool.rotation.x = -Math.PI / 2; this.scene.add(pool);
      return { g, core, halo, light, pool };
    });
    const sp = new THREE.SphereGeometry(0.13, 12, 8);
    this.sparks = new THREE.InstancedMesh(sp, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), 2 * 30);
    this.sparks.frustumCulled = false; this.scene.add(this.sparks);
    this.score = null; this.W = 540; this.H = 960;
  }

  setSize(W, H) {
    this.W = W; this.H = H; this.out.width = W; this.out.height = H;
    this.kbH = this.settings.keyboard ? Math.round(H * 0.115) : 0;
    const h3 = H - this.kbH;
    this.renderer.setSize(W, h3, false); this.composer.setSize(W, h3);
    this.bloom.resolution.set(W, h3);
    this.camera.aspect = W / h3; this.camera.updateProjectionMatrix();
  }

  // ---------------- build the score ----------------
  build(sc) {
    this.score = sc;
    const s = this.settings;
    while (this.root.children.length) { const o = this.root.children.pop(); o.geometry && o.geometry.dispose(); }
    const ev = sc.events, barLen = ev.barLen, BW = s.beatW;
    const ksW = Math.abs(sc.fifths) * 0.95;
    const X0 = 8.5 + ksW + 3.2;
    this.X0 = X0;
    const xOf = k => X0 + (k / 4) * BW + Math.floor(k / barLen + 1e-9) * BAR_PAD;
    this.xOf = xOf;
    const endX = xOf(ev.bars * barLen) + 2;
    const black = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.45, metalness: 0.15 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0x9a9ca2, roughness: 0.95, map: paperTex() });
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(endX + 240, 260), paperMat);
    paper.rotation.x = -Math.PI / 2; paper.position.set(endX / 2, 0, 0); this.root.add(paper);

    const box = new Inst(), heads = new Inst(), holes = new Inst(), glow = new Inst(), dots = new Inst(), tiesU = new Inst();
    const glyphs = {};
    const G = (key, gl, x, z, h, anchor = 'c') => {
      const w = h * gl.aspect; (glyphs[key] || (glyphs[key] = { gl, inst: new Inst() })).inst.add(x + (anchor === 'l' ? w / 2 : 0), 0.035, z + (anchor === 't' ? h / 2 : anchor === 'b' ? -h / 2 : 0), w, 1, h);
    };
    const FM = '"NotoMusic", "Noto Music", serif';
    const gl = {
      g: textGlyph('g', '\u{1D11E}', FM), f: textGlyph('f', '\u{1D122}', FM),
      sharp: textGlyph('sh', '♯', FM), flat: textGlyph('fl', '♭', FM), nat: textGlyph('na', '♮', FM),
      q: textGlyph('qr', '\u{1D13D}', FM), e: textGlyph('er', '\u{1D13E}', FM), s16: textGlyph('sr', '\u{1D13F}', FM),
      f1u: flagGlyph('f1u', 1, false), f2u: flagGlyph('f2u', 2, false), f1d: flagGlyph('f1d', 1, true), f2d: flagGlyph('f2d', 2, true)
    };
    const digit = d => textGlyph('d' + d, String(d), 'Georgia, "Times New Roman", serif', '700');

    // staves, clefs, key & time signatures, barlines
    for (let h = 0; h < 2; h++) {
      for (let i = 0; i < 5; i++) box.add(endX / 2 + 1, 0.03, zOf(h, i * 2), endX - 2, 0.06, 0.075);
      if (h === 0) G('g', gl.g, 3.6, zOf(0, 3.1), 7.6); else G('f', gl.f, 3.6, zOf(1, 5.3), 3.5);
      const sharps0 = [8, 5, 9, 6, 3, 7, 4], flats0 = [4, 7, 3, 6, 2, 5, 1];
      const n = Math.abs(sc.fifths);
      for (let i = 0; i < n; i++) {
        const st = (sc.fifths > 0 ? sharps0[i] : flats0[i]) - (h === 1 ? 2 : 0);
        if (sc.fifths > 0) G('sh', gl.sharp, 7.2 + i * 0.95, zOf(h, st), 2.8); else G('fl', gl.flat, 7.2 + i * 0.95, zOf(h, st + 0.9), 2.5);
      }
      const tx = 7.4 + ksW + 1.2;
      G('d' + sc.num + 'n', digit(sc.num), tx, zOf(h, 6), 2.0);
      G('d' + sc.den + 'd', digit(sc.den), tx, zOf(h, 2), 2.0);
      for (let m = 1; m <= ev.bars; m++) {
        const bx = xOf(m * barLen) - 0.45;
        box.add(bx, 0.035, zOf(h, 4), 0.13, 0.07, 4.05);
        if (m === ev.bars) box.add(bx + 0.45, 0.035, zOf(h, 4), 0.42, 0.07, 4.05);
      }
    }
    box.add(1.0, 0.035, 0, 0.13, 0.07, 14.05);   // system bracket line

    // notes
    const headRec = [[], []];
    this.hits = [[], []];
    for (let h = 0; h < 2; h++) {
      const st = ev.staves[h];
      const groups = MC.layoutStaff(st, BASE_D[h], ev.groupLen);
      const hx = (e, i) => xOf(e.k) + HEAD_OFF + e.disp[i] * 1.24 * (e.dir === 1 ? 1 : -1);
      const stemX = e => xOf(e.k) + HEAD_OFF + (e.dir === 1 ? 0.6 : -0.6);
      // stem ends
      st.events.forEach(e => {
        if (e.v >= 16) return;
        e.end = e.dir === 1 ? Math.max(e.maxS + 7, 4) : Math.min(e.minS - 7, 4);
        if (e.v === 1 && !e.group) e.end += e.dir * 1.5;
      });
      groups.forEach(g => {
        const x1 = stemX(g[0]), xN = stemX(g[g.length - 1]);
        let slope = (g[g.length - 1].end - g[0].end) / Math.max(1, xN - x1);
        slope = Math.max(-0.25, Math.min(0.25, slope));
        if (g.length > 2) { const mid = g.slice(1, -1); if (mid.every(e => e.dir === 1 ? e.maxS > Math.max(g[0].maxS, g[g.length - 1].maxS) : e.minS < Math.min(g[0].minS, g[g.length - 1].minS))) slope = 0; }
        const has16 = g.some(e => e.v === 1), need = has16 ? 7.5 : 6.5;
        let b = g[0].dir === 1 ? -1e9 : 1e9;
        g.forEach(e => { const xi = stemX(e) - x1; const req = e.dir === 1 ? e.maxS + need : e.minS - need; b = e.dir === 1 ? Math.max(b, req - slope * xi) : Math.min(b, req - slope * xi); });
        if (g[0].dir === 1) b = Math.max(b, 4 - slope * 0); else b = Math.min(b, 4);
        g.forEach(e => { e.end = b + slope * (stemX(e) - x1); });
        // primary beam
        const dir = g[0].dir, T = 0.46;
        const za = zOf(h, b) + dir * T / 2, zb = zOf(h, b + slope * (xN - x1)) + dir * T / 2;
        const beam = (xa, xb, z1, z2) => { const dx = xb - xa, dz = z2 - z1, L = Math.hypot(dx, dz); box.add((xa + xb) / 2, 0.05, (z1 + z2) / 2, L + 0.11, 0.09, T, Math.atan2(-dz, dx)); };
        beam(x1, xN, za, zb);
        const zAt = x => za + (zb - za) * ((x - x1) / Math.max(1e-6, xN - x1)) + dir * 0.78;
        for (let i = 0; i < g.length; i++) {
          const e = g[i]; if (e.v !== 1) continue;
          const nx = g[i + 1], pv = g[i - 1];
          if (nx && nx.v === 1) { beam(stemX(e), stemX(nx), zAt(stemX(e)), zAt(stemX(nx))); }
          else if (!(pv && pv.v === 1)) {
            const xa = stemX(e), xb = (pv && !nx) ? xa - 1.1 : xa + 1.1;
            beam(Math.min(xa, xb), Math.max(xa, xb), zAt(Math.min(xa, xb)), zAt(Math.max(xa, xb)));
          }
        }
      });
      // heads, stems, flags, dots, ledgers, accidentals, ties
      st.events.forEach((e, ei) => {
        const accCols = [];
        e.heads.forEach((hd, i) => {
          const s = e.steps[i], x = hx(e, i), z = zOf(h, s);
          const id = heads.add(x, 0.04, z, 1.32, 0.12, 0.98, 0.35);
          if (e.v >= 8) holes.add(x, 0.06, z, e.v >= 16 ? 0.62 : 0.92, 0.12, e.v >= 16 ? 0.52 : 0.36, e.v >= 16 ? -0.9 : 0.6);
          const gid = glow.add(x, 0.1, z, 1.42, 0.08, 1.06, 0.35);
          const dur = e.chord.notes.find(n => n === hd.n) ? hd.n.d : 0.3;
          headRec[h].push({ gid, t: e.chord.t, dur: Math.max(0.12, hd.n.d) });
          if (s <= -2) for (let l = -2; l >= s; l -= 2) box.add(x, 0.03, zOf(h, l), 2.1, 0.06, 0.09);
          if (s >= 10) for (let l = 10; l <= s; l += 2) box.add(x, 0.03, zOf(h, l), 2.1, 0.06, 0.09);
          if (e.v === 12 || e.v === 6 || e.v === 3) { const ds = s % 2 === 0 ? s + 1 : s; dots.add(xOf(e.k) + HEAD_OFF + 1.15 + (e.disp.some(d => d) && e.dir === 1 ? 1.24 : 0), 0.04, zOf(h, ds), 0.36, 0.08, 0.36); }
          if (hd.acc !== null && hd.acc !== undefined) {
            let col = 0; while (accCols.some(a => a.col === col && Math.abs(a.s - s) < 6)) col++;
            accCols.push({ col, s });
            const ax = xOf(e.k) + HEAD_OFF - 1.45 - col * 1.05 - (e.disp.some(d => d) && e.dir === -1 ? 1.24 : 0);
            if (hd.acc === 1) G('sh', gl.sharp, ax, zOf(h, s), 2.8);
            else if (hd.acc === -1) G('fl', gl.flat, ax, zOf(h, s + 0.9), 2.5);
            else G('na', gl.nat, ax, zOf(h, s), 2.8);
          }
        });
        if (e.v < 16) {
          const sx = stemX(e), from = e.dir === 1 ? e.minS : e.maxS;
          const z1 = zOf(h, from), z2 = zOf(h, e.end);
          box.add(sx, 0.05, (z1 + z2) / 2, 0.12, 0.08, Math.abs(z2 - z1));
          if (!e.group && e.v <= 3) {
            const fl = e.v === 1 ? (e.dir === 1 ? 'f2u' : 'f2d') : (e.dir === 1 ? 'f1u' : 'f1d');
            const fh = e.v === 1 ? 3.6 : 3.0;
            G(fl, gl[fl], sx - 0.06, z2, fh, e.dir === 1 ? 'l' : 'l');
            const gg = glyphs[fl].inst.m; const last = gg[gg.length - 1]; last[2] = z2 + (e.dir === 1 ? fh / 2 : -fh / 2);
          }
        }
        if (e.tieNext) {
          const nx = st.events.slice(ei + 1).find(o => o.chord === e.chord);
          if (nx) e.heads.forEach((hd, i) => {
            const j = nx.heads.findIndex(o => o.n === hd.n); if (j < 0) return;
            const xa = hx(e, i) + 0.75, xb = hx(nx, j) - 0.75, side = e.dir === 1 ? 1 : -1;
            tiesU.add(xa, 0.045, zOf(h, e.steps[i]) + side * 0.55, Math.max(0.4, xb - xa), 1, side * 0.45);
          });
        }
        if (e.first) {
          const ai = e.dir === 1 ? (h === 0 ? e.steps.indexOf(e.maxS) : e.steps.indexOf(e.minS)) : (h === 0 ? e.steps.indexOf(e.maxS) : e.steps.indexOf(e.minS));
          this.hits[h].push({ t: e.chord.t, x: hx(e, ai), z: zOf(h, e.steps[ai]) });
        }
      });
      // rests
      st.rests.forEach(r => {
        if (r.whole) { const x = (xOf(r.k) + xOf(r.k + barLen)) / 2 - 0.2; box.add(x, 0.05, zOf(h, 6) + 0.25, 1.2, 0.1, 0.5); return; }
        const x = xOf(r.k) + HEAD_OFF;
        if (r.v === 16) box.add(x, 0.05, zOf(h, 6) + 0.25, 1.2, 0.1, 0.5);
        else if (r.v === 8) box.add(x, 0.05, zOf(h, 4) - 0.25, 1.2, 0.1, 0.5);
        else if (r.v === 4) G('qr', gl.q, x, zOf(h, 4), 2.9);
        else if (r.v === 2) G('er', gl.e, x, zOf(h, 4.4), 1.9);
        else G('sr', gl.s16, x, zOf(h, 3.4), 2.9);
      });
    }
    this.root.add(box.build(new THREE.BoxGeometry(1, 1, 1), black));
    this.root.add(heads.build(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), black));
    this.root.add(holes.build(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), paperMat));
    this.root.add(dots.build(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), black));
    this.root.add(tiesU.build(arcGeometry(), new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.5, side: THREE.DoubleSide })));
    Object.values(glyphs).forEach(o => {
      const m = new THREE.MeshStandardMaterial({ color: 0x0d0d0f, roughness: 0.5, alphaMap: o.gl.tex, transparent: true, alphaTest: 0.35, depthWrite: false });
      const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
      this.root.add(o.inst.build(geo, m));
    });
    this.glowMesh = glow.build(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    const blackC = new THREE.Color(0, 0, 0);
    for (let i = 0; i < glow.m.length; i++) this.glowMesh.setColorAt(i, blackC);
    this.root.add(this.glowMesh);
    headRec.forEach(a => a.sort((p, q) => p.t - q.t));
    this.headRec = headRec; this.lit = new Set();
    this.hits.forEach(a => a.sort((p, q) => p.t - q.t));
    // camera path: time -> x
    const pts = this.hits[0].concat(this.hits[1]).map(o => [o.t, o.x]).sort((a, b) => a[0] - b[0]);
    const cam = []; let mx = -1e9;
    pts.forEach(p => { mx = Math.max(mx, p[1]); if (cam.length && Math.abs(cam[cam.length - 1][0] - p[0]) < 1e-3) cam[cam.length - 1][1] = mx; else cam.push([p[0], mx]); });
    this.camPath = cam.length ? cam : [[0, X0]];
    this.speed = BW * sc.bpm / 60;
    this.maxDur = Math.max(1, ...sc.notes.map(n => n.d));
    this.notesByT = sc.notes.slice().sort((a, b) => a.t - b.t);
    let lo = 127, hi = 0; sc.notes.forEach(n => { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); });
    if (!sc.notes.length) { lo = 48; hi = 84; }
    lo = Math.floor(Math.min(lo, 48) / 12) * 12; hi = Math.ceil((Math.max(hi, 84) + 1) / 12) * 12 - 1;
    this.kb = { lo: Math.max(21, lo), hi: Math.min(108, hi) };
    this.applyColors();
  }

  applyColors() {
    const s = this.settings;
    this.colors = [new THREE.Color(s.rh), new THREE.Color(s.lh)];
    this.balls.forEach((b, h) => { b.core.material.color.copy(this.colors[h]).multiplyScalar(1.6); b.halo.material.color.copy(this.colors[h]); b.light.color.copy(this.colors[h]); b.pool.material.color.copy(this.colors[h]); });
    this.bloom.strength = s.bloom;
  }

  xAtTime(t) {
    const p = this.camPath;
    if (t <= p[0][0]) return p[0][1] - (p[0][0] - t) * this.speed;
    if (t >= p[p.length - 1][0]) return p[p.length - 1][1] + (t - p[p.length - 1][0]) * this.speed * 0.25;
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] <= t) lo = m; else hi = m; }
    const u = (t - p[lo][0]) / (p[hi][0] - p[lo][0]);
    return p[lo][1] + (p[hi][1] - p[lo][1]) * u;
  }

  ballAt(h, t) {
    const H = this.hits[h], s = this.settings, R = 0.42;
    if (!H.length) return null;
    if (t < H[0].t) {           // falling in
      const lead = 0.7, u = Math.max(0, 1 - (H[0].t - t) / lead);
      const y = R + 9 * (1 - u * u);
      return { x: H[0].x - (1 - u) * 2.5, y, z: H[0].z, imp: 0, seg: null, u: 0, alpha: Math.min(1, u * 3) };
    }
    let lo = 0, hi = H.length - 1;
    if (t >= H[hi].t) { const dt = t - H[hi].t; const y = R + Math.max(0, Math.sin(Math.min(dt, 0.6) / 0.6 * Math.PI)) * 1.2 * Math.exp(-dt); return { x: H[hi].x, y, z: H[hi].z, imp: Math.exp(-dt * 8), alpha: Math.max(0, 1 - Math.max(0, dt - 1.5)), u: 1 }; }
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (H[m].t <= t) lo = m; else hi = m; }
    const a = H[lo], b = H[hi], dt = b.t - a.t, u = (t - a.t) / dt;
    const height = Math.min(7, 0.9 + 2.6 * dt) * s.arc * (Math.abs(b.z - a.z) > 3 ? 1.15 : 1);
    const y = R + height * 4 * u * (1 - u);
    return { x: a.x + (b.x - a.x) * u, y, z: a.z + (b.z - a.z) * u, imp: Math.exp(-(t - a.t) * 9), u, a, b, height, alpha: 1 };
  }

  renderAt(tAudio) {
    if (!this.score) return;
    const s = this.settings, t = tAudio - s.sync / 1000;
    // camera: smoothed follow (pure function of t)
    let cx = 0, wsum = 0;
    for (let i = -6; i <= 6; i++) { const w = Math.exp(-(i * i) / 18); cx += w * this.xAtTime(t + i * 0.12); wsum += w; }
    cx /= wsum;
    const yaw = s.yaw * Math.PI / 180, el = s.elev * Math.PI / 180, D = s.dist;
    const tx = cx + 4.5, tz = -6.5 + 0.25 * Math.sin(t * 0.35);
    const dx = Math.sin(yaw), dz = -Math.cos(yaw);
    this.camera.position.set(tx - dx * D * Math.cos(el), D * Math.sin(el), tz - dz * D * Math.cos(el));
    this.camera.lookAt(tx, 0, tz);
    // balls, trails, preview dots
    const o = new THREE.Object3D(), col = new THREE.Color();
    let si = 0;
    for (let h = 0; h < 2; h++) {
      const B = this.balls[h], p = this.ballAt(h, t);
      if (!p) { B.g.visible = false; B.light.intensity = 0; B.pool.visible = false; continue; }
      B.g.visible = true; B.pool.visible = true;
      const sq = 1 - 0.28 * p.imp;
      B.g.position.set(p.x, p.y, p.z); B.core.scale.set(1 + 0.2 * p.imp, sq, 1 + 0.2 * p.imp);
      B.halo.scale.setScalar(3.0 + 2.2 * p.imp);
      B.halo.material.opacity = p.alpha;
      B.light.position.set(p.x, p.y + 0.5, p.z);
      B.light.intensity = (14 + 40 * p.imp) * s.light * p.alpha;
      const ps = 4.5 + p.y * 0.9;
      B.pool.position.set(p.x, 0.012, p.z); B.pool.scale.set(ps, ps, 1);
      B.pool.material.opacity = Math.min(1, (0.9 + p.imp) / (1 + p.y * 0.35)) * p.alpha;
      // trail (past) + preview (next arc)
      for (let i = 1; i <= 12; i++) {
        const q = this.ballAt(h, t - i * 0.028);
        const k = (1 - i / 13);
        if (q) { o.position.set(q.x, q.y, q.z); o.scale.setScalar(k * 1.5); } else o.scale.setScalar(0);
        o.updateMatrix(); this.sparks.setMatrixAt(si, o.matrix); col.copy(this.colors[h]).multiplyScalar(0.55 * k * p.alpha); this.sparks.setColorAt(si++, col);
      }
      const H = this.hits[h];
      // three small dots ahead along the upcoming path
      for (let j = 0; j < 3; j++) {
        let q = null, a = 0;
        if (p.a && p.b) {
          const uu = 0.3 + j * 0.22;
          if (uu > p.u) { const hh = p.height; q = { x: p.a.x + (p.b.x - p.a.x) * uu, y: 0.42 + hh * 4 * uu * (1 - uu), z: p.a.z + (p.b.z - p.a.z) * uu }; a = Math.min(1, (uu - p.u) * 6) * 0.9; }
        }
        if (q) { o.position.set(q.x, q.y, q.z); o.scale.setScalar(1.25); } else o.scale.setScalar(0);
        o.updateMatrix(); this.sparks.setMatrixAt(si, o.matrix); col.copy(this.colors[h]).multiplyScalar(a); this.sparks.setColorAt(si++, col);
      }
    }
    while (si < 60) { o.scale.setScalar(0); o.updateMatrix(); this.sparks.setMatrixAt(si++, o.matrix); }
    this.sparks.instanceMatrix.needsUpdate = true; if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true;
    // note glow
    const blackC = new THREE.Color(0, 0, 0), newLit = new Set();
    for (let h = 0; h < 2; h++) {
      const R = this.headRec[h];
      let lo = 0, hi = R.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (R[m].t < t - 20) lo = m + 1; else hi = m; }
      for (let i = lo; i < R.length && R[i].t <= t; i++) {
        const r = R[i], dt = t - r.t;
        let k = 1.8 * Math.exp(-dt * 7) + (dt < r.dur ? 0.55 : 0.55 * Math.exp(-(dt - r.dur) * 2.5));
        if (k < 0.01) continue;
        col.copy(this.colors[h]).multiplyScalar(k); this.glowMesh.setColorAt(r.gid, col); newLit.add(r.gid);
      }
    }
    this.lit.forEach(g => { if (!newLit.has(g)) this.glowMesh.setColorAt(g, blackC); });
    this.lit = newLit;
    if (this.glowMesh.instanceColor) this.glowMesh.instanceColor.needsUpdate = true;
    this.composer.render();
    // composite
    const c = this.ctx, W = this.W, H = this.H, kbH = this.kbH;
    c.drawImage(this.glc, 0, 0, W, H - kbH);
    if (kbH) this.drawKeyboard(t, H - kbH, kbH);
  }

  drawKeyboard(t, y0, kh) {
    const c = this.ctx, W = this.W, { lo, hi } = this.kb;
    const isBlack = p => [1, 3, 6, 8, 10].includes(p % 12);
    const whites = []; for (let p = lo; p <= hi; p++) if (!isBlack(p)) whites.push(p);
    const ww = W / whites.length;
    const active = new Map();
    const N = this.notesByT;
    let a = 0, b = N.length;
    while (a < b) { const m = (a + b) >> 1; if (N[m].t < t - this.maxDur) a = m + 1; else b = m; }
    for (let i = a; i < N.length && N[i].t <= t; i++) { const n = N[i]; if (t < n.t + n.d) { const k = 0.55 + 0.45 * Math.exp(-(t - n.t) * 5); const prev = active.get(n.p); if (!prev || prev.k < k) active.set(n.p, { h: n.h, k }); } }
    c.fillStyle = '#070708'; c.fillRect(0, y0, W, kh);
    const xOfKey = p => { let i = 0; for (const w of whites) { if (w >= p) break; i++; } return i * ww; };
    const rgb = h => { const cc = this.colors[h]; return [Math.round(Math.min(1, cc.r) * 255), Math.round(Math.min(1, cc.g) * 255), Math.round(Math.min(1, cc.b) * 255)]; };
    whites.forEach((p, i) => {
      const x = i * ww, g = c.createLinearGradient(0, y0, 0, y0 + kh);
      const act = active.get(p);
      if (act) { const [r, gg, bb] = rgb(act.h); g.addColorStop(0, `rgba(${r},${gg},${bb},${0.95 * act.k})`); g.addColorStop(1, `rgba(${r * 0.45 | 0},${gg * 0.45 | 0},${bb * 0.45 | 0},1)`); }
      else { g.addColorStop(0, '#34363c'); g.addColorStop(1, '#1b1c20'); }
      c.fillStyle = g; c.fillRect(x + 0.5, y0 + 2, ww - 1, kh - 2);
      if (p % 12 === 0) { c.fillStyle = 'rgba(255,255,255,0.28)'; c.font = `${Math.max(8, ww * 0.32) | 0}px system-ui, sans-serif`; c.textAlign = 'center'; c.fillText('C' + (p / 12 - 1), x + ww / 2, y0 + kh - ww * 0.3); }
    });
    for (let p = lo; p <= hi; p++) if (isBlack(p)) {
      const x = xOfKey(p) - ww * 0.32, act = active.get(p), bw = ww * 0.64, bh = kh * 0.62;
      const g = c.createLinearGradient(0, y0, 0, y0 + bh);
      if (act) { const [r, gg, bb] = rgb(act.h); g.addColorStop(0, `rgba(${r},${gg},${bb},${act.k})`); g.addColorStop(1, `rgba(${r * 0.35 | 0},${gg * 0.35 | 0},${bb * 0.35 | 0},1)`); }
      else { g.addColorStop(0, '#0c0c0e'); g.addColorStop(1, '#030304'); }
      c.fillStyle = g; c.fillRect(x, y0 + 2, bw, bh);
    }
    // glowing edge above lit keys
    c.save(); c.globalCompositeOperation = 'lighter';
    active.forEach((v, p) => {
      const [r, gg, bb] = rgb(v.h), x = isBlack(p) ? xOfKey(p) : xOfKey(p) + ww / 2;
      const g = c.createRadialGradient(x, y0, 0, x, y0, ww * 2.6);
      g.addColorStop(0, `rgba(${r},${gg},${bb},${0.75 * v.k})`); g.addColorStop(1, `rgba(${r},${gg},${bb},0)`);
      c.fillStyle = g; c.fillRect(x - ww * 3, y0 - ww * 2.6, ww * 6, ww * 5.2);
    });
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(0, y0, W, 2);
  }
}
window.Engine = Engine;
})();
