// Jeans criterion (unit 3, ch 1, p1a): dark cloud -> tug of war -> energy comparison -> plug in -> fragmentation -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const HEAT = '#FF8A7A';
let S = {};

// ---------- helpers ----------
function arrow(a, b, color, width = 6) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(0.26);
  const back = b.clone().sub(d.clone().multiplyScalar(0.42));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  return g;
}
function ringArrows(count, rA, rB, off, color, width = 6) {
  const g = new THREE.Group();
  for (let k = 0; k < count; k++) {
    const a = off + 2 * Math.PI * k / count, c = Math.cos(a), s = Math.sin(a);
    g.add(arrow(v3(c * rA, s * rA, 0.2), v3(c * rB, s * rB, 0.2), color, width));
  }
  return g;
}
const circle = (c, r, n = 96) => L.arcPoints(c, r, 0, Math.PI * 2, n);
function bar(color, w) {
  const geo = new THREE.PlaneGeometry(w, 1); geo.translate(0, 0.5, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  return m;
}
function cubeEdges(h, color) {
  const g = new THREE.Group();
  const P = [];
  for (const x of [-h, h]) for (const y of [-h, h]) for (const z of [-h, h]) P.push(v3(x, y, z));
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const d = P[i].clone().sub(P[j]);
    if (Math.abs(Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) - 2 * h) < 1e-6)
      g.add(L.glowLine([P[i], P[j]], { color, width: 4, halo: 3, haloOpacity: 0.22 }));
  }
  return g;
}
/** particle cloud (sphere or cube) with optional morph target (clumps) */
function makeCloud(scene, { n = 300, R = 2.8, seed = 1, size = 0.3, cube = false, body = true, x = 0, y = 0, z = 0, tgt = null, bodyOp = 0.2 }) {
  const r = L.rng(seed), base = new Float32Array(n * 3), ph = new Float32Array(n * 3), col = new Float32Array(n * 3), pos = new Float32Array(n * 3);
  const pal = ['#FDBA74', '#FB923C', '#FFE2B0', '#FDBA74'].map(c => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    let a, b, c;
    if (cube) { a = r() * 2 - 1; b = r() * 2 - 1; c = r() * 2 - 1; }
    else { do { a = r() * 2 - 1; b = r() * 2 - 1; c = r() * 2 - 1; } while (a * a + b * b + c * c > 1); }
    base.set([a * R, b * R, c * R], i * 3);
    ph.set([r(), r(), r()], i * 3);
    const k = pal[Math.floor(r() * 4)]; col.set([k.r, k.g, k.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size, map: L.glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const g = new THREE.Group(); g.position.set(x, y, z); g.add(pts);
  let bd = null;
  if (body) { bd = L.glow('#E8793A', R * 3.2, bodyOp); bd.position.z = -0.5; g.add(bd); }
  g.stars = [];
  g.set = (t, { scale = 1, jit = 0.05, op = 1, morph = 0 } = {}) => {
    g.visible = op > 0.003; if (!g.visible) return;
    const m = easeInOut(clamp(morph));
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k, p = ph[j];
        let v = base[j];
        if (tgt) v = lerp(v * scale, tgt[j], m) / 1; else v = v * scale;
        pos[j] = v + jit * Math.sin(t * (3.5 + p * 3.5) + p * 37);
      }
    }
    geo.attributes.position.needsUpdate = true; mat.opacity = op;
    if (bd) { bd.material.opacity = bodyOp * op * (1 - m); bd.scale.setScalar(R * 3.2 * scale); }
  };
  return g;
}
function clumpTargets(n, K, seed, spread, sig) {
  const r = L.rng(seed), cen = [];
  for (let k = 0; k < K; k++) {
    const a = r() * Math.PI * 2, d = spread * Math.sqrt(r());
    cen.push(v3(Math.cos(a) * d * 1.05, Math.sin(a) * d * 0.8, (r() - 0.5) * 1.6));
  }
  const tgt = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const c = cen[i % K];
    for (let k = 0; k < 3; k++) tgt[i * 3 + k] = [c.x, c.y, c.z][k] + (r() + r() + r() - 1.5) * sig;
  }
  return { tgt, cen };
}
function addStars(cloud, cen) {
  cen.forEach(c => {
    const s = L.glow('#FFF1D0', 1.2, 0), core = L.glow('#FFFFFF', 0.45, 0);
    s.position.copy(c); core.position.copy(c); cloud.add(s, core); cloud.stars.push([s, core]);
  });
}
function starsOp(cloud, f) { cloud.stars.forEach(([s, c], k) => { const o = f(k); s.material.opacity = 0.85 * o; c.material.opacity = o; }); }

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  S.T = T;
  scene.background = L.spaceBackground([[0, '#28447f'], [0.38, '#1a2d60'], [0.7, '#102046'], [1, '#09132f']]);
  L.nebula.gain = 1.0;
  S.sf = L.starfield(2600, 140, 7); scene.add(S.sf);
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const hb = b('hook'), ub = b('tug'), wb = b('why'), rb = b('result'), xb = b('twist'), tb = b('trap'), sb = b('end');

  // ================= HOOK (X=0): dark dust cloud with faint stars behind =================
  const r1 = L.rng(11);
  {
    const n = 300, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(r1() - 0.5) * 34, (r1() - 0.5) * 18, -7], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    S.hStars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, color: '#DCE8FF', map: L.glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(S.hStars);
  }
  S.blobs = []; S.rims = [];
  for (let i = 0; i < 52; i++) {
    const x = (r1() - 0.5) * 17, y = (r1() - 0.5) * 5.4 + 1.1 * Math.sin(x * 0.55) , s = 3 + r1() * 3.4;
    const mat = new THREE.SpriteMaterial({ map: L.glowTexture(), color: '#060b1f', transparent: true, opacity: 0.5 + r1() * 0.28, depthWrite: false });
    const sp = new THREE.Sprite(mat); sp.scale.setScalar(s); sp.position.set(x, y, -3 + r1() * 0.4); scene.add(sp);
    const rim = L.glow('#D07A3C', s * 1.5, 0.11); rim.position.set(x, y, -3.6); scene.add(rim);
    S.blobs.push({ sp, rim, x, y, i });
  }
  S.nb = [[-2.2, 0.4], [1.8, -0.7], [3.6, 0.9]].map(([x, y]) => {
    const g = L.glow('#FFE2B0', 1.5, 0), c = L.glow('#FFFFFF', 0.5, 0);
    g.position.set(x, y, -2.6); c.position.set(x, y, -2.55); scene.add(g, c); return { g, c, x, y };
  });
  const h0 = hb.sentences[0], h1 = hb.sentences[1], h2 = hb.sentences[2];
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: h0.end - 0.4 });
  L.label('cold gas and dust', v3(-4.6, 2.9, -2), { from: h0.start + 1.2, to: h0.end + 0.2, color: C.orange, size: 38 });
  L.label('stars behind, hidden', v3(6.2, 3.7, -6), { from: h0.start + 2.2, to: h0.end + 0.2, color: C.dim, size: 32 });
  L.label('a newborn star', v3(-2.2, 0.4, -2.6), { from: h1.start + 0.6, to: h1.end + 0.6, color: C.yellow, size: 34, anchor: 'above', dy: -10 });
  L.label('more stars forming', v3(1.8, -0.7, -2.6), { from: h1.start + 1.8, to: h1.end + 0.6, color: C.yellow, size: 32, anchor: 'below' });
  L.label('?', v3(0, 0.4, -1), { from: h2.start - 0.2, to: ub.start + 0.1, color: C.yellow, size: 150, anchor: 'center', weight: 700 });

  // ================= TUG OF WAR (X=40) =================
  const UX = 40; S.UX = UX;
  S.cA = makeCloud(scene, { n: 380, R: 2.3, seed: 21, size: 0.5, x: UX, y: 0 }); scene.add(S.cA);
  S.cB = makeCloud(scene, { n: 150, R: 1.2, seed: 22, size: 0.42, x: UX - 4.2, y: 0.2 }); scene.add(S.cB);
  S.cC = makeCloud(scene, { n: 420, R: 2.7, seed: 23, size: 0.45, x: UX + 4.4, y: 0 }); scene.add(S.cC);
  S.gArrows = ringArrows(6, 3.2, 2.55, 0.3, C.orange, 7); S.gArrows.position.set(UX, 0, 0); scene.add(S.gArrows);
  S.hArrows = ringArrows(6, 2.55, 3.2, 0.3 + Math.PI / 6, HEAT, 7); S.hArrows.position.set(UX, 0, 0); scene.add(S.hArrows);
  S.rLine = L.glowLine([v3(UX, 0, 0.3), v3(UX + 2.2, 0, 0.3)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25, dashed: true }); scene.add(S.rLine);
  const u0 = ub.sentences[0], u1 = ub.sentences[1], u2 = ub.sentences[2], u3 = ub.sentences[3];
  L.label('a cloud of gas', v3(UX, -2.7, 0), { from: u0.start + 0.2, to: u1.start, color: C.white, size: 36, anchor: 'below' });
  L.label('gravity pulls in', v3(UX - 4.2, 2.9, 0), { from: u1.start + 0.4, to: u2.start + 0.1, color: C.orange, size: 38, anchor: 'right', dx: 160 });
  L.label('more mass $M$', v3(UX - 3.0, -2.6, 0), { from: u1.start + 1.6, to: u2.start - 0.4, color: C.orange, size: 34, anchor: 'right' });
  L.label('smaller size $r$', v3(UX + 1.1, 0.05, 0.3), { from: u1.start + 3.0, to: u2.start + 0.1, color: C.purple, size: 34, anchor: 'above', dy: -6 });
  L.label('heat pushes out', v3(UX + 4.3, 3.0, 0), { from: u2.start + 0.8, to: u3.start - 0.1, color: HEAT, size: 38, anchor: 'left', dx: -90 });
  L.label('particles jiggle: temperature $T$', v3(UX - 4.2, 3.0, 0), { from: u2.start + 1.2, to: u3.start - 0.1, color: C.orange, size: 34, anchor: 'center' });
  L.label('small cloud: puffs apart', v3(UX - 4.2, -2.4, 0), { from: u3.start + 0.5, to: ub.end, color: C.orange, size: 32, anchor: 'below' });
  L.label('big cloud: shrinks', v3(UX + 4.4, -3.6, 0), { from: u3.start + 1.0, to: ub.end, color: C.orange, size: 32, anchor: 'below' });

  // ================= WHY (X=80): thin step, compare energies =================
  const WX = 80; S.WX = WX; S.wc = v3(WX - 2.8, 0.1, 0); S.wR = 2.3;
  S.cD = makeCloud(scene, { n: 340, R: 2.3, seed: 31, size: 0.5, x: S.wc.x, y: S.wc.y }); scene.add(S.cD);
  S.oOut = L.glowLine(circle(v3(S.wc.x, S.wc.y, 0.2), S.wR + 0.45), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); scene.add(S.oOut);
  S.oIn = L.glowLine(circle(v3(S.wc.x, S.wc.y, 0.2), S.wR - 0.05), { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25 }); scene.add(S.oIn);
  S.shell = new THREE.Mesh(new THREE.RingGeometry(S.wR - 0.05, S.wR + 0.45, 96), new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  S.shell.position.set(S.wc.x, S.wc.y, 0.1); scene.add(S.shell);
  S.bx = WX + 3.0;
  S.barG = bar(C.orange, 1.5); S.barG.position.set(S.bx, -2.3, 0); scene.add(S.barG);
  S.barH = bar(HEAT, 1.5); S.barH.position.set(S.bx + 2.3, -2.3, 0); scene.add(S.barH);
  S.base = L.glowLine([v3(S.bx - 1.1, -2.3, 0), v3(S.bx + 3.4, -2.3, 0)], { color: C.dim, width: 3, halo: 2, haloOpacity: 0.1 }); scene.add(S.base);
  S.tie = L.glowLine([v3(S.bx - 1.1, 0.3, 0), v3(S.bx + 3.4, 0.3, 0)], { color: C.yellow, width: 3, halo: 2, haloOpacity: 0.15, dashed: true }); scene.add(S.tie);
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2];
  S.cardT = w2.start + 2.7; S.cardEnd = wb.end - 0.15;
  L.label('one thin step $dr$', v3(S.wc.x + S.wR * 0.74, S.wc.y + S.wR * 0.74, 0.3), { from: w0.start + 0.6, to: w1.start, color: C.purple, size: 34, anchor: 'left', dx: 24, dy: -30 });
  L.label('old size', v3(S.wc.x - S.wR - 0.6, S.wc.y + 1.2, 0.3), { from: w0.start + 2.0, to: w1.start, color: C.purple, size: 30, anchor: 'right' });
  L.label('gravity<br>releases', v3(S.bx, -2.3, 0), { from: w1.start + 0.2, to: S.cardT - 0.2, color: C.orange, size: 32, anchor: 'below' });
  L.label('heat<br>demands', v3(S.bx + 2.3, -2.3, 0), { from: w1.start + 1.0, to: S.cardT - 0.2, color: HEAT, size: 32, anchor: 'below' });
  L.label('gravity wins', v3(S.bx + 1.15, 2.6, 0), { from: w2.start + 0.9, to: S.cardT, color: C.yellow, size: 40, anchor: 'above' });
  L.formulaCard('\\textcolor{#FB923C}{\\rho_J} = \\frac{3}{4\\pi\\, \\textcolor{#FB923C}{M}^{2}}\\left(\\frac{3k\\,\\textcolor{#FB923C}{T}}{G\\,\\bar m}\\right)^{3}',
    { from: S.cardT, to: S.cardEnd, pos: 'center', size: 88, notes: ['$M$: mass of the cloud', '$T$: its temperature', '$\\bar m$: mass of one molecule'] });

  // ================= RESULT (X=120): plug in =================
  const RX = 120; S.RX = RX;
  S.cE = makeCloud(scene, { n: 420, R: 2.6, seed: 41, size: 0.5, x: RX, y: 0 }); scene.add(S.cE);
  const r0 = rb.sentences[0], r1s = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3];
  S.CBX = RX + 12;     // cubes
  S.cube1 = new THREE.Group(); S.cube1.position.set(S.CBX, -1.3, 0); S.cube1.add(cubeEdges(1.5, C.purple)); scene.add(S.cube1);
  S.cube1.mol = L.glow('#FFE2B0', 1.0, 0.95); S.cube1.mol.position.set(0.4, 0.2, 0.2); S.cube1.add(S.cube1.mol);
  S.cube1.core = L.glow('#FFFFFF', 0.35, 1); S.cube1.core.position.copy(S.cube1.mol.position); S.cube1.add(S.cube1.core);
  S.cube2 = new THREE.Group(); S.cube2.position.set(S.CBX + 5.2, -1.3, 0); S.cube2.add(cubeEdges(1.5, C.purple)); scene.add(S.cube2);
  S.dense = makeCloud(scene, { n: 220, R: 1.45, seed: 42, size: 0.3, cube: true, body: false }); S.cube2.add(S.dense);
  S.sc = [S.cube1, S.cube2];
  L.label('$M = 1000\\,M_\\odot$', v3(RX - 3.1, 1.9, 0), { from: r0.start + 0.8, to: r1s.start - 0.1, color: C.orange, size: 42, anchor: 'right' });
  L.label('$T = 20$ K', v3(RX + 3.1, 1.9, 0), { from: r0.start + 1.8, to: r1s.start - 0.1, color: C.orange, size: 42, anchor: 'left' });
  L.label('molecular hydrogen', v3(RX, -3.0, 0), { from: r0.start + 2.8, to: r1s.start - 0.1, color: C.white, size: 34, anchor: 'below' });
  L.label('one cubic centimeter', v3(S.CBX, -3.4, 0), { from: r1s.start + 0.3, to: r2.start - 0.1, color: C.purple, size: 36, anchor: 'below' });
  L.label('one molecule', t => { const p = v3(); S.cube1.mol.getWorldPosition(p); return p; }, { from: r1s.start + 1.0, to: r2.start - 0.1, color: C.orange, size: 34, anchor: 'left', dx: 40 });
  L.label('needed: 1', v3(S.CBX, -3.7, 0), { from: r2.start - 0.1, to: r3.start - 0.5, color: C.orange, size: 38, anchor: 'below' });
  L.label('real clouds: $10^2$ to $10^4$ per $\\mathrm{cm}^3$', v3(S.CBX + 5.2, -3.7, 0), { from: r2.start + 0.2, to: r3.start - 0.5, color: C.teal, size: 36, anchor: 'below' });
  L.label('collapse! within a few million years', v3(RX, 3.4, 0), { from: r3.start + 0.2, to: rb.end - 0.1, color: C.yellow, size: 40, anchor: 'above' });
  L.formulaCard('\\textcolor{#FB923C}{M}=1000\\,M_\\odot,\\;\\; \\textcolor{#FB923C}{T}=20\\ \\mathrm{K}\\;\\Rightarrow\\; n_J \\approx 1\\ \\mathrm{cm}^{-3}',
    { from: r1s.start + 0.5, to: r2.start - 0.1, pos: 'top', size: 60 });

  // ================= TWIST (X=160) =================
  const XX = 160; S.XX = XX;
  const ct = clumpTargets(400, 9, 51, 3.6, 0.32);
  S.cG = makeCloud(scene, { n: 400, R: 2.5, seed: 52, size: 0.5, x: XX, y: 0, tgt: ct.tgt }); scene.add(S.cG);
  addStars(S.cG, ct.cen);
  S.turb = [0, 1, 2].map(k => { const l = L.glowLine([v3(), v3(1, 0, 0)], { color: C.orange, width: 5, halo: 3, haloOpacity: 0.22 }); scene.add(l); return l; });
  S.mag = [];
  for (const dx of [-3.4, -1.7, 0, 1.7, 3.4]) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const y = -3.1 + 6.2 * i / 40; pts.push(v3(XX + dx * (1 + 0.28 * (1 - (y / 3.1) ** 2)), y, 0.2)); }
    const l = L.glowLine(pts, { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); scene.add(l); S.mag.push(l);
  }
  S.spinPts = []; for (let i = 0; i <= 80; i++) { const a = Math.PI * 2 * i / 80; S.spinPts.push(v3(XX + 3.7 * Math.cos(a), -0.2 + 0.85 * Math.sin(a), 0.3)); }
  S.spin = L.glowLine(S.spinPts, { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.2 }); scene.add(S.spin);
  S.spinDot = L.glow(C.yellow, 0.8, 0.9); scene.add(S.spinDot);
  const x0 = xb.sentences[0], x1 = xb.sentences[1], x2 = xb.sentences[2], x3 = xb.sentences[3];
  L.label('still holding together', v3(XX, 3.0, 0), { from: x0.start + 0.4, to: x1.start, color: C.white, size: 40, anchor: 'above' });
  L.label('turbulence', v3(XX - 6.1, 2.6, 0), { from: x1.start + 0.2, to: x2.start - 0.1, color: C.orange, size: 38, anchor: 'center' });
  L.label('magnetic fields', v3(XX + 4.4, 2.9, 0), { from: x1.start + 0.9, to: x2.start - 0.1, color: C.purple, size: 38, anchor: 'left' });
  L.label('spin', v3(XX + 5.4, -0.3, 0), { from: x1.start + 1.5, to: x2.start - 0.1, color: C.yellow, size: 38, anchor: 'left' });
  L.label('density rises', v3(XX - 2.6, 1.4, 0), { from: x2.start + 0.3, to: x3.start + 0.1, color: C.orange, size: 40, anchor: 'right' });
  L.label('minimum mass falls', v3(XX + 2.6, -1.4, 0), { from: x2.start + 1.6, to: x3.start + 0.1, color: C.orange, size: 40, anchor: 'left' });
  L.label('many clumps', v3(XX - 3.6, -2.7, 0), { from: x3.start + 1.0, to: x3.start + 4.6, color: C.orange, size: 38, anchor: 'below' });
  L.label('stars born in clusters', v3(XX, 3.1, 0), { from: x3.start + 2.4, to: xb.end - 0.1, color: C.yellow, size: 40, anchor: 'above' });

  // ================= TRAP (X=240): dim background cloud =================
  const TX = 240; S.TX = TX;
  S.cH = makeCloud(scene, { n: 380, R: 2.8, seed: 61, size: 0.5, x: TX, y: 0 }); scene.add(S.cH);
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.55, to: tb.end - 0.1,
    right: { label: 'heavier cloud: needs less', tex: '\\rho_J \\propto \\frac{T^3}{M^2}', note: 'double the mass: a quarter of the density' },
    wrong: { label: 'heavier cloud: needs more', tex: 'M\\uparrow \\;\\Rightarrow\\; \\rho_J\\uparrow', note: 'gravity grows with mass, it does not shrink' },
    why: 'More mass means more gravity, and the threshold density falls like $1/M^2$.' });

  // ================= SUMMARY (X=280) =================
  const SX = 280; S.SX = SX;
  const ct2 = clumpTargets(400, 10, 71, 2.5, 0.26);
  S.cS = makeCloud(scene, { n: 400, R: 2.5, seed: 72, size: 0.5, x: SX + 4.6, y: 0.1, tgt: ct2.tgt, body: false }); scene.add(S.cS);
  addStars(S.cS, ct2.cen);
  L.bigText([
    { html: '<span class="c-or">Cold, massive</span> cloud:', at: sb.start + 0.4 },
    { html: 'gravity beats <span class="c-re">heat</span>.', at: sb.sentences[0].start + 2.2 },
    { html: 'A <span class="c-ye">cluster</span> of stars is born.', at: sb.sentences[0].start + 3.8 }],
    { from: sb.start + 0.2, css: { left: '110px', top: '330px' }, size: 60 });

  // ================= CAMERA =================
  const K = (t, pos, look, o = {}) => Object.assign({ t, pos, look, fov: 40 }, o);
  S.cam = camPath([
    K(0, [1.2, 0.4, 19.5], [0, 0, -1]),
    K(h1.start, [0.2, 0.2, 15], [0, 0, -1]),
    K(h1.start + 0.001, [-1.8, 0.3, 7.5], [-1.2, 0.3, -3], { ease: 'cut' }),
    K(h2.start - 0.2, [-0.6, 0.2, 6.2], [-0.4, 0.2, -3]),
    K(h2.start - 0.199, [0, 0.8, 18], [0, 0.2, -1], { ease: 'cut' }),
    K(ub.start - 0.01, [0, 0.4, 14.5], [0, 0.2, -1]),
    // tug
    K(ub.start, [UX - 1, 0.6, 13], [UX, 0, 0], { ease: 'cut' }),
    K(u1.start + 2.5, [UX + 0.6, 0.4, 12.0], [UX, 0, 0]),
    K(u1.start + 2.51, [UX - 2.4, 0.2, 12.6], [UX - 0.8, 0, 0], { ease: 'cut' }),
    K(u2.start - 0.01, [UX - 1.2, 0.2, 12.0], [UX - 0.3, 0, 0]),
    K(u2.start, [UX + 2.2, 0.8, 11.5], [UX + 0.6, 0.2, 0], { ease: 'cut' }),
    K(u3.start - 0.01, [UX + 1.2, 0.5, 12.8], [UX + 0.2, 0, 0]),
    K(u3.start, [UX + 0.2, 0.7, 20], [UX + 0.1, 0, 0], { ease: 'cut' }),
    K(ub.end, [UX - 0.4, 0.5, 17], [UX + 0.1, 0, 0]),
    // why
    K(wb.start, [S.wc.x - 0.6, 0.6, 12.5], [S.wc.x, 0.1, 0], { ease: 'cut' }),
    K(w1.start - 0.01, [S.wc.x + 0.6, 0.4, 11.0], [S.wc.x + 0.2, 0.1, 0]),
    K(w1.start, [WX + 0.6, 0.2, 14.8], [WX + 0.4, 0.1, 0], { ease: 'cut' }),
    K(w2.start + 3.0, [WX + 0.3, 0.7, 13.2], [WX + 0.4, 0.5, 0]),
    K(w2.start + 3.01, [WX + 0.2, 0.7, 15.5], [WX + 0.4, 0.3, 0], { ease: 'cut' }),
    K(wb.end, [WX + 0.8, 0.6, 14.5], [WX + 0.4, 0.3, 0]),
    // result
    K(rb.start, [RX - 0.8, 0.5, 13.5], [RX, 0.2, 0], { ease: 'cut' }),
    K(r1s.start - 0.01, [RX + 0.6, 0.4, 11.5], [RX, 0.1, 0]),
    K(r1s.start, [S.CBX - 0.6, -0.1, 10.5], [S.CBX, -0.6, 0], { ease: 'cut' }),
    K(r2.start - 0.01, [S.CBX + 0.8, 0.0, 9.5], [S.CBX + 0.2, -0.6, 0]),
    K(r2.start, [S.CBX + 2.4, -0.8, 14], [S.CBX + 2.6, -1.4, 0], { ease: 'cut' }),
    K(r3.start - 0.01, [S.CBX + 2.9, -0.7, 13.0], [S.CBX + 2.6, -1.4, 0]),
    K(r3.start, [RX + 0.5, 0.3, 12.5], [RX, -0.4, 0], { ease: 'cut' }),
    K(rb.end, [RX - 0.4, 0.1, 10.0], [RX, -0.2, 0]),
    // twist
    K(xb.start, [XX - 0.8, 0.6, 14], [XX, 0, 0], { ease: 'cut' }),
    K(x1.start - 0.01, [XX + 0.6, 0.4, 12.8], [XX, 0, 0]),
    K(x1.start, [XX + 1.8, 0.8, 14.6], [XX + 0.6, 0.2, 0], { ease: 'cut' }),
    K(x2.start - 0.01, [XX + 0.6, 0.5, 13.2], [XX + 0.2, 0.1, 0]),
    K(x2.start, [XX - 0.4, 0.2, 10.8], [XX, 0, 0], { ease: 'cut' }),
    K(x3.start - 0.01, [XX + 0.4, 0.1, 9.8], [XX, 0, 0]),
    K(x3.start, [XX, 0.5, 15.5], [XX, 0, 0], { ease: 'cut' }),
    K(xb.end, [XX + 0.6, 0.3, 13.0], [XX, 0, 0]),
    // trap
    K(tb.start, [TX - 1.5, 0.6, 14], [TX, 0, 0], { ease: 'cut' }),
    K(tb.start + 6.0, [TX - 0.5, 0.5, 12.8], [TX, 0, 0]),
    K(tb.start + 6.01, [TX + 1.8, 0.2, 15.5], [TX + 0.5, 0, 0], { ease: 'cut' }),
    K(tb.end, [TX + 0.6, 0.3, 13], [TX, 0, 0]),
    // summary
    K(sb.start, [SX + 1.0, 0.4, 12.5], [SX + 1.4, 0.1, 0], { ease: 'cut' }),
    K(sb.end, [SX + 0.8, 0.2, 10.8], [SX + 1.4, 0.1, 0]),
  ]);
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  const hb = T.beat('hook'), ub = T.beat('tug'), wb = T.beat('why'), rb = T.beat('result'), xb = T.beat('twist'), tb = T.beat('trap'), sb = T.beat('end');
  const st = S.cam(t);
  { const sh = 0.045 * st.pos.distanceTo(st.look); st.pos.y -= sh; st.look.y -= sh; }
  applyCam(camera, st, t, 0.03);
  S.sf.position.x = S.neb.position.x = camera.position.x;
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---------- hook
  const hOn = t < hb.end + 0.2;
  S.hStars.visible = hOn;
  S.blobs.forEach(o => { o.sp.visible = o.rim.visible = hOn; o.sp.position.x = o.x + 0.3 * Math.sin(t * 0.25 + o.i); o.rim.position.x = o.sp.position.x; });
  const h1 = hb.sentences[1];
  S.nb.forEach((n, k) => {
    const o = fade(t, h1.start + 0.5 + 0.9 * k, hb.end + 0.2, 0.5) * (0.85 + 0.15 * Math.sin(t * 5 + k));
    n.g.material.opacity = 0.8 * o; n.c.material.opacity = o; n.g.visible = n.c.visible = hOn;
  });

  // ---------- tug
  const u0 = ub.sentences[0], u1 = ub.sentences[1], u2 = ub.sentences[2], u3 = ub.sentences[3];
  const aOp = fade(t, u0.start - 0.2, u3.start + 0.4, 0.5);
  const gOn = fade(t, u1.start + 0.3, u2.start + 0.5, 0.4), hOn2 = fade(t, u2.start + 0.7, u3.start + 0.2, 0.4);
  const aScale = t < u2.start ? 1 - 0.14 * easeInOut(prog(t, u1.start, u1.end)) : lerp(0.86, 1.12, easeInOut(prog(t, u2.start, u2.start + 2.5)));
  S.cA.set(t, { scale: aScale, jit: t < u2.start ? 0.05 : 0.05 + 0.3 * easeOut(prog(t, u2.start, u2.start + 1.8)), op: aOp });
  L.fadeGroup(S.gArrows, gOn * (0.8 + 0.2 * Math.sin(t * 6)));
  L.fadeGroup(S.hArrows, hOn2 * (0.8 + 0.2 * Math.sin(t * 7)));
  S.rLine.setOpacity(fade(t, u1.start + 2.8, u2.start + 0.1, 0.4));
  const cmp = fade(t, u3.start - 0.1, ub.end + 0.3, 0.5), cu = prog(t, u3.start + 0.2, ub.end);
  S.cB.set(t, { scale: lerp(1, 2.4, easeOut(cu)), jit: 0.1 + 0.18 * cu, op: cmp * (1 - 0.7 * easeInOut(cu)) });
  S.cC.set(t, { scale: lerp(1, 0.5, easeInOut(cu)), jit: 0.04, op: cmp });

  // ---------- why
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2];
  const dimW = t >= S.cardT - 0.2 && t < S.cardEnd + 0.4 ? 0.2 : 1;
  const wo = fade(t, wb.start - 0.01, wb.end + 0.05, 0.4) * dimW;
  const shr = (S.wR - 0.3) / S.wR;
  S.cD.set(t, { scale: lerp(1, shr, easeInOut(prog(t, w0.start + 1.2, w0.start + 3.0))), jit: 0.05, op: wo });
  const circO = fade(t, w0.start + 0.3, w1.start + 0.5, 0.4) * dimW;
  S.oOut.setOpacity(circO); S.oIn.setOpacity(circO); S.shell.material.opacity = 0.16 * circO; S.shell.visible = circO > 0.01;
  const bo = fade(t, w1.start, wb.end + 0.05, 0.4) * dimW;
  const gH = lerp(2.2, 2.4, prog(t, w1.start, w1.end)) + 1.6 * easeInOut(prog(t, w2.start + 0.2, w2.start + 1.8));
  S.barG.scale.y = Math.max(0.01, gH); S.barH.scale.y = 2.4 + 0.08 * Math.sin(t * 3);
  [S.barG, S.barH].forEach(m => { m.visible = bo > 0.01; m.material.opacity = 0.85 * bo; });
  S.base.setOpacity(bo * 0.8); S.tie.setOpacity(bo * 0.7 * prog(t, w1.start + 1.2, w1.start + 2.2));
  S.tie.position.y = 0.0;

  // ---------- result
  const r0 = rb.sentences[0], r1 = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3];
  const eO = fade(t, rb.start - 0.01, r1.start - 0.05, 0.4) + fade(t, r3.start - 0.1, rb.end + 0.05, 0.5);
  const eIn = t >= r3.start - 0.1;
  S.cE.set(t, { scale: eIn ? lerp(1, 0.5, easeInOut(prog(t, r3.start + 0.3, rb.end))) : 1, jit: 0.05, op: clamp(eO) });
  const cubeO = fade(t, r1.start - 0.1, r3.start, 0.4);
  S.cube1.rotation.y = 0.5 + 0.25 * t; S.cube1.rotation.x = 0.35; S.cube2.rotation.y = 0.5 + 0.25 * t; S.cube2.rotation.x = 0.35;
  L.fadeGroup(S.cube1, cubeO);
  S.cube1.mol.material.opacity = 0.95 * cubeO * (0.85 + 0.15 * Math.sin(t * 4)); S.cube1.core.material.opacity = cubeO;
  S.cube1.mol.position.set(0.4 + 0.12 * Math.sin(t * 3.1), 0.2 + 0.12 * Math.sin(t * 2.3), 0.2);
  S.cube1.core.position.copy(S.cube1.mol.position);
  const c2 = fade(t, r2.start - 0.1, r3.start, 0.4);
  L.fadeGroup(S.cube2, c2);
  S.dense.set(t, { scale: 1, jit: 0.08, op: c2 });

  // ---------- twist
  const x0 = xb.sentences[0], x1 = xb.sentences[1], x2 = xb.sentences[2], x3 = xb.sentences[3];
  const gO = fade(t, xb.start - 0.01, xb.end + 0.05, 0.4);
  const sc = t < x2.start ? 1.04 + 0.02 * Math.sin(t) : (t < x3.start ? lerp(1.04, 0.55, easeInOut(prog(t, x2.start + 0.3, x3.start - 0.5))) : lerp(0.55, 1, easeInOut(prog(t, x3.start, x3.start + 1.5))));
  const mrph = prog(t, x3.start + 0.2, x3.start + 3.6);
  S.cG.set(t, { scale: sc, jit: 0.05, op: gO, morph: mrph });
  starsOp(S.cG, k => gO * prog(t, x3.start + 3.0 + 0.12 * k, x3.start + 3.7 + 0.12 * k));
  const sup = fade(t, x1.start + 0.1, x2.start + 0.2, 0.4);
  S.turb.forEach((l, k) => {
    const pts = [], y0 = 1.6 - 0.9 * k, xs = S.XX - 7.2;
    for (let i = 0; i <= 30; i++) { const u = i / 30; pts.push(v3(xs + 2.3 * u, y0 + 0.28 * Math.sin(u * 14 + t * 6 + k * 2) * (0.6 + 0.4 * Math.sin(t * 2 + k)), 0.2)); }
    l.setPoints(pts); l.setOpacity(sup * prog(t, x1.start + 0.1 + 0.15 * k, x1.start + 0.6 + 0.15 * k));
  });
  S.mag.forEach(l => l.setOpacity(sup * prog(t, x1.start + 0.9, x1.start + 1.6)));
  S.spin.setOpacity(sup * prog(t, x1.start + 1.5, x1.start + 2.1));
  const sa = t * 2.2; S.spinDot.position.set(S.XX + 3.7 * Math.cos(sa), -0.2 + 0.85 * Math.sin(sa), 0.35);
  S.spinDot.material.opacity = 0.9 * sup * prog(t, x1.start + 1.6, x1.start + 2.1); S.spinDot.visible = sup > 0.01;

  // ---------- trap
  S.cH.set(t, { scale: 1 + 0.03 * Math.sin(t * 0.7), jit: 0.06, op: 0.55 * fade(t, tb.start - 0.01, tb.end + 0.05, 0.4) });

  // ---------- summary
  const sO = fade(t, sb.start - 0.01, Infinity, 0.5);
  S.cS.set(t, { scale: 1, jit: 0.05, op: sO, morph: 1 });
  starsOp(S.cS, k => sO * (0.8 + 0.2 * Math.sin(t * 3 + k * 1.7)) * prog(t, sb.start + 0.3 + 0.15 * k, sb.start + 0.9 + 0.15 * k));
}
