// Halo (unit 4, ch 4): planets slow outward -> galaxy Doppler -> flat rotation curve -> M = v^2 r / G -> dark halo -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const BLUE = '#7DB4FF', REDW = '#FF7A6B', DARK = '#8FA3F0';
let S = {};

function arrowPts(a, d, len, head = 0.28) {
  const tip = a.clone().add(d.clone().multiplyScalar(len)), n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const bk = tip.clone().sub(d.clone().multiplyScalar(head));
  return [a, tip, bk.clone().add(n), tip, bk.clone().sub(n)];
}
function arrow(a, b, color, width = 6, head = 0.4) {
  const d = b.clone().sub(a); const len = d.length(); d.normalize();
  const g = L.glowLine(arrowPts(a, d, len, head), { color, width, halo: 3, haloOpacity: 0.25 });
  return g;
}
const circ = (c, r, n = 120) => L.arcPoints(c, r, 0, Math.PI * 2, n);

// rotation curve (plot units): r 0..14, v 0..5.5
const Vc = r => 4.6 * (1 - Math.exp(-r / 1.8)) + 0.0 * r;
const RD = 6.5;
const Vk = r => r <= RD ? Vc(r) : Vc(RD) * Math.sqrt(RD / r);

function makeGalaxy(scene) {
  const rnd = L.rng(11), N = 4200, NB = 700;
  const G = new THREE.Group(); scene.add(G);
  const rr = new Float32Array(N + NB), th = new Float32Array(N + NB), base = new Float32Array((N + NB) * 3);
  const cA = new THREE.Color('#BFD4FF'), cB = new THREE.Color('#FFD9A0'), cC = new THREE.Color('#FFB27A');
  for (let i = 0; i < N + NB; i++) {
    let r, a, col;
    if (i < NB) { r = Math.abs((rnd() + rnd() + rnd() - 1.5)) * 1.6 + 0.1; a = rnd() * 6.283; col = cB.clone().lerp(cC, rnd() * 0.5); }
    else {
      const u = rnd(); r = 0.5 + 7.2 * Math.pow(u, 0.75);
      const arm = rnd() < 0.5 ? 0 : Math.PI;
      const sc = (rnd() + rnd() - 1) * (0.5 + 0.12 * r);
      a = rnd() < 0.3 ? rnd() * 6.283 : arm + 1.9 * Math.log(1 + r / 1.1) * 1.4 + sc;
      col = cA.clone().lerp(cB, clamp(1 - r / 6) * 0.6 * rnd());
    }
    rr[i] = r; th[i] = a; base.set([col.r, col.g, col.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array((N + NB) * 3), colA = new Float32Array((N + NB) * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  const mat = new THREE.PointsMaterial({ map: L.glowTexture(), size: 0.42, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; G.add(pts);
  const core = L.glow('#FFD9A0', 3.4, 0.55); G.add(core);
  const bT = new THREE.Color(BLUE), rT = new THREE.Color(REDW);
  const wEff = r => 0.5 / (r + 4);
  G.set = (t, tint, op) => {
    mat.opacity = 0.5 * op; core.material.opacity = 0.4 * op;
    for (let i = 0; i < rr.length; i++) {
      const r = rr[i], a = th[i] - wEff(r) * t;
      const x = r * Math.cos(a), y = r * Math.sin(a);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = 0;
      const c = clamp(x / 3.2, -1, 1), k = Math.abs(c) * tint * 0.8, tc = c < 0 ? bT : rT;
      colA[i * 3] = lerp(base[i * 3], tc.r, k); colA[i * 3 + 1] = lerp(base[i * 3 + 1], tc.g, k); colA[i * 3 + 2] = lerp(base[i * 3 + 2], tc.b, k);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  };
  G.edge = { r: 6.3, a0: 0.9, w: wEff(6.3) };
  G.edgePos = t => { const a = G.edge.a0 - G.edge.w * t; return v3(G.edge.r * Math.cos(a), G.edge.r * Math.sin(a), 0); };
  G.edgeDir = t => { const a = G.edge.a0 - G.edge.w * t; return v3(Math.sin(a), -Math.cos(a), 0); };
  return G;
}

function makeHalo(scene) {
  const rnd = L.rng(5), N = 1700, Rh = 11;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { // rho ~ 1/r^2  =>  uniform in r
    const r = Rh * rnd(), u = rnd() * 2 - 1, p = rnd() * 6.283, s = Math.sqrt(1 - u * u);
    pos.set([r * s * Math.cos(p), r * u, r * s * Math.sin(p)], i * 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: L.glowTexture(), size: 0.55, color: DARK, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 });
  const g = new THREE.Group(); const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; g.add(pts);
  const sh = L.glow('#5A6FD0', Rh * 2.4, 0.35); g.add(sh);
  const rings = [0, 1, 2].map(k => {
    const p = L.arcPoints(v3(0, 0, 0), Rh, 0, Math.PI * 2, 120, k === 0 ? 'xy' : k === 1 ? 'xz' : 'yz');
    const ln = L.glowLine(p, { color: DARK, width: 3, halo: 3, haloOpacity: 0.12, opacity: 0.55 }); g.add(ln); return ln;
  });
  g.mat = mat; g.sh = sh; g.rings = rings; g.Rh = Rh;
  scene.add(g); return g;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  scene.background = L.spaceBackground([[0, '#264278'], [0.38, '#1a2f5f'], [0.7, '#10214a'], [1, '#091331']]);
  L.nebula.gain = 0.7;
  S.stars = L.starfield(2600, 140, 7); scene.add(S.stars);
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const hb = b('hook'), mb = b('measure'), rb_ = b('rubin'), wb = b('why'), rb = b('result'), tb = b('trap'), sb = b('end');
  S.B = { hb, mb, rb_, wb, rb, tb, sb };

  // ===== hook: solar system (origin)
  S.sun = new THREE.Group(); S.sun.add(L.glow(C.orange, 3.4, 0.8), L.glow('#FFF1C9', 1.3, 1)); scene.add(S.sun);
  const plan = [['Mercury', 1.4, '#C9B8A6'], ['Venus', 2.2, '#F2D58A'], ['Earth', 3.1, '#6FB7FF'], ['Mars', 4.1, '#FF8F6B'], ['Jupiter', 5.8, '#F0C58E'], ['Neptune', 8.1, '#7AA2FF']];
  S.pl = plan.map(([name, r, col]) => {
    const ring = L.glowLine(circ(v3(), r, 140), { color: '#6B7BA8', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.55 }); scene.add(ring);
    const g = new THREE.Group(); g.add(L.glow(col, 1.5 + 0.1 * r, 0.95), L.glow('#FFFFFF', 0.55, 1)); scene.add(g);
    const arw = L.glowLine(arrowPts(v3(), v3(1, 0, 0), 1, 0.3), { color: C.orange, width: 6, halo: 3, haloOpacity: 0.25 }); scene.add(arw);
    return { name, r, ring, g, arw, a0: 0.6 + 1.1 * r, w: 0.9 * Math.pow(1.4 / r, 1.5) };
  });
  const pos = i => t => { const p = S.pl[i], a = p.a0 + p.w * t; return v3(p.r * Math.cos(a), p.r * Math.sin(a), 0); };
  S.plPos = pos;
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: hb.sentences[0].end + 0.6 });
  const h0 = hb.sentences[0], h1 = hb.sentences[1], h2 = hb.sentences[2];
  L.label('Mercury: <b>fast</b>', () => pos(0)(S.t).multiplyScalar(1 + 2.4 / 1.4), { from: h0.start + 0.3, to: h1.start, color: C.orange, size: 34, anchor: 'center' });
  L.label('Neptune: <b>slow</b>', () => pos(5)(S.t).multiplyScalar(1 + 2.4 / 8.1), { from: h0.start + 1.9, to: h2.start - 0.6, color: C.orange, size: 34, anchor: 'center' });
  L.label('shorter arrow = slower', v3(0, -8.4, 0), { from: h1.start, to: h2.start - 0.8, color: C.white, size: 32, anchor: 'center' });
  L.label('edge star', () => S.G.localToWorld(S.G.edgePos(S.t)), { from: h2.start + 1.5, to: mb.start + 0.6, color: C.orange, size: 34, anchor: 'above' });
  L.label('how fast?', () => S.G.localToWorld(S.G.edgePos(S.t).add(S.G.edgeDir(S.t).multiplyScalar(1.8))), { from: h2.start + 2.6, to: mb.start + 0.6, color: C.white, size: 32, anchor: 'right' });

  // ===== galaxy + halo (origin)
  S.G = makeGalaxy(scene);
  S.edgeStar = L.glow(C.orange, 1.5, 0.95); S.G.add(S.edgeStar);
  S.edgeArrow = L.glowLine(arrowPts(v3(), v3(1, 0, 0), 1.5, 0.45), { color: C.orange, width: 6, halo: 3, haloOpacity: 0.25 }); S.G.add(S.edgeArrow);
  S.H = makeHalo(scene);
  const m1 = mb.sentences[1], m2 = mb.sentences[2], m3 = mb.sentences[3];
  L.label('toward us: <b>blueshift</b>', v3(-7.2, 2.6, 0), { from: m1.start + 0.9, to: mb.sentences[2].start - 0.8, color: BLUE, size: 36, anchor: 'above' });
  L.label('away from us: <b>redshift</b>', v3(7.2, 2.6, 0), { from: m1.start + 3.6, to: mb.sentences[2].start - 0.8, color: REDW, size: 36, anchor: 'above' });
  L.label('galaxy, seen almost edge-on', v3(0, -3.2, 0), { from: mb.start + 3.0, to: m1.start + 0.6, color: C.white, size: 32, anchor: 'below' });

  // ===== spectra (X1)
  const X1 = 40; S.X1 = X1;
  S.sp = [['21 cm hydrogen line (radio)', 2.3], ['glowing hydrogen (star forming)', 0.6], ['carbon monoxide (CO gas)', -1.1]].map(([name, y], i) => {
    const g = new THREE.Group();
    g.add(L.glowLine([v3(X1 - 6.5, y, 0), v3(X1 + 6.5, y, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6 }));
    const ref = L.glowLine([v3(X1, y - 0.5, 0), v3(X1, y + 0.5, 0)], { color: '#9AA8C6', width: 5, halo: 3, haloOpacity: 0.15 });
    const bl = L.glowLine([v3(X1 - 1.8, y - 0.5, 0), v3(X1 - 1.8, y + 0.5, 0)], { color: BLUE, width: 7, halo: 4, haloOpacity: 0.3 });
    const rd = L.glowLine([v3(X1 + 1.8, y - 0.5, 0), v3(X1 + 1.8, y + 0.5, 0)], { color: REDW, width: 7, halo: 4, haloOpacity: 0.3 });
    g.add(ref, bl, rd); scene.add(g);
    const st = m2.start + (i === 0 ? 0.2 : i === 1 ? 3.2 : 4.6);
    L.label(name, v3(X1, y + 0.85, 0), { from: st, to: m3.start - 0.3, color: C.white, size: 30, anchor: 'above' });
    return { g, ref, bl, rd, st };
  });
  L.label('lab position', v3(X1 + 0.1, -2.5, 0), { from: m2.start + 1.0, to: m3.start - 0.3, color: '#9AA8C6', size: 28, anchor: 'below' });
  L.label('blue side', v3(X1 - 1.8, -2.5, 0), { from: m2.start + 1.6, to: m3.start - 0.3, color: BLUE, size: 28, anchor: 'below' });
  L.label('red side', v3(X1 + 1.8, -2.5, 0), { from: m2.start + 1.6, to: m3.start - 0.3, color: REDW, size: 28, anchor: 'below' });

  // ===== plot (PX)
  const PX = 80; S.PX = PX;
  const P = (r, v) => v3(PX - 6 + 0.9 * r, -2.8 + 1.0 * v, 0); S.P = P;
  S.axX = arrow(P(-0.3, 0), P(14.9, 0), C.dim, 3, 0.35); S.axY = arrow(P(0, -0.2), P(0, 6.2), C.dim, 3, 0.35); scene.add(S.axX, S.axY);
  const rd = L.rng(23);
  S.dots = []; for (let r = 0.7; r <= 14.01; r += 0.7) {
    const v = Vc(r) + (rd() - 0.5) * 0.28; const d = L.glow(C.teal, 0.55, 0.95); d.position.copy(P(r, v)); scene.add(d); S.dots.push({ d, r });
  }
  const cur = []; for (let i = 0; i <= 100; i++) { const r = 14 * i / 100; cur.push(P(r, Vc(r))); }
  S.curve = L.glowLine(cur, { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); scene.add(S.curve);
  const kep = []; for (let i = 0; i <= 60; i++) { const r = RD + (14 - RD) * i / 60; kep.push(P(r, Vk(r))); }
  S.kep = L.glowLine(kep, { color: C.orange, width: 6, halo: 4, haloOpacity: 0.28, dashed: true }); scene.add(S.kep);
  S.edgeLine = L.glowLine([P(RD, 0), P(RD, 5.6)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); scene.add(S.edgeLine);
  L.label('radius $r$', P(14.9, 0).add(v3(0, -0.15, 0)), { from: m3.start + 0.6, to: rb_.start, color: C.purple, size: 34, anchor: 'below', dx: -30 });
  L.label('speed $v$', P(0, 6.2), { from: m3.start + 0.2, to: rb_.start, color: C.teal, size: 34, anchor: 'right' });
  L.label('measured dots', P(11, Vc(11) + 0.15), { from: m3.start + 2.2, to: rb_.start, color: C.teal, size: 30, anchor: 'above' });
  const r0 = rb.sentences[0], r1 = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3], r4 = rb.sentences[4];
  L.label('rises, then <b>flat</b>', P(10.5, Vc(10.5) + 0.7), { from: r0.start + 1.0, to: rb.start + 7.2, color: C.teal, size: 36, anchor: 'above' });
  L.label('edge of the visible disk', P(RD, 0.0), { from: r1.start - 0.4, to: rb.start + 7.2, color: C.purple, size: 30, anchor: 'center', dy: 34, dx: 0 });
  L.label('expected from visible mass<br>(falls like $r^{-1/2}$)', P(11.0, Vk(11) - 0.2), { from: r1.start + 0.4, to: rb.start + 7.2, color: C.orange, size: 30, anchor: 'below' });

  // ===== why (WX): circular orbit, mass inside
  const WX = 120; S.WX = WX;
  S.wMass = new THREE.Group(); S.wMass.position.set(WX, 0, 0);
  S.wDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: C.orange, transparent: true, opacity: 0.16, depthWrite: false }));
  S.wMass.add(S.wDisc, L.glow(C.orange, 3.4, 0.9), L.glow('#FFE2B0', 1.2, 1)); scene.add(S.wMass);
  S.wOrb = L.glowLine(circ(v3(), 1, 140), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.15, opacity: 0.8, dashed: true }); S.wOrb.position.set(WX, 0, 0); scene.add(S.wOrb);
  S.wStar = new THREE.Group(); S.wStar.add(L.glow(C.yellow, 1.0, 0.95), L.glow('#FFFFFF', 0.4, 1)); scene.add(S.wStar);
  S.wRad = L.glowLine([v3(), v3(1, 0, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.22 }); scene.add(S.wRad);
  S.wV = L.glowLine(arrowPts(v3(), v3(0, 1, 0), 1.5, 0.35), { color: C.teal, width: 6, halo: 3, haloOpacity: 0.25 }); scene.add(S.wV);
  S.wF = L.glowLine(arrowPts(v3(), v3(-1, 0, 0), 1.4, 0.35), { color: C.yellow, width: 6, halo: 3, haloOpacity: 0.25 }); scene.add(S.wF);
  S.wR = t => t < wb.sentences[2].start + 0.6 ? 2.0 : lerp(2.0, 3.0, easeInOut(prog(t, wb.sentences[2].start + 0.6, wb.sentences[2].start + 4.0)));
  S.wA = t => 0.35 + 0.55 * (t - wb.start);
  const wp = t => { const a = S.wA(t), R = S.wR(t); return v3(WX + R * Math.cos(a), R * Math.sin(a), 0); };
  S.wPos = wp;
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2];
  L.label('star', () => wp(S.t), { from: w0.start + 0.3, to: w1.start, color: C.yellow, size: 32, anchor: 'above', dy: -16 });
  L.label('gravity pulls in', () => wp(S.t).add(v3(-0.9, 0, 0)), { from: w0.start + 1.2, to: w1.start - 0.4, color: C.yellow, size: 30, anchor: 'below', dy: 18 });
  L.label('speed $v$', () => { const a = S.wA(S.t), p = wp(S.t); return p.add(v3(-Math.sin(a), Math.cos(a), 0).multiplyScalar(2.3)); }, { from: w0.start + 2.0, to: wb.end, color: C.teal, size: 32, anchor: 'center' });
  L.label('radius $r$', () => { const a = S.wA(S.t), R = S.wR(S.t) * 0.5; return v3(WX + R * Math.cos(a) - 0.55 * Math.sin(a), R * Math.sin(a) + 0.55 * Math.cos(a), 0); }, { from: w1.start, to: wb.end, color: C.purple, size: 32, anchor: 'center' });
  L.label('mass inside: $M$', () => v3(WX - S.wR(S.t) - 0.5, 0, 0), { from: w1.start + 0.4, to: w2.start + 0.5, color: C.orange, size: 34, anchor: 'right' });
  L.label('more mass inside', () => v3(WX - S.wR(S.t) - 0.5, 0, 0), { from: w2.start + 1.5, to: wb.end, color: C.orange, size: 34, anchor: 'right' });
  L.label('same speed $v$', () => v3(WX + S.wR(S.t) + 0.5, 0.0, 0), { from: w2.start + 1.0, to: wb.end, color: C.teal, size: 34, anchor: 'left' });
  L.formulaCard('\\textcolor{#FB923C}{M}(\\textcolor{#C4A8FF}{r}) = \\frac{\\textcolor{#2DD4BF}{v}^2\\,\\textcolor{#C4A8FF}{r}}{G}',
    { from: w1.start + 1.6, to: wb.end - 0.1, pos: 'top', size: 82, notes: ['$M$: mass inside the orbit', '$v$: speed of the star', '$r$: orbit radius'] });

  // ===== result: halo labels, formula, Milky Way pie
  L.label('bright disk', v3(-6.0, -0.9, 0), { from: r2.start + 1.2, to: r4.start - 0.2, color: C.orange, size: 34, anchor: 'above' });
  L.label('dark halo', v3(-8.6, 6.0, 0), { from: r3.start - 0.2, to: r4.start - 0.2, color: DARK, size: 44, anchor: 'right' });
  L.formulaCard('\\textcolor{#FB923C}{\\rho} \\propto \\frac{1}{\\textcolor{#C4A8FF}{r}^{2}}',
    { from: r2.start + 0.9, to: r3.end + 0.2, pos: 'top', size: 86, notes: ['mass $\\propto r$, volume $\\propto r^3$'] });
  const MX = 160; S.MX = MX;
  S.pie1 = L.glowLine(L.arcPoints(v3(MX, 0, 0), 3.0, Math.PI / 2, Math.PI / 2 - 0.18 * 2 * Math.PI, 60), { color: C.orange, width: 76, halo: 1.3, haloOpacity: 0.2 }); scene.add(S.pie1);
  S.pie2 = L.glowLine(L.arcPoints(v3(MX, 0, 0), 3.0, Math.PI / 2 - 0.18 * 2 * Math.PI, Math.PI / 2 - 2 * Math.PI, 120), { color: '#4A5FB8', width: 76, halo: 1.3, haloOpacity: 0.2 }); scene.add(S.pie2); S.pie2.setOpacity(0.8); S.pie1.setOpacity(0.85);
  S.pieRing = L.glowLine(circ(v3(MX, 0, 0), 3.0, 120), { color: '#8090B0', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.7, dashed: true }); scene.add(S.pieRing);
  L.label('Milky Way', v3(MX, 0.15, 0), { from: r4.start - 0.2, to: rb.end, color: C.white, size: 40, anchor: 'center' });
  L.label('flat curve out to about 30 kpc', v3(MX, 3.9, 0), { from: r4.start - 0.1, to: r4.start + 3.2, color: C.teal, size: 34, anchor: 'above' });
  L.label('visible: stars and gas<br>10 to 20 percent', v3(MX + 3.6, 1.6, 0), { from: r4.start + 2.0, to: rb.end, color: C.orange, size: 32 });
  L.label('<b>dark</b>: 80 to 90 percent', v3(MX - 3.6, -1.4, 0), { from: r4.start + 3.2, to: rb.end, color: DARK, size: 36, anchor: 'right' });

  // ===== history (paper)
  L.paperCard({ from: rb_.start, to: rb_.end, kicker: 'Carnegie · 1970s', title: 'Vera Rubin and Kent Ford', subtitle: 'rotation curves of spiral galaxies',
    lines: [{ html: 'Galaxy after galaxy: speed against radius', at: rb_.sentences[0].start + 3.2 },
      { html: 'Far out, almost no light... yet the curve stays <span class="acc">flat</span>', at: rb_.sentences[1].start },
      { html: 'Gravity of what we see cannot explain it', at: rb_.sentences[1].start + 2.8 }],
    svg: `<svg viewBox="0 0 400 400"><line x1="50" y1="350" x2="360" y2="350"/><line x1="50" y1="350" x2="50" y2="110"/>
      <path d="M50 350 C 70 250 100 190 150 175 C 220 160 290 158 350 156"/><path d="M150 175 C 200 205 270 250 350 290" stroke-dasharray="6 8"/><polyline points="340,148 352,156 340,164"/></svg>` });

  // ===== trap
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 4.6, to: tb.end - 0.1,
    right: { label: 'v constant: mass keeps growing', tex: 'M\\propto r', note: 'each larger orbit encloses more mass' },
    wrong: { label: 'v constant: mass stopped', tex: 'M=\\text{const}', note: 'that would make the curve fall' },
    why: 'Each larger orbit encloses more mass than the last.' });

  // ===== summary
  const s0 = sb.sentences[0];
  L.bigText([{ html: 'Edge stars spin <span class="c-or">too fast</span>.', at: sb.start + 0.4 },
    { html: 'The light we see holds <span class="c-or">too little mass</span>.', at: s0.start + 2.6 },
    { html: 'Most of the mass is <span style="color:#8FA3F0">dark</span>.', at: s0.start + 4.6 }],
    { from: sb.start + 0.2, css: { left: '70px', top: '330px' }, size: 46 });

  // ===== camera
  const O = [0, 0, 0];
  S.cam = camPath([
    { t: 0, pos: [0.6, -2.5, 22], look: [0, 0, 0], fov: 40 },
    { t: 9.2, pos: [0, -1.0, 25], look: [0, -0.3, 0], fov: 40 },
    { t: mb.start, pos: [0, 0.5, 26], look: O, fov: 40 },
    { t: mb.start + 6, pos: [0, 0.9, 18], look: [0, 0, 0], fov: 40 },
    { t: m2.start - 0.8, pos: [0.6, 0.6, 16], look: [0, 0, 0], fov: 40 },
    { t: m2.start - 0.4, pos: [X1 - 1, 0.2, 14.5], look: [X1, 0, 0], fov: 40, ease: 'cut' },
    { t: m3.start - 0.5, pos: [X1 + 1.0, 0.1, 12.5], look: [X1, 0, 0], fov: 40 },
    { t: m3.start - 0.4, pos: [PX - 0.5, 0.2, 15.5], look: [PX + 0.3, -0.9, 0], fov: 40, ease: 'cut' },
    { t: rb_.start, pos: [PX + 0.8, 0.2, 13.5], look: [PX + 0.2, -0.9, 0], fov: 40 },
    { t: rb_.end, pos: [PX, 0.2, 13], look: [PX, -0.9, 0], fov: 40 },
    { t: wb.start, pos: [WX, 0.4, 13.5], look: [WX, 0.8, 0], fov: 40, ease: 'cut' },
    { t: w1.start + 0.5, pos: [WX + 0.8, 0.8, 11.8], look: [WX, 0.7, 0], fov: 40 },
    { t: w1.start + 0.6, pos: [WX - 0.6, 1.95, 18], look: [WX, 1.95, 0], fov: 40, ease: 'cut' },
    { t: w2.start + 4.0, pos: [WX + 0.5, 2.6, 24], look: [WX, 2.6, 0], fov: 40 },
    { t: wb.end, pos: [WX + 0.8, 2.6, 23.5], look: [WX, 2.6, 0], fov: 40 },
    { t: rb.start, pos: [PX + 0.6, 0.3, 15.5], look: [PX + 0.2, -0.9, 0], fov: 40, ease: 'cut' },
    { t: r2.start - 0.2, pos: [PX - 0.3, 0.2, 13.5], look: [PX + 0.2, -0.9, 0], fov: 40 },
    { t: r2.start - 0.1, pos: [-2, 3.2, 29], look: [0, 3.4, 0], fov: 40, ease: 'cut' },
    { t: r4.start - 0.3, pos: [2, 3.6, 32], look: [0, 3.8, 0], fov: 40 },
    { t: r4.start - 0.2, pos: [MX - 0.6, 0.4, 17], look: [MX, 0.2, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [MX + 0.6, 0.3, 15.5], look: [MX, 0.2, 0], fov: 40 },
    { t: tb.start, pos: [-2, 1.5, 26], look: [0, 0, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [2, 0.5, 22], look: [0, 0, 0], fov: 40 },
    { t: sb.start, pos: [-9.4, 0.5, 25], look: [-9.4, 0, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [-8.8, 0.2, 22.5], look: [-8.8, 0, 0], fov: 40 },
  ]);
  S.t = 0;
}

const tiltKeys = [[0, 0.1], [9, 0.1], [14.0, 0.15], [19.5, 1.2], [74.5, 1.2], [75.5, 1.0], [79, 0.95], [91.5, 0.95], [97, 0.5], [105, 0.5], [113.2, 0.7]];
function tiltAt(t) { for (let i = 1; i < tiltKeys.length; i++) if (t <= tiltKeys[i][0]) { const [a, x] = tiltKeys[i - 1], [b, y] = tiltKeys[i]; return lerp(x, y, easeInOut(prog(t, a, b))); } return tiltKeys.at(-1)[1]; }

export function render(t, ctx) {
  const { camera } = ctx; const { hb, mb, rb_, wb, rb, tb, sb } = S.B;
  S.t = t;
  const st = S.cam(t); applyCam(camera, st, t, 0.03);
  S.stars.position.copy(camera.position).multiplyScalar(0.95); S.neb.position.copy(camera.position).multiplyScalar(0.9);
  ctx.scene.children.forEach(o => o.update && o.update(t));
  const h2 = hb.sentences[2], m2 = mb.sentences[2], m3 = mb.sentences[3];
  const r2 = rb.sentences[2], r4 = rb.sentences[4];

  // solar system
  const pO = 1 - prog(t, h2.start - 0.8, h2.start + 0.9);
  S.sun.visible = pO > 0; S.sun.scale.setScalar(1);
  L.fadeGroup(S.sun, pO);
  S.pl.forEach((p, i) => {
    const a = p.a0 + p.w * t, pos = v3(p.r * Math.cos(a), p.r * Math.sin(a), 0), d = v3(-Math.sin(a), Math.cos(a), 0);
    p.g.position.copy(pos); L.fadeGroup(p.g, pO); p.ring.setOpacity(pO);
    const inT = prog(t, 1.2 + 0.15 * i, 1.8 + 0.15 * i);
    if (pO > 0.01) { p.arw.setPoints(arrowPts(pos.clone(), d, 1.7 * Math.sqrt(1.4 / p.r), 0.3)); p.arw.setOpacity(pO * inT); } else p.arw.setOpacity(0);
  });

  // galaxy + halo
  const gOn = (t >= h2.start - 0.8 && t < m2.start) || (t >= r2.start - 0.4 && t < wb.end + 99 && t >= rb.start + 7);
  const gOp = t < m2.start ? prog(t, h2.start - 0.8, h2.start + 0.9) : t < tb.start ? 1 : t < sb.start ? 0.45 : 0.8;
  S.G.visible = gOn; S.H.visible = false;
  if (gOn) {
    S.G.rotation.x = tiltAt(t);
    const tint = t < m2.start ? prog(t, mb.sentences[1].start - 0.5, mb.sentences[1].start + 2.5) : 0;
    S.G.set(t, tint, gOp);
    const eOn = t < mb.start + 7 ? prog(t, h2.start + 1.2, h2.start + 2.2) * (1 - prog(t, mb.start + 4.5, mb.start + 6.5)) : 0;
    S.edgeStar.position.copy(S.G.edgePos(t)); S.edgeStar.material.opacity = 0.95 * eOn;
    S.edgeArrow.setPoints(arrowPts(S.G.edgePos(t), S.G.edgeDir(t), 1.5, 0.45)); S.edgeArrow.setOpacity(eOn);
  }
  const hOn = t >= r2.start - 0.4 && t < r4.start - 0.2 || t >= tb.start;
  S.H.visible = hOn;
  if (hOn) {
    const grow = t < tb.start ? easeOut(prog(t, r2.start - 0.2, r2.start + 4.0)) : 1;
    const op = t < tb.start ? grow : t < sb.start ? 0.35 : 0.45;
    S.H.scale.setScalar(0.15 + 0.85 * grow);
    S.H.mat.opacity = 0.55 * op; S.H.sh.material.opacity = 0.35 * op; S.H.rings.forEach(r => r.setOpacity(op));
    S.H.rotation.y = t * 0.03;
  }

  // spectra
  const sOn = t >= m2.start - 0.5 && t < m3.start - 0.3;
  S.sp.forEach((s, i) => { s.g.visible = sOn;
    const on = prog(t, s.st - 0.1, s.st + 0.5), sh = easeOut(prog(t, s.st + 0.3, s.st + 1.4));
    s.ref.setOpacity(on); s.bl.setOpacity(sh); s.rd.setOpacity(sh);
    const dx = 1.8 * sh; s.bl.position.x = -dx + 1.8 * 0 ; s.rd.position.x = dx - 1.8 * 0;
    s.bl.position.x = -1.8 * (sh - 1); s.rd.position.x = 1.8 * (sh - 1); });

  // plot
  const pOn = (t >= m3.start - 0.5 && t < rb_.start) || (t >= rb.start && t < r2.start - 0.1);
  const inMeas = t < rb_.start;
  [S.axX, S.axY].forEach(a => a.setOpacity(pOn ? 1 : 0));
  S.dots.forEach((d, i) => {
    const o = inMeas ? prog(t, m3.start + 0.5 + 0.17 * i, m3.start + 0.9 + 0.17 * i) : 1;
    d.d.visible = pOn && o > 0; d.d.material.opacity = 0.95 * o * (inMeas ? 1 : 0.8);
  });
  const rS = rb.sentences[0], r1 = rb.sentences[1];
  S.curve.draw(pOn && !inMeas ? easeInOut(prog(t, rS.start + 0.2, rS.end)) : 0);
  S.kep.draw(pOn && !inMeas ? easeInOut(prog(t, r1.start + 0.2, r1.end - 0.2)) : 0);
  S.edgeLine.setOpacity(pOn && !inMeas ? prog(t, r1.start - 0.4, r1.start + 0.2) : 0);

  // why
  const wOn = t >= wb.start - 0.01 && t < wb.end + 0.01;
  const R = S.wR(t);
  S.wMass.visible = S.wOrb.visible = S.wStar.visible = S.wRad.visible = S.wV.visible = S.wF.visible = wOn;
  if (wOn) {
    S.wDisc.scale.setScalar(R * (t < wb.sentences[1].start + 0.4 ? 0.001 : 1)); S.wDisc.material.opacity = 0.16 * prog(t, wb.sentences[1].start, wb.sentences[1].start + 0.8);
    S.wOrb.scale.setScalar(R);
    const a = S.wA(t), p = S.wPos(t);
    S.wStar.position.copy(p);
    S.wRad.setPoints([v3(WXc(), 0, 0), p]); S.wRad.setOpacity(prog(t, wb.sentences[1].start - 0.2, wb.sentences[1].start + 0.4));
    S.wV.setPoints(arrowPts(p.clone(), v3(-Math.sin(a), Math.cos(a), 0), 1.5, 0.35)); S.wV.setOpacity(prog(t, wb.sentences[0].start + 1.8, wb.sentences[0].start + 2.4));
    S.wF.setPoints(arrowPts(p.clone(), v3(-Math.cos(a), -Math.sin(a), 0), 1.4, 0.35)); S.wF.setOpacity(prog(t, wb.sentences[0].start + 0.9, wb.sentences[0].start + 1.5) * (1 - prog(t, wb.sentences[1].start, wb.sentences[1].start + 0.4)));
  }

  // pie
  const mOn = t >= r4.start - 0.3 && t < rb.end + 0.01;
  S.pieRing.setOpacity(mOn ? 1 : 0);
  S.pie1.draw(mOn ? easeInOut(prog(t, r4.start + 1.8, r4.start + 2.8)) : 0);
  S.pie2.draw(mOn ? easeInOut(prog(t, r4.start + 3.0, r4.start + 4.4)) : 0);
}
function WXc() { return S.WX; }
