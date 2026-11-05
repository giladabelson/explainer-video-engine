// Falling toward a black hole (astronomy unit 2, ch 7): r_s, tides, redshift.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

let S = {};

function arrow(a, b, color, width = 6) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(0.2);
  const back = b.clone().sub(d.clone().multiplyScalar(0.34));
  const shaft = L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 });
  const head = L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 });
  g.add(shaft, head); g.shaft = shaft; g.head = head;
  return g;
}
/** arrow whose length is set per frame: from point a along unit dir d, length len */
function varArrow(color, width = 6) {
  const g = new THREE.Group();
  const shaft = L.glowLine([v3(), v3(1, 0, 0)], { color, width, halo: 3, haloOpacity: 0.25 });
  const head = L.glowLine([v3(), v3(1, 0, 0), v3(0, 0.1, 0)], { color, width, halo: 3, haloOpacity: 0.25 });
  g.add(shaft, head);
  g.set = (a, d, len) => {
    const b = a.clone().add(d.clone().multiplyScalar(len)), n = v3(-d.y, d.x, 0).multiplyScalar(0.2);
    const back = b.clone().sub(d.clone().multiplyScalar(0.34));
    shaft.setPoints([a, b]); head.setPoints([back.clone().add(n), b, back.clone().sub(n)]);
  };
  return g;
}

function blackHole(R, { ringK = 1.55, haloAmt = 0.5 } = {}) {
  const g = new THREE.Group();
  const halo = L.glow(C.orange, R * 2 * ringK * 2.2, haloAmt); halo.position.z = -0.1; g.add(halo);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 128), new THREE.MeshBasicMaterial({ color: '#010208' }));
  disc.position.z = 0.0; g.add(disc);
  g.add(L.glowLine(L.arcPoints(v3(0, 0, 0.05), R * ringK, 0, Math.PI * 2, 160), { color: C.orange, width: 10, halo: 2, haloOpacity: 0.05 }));
  g.add(L.glowLine(L.arcPoints(v3(0, 0, 0.05), R * (ringK + 0.3), 0, Math.PI * 2, 160), { color: '#FFC58A', width: 4, halo: 1, haloOpacity: 0, opacity: 0.6 }));
  const hz = L.glowLine(L.arcPoints(v3(0, 0, 0.08), R, 0, Math.PI * 2, 160), { color: C.purple, width: 5, halo: 1, haloOpacity: 0, dashed: true });
  g.add(hz); g.hz = hz;
  return g;
}

/** stick-figure astronaut: feet at local y=0, head top at y=h, built from glowLines */
function astronaut(h = 2.4, color = C.white) {
  const g = new THREE.Group(), k = h / 2.4, o = { color, width: 6, halo: 3, haloOpacity: 0.22 };
  const P = (x, y) => v3(x * k, y * k, 0);
  g.add(L.glowLine(L.arcPoints(P(0, 2.05), 0.34 * k, 0, Math.PI * 2, 40), o));
  g.add(L.glowLine([P(0, 1.71), P(0, 0.95)], o));
  g.add(L.glowLine([P(-0.55, 1.15), P(0, 1.58), P(0.55, 1.15)], o));
  g.add(L.glowLine([P(-0.32, 0), P(0, 0.95), P(0.32, 0)], o));
  g.add(L.glow(C.white, 1.2 * k, 0.18));
  return g;
}

/** horizontal wave from (x0,y) to (x1,y), wavelength lam0 -> lam1, color c0 -> c1 */
function hwave(x0, x1, y, lam0, lam1, col0, col1, nseg = 14, amp = 0.34) {
  const g = new THREE.Group(), segs = [];
  const c0 = new THREE.Color(col0), c1 = new THREE.Color(col1), N = 700, pts = []; let ph = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = lerp(x0, x1, u), lam = lerp(lam0, lam1, u);
    if (i) ph += 2 * Math.PI * (x1 - x0) / N / lam;
    pts.push(v3(x, y + amp * Math.sin(ph), 0.1));
  }
  for (let s = 0; s < nseg; s++) {
    const a = Math.floor(s * N / nseg), b = Math.floor((s + 1) * N / nseg);
    const col = new THREE.Color().lerpColors(c0, c1, (s + 0.5) / nseg);
    const ln = L.glowLine(pts.slice(a, b + 1), { color: '#' + col.getHexString(), width: 6, halo: 4, haloOpacity: 0.28 });
    segs.push(ln); g.add(ln);
  }
  g.draw = p => segs.forEach((l, i) => l.draw(clamp(p * nseg - i)));
  g.setOpacity = o => segs.forEach(l => l.setOpacity(o));
  return g;
}

