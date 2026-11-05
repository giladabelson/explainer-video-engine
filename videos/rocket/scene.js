// Rocket thought experiment (c6a): pulses sent down meet a floor rushing up -> blueshift.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const BLUE = '#7DB4FF', REDW = '#FF7A6B';
let S = {};

function rocket(H = 4, W = 2.6) {
  const g = new THREE.Group();
  const w = W / 2;
  const body = [v3(-w, 0, 0), v3(w, 0, 0), v3(w, H, 0), v3(-w, H, 0), v3(-w, 0, 0)];
  g.add(L.glowLine(body, { color: C.purple, width: 5, halo: 4, haloOpacity: 0.22 }));
  g.add(L.glowLine([v3(-w, H, 0), v3(0, H + 1.3, 0), v3(w, H, 0)], { color: C.purple, width: 5, halo: 4, haloOpacity: 0.22 }));
  g.add(L.glowLine([v3(-w, 0.9, 0), v3(-w - 0.6, -0.3, 0), v3(-w, -0.1, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.18 }));
  g.add(L.glowLine([v3(w, 0.9, 0), v3(w + 0.6, -0.3, 0), v3(w, -0.1, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.18 }));
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#1a2350', transparent: true, opacity: 0.55, depthWrite: false }));
  fill.position.set(0, H / 2, -0.05); g.add(fill);
  const floor = L.glowLine([v3(-w, 0.06, 0.02), v3(w, 0.06, 0.02)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.3 }); g.add(floor);
  const flame = L.glow(C.orange, 2.2, 0.9); flame.position.set(0, -0.6, 0); g.add(flame);
  const flame2 = L.glow('#FFE2B0', 0.9, 0.9); flame2.position.set(0, -0.35, 0.01); g.add(flame2);
  g.flame = flame; g.flame2 = flame2; g.H = H;
  return g;
}
function arrow(a, b, color, width = 6) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(0.28);
  const back = b.clone().sub(d.clone().multiplyScalar(0.45));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  return g;
}
/** vertical sine wave from y0 to y1 at x0, split into colored segments */
function wave(x0, y0, y1, lam0, lam1, col0, col1, nseg = 14, amp = 0.22) {
  const g = new THREE.Group(); const segs = [];
  const c0 = new THREE.Color(col0), c1 = new THREE.Color(col1);
  const N = 600, pts = []; let ph = 0;
  for (let i = 0; i <= N; i++) {
    const u = i / N, y = lerp(y0, y1, u), lam = lerp(lam0, lam1, u);
    if (i) ph += 2 * Math.PI * Math.abs(y1 - y0) / N / lam;
    pts.push(v3(x0 + amp * Math.sin(ph), y, 0.1));
  }
  for (let s = 0; s < nseg; s++) {
    const a = Math.floor(s * N / nseg), b = Math.floor((s + 1) * N / nseg);
    const col = new THREE.Color().lerpColors(c0, c1, (s + 0.5) / nseg);
    const ln = L.glowLine(pts.slice(a, b + 1), { color: '#' + col.getHexString(), width: 5, halo: 4, haloOpacity: 0.28 });
    segs.push(ln); g.add(ln);
  }
  g.draw = p => segs.forEach((l, i) => l.draw(clamp(p * nseg - i)));
  g.setOpacity = o => segs.forEach(l => l.setOpacity(o));
  return g;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  S.T = T;
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 1.1;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const hb = b('hook'), pb = b('pulses'), db = b('diagram'), wb = b('why'), eb = b('earth'), rb = b('result'), tb = b('trap'), sb = b('end');

  // ---------- rocket at origin (hook, pulses, trap)
  S.R = rocket(4, 2.6); scene.add(S.R);
  S.cA = L.clock({ r: 0.55, rim: C.purple }); S.cA.position.set(0.55, 3.25, 0.05); S.R.add(S.cA);
  S.cB = L.clock({ r: 0.55, rim: C.purple }); S.cB.position.set(0.55, 0.8, 0.05); S.R.add(S.cB);
  S.emit = L.glow(C.yellow, 0.7, 0.9); S.emit.position.set(-0.6, 3.75, 0.1); S.R.add(S.emit);
  S.marks = new THREE.Group();
  for (let k = -2; k < 26; k++) {
    const y = k * 1.25;
    S.marks.add(L.glowLine([v3(-5.5, y, -1), v3(-2.3, y, -1)], { color: '#5B6B8C', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6 }));
    S.marks.add(L.glowLine([v3(2.3, y, -1), v3(5.5, y, -1)], { color: '#5B6B8C', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6 }));
  }
  scene.add(S.marks);

  S.acc = 0.085; S.cv = 2.6; S.p0 = pb.start;
  S.yR = t => (t > pb.start && t < pb.end + 0.5) ? 0.5 * S.acc * (t - pb.start) ** 2 : 0;
  S.flashes = [];
  for (let k = 0; k < 7; k++) {
    const te = pb.start + 1.6 + 2.5 * k, ye = S.yR(te) + 3.75;
    let ta = te; while (ye - S.cv * (ta - te) > S.yR(ta) + 0.12) ta += 0.002;
    const f = { te, ye, ta, d: ye - (S.yR(ta) + 0.12) };
    f.p = L.lightPulse({ color: C.yellow, size: 0.6, trail: false }); scene.add(f.p);
    f.hit = L.glow(C.yellow, 1.6, 0.7); scene.add(f.hit);
    S.flashes.push(f);
  }
  S.bars = S.flashes.map((f, k) => {
    const bar = L.glowLine([v3(0, 0, 0), v3(0, f.d / 4 * 3.2, 0)], { color: C.yellow, width: 9, halo: 2.5, haloOpacity: 0.25 });
    scene.add(bar); return bar;
  });
  S.barX = k => 2.3 + 0.42 * k;
  const s2 = pb.sentences[2], s3 = pb.sentences[3];
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: hb.end - 0.4 });
  L.label('Alice', () => v3(-1.4, S.yR(S.lastT) + 3.3, 0), { from: 1.0, to: s2.start, color: C.purple, size: 34, anchor: 'right' });
  L.label('Bob', () => v3(-1.4, S.yR(S.lastT) + 0.8, 0), { from: 1.6, to: s2.start, color: C.purple, size: 34, anchor: 'right' });
  L.label('same clocks?', () => v3(1.4, S.yR(S.lastT) + 2.05, 0), { from: hb.sentences[1].start - 0.2, to: hb.end, color: C.white, size: 32 });
  L.label('flash of light', () => v3(-0.6, S.yR(S.lastT) + 3.75, 0), { from: pb.start + 1.8, to: pb.sentences[1].start, color: C.yellow, size: 30, anchor: 'above', dy: -8 });
  L.label('speeding up ↑', () => v3(0, S.yR(S.lastT) - 1.2, 0), { from: pb.sentences[1].start, to: s2.start - 0.1, color: C.orange, size: 32, anchor: 'below' });
  L.label('floor rushes up ↑', () => v3(0, S.yR(S.lastT) - 1.0, 0), { from: s2.start + 0.4, to: pb.end, color: C.teal, size: 32, anchor: 'below' });
  L.label('distance each flash falls', () => v3(S.barX(3), S.yR(S.lastT) + 3.9, 0), { from: s3.start - 0.2, to: pb.end, color: C.yellow, size: 28, anchor: 'above' });

  // ---------- spacetime diagram
  const DX = 40, k2 = 0.03; S.DX = DX;
  const yA = t => 3 + k2 * t * t, yB = t => k2 * t * t;
  const P = (t, y) => v3(DX + t, y - 3.2, 0);
  S.axT = arrow(P(-0.3, 0), P(12.2, 0), C.dim, 3); S.axY = arrow(P(0, -0.3), P(0, 7.6), C.dim, 3);
  scene.add(S.axT, S.axY);
  const wl = f => { const a = []; for (let i = 0; i <= 80; i++) { const t = 11 * i / 80; a.push(P(t, f(t))); } return a; };
  S.wlA = L.glowLine(wl(yA), { color: C.purple, width: 6, halo: 4, haloOpacity: 0.25 });
  S.wlB = L.glowLine(wl(yB), { color: C.purple, width: 6, halo: 4, haloOpacity: 0.25 });
  scene.add(S.wlA, S.wlB);
  S.rays = []; S.emT = []; S.arT = [];
  for (let k = 0; k < 5; k++) {
    const te = 2 * k, C0 = 3 + k2 * te * te + te;
    const ta = (-1 + Math.sqrt(1 + 4 * k2 * C0)) / (2 * k2);
    const ray = L.glowLine([P(te, yA(te)), P(ta, yB(ta))], { color: C.yellow, width: 5, halo: 4, haloOpacity: 0.3 });
    scene.add(ray); S.rays.push(ray);
    const em = L.glowLine([P(te, yA(te) - 0.25), P(te, yA(te) + 0.25)], { color: C.white, width: 5, halo: 2, haloOpacity: 0.2 });
    const ar = L.glowLine([P(ta, yB(ta) - 0.3), P(ta, yB(ta) + 0.3)], { color: C.yellow, width: 6, halo: 3, haloOpacity: 0.3 });
    scene.add(em, ar); S.emT.push(em); S.arT.push(ar);
    if (k === 0) S.ta0 = ta;
    const ref = L.glowLine([P(S.ta0 + 2 * k, -0.75), P(S.ta0 + 2 * k, -0.25)], { color: '#8090B0', width: 4, halo: 2, haloOpacity: 0.15 });
    const act = L.glowLine([P(ta, -1.45), P(ta, -0.95)], { color: C.yellow, width: 6, halo: 3, haloOpacity: 0.3 });
    scene.add(ref, act); (S.refT ||= []).push(ref); (S.actT ||= []).push(act);
  }
  S.dP = P;
  const d0 = db.sentences[0], d1 = db.sentences[1], d2 = db.sentences[2];
  L.label('time →', P(12.0, 0.3), { from: d0.start + 0.3, to: db.end, color: C.dim, size: 30, anchor: 'above' });
  L.label('height ↑', P(0, 7.6), { from: d0.start + 0.3, to: db.end, color: C.dim, size: 30, anchor: 'right' });
  L.label('Alice', P(11, yA(11)), { from: d0.start + 1.8, to: db.end, color: C.purple, size: 32 });
  L.label('Bob', P(11, yB(11)), { from: d0.start + 1.8, to: db.end, color: C.purple, size: 32 });
  L.label('light at 45°', P(1.2, 1.6), { from: d1.start, to: db.end, color: C.yellow, size: 28, anchor: 'right' });
  L.label('sent: evenly spaced', P(4.5, yA(4.5) + 0.9), { from: d1.start + 0.6, to: db.end, color: C.white, size: 30, anchor: 'right' });
  L.label('Alice\'s spacing', P(S.ta0 + 9.3, -0.5), { from: d2.start - 0.2, to: db.end, color: '#9AA8C6', size: 28 });
  L.label('received: closer together', P(S.ta0 + 9.3, -1.2), { from: d2.start + 0.3, to: db.end, color: C.yellow, size: 30 });

  // ---------- why: blueshift down, redshift up (taller rocket at X=80)
  const WX = 80; S.WX = WX;
  S.R2 = rocket(6, 3.6); S.R2.position.set(WX, -3, 0); scene.add(S.R2);
  S.wDown = wave(WX - 0.75, 2.8, -2.8, 0.95, 0.42, C.yellow, BLUE); scene.add(S.wDown);
  S.wUp = wave(WX + 0.75, -2.8, 2.8, 0.42, 0.95, C.yellow, REDW); scene.add(S.wUp);
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2];
  L.label('falling: <b>bluer</b>', v3(WX - 2.0, -2.0, 0), { from: w1.start + 0.4, to: wb.end, color: BLUE, size: 34, anchor: 'right' });
  L.label('climbing: <b>redder</b>', v3(WX + 2.0, 2.0, 0), { from: w1.start + 2.6, to: wb.end, color: REDW, size: 34 });
  L.label('higher frequency at Bob', v3(WX, -3.6, 0), { from: w0.start + 0.6, to: w1.start + 0.3, color: C.yellow, size: 32, anchor: 'below' });
  L.label('Doppler: the floor moves<br>into the light', v3(WX - 2.3, 1.2, 0), { from: w2.start + 0.2, to: wb.end, color: C.teal, size: 32, anchor: 'right' });

  // ---------- earth: two boxes, same physics
  const EX = 120; S.EX = EX;
  S.bL = rocket(4, 2.6); S.bL.position.set(EX - 4, -1.6, 0); scene.add(S.bL);
  S.bR = rocket(4, 2.6); S.bR.position.set(EX + 4, -1.6, 0); scene.add(S.bR);
  S.bR.flame.visible = S.bR.flame2.visible = false;
  const planet = new THREE.Mesh(new THREE.CircleGeometry(7, 160), new THREE.MeshBasicMaterial({ color: '#16405a', transparent: true, opacity: 0.95 }));
  planet.position.set(EX + 4, -1.9 - 7, -0.3); scene.add(planet); S.planet = planet;
  S.rim = L.glowLine(L.arcPoints(v3(EX + 4, -1.9 - 7, -0.2), 7, Math.PI * 0.2, Math.PI * 0.8, 80), { color: C.teal, width: 6, halo: 5, haloOpacity: 0.3 });
  scene.add(S.rim);
  S.aL = arrow(v3(EX - 7.6, -0.5, 0), v3(EX - 7.6, 2.0, 0), C.orange); scene.add(S.aL);
  S.aR = arrow(v3(EX + 7.6, 2.0, 0), v3(EX + 7.6, -0.5, 0), C.orange); scene.add(S.aR);
  S.eqF = [L.lightPulse({ color: C.yellow, size: 0.6, trail: false }), L.lightPulse({ color: C.yellow, size: 0.6, trail: false })];
  S.eqF.forEach(p => scene.add(p));
  const e0 = eb.sentences[0], e1 = eb.sentences[1], e2 = eb.sentences[2];
  L.label('accelerating at $g$', v3(EX - 7.6, 2.6, 0), { from: e0.start, to: eb.end, color: C.orange, size: 30, anchor: 'above' });
  L.label('gravity $g$', v3(EX + 7.6, 2.6, 0), { from: e0.start + 0.4, to: eb.end, color: C.orange, size: 30, anchor: 'above' });
  L.label('Earth', v3(EX + 4, -3.3, 0), { from: e0.start + 0.4, to: eb.end, color: C.teal, size: 32, anchor: 'center' });
  L.label('in space', v3(EX - 4, -3.3, 0), { from: e0.start + 0.4, to: eb.end, color: C.dim, size: 30, anchor: 'center' });
  L.label('=', v3(EX, 0.6, 0), { from: e1.start + 0.3, to: eb.end, color: C.white, size: 96, anchor: 'center', weight: 700 });
  L.label('inside, you cannot tell them apart', v3(EX, 4.2, 0), { from: e1.start + 0.8, to: eb.end, color: C.white, size: 32, anchor: 'above' });
  L.label('blueshift here too', v3(EX + 4, -1.0, 0.2), { from: e2.start + 0.8, to: eb.end, color: BLUE, size: 30, anchor: 'right', dx: -40 });

  // ---------- result card
  const fT = rb.sentences[0].start + 1.2;
  L.formulaCard('\\omega_{\\textcolor{#2DD4BF}{B}} = \\omega_{\\textcolor{#2DD4BF}{A}}\\Big(1 + \\frac{g\\,h}{c^2}\\Big)',
    { from: fT, to: rb.end - 0.15, pos: 'center', size: 92, notes: ['$h$: Alice\'s height above Bob', 'on Earth $gh/c^2 \\approx 10^{-16}$ per meter'] });

  // ---------- history (paper)
  const ob = b('pound');
  L.paperCard({ from: ob.start, to: ob.end, kicker: 'Harvard · 1960', title: 'Pound and Rebka', subtitle: 'a tower 22.5 m tall',
    lines: [{ html: 'Gamma rays sent <b>down</b> the tower', at: ob.sentences[0].start + 2.0 },
      { html: 'Expected shift: $gh/c^2 \\approx 2.5\\times10^{-15}$', at: ob.sentences[0].start + 4.5 },
      { html: 'Measured: <span class="acc">the blueshift is there</span>', at: ob.sentences[1].start }],
    svg: `<svg viewBox="0 0 400 400"><polyline points="150,380 150,40 250,40 250,380"/><line x1="120" y1="380" x2="280" y2="380"/>
      <path d="M200 60 q 14 10 0 20 q -14 10 0 20 q 14 10 0 20 q -14 10 0 20 q 14 9 0 18 q -14 9 0 18 q 14 8 0 16 q -14 8 0 16 q 14 7 0 14 q -14 7 0 14 q 14 6 0 12 q -14 6 0 12 q 14 6 0 12 q -14 6 0 12"/>
      <polyline points="190,330 200,350 210,330"/><line x1="290" y1="40" x2="330" y2="40"/><line x1="290" y1="380" x2="330" y2="380"/><line x1="310" y1="40" x2="310" y2="380"/></svg>` });

  // ---------- trap
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.55, to: tb.end - 0.1,
    right: { label: 'both clocks are perfect', tex: '\\text{higher clock is faster}', note: 'light signals link the two heights' },
    wrong: { label: 'gravity spoils Bob\'s clock', tex: '\\text{lower clock is broken}', note: 'nothing happens to either clock' },
    why: 'The difference is geometry: how light connects the two places.' });

  // ---------- summary
  const SX = -40; S.SX = SX;
  S.sA = L.clock({ r: 1.05, rim: C.purple }); S.sA.position.set(SX + 3.2, 1.3, 0); scene.add(S.sA);
  S.sB = L.clock({ r: 1.05, rim: C.purple }); S.sB.position.set(SX + 3.2, -1.4, 0); scene.add(S.sB);
  L.label('top', v3(SX + 4.5, 1.3, 0), { from: sb.start + 0.3, to: Infinity, color: C.purple, size: 30 });
  L.label('bottom', v3(SX + 4.5, -1.4, 0), { from: sb.start + 0.3, to: Infinity, color: C.purple, size: 30 });
  const s0 = sb.sentences[0];
  L.bigText([{ html: 'Falling light gets <span style="color:#7DB4FF">bluer</span>.', at: sb.start + 0.3 },
    { html: 'Climbing light gets <span class="c-re">redder</span>.', at: s0.start + 1.9 },
    { html: 'The <span class="c-ye">higher</span> clock runs <span class="c-or">faster</span>.', at: s0.start + 3.6 }],
    { from: sb.start + 0.2, css: { left: '130px', top: '330px' }, size: 72 });

  // ---------- camera
  S.cam = camPath([
    { t: 0, pos: [0.3, 2.6, 15.5], look: [0, 2.2, 0], fov: 40 },
    { t: hb.end, pos: [-0.4, 2.4, 11.0], look: [0, 2.2, 0], fov: 40 },
    { t: s2.start, pos: [0.8, 2.3, 10.5], look: [0.4, 2.0, 0], fov: 40, ease: 'linear' },
    { t: s2.start + 0.001, pos: [2.6, 2.2, 11.5], look: [1.6, 2.0, 0], fov: 40, ease: 'cut' },
    { t: pb.end, pos: [2.0, 2.4, 12.5], look: [1.6, 2.0, 0], fov: 40 },
    { t: db.start, pos: [DX + 5.0, -0.2, 19.0], look: [DX + 5.5, -0.5, 0], fov: 40, ease: 'cut' },
    { t: db.end, pos: [DX + 6.4, -0.1, 18.2], look: [DX + 6.0, -0.4, 0], fov: 40 },
    { t: wb.start, pos: [WX - 1.0, 0.6, 12.5], look: [WX, 0, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [WX + 1.2, -0.2, 11.0], look: [WX, -0.2, 0], fov: 40 },
    { t: eb.start, pos: [EX - 1, 1.6, 21], look: [EX, 0.6, 0], fov: 40, ease: 'cut' },
    { t: eb.end, pos: [EX + 1, 1.2, 19], look: [EX, 0.6, 0], fov: 40 },
    { t: rb.start, pos: [WX + 3, 1.5, 16], look: [WX, 0.5, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [WX - 2, 1.0, 14.5], look: [WX, 0.5, 0], fov: 40 },
    { t: tb.start, pos: [-1.5, 2.6, 14], look: [0, 2.0, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [1.5, 2.2, 12.5], look: [0, 2.0, 0], fov: 40 },
    { t: sb.start, pos: [SX + 1.0, 0.2, 10.5], look: [SX + 0.6, 0, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [SX + 0.6, 0.0, 9.6], look: [SX + 0.6, 0, 0], fov: 40 },
  ]);
  S.follow = t => (t > pb.start && t < pb.end) ? S.yR(t) : 0;
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const pb = T.beat('pulses'), db = T.beat('diagram'), wb = T.beat('why'), eb = T.beat('earth'),
    rb = T.beat('result'), tb = T.beat('trap'), sb = T.beat('end');
  const st = S.cam(t); const fy = S.follow(t); st.pos.y += fy; st.look.y += fy;
  applyCam(camera, st, t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  const onR = t < pb.end || (t >= tb.start && t < tb.end);
  const rO = t < pb.end ? 1 : 0.25;
  L.fadeGroup(S.R, onR ? rO : 0);
  S.R.position.y = S.yR(t);
  const fl = t > pb.start && t < pb.end ? 1 : 0.35;
  S.R.flame.material.opacity = 0.9 * fl * rO * (0.85 + 0.15 * Math.sin(t * 23)); S.R.flame2.material.opacity = 0.9 * fl * rO;
  S.cA.update(t - 0.5); S.cB.update(t - 0.5);
  S.emit.visible = t > pb.start && t < pb.end;
  L.fadeGroup(S.marks, t > pb.start - 0.5 && t < pb.end ? 0.8 : 0);
  S.flashes.forEach((f, k) => {
    const on = t >= f.te && t < f.ta && t < pb.end;
    f.p.visible = on;
    if (on) f.p.set(v3(-0.6, f.ye - S.cv * (t - f.te), 0.15));
    const h = t >= f.ta && t < f.ta + 0.6 && t < pb.end ? 1 - (t - f.ta) / 0.6 : 0;
    f.hit.visible = h > 0; f.hit.material.opacity = 0.75 * h; f.hit.position.set(-0.6, S.yR(t) + 0.15, 0.1);
    const bar = S.bars[k];
    const bo = t >= Math.max(f.ta, pb.sentences[2].start) && t < pb.end ? 1 : 0;
    bar.setOpacity(bo); bar.position.set(S.barX(k), S.yR(t) + 0.12, 0);
  });

  const dOn = t >= db.start - 0.01 && t < db.end;
  [S.axT, S.axY].forEach(a => L.fadeGroup(a, dOn ? 1 : 0));
  const d0 = db.sentences[0], d1 = db.sentences[1], d2 = db.sentences[2];
  const wp = easeInOut(prog(t, d0.start + 0.3, d0.end));
  S.wlA.draw(dOn ? wp : 0); S.wlB.draw(dOn ? wp : 0);
  S.rays.forEach((r, k) => {
    const a = d1.start - 0.2 + 0.45 * k;
    r.draw(dOn ? easeOut(prog(t, a, a + 0.5)) : 0);
    S.emT[k].setOpacity(dOn && t > a ? 1 : 0);
    S.arT[k].setOpacity(dOn && t > a + 0.5 ? 1 : 0);
    S.refT[k].setOpacity(dOn && t > d2.start - 0.2 ? 0.9 : 0);
    S.actT[k].setOpacity(dOn && t > d2.start + 0.3 + 0.12 * k ? 1 : 0);
  });

  const wOn = t >= wb.start - 0.01 && t < rb.end;
  const wO = t < rb.start ? 1 : 0.15;
  L.fadeGroup(S.R2, wOn ? wO : 0);
  const w0 = wb.sentences[0], w1 = wb.sentences[1];
  S.wDown.visible = S.wUp.visible = wOn;
  if (wOn) {
    S.wDown.draw(easeInOut(prog(t, w0.start, w1.start + 1.0))); S.wDown.setOpacity(wO);
    S.wUp.draw(easeInOut(prog(t, w1.start + 1.8, w1.end + 0.2))); S.wUp.setOpacity(wO);
  }

  const eOn = t >= eb.start - 0.01 && t < eb.end;
  [S.bL, S.bR, S.aL, S.aR].forEach(g => L.fadeGroup(g, eOn ? 1 : 0));
  S.planet.visible = eOn; S.rim.setOpacity(eOn ? 1 : 0);
  S.bL.flame.material.opacity = 0.9 * (0.85 + 0.15 * Math.sin(t * 23));
  const e2 = eb.sentences[2];
  S.eqF.forEach((p, i) => {
    const per = 1.9, u = t - e2.start + 0.3;
    const on = eOn && u > 0;
    p.visible = on;
    if (on) {
      const q = (u % per) / per;
      p.set(v3(S.EX + (i ? 4 : -4) - 0.6, -1.6 + 3.75 - 3.6 * q, 0.15));
      const col = new THREE.Color(C.yellow).lerp(new THREE.Color(BLUE), q);
      p.children[0].material.color.copy(col);
    }
  });

  const sOn = t >= sb.start - 0.01;
  L.fadeGroup(S.sA, sOn ? 1 : 0); L.fadeGroup(S.sB, sOn ? 1 : 0);
  if (sOn) { const u = t - sb.start; S.sA.update(3 + u * 1.6); S.sB.update(3 + u); }
}
