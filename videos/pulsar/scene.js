// Pulsar (c6 p6a): radio ticks -> Bell's chart -> lighthouse model -> density limit -> Crab -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const BEAM = '#9CD8FF';
const ALPHA = 60 * Math.PI / 180, TILT = -30 * Math.PI / 180, SIG = 0.28;
let S = {};

function arrow(a, b, color, width = 6) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(0.28);
  const back = b.clone().sub(d.clone().multiplyScalar(0.45));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.setOpacity = o => g.children.forEach(c => c.setOpacity(o));
  return g;
}
function coneMesh(len, rad, color, opacity) {
  const geo = new THREE.ConeGeometry(rad, len, 48, 1, true);
  geo.rotateX(Math.PI); geo.translate(0, len / 2, 0);   // apex at origin, opens along +y
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.userData.base = opacity; return m;
}
/** the tilted-beam neutron star. Local frame: group at (X,0,0). */
function makeLH(scene, X, { scale = 1, period = 2.2, earth = true, trace = true, tref = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(X, 0, 0); scene.add(g);
  const body = new THREE.Group(); body.scale.setScalar(scale); g.add(body);
  const tilt = new THREE.Group(); tilt.rotation.z = TILT; body.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);
  const pair = new THREE.Group(); pair.rotation.z = -ALPHA; spin.add(pair);
  const cones = [];
  const LEN = 9.5, RAD = 2.3;
  for (const flip of [0, 1]) {
    const grp = new THREE.Group(); if (flip) grp.rotation.z = Math.PI; pair.add(grp);
    const o = coneMesh(LEN, RAD, BEAM, 0.12), i = coneMesh(LEN, RAD * 0.4, '#E8F6FF', 0.18);
    grp.add(o, i); cones.push(o, i);
  }
  const mag = L.glowLine([v3(0, -4, 0), v3(0, 4, 0)], { color: C.purple, width: 3, halo: 3, haloOpacity: 0.2, dashed: true }); pair.add(mag);
  const ax = L.glowLine([v3(0, -3.6, 0), v3(0, 3.6, 0)], { color: C.purple, width: 3, halo: 3, haloOpacity: 0.2, dashed: true }); tilt.add(ax);
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), new THREE.MeshBasicMaterial({ color: '#EAF4FF', transparent: true }));
  body.add(star);
  const gl1 = L.glow('#7FB6FF', 4.2, 0.8), gl2 = L.glow('#FFFFFF', 1.7, 0.9); body.add(gl1, gl2);
  let eSph, eGl, eFlash, tr, trBase = -5.6;
  const ED = 12;
  if (earth) {
    eSph = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), new THREE.MeshBasicMaterial({ color: '#2F8FC8', transparent: true })); eSph.position.set(ED, 0, 0);
    eGl = L.glow(C.teal, 2.6, 0.45); eGl.position.copy(eSph.position);
    eFlash = L.glow(C.yellow, 5.5, 0); eFlash.position.copy(eSph.position);
    g.add(eSph, eGl, eFlash);
    g.dash = L.glowLine([v3(1.5, 0, 0), v3(ED - 0.8, 0, 0)], { color: C.teal, width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.35, dashed: true }); g.add(g.dash);
  }
  if (trace) { tr = L.glowLine([v3(-9, trBase, 0), v3(14, trBase, 0)], { color: C.teal, width: 5, halo: 4, haloOpacity: 0.25 }); g.add(tr); }
  const phi = t => 2 * Math.PI * (t - tref) / period;
  const inten = t => { const f = phi(t), c = Math.sin(ALPHA) ** 2 * Math.cos(f) + Math.cos(ALPHA) ** 2; const ga = Math.acos(clamp(c, -1, 1)); return Math.exp(-((ga / SIG) ** 2)); };
  g.tip = (t, len, which = 0) => {
    const f = phi(t), s = which ? -1 : 1;
    const x = s * len * Math.sin(ALPHA) * Math.cos(f), y = s * len * Math.cos(ALPHA), z = -s * len * Math.sin(ALPHA) * Math.sin(f);
    const x2 = x * Math.cos(TILT) - y * Math.sin(TILT), y2 = x * Math.sin(TILT) + y * Math.cos(TILT);
    return v3(X + x2 * scale, y2 * scale, z * scale);
  };
  g.axisTop = len => v3(X + (-len * Math.sin(TILT)) * scale, len * Math.cos(TILT) * scale, 0);
  g.earthPos = () => v3(X + ED, 0, 0);
  g.inten = inten;
  /** o: {vis, beams, axes, earth, trace, star} all 0..1 */
  g.upd = (t, o) => {
    const vis = o.vis ?? 1; g.visible = vis > 0.001; if (!g.visible) return;
    spin.rotation.y = phi(t);
    const I = inten(t);
    const bo = (o.beams ?? 1) * vis;
    cones.forEach(m => { m.visible = bo > 0.001; m.material.opacity = m.userData.base * bo * (0.8 + 0.5 * I); });
    const ao = (o.axes ?? 0) * vis;
    mag.setOpacity(ao); ax.setOpacity(ao); 
    star.material.opacity = vis; gl1.material.opacity = 0.8 * vis * (0.85 + 0.15 * Math.sin(t * 9)); gl2.material.opacity = 0.9 * vis;
    if (earth) {
      const eo = (o.earth ?? 0) * vis;
      eSph.visible = eo > 0.001; eSph.material.opacity = eo; eGl.material.opacity = 0.45 * eo;
      eFlash.material.opacity = 0.95 * eo * I; eFlash.scale.setScalar(5.5 * (0.6 + 0.6 * I));
      g.dash.setOpacity(eo * (o.dash ?? 1));
    }
    if (trace) {
      const to = (o.trace ?? 0) * vis; tr.visible = to > 0.001;
      if (to > 0.001) {
        const N = 240, W = 23, v = 3.0, pts = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N, tau = t - (1 - u) * W / v;
          pts.push(v3(-9 + u * W, trBase + 2.4 * inten(tau) + 0.05 * Math.sin(tau * 31) * Math.sin(tau * 7.3), 0));
        }
        tr.setPoints(pts); tr.setOpacity(to);
      }
    }
  };
  return g;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  S.T = T; S.scene = scene;
  scene.background = L.spaceBackground([[0, '#26417b'], [0.38, '#1a2f5f'], [0.7, '#10204a'], [1, '#091330']]);
  L.nebula.gain = 1.1;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const b = id => T.beat(id);
  const hb = b('hook'), bb = b('bell'), lb = b('lighthouse'), wb = b('why'), cb = b('crab'), tb = b('trap'), sb = b('end');

  // ============ HOOK (X=0): radio dish + distant source + chart trace
  const HX = 0; S.HX = HX;
  const h0 = hb.sentences[0], h1 = hb.sentences[1];
  S.hBase = h0.start + 3.0; S.hP = 1.337; S.hSrc = v3(8.5, 3.4, 0); S.hDish = v3(-6, 0.3, 0);
  S.dish = new THREE.Group(); S.dish.position.copy(S.hDish); S.dish.rotation.z = -0.9; S.dish.scale.setScalar(1.3); scene.add(S.dish);
  const dp = []; for (let i = 0; i <= 40; i++) { const x = -2.4 + 4.8 * i / 40; dp.push(v3(x, x * x / 4.8, 0)); }
  S.dish.add(L.glowLine(dp, { color: C.purple, width: 5, halo: 2.2, haloOpacity: 0.25 }));
  S.dish.add(L.glowLine([v3(0, 0, 0), v3(0, 1.2, 0)], { color: C.purple, width: 3, halo: 2, haloOpacity: 0.15 }));
  const fg = L.glow(C.yellow, 1.0, 0.8); fg.position.set(0, 1.2, 0); S.dish.add(fg);
  S.dishStalk = L.glowLine([v3(-6, 0.3, 0), v3(-6, -2.5, 0), v3(-7.2, -2.5, 0), v3(-4.8, -2.5, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.2 }); scene.add(S.dishStalk);
  S.src = L.glow(C.yellow, 2.4, 0.6); S.src.position.copy(S.hSrc); scene.add(S.src);
  S.srcCore = L.glow('#FFFFFF', 0.8, 0.9); S.srcCore.position.copy(S.hSrc); scene.add(S.srcCore);
  S.hWaves = []; for (let k = 0; k < 8; k++) { const w = L.glowLine([v3(), v3(1, 0, 0)], { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.2 }); scene.add(w); S.hWaves.push(w); }
  S.hTrace = L.glowLine([v3(-9, -5.2, 0), v3(9, -5.2, 0)], { color: C.teal, width: 5, halo: 4, haloOpacity: 0.25 }); scene.add(S.hTrace);
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: h0.start + 2.4 });
  L.label('radio telescope', v3(-6, -2.6, 0), { from: h0.start + 0.2, to: h1.start, color: C.purple, size: 32, anchor: 'below' });
  L.label('signal from the sky', S.hSrc.clone().add(v3(0, -1.0, 0)), { from: h0.start + 0.8, to: h1.start, color: C.yellow, size: 30, anchor: 'below' });
  L.label('tick every 1.337 s', v3(0, -3.0, 0), { from: S.hBase, to: hb.end, color: C.teal, size: 36, anchor: 'above' });
  L.label('recorded signal', v3(-9, -5.2, 0), { from: S.hBase - 0.5, to: h1.start, color: C.teal, size: 30, anchor: 'below', dx: 140 });
  L.label('?', S.hSrc.clone().add(v3(1.9, 0.9, 0)), { from: h1.start + 0.2, to: hb.end, color: C.yellow, size: 110, anchor: 'center', weight: 700 });
  L.label('who is sending it?', S.hSrc.clone().add(v3(0.4, -1.4, 0)), { from: h1.start + 1.3, to: hb.end, color: C.white, size: 34, anchor: 'below', dx: 110 });

  // ============ BELL (paper)
  const sp = [], rr = L.rng(21); let x = 6;
  for (let i = 0; i <= 120; i++) {
    const X = 6 + i * 3.1, k = (X - 40) / 70, nk = Math.round(k), d = Math.abs(k - nk) * 70;
    let y = 200 + (rr() - 0.5) * 9;
    if (nk >= 0 && nk <= 5 && d < 7) y -= 110 * Math.exp(-((d / 3.2) ** 2));
    sp.push(`${X.toFixed(1)},${y.toFixed(1)}`);
  }
  const svg = `<svg viewBox="0 0 400 400"><polyline points="${sp.join(' ')}"/>
    <line x1="0" y1="300" x2="400" y2="300"/><line x1="110" y1="285" x2="110" y2="315"/><line x1="180" y1="285" x2="180" y2="315"/>
    <line x1="110" y1="300" x2="180" y2="300"/><circle cx="110" cy="130" r="46"/><line x1="0" y1="60" x2="400" y2="60"/><line x1="0" y1="340" x2="400" y2="340"/></svg>`;
  L.paperCard({ from: bb.start, to: bb.end, kicker: 'Cambridge · 1967', title: 'Jocelyn Bell', subtitle: '<span style="display:inline-block;margin-top:18px">a bit of scruff on the chart paper</span>',
    lines: [{ html: 'A <b>PhD student</b> reading miles of chart paper', at: bb.sentences[0].start },
      { html: 'The scruff repeats: nicknamed <span class="acc">LGM-1</span>', at: bb.sentences[1].start + 0.4 },
      { html: 'Her supervisor: Nobel Prize <b>1974</b>', at: bb.sentences[2].start }], svg });

  // ============ LIGHTHOUSE (X=40)
  const LX = 40; S.LX = LX;
  S.LH = makeLH(scene, LX, { period: 2.2, tref: lb.start });
  const l0 = lb.sentences[0], l1 = lb.sentences[1], l2 = lb.sentences[2], l3 = lb.sentences[3];
  S.l = { l0, l1, l2, l3 };
  L.label('neutron star', v3(LX, -1.0, 0), { from: l0.start + 0.5, to: l1.start + 2.0, color: C.orange, size: 36, anchor: 'below' });
  L.label('about 20 km across', v3(LX, -1.9, 0), { from: l0.start + 2.2, to: l1.start + 2.0, color: C.orange, size: 30, anchor: 'below' });
  L.label('spin axis', S.LH.axisTop(3.9), { from: l0.start + 1.2, to: l3.start, color: C.purple, size: 30 });
  L.label('beam', t => S.LH.tip(t, 8.5, 0), { from: l1.start + 2.2, to: l3.start, color: C.yellow, size: 32, anchor: 'above' });
  L.label('magnetic axis', t => S.LH.tip(t, 4.6, 1), { from: l1.start + 0.5, to: l3.start, color: C.purple, size: 30, anchor: 'below' });
  L.label('Earth', S.LH.earthPos().add(v3(0, 0.8, 0)), { from: l2.start - 0.3, to: lb.end, color: C.teal, size: 36, anchor: 'above' });
  L.label('far away', v3(LX + 12, -0.8, 0), { from: l2.start - 0.3, to: lb.end, color: C.teal, size: 30, anchor: 'below' });
  L.label('what Earth sees', v3(LX - 9, -5.6, 0), { from: l2.start + 0.6, to: lb.end, color: C.teal, size: 30, anchor: 'below', dx: 110 });
  L.label('one pulse per turn', v3(LX + 14, -5.6, 0), { from: l2.start + 2.2, to: lb.end, color: C.teal, size: 32, anchor: 'left' });

  // ============ WHY (X=80): spinning globe, arrows; bars at X=110
  const WX = 80, BX = 112; S.WX = WX; S.BX = BX;
  S.R0 = 1.5;
  S.globe = new THREE.Mesh(new THREE.SphereGeometry(S.R0, 48, 32), new THREE.MeshBasicMaterial({ color: '#2A4D9A', transparent: true, opacity: 0.95 }));
  S.globe.position.set(WX, 0, 0); scene.add(S.globe);
  S.gGlow = L.glow('#7FB6FF', 7, 0.55); S.gGlow.position.set(WX, 0, -0.5); scene.add(S.gGlow);
  S.mer = []; for (let i = 0; i < 8; i++) { const m = L.glowLine([v3(), v3(1, 0, 0)], { color: '#BBD6FF', width: 3, halo: 2, haloOpacity: 0.12 }); scene.add(m); S.mer.push(m); }
  S.eq = L.glowLine([v3(), v3(1, 0, 0)], { color: C.orange, width: 5, halo: 3, haloOpacity: 0.25 }); scene.add(S.eq);
  { const eqp = []; for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + Math.PI * i / 40; eqp.push(v3(WX + S.R0 * 1.01 * Math.sin(a), 0, S.R0 * 1.01 * Math.cos(a))); } S.eq.setPoints(eqp); }
  S.aOut = arrow(v3(WX + 1.7, 0.75, 0.2), v3(WX + 4.0, 0.75, 0.2), C.yellow);
  S.aIn = arrow(v3(WX + 4.0, -0.75, 0.2), v3(WX + 1.7, -0.75, 0.2), C.orange);
  S.aSpin = arrow(v3(WX - 1.1, 2.2, 0.3), v3(WX + 1.1, 2.2, 0.3), C.teal, 5);
  scene.add(S.aOut, S.aIn, S.aSpin);
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2], w3 = wb.sentences[3];
  S.w = { w0, w1, w2, w3 };
  L.label('turns once in a fraction of a second', v3(WX, 2.2, 0), { from: w0.start + 0.3, to: w1.start, color: C.teal, size: 32, anchor: 'above', dy: -22 });
  L.label('spin flings matter out', v3(WX + 4.2, 0.75, 0), { from: w1.start + 0.3, to: w3.start, color: C.yellow, size: 30 });
  L.label('gravity holds it in', v3(WX + 4.2, -0.75, 0), { from: w1.start + 1.6, to: w3.start, color: C.orange, size: 30 });
  L.label('equator', v3(WX - 1.9, 0, 0), { from: w1.start + 0.3, to: w3.start, color: C.orange, size: 30, anchor: 'right' });
  const fT = w1.end - 0.8;
  L.formulaCard('\\frac{G\\,\\textcolor{#FB923C}{M}}{\\textcolor{#FB923C}{R}^2} \\ge \\textcolor{#2DD4BF}{\\omega}^2 \\textcolor{#FB923C}{R} \\quad\\Rightarrow\\quad \\textcolor{#FB923C}{\\bar\\rho} \\ge \\frac{3\\pi}{G\\,\\textcolor{#2DD4BF}{P}^2}',
    { from: fT, to: w2.end + 0.5, pos: 'top', size: 76, notes: ['gravity beats spin at the equator', 'Crab: $P = 33$ ms, so $\\bar\\rho \\gtrsim 10^{11}$ g/cm$^3$'] });
  // density bars
  const bars = [['white dwarf', 6, C.orange, 1.9], ['needed by the Crab pulsar', 11, C.teal, 0], ['neutron star', 14.5, C.orange, -1.9]];
  S.bars = bars.map(([n, v, col, y]) => { const ln = L.glowLine([v3(BX - 7, y, 0), v3(BX - 7 + 13.5 * v / 15, y, 0)], { color: col, width: 16, halo: 2.2, haloOpacity: 0.25 }); scene.add(ln); return ln; });
  S.barAx = L.glowLine([v3(BX - 7, -3.0, 0), v3(BX + 6.5, -3.0, 0)], { color: C.dim, width: 3, halo: 2, haloOpacity: 0.1 }); scene.add(S.barAx);
  const bx = v => BX - 7 + 13.5 * v / 15;
  L.label('white dwarf', v3(BX - 7.3, 1.9, 0), { from: w3.start + 0.2, to: wb.end, color: C.orange, size: 30, anchor: 'right' });
  L.label('$10^6$', v3(bx(6) + 0.2, 1.9, 0), { from: w3.start + 0.6, to: wb.end, color: C.orange, size: 34 });
  L.label('too thin', v3(bx(6) + 1.9, 1.9, 0), { from: w3.start + 1.4, to: wb.end, color: C.red, size: 32 });
  L.label('Crab needs', v3(BX - 7.3, 0, 0), { from: w3.start + 0.6, to: wb.end, color: C.teal, size: 30, anchor: 'right' });
  L.label('$10^{11}$', v3(bx(11) + 0.2, 0, 0), { from: w3.start + 0.9, to: wb.end, color: C.teal, size: 34 });
  L.label('neutron star', v3(BX - 7.3, -1.9, 0), { from: w3.start + 1.4, to: wb.end, color: C.orange, size: 30, anchor: 'right' });
  L.label('$10^{14}$', v3(bx(14.5) + 0.2, -1.9, 0), { from: w3.start + 1.7, to: wb.end, color: C.orange, size: 34 });
  L.label('enough', v3(bx(14.5) - 1.6, -1.1, 0), { from: w3.start + 2.2, to: wb.end, color: C.green, size: 34, anchor: 'center' });
  L.label('density in g/cm$^3$, each step 10 times more', v3(BX - 0.3, -3.1, 0), { from: w3.start + 0.4, to: wb.end, color: C.dim, size: 28, anchor: 'below' });

  // ============ CRAB (X=150)
  const CX = 150; S.CX = CX;
  S.crab = new THREE.Group(); S.crab.position.set(CX, 0, 0); scene.add(S.crab);
  const cr = L.rng(33), cols = ['#FF5A36', '#FB923C', '#FF7A8F', '#5B8CFF', '#FF5A36'];
  S.cSprites = [];
  for (let i = 0; i < 80; i++) {
    const inner = i % 4 === 3;
    const u = cr() * 2 - 1, th = cr() * 6.283, rr2 = Math.cbrt(cr()) * (inner ? 0.55 : 1), s = Math.sqrt(1 - u * u);
    const sp2 = L.glow(inner ? '#5B8CFF' : cols[i % 4], (inner ? 3.5 : 2.2) + cr() * 3.5, 0.1);
    sp2.position.set(6.2 * rr2 * s * Math.cos(th), 4.3 * rr2 * u, 3.0 * rr2 * s * Math.sin(th));
    sp2.userData.o = (inner ? 0.11 : 0.09) * (0.6 + cr() * 0.7); S.crab.add(sp2); S.cSprites.push(sp2);
  }
  S.cFil = [];
  for (let i = 0; i < 14; i++) {
    const a = cr() * 6.283, a2 = a + (cr() - 0.5) * 1.4, r1 = 1.8 + cr() * 3.4, r2 = 2.6 + cr() * 3.2;
    const p0 = v3(Math.cos(a) * r1 * 1.15, Math.sin(a) * r1 * 0.78, 0), p1 = v3(Math.cos(a2) * r2 * 1.15, Math.sin(a2) * r2 * 0.78, 0);
    const mid = p0.clone().lerp(p1, 0.5).add(v3((cr() - 0.5) * 1.8, (cr() - 0.5) * 1.8, 0));
    for (let k = 0; k <= 16; k++) { const q = k / 16;
      const pt = p0.clone().multiplyScalar((1 - q) ** 2).add(mid.clone().multiplyScalar(2 * q * (1 - q))).add(p1.clone().multiplyScalar(q * q));
      const sp3 = L.glow(i % 3 ? '#FF6B4A' : '#FFA060', 0.9 + cr() * 1.0, 0.2); sp3.position.set(pt.x + (cr() - 0.5) * 0.3, pt.y + (cr() - 0.5) * 0.3, (cr() - 0.5) * 2);
      sp3.userData.o = 0.11 + cr() * 0.1; S.crab.add(sp3); S.cSprites.push(sp3); }
  }
  S.cCore = L.glow('#9CC8FF', 5, 0.3); S.crab.add(S.cCore);
  S.CLH = makeLH(scene, CX, { scale: 0.42, period: 0.9, earth: false, trace: false });
  S.cRings = []; for (let k = 0; k < 4; k++) { const r = L.glowLine(L.arcPoints(v3(CX, 0, 0.2), 1, 0, Math.PI * 2, 96), { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.2 }); scene.add(r); S.cRings.push(r); }
  const c0 = cb.sentences[0], c1 = cb.sentences[1], c2 = cb.sentences[2];
  S.c = { c0, c1, c2 };
  L.label('Crab Nebula', v3(CX, 5.2, 0), { from: c0.start + 0.3, to: c1.start, color: C.white, size: 40, anchor: 'above' });
  L.label('supernova seen in 1054', v3(CX + 6.3, -2.6, 0), { from: c0.start + 2.2, to: c1.start, color: C.yellow, size: 32 , anchor: 'below'});
  L.label('Crab pulsar', v3(CX - 0.4, -0.3, 0), { from: c1.start - 0.2, to: c2.start, color: C.orange, size: 36, anchor: 'right' });
  L.label('about 30 turns per second<br>(slowed down here)', v3(CX + 0.5, -1.2, 0), { from: c1.start + 0.4, to: c2.start, color: C.teal, size: 32, anchor: 'below', dy: 16 });
  L.label('slows a tiny bit each year', v3(CX + 0.5, 1.4, 0), { from: c1.start + 2.6, to: c2.start, color: C.teal, size: 32, anchor: 'above', dy: -60 });
  L.label('lost spin energy', v3(CX - 5.6, 2.5, 0), { from: c2.start, to: cb.end, color: C.orange, size: 34, anchor: 'right' });
  L.label('= glowing nebula', v3(CX + 5.6, 2.5, 0), { from: c2.start + 1.0, to: cb.end, color: C.white, size: 34 });

  // ============ TRAP (lighthouse dimmed, X=40) and SUMMARY (X=190)
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.4, to: tb.end - 0.1,
    right: { label: 'a turning beam', tex: '\\text{period} = \\text{one full turn}', note: 'a flash only when the beam sweeps us' },
    wrong: { label: 'the star pulses', tex: '\\text{brightness vibrates}', note: 'the star never blinks' },
    why: 'A lighthouse does not blink either: its beam turns past you.' });
  const SX = 190; S.SX = SX;
  S.SLH = makeLH(scene, SX, { scale: 0.7, period: 2.2, earth: false, trace: false, tref: sb.start });
  const s0 = sb.sentences[0];
  L.bigText([{ html: 'A <span class="c-or">neutron star</span>, city sized,', at: sb.start + 0.3 },
    { html: 'spinning like a <span class="c-ye">lighthouse</span>.', at: s0.start + 2.4 },
    { html: 'Its ticks show how <span class="c-or">tiny and dense</span> it is.', at: s0.start + 4.6 }],
    { from: sb.start + 0.2, css: { left: '110px', top: '250px' }, size: 62 });

  // ============ CAMERA
  S.cam = camPath([
    { t: 0, pos: [-0.8, -0.3, 21.5], look: [0, -1.2, 0], fov: 40 },
    { t: h1.start - 0.01, pos: [0.8, -0.3, 19.5], look: [0.8, -1.2, 0], fov: 40 },
    { t: h1.start, pos: [2.0, -0.6, 18.5], look: [1.8, -0.6, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [2.6, -0.4, 16.5], look: [2.2, -0.4, 0], fov: 40 },
    { t: bb.start, pos: [0, 0, 20], look: [0, 0, 0], fov: 40, ease: 'cut' },
    { t: bb.end, pos: [0, 0, 19], look: [0, 0, 0], fov: 40 },
    { t: lb.start, pos: [LX + 2.5, 3.2, 11.5], look: [LX + 0.8, 0.5, 0], fov: 40, ease: 'cut' },
    { t: l1.start - 0.01, pos: [LX + 1.0, 3.4, 10.0], look: [LX + 0.3, 0.5, 0], fov: 40 },
    { t: l1.start, pos: [LX + 2, 5.0, 16.5], look: [LX + 1.5, 0.8, 0], fov: 40, ease: 'cut' },
    { t: l2.start - 0.01, pos: [LX + 3, 4.6, 18], look: [LX + 3, 0.6, 0], fov: 40 },
    { t: l2.start, pos: [LX + 4.5, 3.5, 27], look: [LX + 4.5, -2.0, 0], fov: 40, ease: 'cut' },
    { t: l3.start, pos: [LX + 4.5, 3.8, 24], look: [LX + 4.5, -1.0, 0], fov: 40 },
    { t: lb.end, pos: [LX + 5.5, 4.0, 21], look: [LX + 5, -0.6, 0], fov: 40 },
    { t: wb.start, pos: [WX + 1, 2.8, 13], look: [WX, 1.4, 0], fov: 40, ease: 'cut' },
    { t: w1.start, pos: [WX + 2.5, 2.4, 10.5], look: [WX + 2.2, 1.6, 0], fov: 40 },
    { t: w1.start + 0.001, pos: [WX + 2.8, 2.3, 13.5], look: [WX + 2.2, 1.7, 0], fov: 40, ease: 'cut' },
    { t: w3.start - 0.01, pos: [WX + 1.8, 2.8, 15.5], look: [WX + 2.0, 1.8, 0], fov: 40 },
    { t: w3.start, pos: [BX - 0.5, -0.4, 17], look: [BX - 0.5, -0.4, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [BX + 0.3, -0.4, 15.8], look: [BX - 0.3, -0.4, 0], fov: 40 },
    { t: cb.start, pos: [CX, 0.2, 19], look: [CX, 0, 0], fov: 40, ease: 'cut' },
    { t: c1.start - 0.01, pos: [CX + 0.5, 0.2, 16], look: [CX, 0, 0], fov: 40 },
    { t: c1.start, pos: [CX + 0.4, -0.2, 14], look: [CX + 0.3, 0.2, 0], fov: 40, ease: 'cut' },
    { t: c2.start - 0.01, pos: [CX + 0.4, 0.1, 12.5], look: [CX + 0.3, 0.2, 0], fov: 40 },
    { t: c2.start, pos: [CX, 0.8, 19], look: [CX, 0.6, 0], fov: 40, ease: 'cut' },
    { t: cb.end, pos: [CX + 0.6, 0.6, 16], look: [CX, 0.4, 0], fov: 40 },
    { t: tb.start, pos: [LX + 3, 1.0, 24], look: [LX + 3, -0.8, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [LX + 4.5, 0.8, 21], look: [LX + 4, -0.8, 0], fov: 40 },
    { t: sb.start, pos: [SX - 5.4, 0.6, 15], look: [SX - 5.4, 0.3, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [SX - 5.0, 0.5, 13.6], look: [SX - 5.2, 0.3, 0], fov: 40 },
  ]);
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  const hb = T.beat('hook'), bb = T.beat('bell'), lb = T.beat('lighthouse'), wb = T.beat('why'), cb = T.beat('crab'), tb = T.beat('trap'), sb = T.beat('end');
  applyCam(camera, S.cam(t), t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---- hook
  const hOn = t < hb.end + 0.3;
  [S.dish, S.dishStalk, S.src, S.srcCore, S.hTrace].forEach(o => { o.visible = hOn; });
  if (hOn) {
    const Wd = 18, v = 3.5, N = 200, pts = [];
    const spike = tau => { const k = Math.round((tau - S.hBase) / S.hP), d = tau - (S.hBase + k * S.hP); return (k >= 0 ? 1 : 0) * Math.exp(-((d / 0.07) ** 2)); };
    for (let i = 0; i <= N; i++) { const u = i / N, tau = t - (1 - u) * Wd / v; pts.push(v3(-9 + u * Wd, -5.2 + 2.2 * spike(tau) + 0.06 * Math.sin(tau * 29) * Math.sin(tau * 5.1), 0)); }
    S.hTrace.setPoints(pts); S.hTrace.setOpacity(fade(t, hb.sentences[0].start + 1.0, hb.end + 0.2, 0.5));
    const d = S.hDish.clone().sub(S.hSrc), dist = d.length(), ang = Math.atan2(d.y, d.x);
    S.hWaves.forEach((w, k) => {
      const te = S.hBase - dist / 6.0 + k * S.hP, r = (t - te) * 6.0;
      if (r < 0.5 || r > dist + 0.3) { w.visible = false; return; }
      w.setPoints(L.arcPoints(S.hSrc, r, ang - 2.2 / r, ang + 2.2 / r, 16));
      w.setOpacity(hOn ? 0.9 : 0); w.visible = true;
    });
    S.src.material.opacity = 0.55 + 0.25 * Math.sin(t * 4.7);
  } else S.hWaves.forEach(w => w.visible = false);

  // ---- lighthouse instance
  const l1 = S.l.l1, l2 = S.l.l2, l3 = S.l.l3;
  const inL = t >= lb.start - 0.01 && t < lb.end + 0.2, inT = t >= tb.start - 0.01 && t < tb.end + 0.2;
  if (inL) S.LH.upd(t, { vis: 1, beams: fade(t, l1.start - 0.1, Infinity, 0.8), axes: fade(t, l0s(), l3.start, 0.5) * 0.9, earth: fade(t, l2.start - 0.4, Infinity, 0.7), trace: fade(t, l2.start + 0.2, Infinity, 0.7), dash: 1 });
  else if (inT) S.LH.upd(t, { vis: 0.35, beams: 1, axes: 0, earth: 1, trace: 1 });
  else S.LH.visible = false;
  function l0s() { return S.l.l0.start + 1.0; }

  // ---- why
  const wOn = t >= wb.start - 0.01 && t < wb.end + 0.2;
  const sBars = t >= S.w.w3.start - 0.01 && t < wb.end + 0.2, sGlobe = wOn && !sBars;
  [S.globe, S.gGlow, S.eq, ...S.mer].forEach(o => o.visible = sGlobe);
  if (sGlobe) {
    const ph = t * 0.9;
    S.mer.forEach((m, i) => {
      const th = ph + i * Math.PI / 4, vis = Math.cos(th), pts = [];
      for (let k = 0; k <= 30; k++) { const a = -Math.PI / 2 + Math.PI * k / 30; pts.push(v3(S.WX + S.R0 * 1.01 * Math.cos(a) * Math.sin(th), S.R0 * 1.01 * Math.sin(a), S.R0 * 1.01 * Math.cos(a) * Math.cos(th))); }
      m.setPoints(pts); m.setOpacity(Math.max(0, vis)); m.visible = vis > 0.05;
    });
    S.eq.setOpacity(fade(t, S.w.w1.start, Infinity, 0.5));
    S.aSpin.setOpacity(fade(t, wb.start, S.w.w1.start + 0.5, 0.5));
    S.aOut.setOpacity(fade(t, S.w.w1.start + 0.3, Infinity, 0.5));
    S.aIn.setOpacity(fade(t, S.w.w1.start + 1.6, Infinity, 0.5));
  } else { S.aSpin.setOpacity(0); S.aOut.setOpacity(0); S.aIn.setOpacity(0); }
  S.bars.forEach((b, i) => { const a = S.w.w3.start + 0.2 + 0.8 * i; b.draw(sBars ? easeOut(prog(t, a, a + 0.9)) : 0); });
  S.barAx.setOpacity(0);

  // ---- crab
  const cOn = t >= cb.start - 0.01 && t < cb.end + 0.2;
  S.crab.visible = cOn;
  S.CLH.upd(t, { vis: cOn ? 1 : 0, beams: 0.55, axes: 0, star: 0.4 });
  if (cOn) {
    const gro = 0.2 + 0.8 * easeOut(prog(t, cb.start, cb.start + 4.0));
    S.crab.scale.setScalar(gro);
    const heat = 0.65 + 0.35 * fade(t, S.c.c2.start, Infinity, 1.2);
    S.cSprites.forEach((s, i) => { s.material.opacity = s.userData.o * heat * (0.9 + 0.1 * Math.sin(t * 2 + i)); });
        S.cCore.material.opacity = 0.28 + 0.1 * Math.sin(t * 20);
  }
  S.cRings.forEach((r, k) => {
    const per = 1.4, u = ((t - S.c.c2.start) / per) - k * 0.25, ok = cOn && t > S.c.c2.start - 0.5 && t < cb.end;
    if (!ok || u < 0) { r.visible = false; return; }
    const q = u % 1, rad = 0.8 + q * 6.0;
    r.setPoints(L.arcPoints(v3(S.CX, 0, 0.2), rad, 0, Math.PI * 2, 96)); r.setOpacity(0.8 * (1 - q)); r.visible = true;
  });

  // ---- summary
  const sOn = t >= sb.start - 0.01;
  S.SLH.upd(t, { vis: sOn ? 1 : 0, beams: 0.45, axes: 0.7 });
}