function disc(r, color, opacity = 1) {
  return new THREE.Mesh(new THREE.CircleGeometry(r, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  S.T = T;
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 1.1;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const hb = b('hook'), mb = b('michell'), rb = b('rs'), tb = b('tides'), bb = b('big'), db = b('red'), xb = b('trap'), sb = b('end');

  // ================= HOOK (X=0): squeeze the Sun
  S.sun = new THREE.Group();
  S.sunDisc = disc(1, C.orange, 1); S.sun.add(S.sunDisc);
  S.sunHalo = L.glow('#FFB35C', 1, 0.6); S.sunHalo.position.z = -0.1; S.sun.add(S.sunHalo);
  S.sun.position.set(0, -0.4, 0); scene.add(S.sun);
  S.rays = [];
  for (let i = 0; i < 9; i++) { const p = L.lightPulse({ color: C.yellow, size: 0.5, trail: false }); scene.add(p); S.rays.push(p); }
  S.target = L.glowLine(L.arcPoints(v3(0, -0.4, 0.1), 0.5, 0, Math.PI * 2, 64), { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25, dashed: true });
  scene.add(S.target);
  const h0 = hb.sentences[0], h1 = hb.sentences[1];
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: hb.end - 0.4 });
  L.label('the Sun', () => v3(0, -0.4 + S.sunR + 0.1, 0), { from: 0.9, to: h1.start, color: C.orange, size: 34, anchor: 'above' });
  L.label('light tries to escape', v3(2.6, 2.0, 0), { from: h0.start + 2.0, to: h1.start, color: C.yellow, size: 30, anchor: 'left' });
  L.label('how small?', v3(0, -1.6, 0), { from: h1.start, to: hb.end, color: C.purple, size: 40, anchor: 'below' });

  // ================= HISTORY (paper)
  L.paperCard({ from: mb.start, to: mb.end, kicker: 'England · 1783', title: 'John Michell', subtitle: 'the first "dark star"',
    lines: [{ html: 'A star whose escape speed beats $c$', at: mb.sentences[0].start + 1.6 },
      { html: 'Light falls back: a <span class="acc">dark star</span>', at: mb.sentences[1].start + 0.8 },
      { html: 'Newton gave the right size, <span class="acc">by luck</span>', at: mb.sentences[2].start + 0.6 },
      { html: 'Schwarzschild, 1916: done properly', at: mb.sentences[2].start + 2.2 }],
    svg: `<svg viewBox="0 0 400 400"><circle cx="200" cy="320" r="62"/><path d="M168 262 C 90 60, 310 60, 232 262"/><polyline points="218,244 232,262 250,250"/><circle cx="168" cy="258" r="8"/></svg>` });

  // ================= RS (X=40)
  const RX = 40; S.RX = RX;
  S.rsSun = new THREE.Group(); S.rsSunDisc = disc(1, C.orange); S.rsSunGlow = L.glow('#FFB35C', 1, 0.55);
  S.rsSunGlow.position.z = -0.1; S.rsSun.add(S.rsSunDisc, S.rsSunGlow); S.rsSun.position.set(RX, -1.6, 0); scene.add(S.rsSun);
  S.rsEarth = new THREE.Group(); S.rsEarthDisc = disc(1, '#3aa6c9'); S.rsEarthGlow = L.glow(C.teal, 1, 0.5);
  S.rsEarthGlow.position.z = -0.1; S.rsEarth.add(S.rsEarthDisc, S.rsEarthGlow); S.rsEarth.position.set(RX, -1.6, 0); scene.add(S.rsEarth);
  S.rsBH = blackHole(0.9, { ringK: 1.5 }); S.rsBH.position.set(RX, -1.6, 0); scene.add(S.rsBH);
  S.inA = arrow(v3(RX - 3.6, -1.6, 0.2), v3(RX - 1.0, -1.6, 0.2), C.white, 6); scene.add(S.inA);
  S.outA = arrow(v3(RX - 0.1, -1.6, 0.2), v3(RX + 0.75, -1.6, 0.2), C.red, 6); scene.add(S.outA);
  const r0 = rb.sentences[0], r1 = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3];
  const fT = r0.start + 1.4;
  L.formulaCard('\\textcolor{#FB923C}{r_s} = \\frac{2G\\textcolor{#FB923C}{M}}{c^2}', { from: fT, to: rb.end - 0.15, pos: 'top', size: 80, notes: ['about $3$ km per solar mass'] });
  L.label('the Sun', () => v3(RX, -1.6 + S.rsSunR + 0.1, 0), { from: r0.start + 2.2, to: r1.start + 1.0, color: C.orange, size: 34, anchor: 'above' });
  L.label('radius $r_s$ = 3 km', v3(RX + 0.35, -1.6, 0), { from: r1.start + 1.6, to: r2.start - 0.2, color: C.orange, size: 34, anchor: 'left' });
  L.label('the Earth', () => v3(RX, -1.6 + S.rsEarthR + 0.1, 0), { from: r2.start - 0.3, to: r2.start + 1.4, color: C.teal, size: 34, anchor: 'above' });
  L.label('radius 9 mm: a marble', v3(RX + 0.35, -1.6, 0), { from: r2.start + 1.9, to: r3.start - 0.2, color: C.teal, size: 34, anchor: 'left' });
  L.label('event horizon', v3(RX, -1.6 + 0.9 * 1.8 + 0.15, 0), { from: r3.start, to: rb.end, color: C.purple, size: 34, anchor: 'above' });
  L.label('in: yes', v3(RX - 2.4, -1.6, 0), { from: r3.start + 1.4, to: rb.end, color: C.white, size: 30, anchor: 'above', dy: -12 });
  L.label('out: never', v3(RX + 0.3, -1.6, 0), { from: r3.start + 1.9, to: rb.end, color: C.red, size: 30, anchor: 'above', dy: -12 });

  // ================= TIDES (X=80): horizontal fall toward the black hole on the left
  const TX = 80; S.TX = TX; S.TY = -0.9;
  S.tG = new THREE.Group(); scene.add(S.tG);
  S.tBH = blackHole(3.2, { ringK: 1.25, haloAmt: 0.45 }); S.tBH.position.set(TX - 9.6, S.TY, 0); S.tG.add(S.tBH);
  S.tAstro = astronaut(2.2); S.tAstro.rotation.z = -Math.PI / 2; S.tG.add(S.tAstro);
  S.pullF = varArrow(C.orange, 8); S.pullH = varArrow(C.orange, 8);
  S.difF = varArrow(C.teal, 8); S.difH = varArrow(C.teal, 8);
  S.sqL = varArrow(C.teal, 7); S.sqR = varArrow(C.teal, 7);
  S.tG.add(S.pullF, S.pullH, S.difF, S.difH, S.sqL, S.sqR);
  S.fx = t => TX - 2.9 - 0.05 * (Math.min(t, tb.end) - tb.start);   // feet x
  S.tideStretch = t => easeInOut(prog(t, tb.sentences[3].start + 0.2, tb.sentences[3].start + 2.6));
  S.tideLen = t => 2.2 * (1 + 0.75 * S.tideStretch(t));
  const t0 = tb.sentences[0], t1 = tb.sentences[1], t2 = tb.sentences[2], t3 = tb.sentences[3];
  L.label('black hole', v3(TX - 7.4, S.TY, 0), { from: t0.start + 0.2, to: t1.start + 1.0, color: C.orange, size: 32, anchor: 'center' });
  L.label('falling feet first', () => v3(S.fx(S.lastT) + 0.9, S.TY - 0.9, 0), { from: t0.start + 0.8, to: t1.start, color: C.white, size: 32, anchor: 'below' });
  L.label('strong pull on feet', () => v3(S.fx(S.lastT) - 0.95, S.TY + 1.5, 0), { from: t1.start + 1.0, to: t3.start, color: C.orange, size: 30, anchor: 'above', dx: -30 });
  L.label('weaker pull on head', () => v3(S.fx(S.lastT) + 1.8 + 0.5, S.TY + 1.5, 0), { from: t1.start + 1.8, to: t3.start, color: C.orange, size: 30, anchor: 'above', dx: 50 });
  L.label('feet pulled harder than head', () => v3(S.fx(S.lastT) + 0.9, S.TY - 1.15, 0), { from: t2.start + 0.2, to: t3.start, color: C.teal, size: 32, anchor: 'below' });
  L.label('stretched along', () => v3(S.fx(S.lastT) + 1.6, S.TY - 1.6, 0), { from: t3.start + 0.2, to: tb.end, color: C.teal, size: 32, anchor: 'below' });
  L.label('squeezed sideways', () => v3(S.fx(S.lastT) + 1.6, S.TY + 1.3, 0), { from: t3.start + 1.4, to: tb.end, color: C.teal, size: 32, anchor: 'above', dx: 40 });
  L.formulaCard('F_{\\text{tide}} \\approx \\frac{2G\\textcolor{#FB923C}{M}m\\,\\textcolor{#C4A8FF}{\\Delta r}}{\\textcolor{#C4A8FF}{r}^3}',
    { from: t3.start - 0.2, to: tb.end - 0.1, pos: 'top', size: 72, notes: ['$\\Delta r$: head to feet', 'falls like $1/r^3$'] });

  // ================= BIG (X=120)
  const BX = 120; S.BX = BX;
  S.bBHs = blackHole(0.9, { ringK: 1.55 }); S.bBHs.position.set(BX - 8.0, 1.6, 0); scene.add(S.bBHs);
  S.bBHl = blackHole(2.4, { ringK: 1.3, haloAmt: 0.4 }); S.bBHl.position.set(BX + 6.6, 2.0, 0); scene.add(S.bBHl);
  S.bAs = astronaut(1.4); S.bAs.rotation.z = -Math.PI / 2; S.bAs.position.set(BX - 5.9, 1.6, 0); scene.add(S.bAs);
  S.bAl = astronaut(1.4); S.bAl.rotation.z = Math.PI / 2; S.bAl.position.set(BX + 3.2, 2.0, 0); scene.add(S.bAl);
  S.bCL = BX - 6.4; S.bCR = BX + 6.6;
  const frame = (cx) => L.glowLine([v3(cx - 2.2, -2.9, 0), v3(cx + 2.2, -2.9, 0), v3(cx + 2.2, -3.5, 0), v3(cx - 2.2, -3.5, 0), v3(cx - 2.2, -2.9, 0)], { color: C.dim, width: 4, halo: 2, haloOpacity: 0.12 });
  S.bFrL = frame(S.bCL); S.bFrR = frame(S.bCR); scene.add(S.bFrL, S.bFrR);
  const fillMesh = (col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.46), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })); m.position.z = 0.02; return m; };
  S.bFillL = fillMesh(C.red); S.bFillR = fillMesh(C.teal); scene.add(S.bFillL, S.bFillR);
  const g0 = bb.sentences[0], g1 = bb.sentences[1], g2 = bb.sentences[2], g3 = bb.sentences[3];
  L.label('a few Suns', v3(BX - 8.0, 1.6 + 0.9 * 1.85 + 0.05, 0), { from: g0.start + 0.4, to: bb.end, color: C.orange, size: 34, anchor: 'above' });
  L.label('4 million Suns', v3(BX + 6.6, 2.0, 0), { from: g2.start - 0.2, to: bb.end, color: C.orange, size: 36, anchor: 'center' });
  L.label('torn apart<br>before the horizon', v3(BX - 4.3, 2.6, 0), { from: g1.start + 0.2, to: g2.start - 0.2, color: C.red, size: 30, anchor: 'above' });
  L.label('feels nothing special', v3(BX + 1.4, 2.6, 0), { from: g3.start, to: bb.end, color: C.teal, size: 30, anchor: 'above' });
  L.label('stretch at the horizon', v3(S.bCL, -2.9, 0), { from: g0.start + 1.0, to: bb.end, color: C.white, size: 28, anchor: 'above' });
  L.label('stretch at the horizon', v3(S.bCR, -2.9, 0), { from: g2.start + 0.4, to: bb.end, color: C.white, size: 28, anchor: 'above' });
  L.label('huge', v3(S.bCL, -3.2, 0), { from: g1.start + 0.8, to: bb.end, color: '#FFFFFF', size: 32, anchor: 'center' });
  L.label('tiny', v3(S.bCR + 0.9, -3.2, 0), { from: g2.start + 1.6, to: bb.end, color: C.teal, size: 32, anchor: 'center' });

  // ================= REDSHIFT (X=160)
  const DX = 160; S.DX = DX;
  S.rBH = blackHole(1.9, { ringK: 1.45 }); S.rBH.position.set(DX - 7.8, -0.4, 0); scene.add(S.rBH);
  S.rAstro = astronaut(1.8); S.rAstro.position.set(DX - 4.3, -1.3, 0); scene.add(S.rAstro);
  S.rClockN = L.clock({ r: 0.65, rim: C.orange }); scene.add(S.rClockN);
  S.rClockF = L.clock({ r: 0.65, rim: C.teal }); S.rClockF.position.set(DX + 6.6, 2.0, 0.05); scene.add(S.rClockF);
  const ship = new THREE.Group();
  const sh = { color: C.purple, width: 5, halo: 3, haloOpacity: 0.2 };
  ship.add(L.glowLine([v3(-0.8, -0.8, 0), v3(0.8, -0.8, 0), v3(0.8, 0.5, 0), v3(0, 1.3, 0), v3(-0.8, 0.5, 0), v3(-0.8, -0.8, 0)], sh));
  ship.add(L.glowLine([v3(-0.8, -0.4, 0), v3(-1.4, -0.9, 0), v3(-0.8, -0.8, 0)], sh));
  ship.position.set(DX + 6.6, -0.6, 0); scene.add(ship); S.ship = ship;
  S.waveA = hwave(DX - 3.3, DX + 5.2, 0.1, 0.45, 1.5, C.orange, C.teal);
  S.waveB = hwave(DX - 3.9, DX + 5.2, 0.1, 0.7, 6.5, C.orange, C.teal, 14, 0.3);
  scene.add(S.waveA, S.waveB);
  const d0 = db.sentences[0], d1 = db.sentences[1], d2 = db.sentences[2], d3 = db.sentences[3];
  L.label('steady beat', v3(DX - 2.3, -0.55, 0), { from: d0.start + 0.8, to: d2.start, color: C.orange, size: 34, anchor: 'below' });
  L.label('sent', v3(DX - 2.0, -0.55, 0), { from: d2.start, to: d3.start, color: C.orange, size: 34, anchor: 'below' });
  L.label('received: longer wavelength', v3(DX + 3.0, -0.55, 0), { from: d2.start + 1.4, to: d3.start + 0.3, color: C.teal, size: 32, anchor: 'below' });
  L.label('his clock: slower', () => v3(S.clockNX(S.lastT) + 0.8, 2.0, 0), { from: d1.start + 0.3, to: d2.start, color: C.orange, size: 30, anchor: 'left' });
  L.label('far clock', v3(DX + 5.8, 2.0, 0), { from: d1.start + 1.6, to: db.end, color: C.teal, size: 30, anchor: 'right' });
  L.label('far ship', v3(DX + 6.6, -1.5, 0), { from: d0.start + 1.2, to: db.end, color: C.purple, size: 30, anchor: 'below' });
  L.label('at the horizon the wave is flat', v3(DX - 1.6, -1.9, 0), { from: d3.start + 1.4, to: db.end, color: C.purple, size: 30, anchor: 'left' });
  S.clockNX = t => lerp(DX - 4.3, DX - 5.0, easeInOut(prog(t, d3.start, d3.start + 2.4)));
  L.formulaCard('\\textcolor{#2DD4BF}{\\nu_\\infty} = \\textcolor{#FB923C}{\\nu_{\\text{emit}}}\\sqrt{1-\\frac{\\textcolor{#C4A8FF}{r_s}}{\\textcolor{#C4A8FF}{r}}}',
    { from: d2.start + 0.3, to: db.end - 0.15, pos: 'top', size: 58, notes: ['$\\nu_\\infty$: received far away', 'at $r = r_s$ it drops to zero'] });

  // ================= TRAP
  L.trapCard({ from: xb.start + 0.25, panelsAt: xb.start + 3.55, to: xb.end - 0.1,
    right: { label: 'the difference', tex: 'F_{\\text{tide}} \\propto \\frac{\\Delta r}{r^3}', note: 'head and feet are pulled differently' },
    wrong: { label: 'the pull itself', tex: 'F = \\frac{GMm}{r^2}', note: 'this is the pull, not the stretch' },
    why: 'The stretch needs a difference across the body.' });

  // ================= SUMMARY (X=-40)
  const SX = -40; S.SX = SX;
  S.sBH = blackHole(1.7, { ringK: 1.45, haloAmt: 0.25 }); S.sBH.position.set(SX + 8.4, -0.5, 0); scene.add(S.sBH);
  S.sAstro = astronaut(1.8); S.sAstro.rotation.z = Math.PI / 2; S.sAstro.position.set(SX + 5.5, -0.5, 0); scene.add(S.sAstro);
  S.sWave = hwave(SX + 4.6, SX + 11.8, 3.5, 0.4, 1.3, C.orange, C.teal, 12, 0.3); scene.add(S.sWave);
  const s0 = sb.sentences[0];
  L.bigText([{ html: 'What tears you apart is the <span class="c-te">difference</span> in gravity.', at: sb.start + 0.4 },
    { html: 'Every signal you send arrives <span class="c-re">redder</span>.', at: s0.start + 3.8 }],
    { from: sb.start + 0.2, css: { left: '110px', top: '230px', width: '860px' }, size: 54 });

  // ================= CAMERA
  S.cam = camPath([
    { t: 0, pos: [0.3, 0.4, 13.5], look: [0, -0.4, 0], fov: 40 },
    { t: hb.end, pos: [-0.3, 0.2, 10.0], look: [0, -0.4, 0], fov: 40 },
    { t: mb.start, pos: [0, 0, 12], look: [0, 0, 0], fov: 40, ease: 'cut' },
    { t: rb.start, pos: [RX - 0.5, 0.2, 12.0], look: [RX, 0, 0], fov: 40, ease: 'cut' },
    { t: r2.start, pos: [RX + 0.5, 0.1, 10.8], look: [RX, 0, 0], fov: 40, ease: 'linear' },
    { t: r2.start + 0.001, pos: [RX + 1.0, 0.0, 9.6], look: [RX + 0.3, 0, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [RX - 0.3, 0.0, 9.0], look: [RX - 0.3, 0, 0], fov: 40 },
    { t: tb.start, pos: [TX - 0.4, 0.2, 13.8], look: [TX - 0.2, 0, 0], fov: 40, ease: 'cut' },
    { t: t2.start, pos: [TX + 0.4, 0.1, 12.6], look: [TX + 0.2, 0, 0], fov: 40, ease: 'linear' },
    { t: t2.start + 0.001, pos: [TX + 0.8, 0.0, 12.2], look: [TX + 0.3, 0, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [TX + 0.2, 0.0, 11.6], look: [TX + 0.2, 0, 0], fov: 40 },
    { t: bb.start, pos: [BX - 0.6, 0.5, 17.0], look: [BX - 0.4, 0.3, 0], fov: 40, ease: 'cut' },
    { t: g2.start, pos: [BX + 0.2, 0.4, 16.0], look: [BX + 0.2, 0.3, 0], fov: 40, ease: 'linear' },
    { t: g2.start + 0.001, pos: [BX + 0.8, 0.4, 16.2], look: [BX + 0.5, 0.3, 0], fov: 40, ease: 'cut' },
    { t: bb.end, pos: [BX + 0.4, 0.4, 15.6], look: [BX + 0.4, 0.3, 0], fov: 40 },
    { t: db.start, pos: [DX - 2.4, 1.4, 16.0], look: [DX - 1.4, 1.3, 0], fov: 40, ease: 'cut' },
    { t: d2.start, pos: [DX - 1.6, 1.3, 15.2], look: [DX - 0.8, 1.3, 0], fov: 40, ease: 'linear' },
    { t: d2.start + 0.001, pos: [DX + 0.2, 1.3, 15.0], look: [DX - 0.2, 1.3, 0], fov: 40, ease: 'cut' },
    { t: db.end, pos: [DX - 0.4, 1.3, 15.6], look: [DX - 0.6, 1.3, 0], fov: 40 },
    { t: xb.start, pos: [TX - 1.0, 0.2, 13.0], look: [TX - 0.6, 0.0, 0], fov: 40, ease: 'cut' },
    { t: xb.end, pos: [TX + 1.0, 0.8, 11.8], look: [TX, 0.0, 0], fov: 40 },
    { t: sb.start, pos: [SX + 1.6, 0.2, 14.0], look: [SX + 3.2, 0.2, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [SX + 2.4, 0.2, 12.8], look: [SX + 3.6, 0.2, 0], fov: 40 },
  ]);
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const hb = T.beat('hook'), mb = T.beat('michell'), rb = T.beat('rs'), tb = T.beat('tides'), bb = T.beat('big'),
    db = T.beat('red'), xb = T.beat('trap'), sb = T.beat('end');
  applyCam(camera, S.cam(t), t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---- hook
  const hOn = t < mb.start;
  const sp = easeInOut(prog(t, 1.6, hb.sentences[1].end + 0.4));
  S.sunR = lerp(1.35, 0.45, sp);
  S.sun.visible = hOn; S.sun.scale.setScalar(S.sunR);
  S.sunHalo.scale.setScalar(S.sunR * 3.4);
  S.sunDisc.material.color.set(new THREE.Color(C.orange).lerp(new THREE.Color('#1a1020'), prog(t, hb.sentences[1].start + 0.5, hb.end)));
  S.target.setOpacity(hOn ? fade(t, hb.sentences[1].start, hb.end, 0.4) : 0);
  S.rays.forEach((p, i) => {
    const per = 2.4, u = (((t - 0.6 - i * per / 9) % per) + per) % per / per;
    const ang = (110 + i * 320 / 9) * Math.PI / 180;
    const trapped = prog(t, hb.sentences[1].start, hb.end);
    const r = S.sunR + 0.15 + u * 1.8 * (1 - 0.8 * trapped);
    p.visible = hOn && t > 0.6;
    if (p.visible) p.set(v3(Math.cos(ang) * r, -0.4 + Math.sin(ang) * r, 0.15));
  });

  // ---- rs
  const rOn = t >= rb.start - 0.01 && t < tb.start;
  const r0 = rb.sentences[0], r1 = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3];
  const sunP = easeInOut(prog(t, r1.start + 0.2, r1.start + 1.8));
  S.rsSunR = lerp(1.15, 0.06, sunP);
  const sunO = rOn ? fade(t, rb.start, r2.start + 0.2, 0.4) : 0;
  S.rsSun.visible = sunO > 0; S.rsSun.scale.setScalar(S.rsSunR);
  S.rsSunDisc.material.opacity = sunO; S.rsSunGlow.scale.setScalar(S.rsSunR * 3.2 + 0.4 * sunP); S.rsSunGlow.material.opacity = 0.55 * sunO;
  const eP = easeInOut(prog(t, r2.start + 0.3, r2.start + 1.7));
  S.rsEarthR = lerp(0.9, 0.06, eP);
  const eO = rOn ? fade(t, r2.start - 0.4, r3.start + 0.3, 0.4) : 0;
  S.rsEarth.visible = eO > 0; S.rsEarth.scale.setScalar(S.rsEarthR);
  S.rsEarthDisc.material.opacity = eO; S.rsEarthGlow.scale.setScalar(S.rsEarthR * 3.2 + 0.4 * eP); S.rsEarthGlow.material.opacity = 0.5 * eO;
  const bhO = rOn ? fade(t, r3.start - 0.2, Infinity, 0.5) : 0;
  L.fadeGroup(S.rsBH, bhO);
  S.rsBH.scale.setScalar(lerp(0.85, 1, easeOut(prog(t, r3.start - 0.2, r3.start + 1))));
  L.fadeGroup(S.inA, rOn ? fade(t, r3.start + 1.2, Infinity, 0.4) : 0);
  L.fadeGroup(S.outA, rOn ? fade(t, r3.start + 1.8, Infinity, 0.4) : 0);

  // ---- tides
  const inTr = t >= xb.start - 0.01;
  const tG = (t >= tb.start - 0.01 && t < bb.start) ? 1 : (inTr && t < sb.start ? 0.28 : 0);
  L.fadeGroup(S.tG, tG); S.tG.position.y = (t >= xb.start - 0.01) ? -2.2 : 0;
  const t0 = tb.sentences[0], t1 = tb.sentences[1], t2 = tb.sentences[2], t3 = tb.sentences[3];
  const stc = inTr ? 1 : S.tideStretch(t), len = 2.2 * (1 + 0.75 * stc);
  const fx = S.fx(inTr ? tb.end : t), Y = S.TY;
  S.tAstro.scale.set(1 - 0.28 * stc, 1 + 0.75 * stc, 1);
  S.tAstro.position.set(fx, Y, 0);
  const hx = fx + len, dl = -1, rt = 1;
  const pOn = inTr ? 0 : fade(t, t1.start + 0.6, t3.start, 0.4);
  S.pullF.set(v3(fx, Y + 0.95, 0.2), v3(-1, 0, 0), 1.9); S.pullH.set(v3(hx, Y + 0.95, 0.2), v3(-1, 0, 0), 1.0);
  L.fadeGroup(S.pullF, pOn); L.fadeGroup(S.pullH, pOn);
  const dOn = inTr ? 0 : fade(t, t2.start + 0.4, tb.end, 0.4);
  const dd = 0.5 + 0.4 * stc;
  S.difF.set(v3(fx - 0.25, Y, 0.2), v3(-1, 0, 0), dd); S.difH.set(v3(hx + 0.25, Y, 0.2), v3(1, 0, 0), dd);
  L.fadeGroup(S.difF, dOn); L.fadeGroup(S.difH, dOn);
  const sqO = inTr ? 0 : fade(t, t3.start + 1.2, tb.end, 0.4);
  const xm = fx + len * 0.5;
  S.sqL.set(v3(xm, Y + 1.0, 0.2), v3(0, -1, 0), 0.45); S.sqR.set(v3(xm, Y - 1.0, 0.2), v3(0, 1, 0), 0.45);
  L.fadeGroup(S.sqL, sqO); L.fadeGroup(S.sqR, sqO);

  // ---- big
  const bOn = t >= bb.start - 0.01 && t < db.start;
  const g0 = bb.sentences[0], g1 = bb.sentences[1], g2 = bb.sentences[2], g3 = bb.sentences[3];
  const gl = (g, o) => L.fadeGroup(g, bOn ? o : 0);
  gl(S.bBHs, fade(t, bb.start, Infinity, 0.5));
  gl(S.bAs, fade(t, g0.start + 1.8, Infinity, 0.4));
  gl(S.bFrL, fade(t, g0.start + 1.0, Infinity, 0.4));
  gl(S.bBHl, fade(t, g2.start - 0.4, Infinity, 0.6));
  gl(S.bAl, fade(t, g2.start + 0.4, Infinity, 0.4));
  gl(S.bFrR, fade(t, g2.start + 0.4, Infinity, 0.4));
  const sS = easeInOut(prog(t, g1.start, g1.start + 2.4));
  S.bAs.scale.set(1 - 0.4 * sS, 1 + 1.3 * sS, 1);
  S.bAl.scale.set(1, 1, 1);
  const fl = easeOut(prog(t, g1.start + 0.3, g1.start + 2.6)), fr = 0.07 * easeOut(prog(t, g2.start + 1.0, g3.start + 1.0));
  const wL = 4.4 * fl, wR = 4.4 * Math.max(fr, 0.0001);
  S.bFillL.scale.x = Math.max(wL, 0.0001); S.bFillL.position.set(S.bCL - 2.2 + wL / 2, -3.2, 0.02);
  S.bFillR.scale.x = Math.max(wR, 0.0001); S.bFillR.position.set(S.bCR - 2.2 + wR / 2, -3.2, 0.02);
  S.bFillL.visible = bOn && t > g0.start + 1.0; S.bFillR.visible = bOn && t > g2.start + 0.4;

  // ---- redshift
  const dOn2 = t >= db.start - 0.01 && t < xb.start;
  const d0 = db.sentences[0], d1 = db.sentences[1], d2 = db.sentences[2], d3 = db.sentences[3];
  [S.rBH, S.rAstro, S.rClockN, S.rClockF, S.ship].forEach(g => L.fadeGroup(g, dOn2 ? 1 : 0));
  const cx = S.clockNX(t);
  S.rAstro.position.x = cx; S.rClockN.position.set(cx - 0.1, 2.0, 0.05);
  const base = t - db.start, D = 2.5, u = Math.max(0, t - d3.start);
  const nearSec = t < d3.start ? 0.5 * base : 0.5 * (d3.start - db.start) + 0.5 * (Math.min(u, D) - Math.min(u, D) ** 2 / (2 * D));
  S.rClockN.update(nearSec + 3); S.rClockF.update(base + 3);
  const wA = dOn2 ? easeInOut(prog(t, d0.start + 0.6, d0.end + 2.6)) : 0;
  S.waveA.draw(wA);
  const aO = dOn2 ? (t < d3.start ? 1 : 1 - easeInOut(prog(t, d3.start, d3.start + 1.0))) : 0;
  S.waveA.setOpacity(aO);
  const bP = dOn2 ? easeInOut(prog(t, d3.start - 0.1, d3.start + 2.3)) : 0;
  S.waveB.draw(bP); S.waveB.setOpacity(dOn2 ? 1 : 0);

  // ---- summary
  const sOn = t >= sb.start - 0.01;
  [S.sBH, S.sAstro].forEach(g => L.fadeGroup(g, sOn ? 1 : 0));
  S.sAstro.scale.set(0.8, 1.6, 1);
  S.sWave.draw(sOn ? easeInOut(prog(t, sb.start + 0.6, sb.start + 4.0)) : 0);
  S.sWave.setOpacity(sOn ? 1 : 0);
}
