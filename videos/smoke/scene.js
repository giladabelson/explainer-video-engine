// smoke: engine reference video. Why gravity goes like 1/r^2: the same field lines cross every sphere,
// and a sphere's area grows like r^2. Shows the preamble, L.arrow, L.formulaBuild + dock, L.derivCard,
// L.textStyle, L.compare and L.bigText. One stage per beat (x = 0, 40, 80, 120, 160), camera cut per beat.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, smooth, lerp, clamp } = L;

let S = {};
const OR = '#FB923C', TE = '#2DD4BF', PU = '#C4A8FF';
const circle = (c, r, n = 128) => L.arcPoints(c, r, 0, Math.PI * 2, n);
function star(size = 3) {
  const g = new THREE.Group();
  g.add(L.glow(C.orange, size, 0.9), L.glow('#FFF1D6', size * 0.32, 1));
  return g;
}
function planet(size = 0.9) {
  const g = new THREE.Group();
  g.add(L.glow(C.teal, size, 0.95), L.glow('#E9FFFB', size * 0.3, 1));
  return g;
}
/** unit sphere: faint purple shell + outline ring facing the camera (+z); scale it to set r */
function sphere() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: '#7C5CE0', transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(m);
  g.ring = L.glowLine(circle(v3(), 1), { color: PU, width: 5, halo: 4, haloOpacity: 0.3 }); g.add(g.ring);
  return g;
}
/** square of side s in the plane x = const (centre c), optional n x n grid */
function square(c, s, n = 1) {
  const g = new THREE.Group(), h = s / 2;
  const P = (y, z) => v3(c.x, c.y + y, c.z + z);
  g.add(L.glowLine([P(-h, -h), P(h, -h), P(h, h), P(-h, h), P(-h, -h)], { color: PU, width: 5, halo: 4, haloOpacity: 0.28 }));
  for (let i = 1; i < n; i++) {
    const u = -h + s * i / n;
    g.add(L.glowLine([P(u, -h), P(u, h)], { color: PU, width: 3, halo: 3, haloOpacity: 0.2 }));
    g.add(L.glowLine([P(-h, u), P(h, u)], { color: PU, width: 3, halo: 3, haloOpacity: 0.2 }));
  }
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: '#8B6CF0', transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
  fill.position.copy(c); fill.rotation.y = Math.PI / 2; g.add(fill);
  return g;
}
const opa = (o, x) => { if (o.setOpacity) o.setOpacity(x); else L.fadeGroup(o, x); };

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id), s = (id, i) => T.sent(id, i);
  L.textStyle();                                   // phone-friendly text: labels 36, subtitles 46, notes 34
  // ---------- preamble (same in every video)
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 1.1;
  S.bg = new THREE.Group(); scene.add(S.bg);
  S.bg.add(L.starfield(2600, 140, 7)); S.bg.add(L.nebula(9, 7, 50));
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.3, to: s('hook', 0).end + 0.4 });
  S.T = T; S.b = b; S.s = s;
  const hb = b('hook'), lb = b('lines'), bb = b('build'), rb = b('result'), eb = b('end');

  // ---------- 1 hook (x = 0): near planet and a planet twice as far, pull arrows 1 : 1/4
  S.hook = new THREE.Group(); scene.add(S.hook);
  S.hook.add(star(3.2));
  S.orbN = L.glowLine(L.arcPoints(v3(), 2.4, 0, Math.PI * 2, 128, 'xz'), { color: PU, width: 3, halo: 3, haloOpacity: 0.18, opacity: 0.8 });
  S.orbF = L.glowLine(L.arcPoints(v3(), 4.8, 0, Math.PI * 2, 160, 'xz'), { color: PU, width: 3, halo: 3, haloOpacity: 0.18, opacity: 0.8 });
  S.hook.add(S.orbN, S.orbF);
  S.pN = planet(0.9); S.pF = planet(0.9); S.hook.add(S.pN, S.pF);
  S.aN = L.arrow(v3(), v3(1, 0, 0), TE, 6, 0.4); S.aF = L.arrow(v3(), v3(1, 0, 0), TE, 6, 0.3); S.hook.add(S.aN, S.aF);
  S.posN = t => v3(2.4 * Math.cos(-0.35 + 0.1 * t), 0, 2.4 * Math.sin(-0.35 + 0.1 * t));
  S.posF = t => v3(4.8 * Math.cos(-0.25 + 0.035 * t), 0, 4.8 * Math.sin(-0.25 + 0.035 * t));
  const hs0 = s('hook', 0), hs1 = s('hook', 1);
  L.label('near planet', t => S.posN(t).add(v3(0, 0.55, 0)), { from: hs0.start + 0.3, to: hb.end, color: TE, anchor: 'above' });
  L.label('twice as far', t => S.posF(t).add(v3(0, 0.55, 0)), { from: hs0.start + 1.2, to: hb.end, color: TE, anchor: 'above' });
  L.label('pull', t => S.posN(t).multiplyScalar(0.62).add(v3(0, -0.35, 0)), { from: hs0.start + 0.6, to: hb.end, color: C.white, anchor: 'below' });
  L.label('only $\\tfrac14$ of the pull', t => S.posF(t).add(v3(0, -0.6, 0)), { from: hs0.start + 2.4, to: hb.end, color: C.yellow, anchor: 'below' });

  // ---------- 2 lines (x = 40): field lines end on the star; any sphere is crossed by all of them
  S.lines = new THREE.Group(); S.lines.position.x = 40; scene.add(S.lines);
  S.lines.add(star(2.6));
  S.NL = 16; S.fl = []; S.dots = [];
  for (let k = 0; k < S.NL; k++) {
    const a = k / S.NL * Math.PI * 2 + 0.1, d = v3(Math.cos(a), Math.sin(a), 0);
    const ar = L.arrow(d.clone().multiplyScalar(5.6), d.clone().multiplyScalar(0.75), OR, 4, 0.32);
    ar.d = d; S.fl.push(ar); S.lines.add(ar);
    const dot = L.glow('#FFFFFF', 0.42, 1); S.dots.push(dot); S.lines.add(dot);
  }
  S.sph = sphere(); S.lines.add(S.sph);
  const ls0 = s('lines', 0), ls1 = s('lines', 1);
  S.rL = t => 1.8 + 1.7 * easeInOut(prog(t, ls1.start + 0.3, ls1.start + 2.4)) - 0.8 * easeInOut(prog(t, ls1.end + 0.2, lb.end + 0.3));
  const W40 = x => v3(40 + x[0], x[1], x[2] || 0);
  L.label('field lines', W40([-4.3, 4.4]), { from: ls0.start + 0.5, to: lb.end, color: OR, anchor: 'right' });
  L.label('the mass $M$ sets how many', W40([-4.3, 3.7]), { from: ls0.start + 1.3, to: lb.end, color: OR, anchor: 'right', size: 32 });
  L.label('sphere of radius $r$', t => v3(40, S.rL(t) + 0.15, 0), { from: ls1.start - 0.2, to: lb.end, color: PU, anchor: 'above' });
  L.label('same 16 lines cross it', W40([4.6, -2.0]), { from: ls1.start + 0.8, to: lb.end, color: C.white, anchor: 'left' });

  // ---------- 3 build (x = 80): one square at r becomes four squares at 2r
  S.build = new THREE.Group(); S.build.position.x = 80; scene.add(S.build);
  const SX = -4, d1 = 3, a = 1.2;
  S.bstar = star(2.2); S.bstar.position.set(SX, 0, 0); S.build.add(S.bstar);
  S.sqA = square(v3(SX + d1, 0, 0), a, 1); S.build.add(S.sqA);
  S.sqB = square(v3(SX + 2 * d1, 0, 0), 2 * a, 2); S.build.add(S.sqB);
  S.edges = [];
  for (const [y, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const e = L.glowLine([v3(SX, 0, 0), v3(SX + 2 * d1, y * a, z * a)], { color: PU, width: 2, halo: 2, haloOpacity: 0.15, opacity: 0.75, dashed: true });
    S.edges.push(e); S.build.add(e);
  }
  S.bl = []; S.dA = []; S.dB = [];
  for (const [y, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const q = v3(0, y * a / 4, z * a / 4);                                // through the quarter centres of A
    const far = v3(SX + 2.6 * d1, q.y * 2.6, q.z * 2.6), near = v3(SX + 0.55, q.y * 0.18, q.z * 0.18);
    const ar = L.arrow(far, near, OR, 4, 0.3); ar.far = far; ar.near = near; S.bl.push(ar); S.build.add(ar);
    const dA = L.glow('#FFFFFF', 0.36, 1); dA.position.set(SX + d1, q.y, q.z); S.dA.push(dA); S.build.add(dA);
    const dB = L.glow('#FFFFFF', 0.36, 1); dB.position.set(SX + 2 * d1, q.y * 2, q.z * 2); S.dB.push(dB); S.build.add(dB);
  }
  S.cells = [];
  for (const [y, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(a * 0.94, a * 0.94), new THREE.MeshBasicMaterial({ color: C.yellow, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(SX + 2 * d1 + 0.01, y * a / 2, z * a / 2); m.rotation.y = Math.PI / 2; S.cells.push(m); S.build.add(m);
  }
  const bs0 = s('build', 0), bs1 = s('build', 1), bs2 = s('build', 2);
  S.bt = { bs0, bs1, bs2 };
  const W80 = x => v3(80 + x[0], x[1], x[2] || 0);
  L.label('$r$', W80([SX + d1, -a / 2 - 0.25, a / 2]), { from: bs0.start, to: s('result', 1).start - 0.4, color: PU, anchor: 'below', size: 40 });
  L.label('area $A$', W80([SX + d1, a / 2 + 0.25, -a / 2]), { from: bs0.start + 0.6, to: s('result', 1).start - 0.4, color: PU, anchor: 'above' });
  L.label('$2r$', W80([SX + 2 * d1, -0.2, -a - 0.1]), { from: bs1.start + 0.3, to: s('result', 1).start - 0.4, color: PU, anchor: 'right', size: 40 });
  L.label('area $4A$', W80([SX + 2 * d1, a + 0.25, -a]), { from: bs1.start + 1.2, to: s('result', 1).start - 0.4, color: PU, anchor: 'above' });
  L.label('4 lines', W80([SX + d1 - 0.2, a / 2 + 0.2, a / 2]), { from: bs0.start + 1.2, to: bb.end, color: OR, anchor: 'right' });
  L.label('1 line per square', W80([SX + 2 * d1 + 0.3, 0, a + 0.3]), { from: bs2.start + 0.2, to: bb.end + 0.6, color: C.yellow, anchor: 'left' });

  // formula builds up over the build beat, lands in full at the result beat, then docks top-right
  const rs0 = s('result', 0), rs1 = s('result', 1), rs2 = s('result', 2);
  S.cmpFrom = rs1.start - 0.4;
  L.formulaBuild([
    { tex: 'F \\;\\propto\\; \\frac{\\textcolor{#FB923C}{\\text{lines}}}{\\textcolor{#C4A8FF}{\\text{area}}}', at: bb.start + 0.4, note: 'pull = how crowded the lines are' },
    { tex: 'F \\;\\propto\\; \\frac{\\textcolor{#FB923C}{\\text{lines}}}{\\textcolor{#C4A8FF}{4\\pi r^2}}', at: bs1.start + 0.6, note: 'a sphere of radius $r$ has area $4\\pi r^2$' },
    { tex: 'F = \\frac{G\\,\\textcolor{#FB923C}{M}\\,\\textcolor{#2DD4BF}{m}}{\\textcolor{#C4A8FF}{r^2}}', at: rb.start + 0.3, note: 'lines $= 4\\pi G M$, so the $4\\pi$ cancels' },
  ], { from: bb.start + 0.4, to: rs2.start - 0.3, pos: 'top', size: 66, dock: { at: rs0.end + 0.3, corner: 'tr', scale: 0.45 } });

  // ---------- 4 result (x = 120): compare r and 2r: same 12 lines, a quarter of the pull
  const side = (R, pull) => {
    const g = new THREE.Group();
    g.add(star(1.6));
    g.add(L.glowLine(circle(v3(), R), { color: PU, width: 4, halo: 4, haloOpacity: 0.25 }));
    for (let k = 0; k < 12; k++) {
      const an = k / 12 * Math.PI * 2 + 0.26, d = v3(Math.cos(an), Math.sin(an), 0);
      g.add(L.glowLine([d.clone().multiplyScalar(R + 0.5), d.clone().multiplyScalar(0.4)], { color: OR, width: 3, halo: 3, haloOpacity: 0.2, opacity: 0.85 }));
    }
    const p = planet(0.8); p.position.set(R * Math.cos(0.7), R * Math.sin(0.7), 0.05); g.add(p);
    const dir = p.position.clone().normalize().negate();
    g.add(L.arrow(p.position.clone().add(dir.clone().multiplyScalar(0.25)), p.position.clone().add(dir.clone().multiplyScalar(0.25 + pull)), TE, 7, 0.36));
    return g;
  };
  S.cmp = L.compare({ left: side(1.3, 1.3), right: side(2.6, 1.3 / 4), from: S.cmpFrom, to: rb.end + 0.2, gap: 7.6,
    center: v3(119.4, -1.0, 0), labelY: -3.2, labels: ['$r$: pull $F$', '$2r$: pull $\\tfrac14 F$'], colors: [TE, TE] });
  scene.add(S.cmp);
  L.derivCard([
    { tex: 'r \\;\\longrightarrow\\; F', why: 'the near planet', at: rs2.start - 0.1 },
    { tex: '2r \\;\\longrightarrow\\; \\tfrac{1}{4}\\,F', why: 'four fold the area', at: rs2.start + 0.7 },
    { tex: '3r \\;\\longrightarrow\\; \\tfrac{1}{9}\\,F', why: 'nine fold the area', at: rs2.start + 1.5, hi: true },
  ], { from: rs2.start - 0.1, to: rb.end, head: 'same star, farther planet' });

  // ---------- 5 summary (x = 160): the sphere grows, the lines stay, the pull arrow shrinks as 1/r^2
  S.end = new THREE.Group(); S.end.position.x = 160; scene.add(S.end);
  S.eC = v3(7.8, 0, 0);
  const es = star(2.4); es.position.copy(S.eC); S.end.add(es);
  S.efl = [];
  for (let k = 0; k < 12; k++) {
    const an = k / 12 * Math.PI * 2 + 0.26, d = v3(Math.cos(an), Math.sin(an), 0);
    const ar = L.arrow(S.eC.clone().add(d.clone().multiplyScalar(4.3)), S.eC.clone().add(d.clone().multiplyScalar(0.6)), OR, 3, 0.26);
    S.efl.push(ar); S.end.add(ar);
  }
  S.eRing = L.glowLine(circle(v3(), 1), { color: PU, width: 5, halo: 4, haloOpacity: 0.3 }); S.eRing.position.copy(S.eC); S.end.add(S.eRing);
  S.eP = planet(0.8); S.end.add(S.eP);
  S.eA = L.arrow(v3(), v3(1, 0, 0), TE, 7, 0.36); S.end.add(S.eA);
  const es0 = s('end', 0);
  S.eT = [es0.start + 1.6, es0.start + 3.0];
  S.eR = t => 1.6 + 1.6 * easeInOut(prog(t, S.eT[0], S.eT[0] + 1.2)) + 0.8 * easeInOut(prog(t, S.eT[1] + 0.8, eb.end - 0.2));
  S.ePos = t => S.eC.clone().add(v3(Math.cos(0.45), Math.sin(0.45), 0).multiplyScalar(S.eR(t))).add(v3(160, 0, 0));
  L.label('pull', t => S.ePos(t).add(v3(0.3, 0.55, 0)), { from: eb.start + 0.6, to: eb.end, color: TE, anchor: 'right' });
  L.bigText([
    { html: 'Same lines, <span class="c-pu">bigger sphere</span>:', at: eb.start + 0.5 },
    { html: 'twice as far,', at: S.eT[0] },
    { html: '<span class="c-te">a quarter of the pull.</span>', at: S.eT[1] },
  ], { from: eb.start + 0.3, css: { left: '120px', top: '300px' }, size: 64 });

  // ---------- camera: one cut per beat (+ one inside the result beat), always drifting
  S.cam = camPath([
    { t: 0, pos: [2.2, 2.6, 9.6], look: [2.6, -0.2, 0], fov: 40 },
    { t: hb.end, pos: [3.4, 1.9, 8.6], look: [2.8, -0.2, 0], fov: 40 },
    { t: lb.start, pos: [41.5, 1.0, 17.5], look: [40, 0.2, 0], fov: 40, ease: 'cut' },
    { t: lb.end, pos: [39.0, -0.4, 16.0], look: [40, 0.4, 0], fov: 40 },
    { t: bb.start, pos: [84.8, 4.0, 10.8], look: [79.2, 1.0, 0], fov: 40, ease: 'cut' },
    { t: bb.end, pos: [83.4, 3.0, 11.6], look: [79.4, 0.9, 0], fov: 40 },
    { t: rb.start, pos: [77.5, 2.8, 10.8], look: [79.8, 1.0, 0], fov: 40, ease: 'cut' },
    { t: S.cmpFrom - 0.01, pos: [78.4, 2.4, 10.2], look: [79.8, 1.0, 0], fov: 40 },
    { t: S.cmpFrom, pos: [119.3, -0.3, 20.0], look: [119.6, -0.15, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [120.3, -0.1, 19.2], look: [119.8, -0.15, 0], fov: 40 },
    { t: eb.start, pos: [164.4, 0.6, 16.5], look: [164.0, 0.2, 0], fov: 40, ease: 'cut' },
    { t: eb.end, pos: [165.2, 0.2, 15.6], look: [164.2, 0.2, 0], fov: 40 },
  ]);
}

export function render(t, ctx) {
  const { camera } = ctx, b = S.b, T = S.T;
  const hb = b('hook'), lb = b('lines'), bb = b('build'), rb = b('result'), eb = b('end');
  applyCam(camera, S.cam(t), t, 0.035);
  S.bg.position.x = t < lb.start ? 0 : t < bb.start ? 40 : t < S.cmpFrom ? 80 : t < eb.start ? 120 : 160;
  S.bg.children[0].update(t);

  // hook
  const oh = fade(t, -1, hb.end + 0.05, 0.3); L.fadeGroup(S.hook, oh);
  if (oh > 0) {
    const pn = S.posN(t), pf = S.posF(t); S.pN.position.copy(pn); S.pF.position.copy(pf);
    const grow = smooth(prog(t, 1.2, 2.4));
    const dn = pn.clone().normalize().negate(), df = pf.clone().normalize().negate();
    S.aN.set(pn.clone().add(dn.clone().multiplyScalar(0.3)), pn.clone().add(dn.clone().multiplyScalar(0.3 + 1.4 * grow)));
    S.aF.set(pf.clone().add(df.clone().multiplyScalar(0.3)), pf.clone().add(df.clone().multiplyScalar(0.3 + 0.35 * grow)));
  }

  // lines
  const ol = fade(t, lb.start, S.b('build').start + 0.05, 0.3); S.lines.visible = ol > 0;
  if (ol > 0) {
    const s0 = S.s('lines', 0), r = S.rL(t);
    S.fl.forEach((ar, k) => {
      const p = smooth(prog(t, lb.start + 0.15 + 0.03 * k, lb.start + 0.9 + 0.03 * k));
      const a = ar.d.clone().multiplyScalar(5.6), e = ar.d.clone().multiplyScalar(lerp(5.6, 0.75, p));
      ar.set(a, e); ar.setOpacity(ol * (p > 0.01 ? 1 : 0));
      const dot = S.dots[k]; dot.position.copy(ar.d.clone().multiplyScalar(r)).setZ(0.05);
      dot.material.opacity = ol * fade(t, s0.start + 1.1, Infinity, 0.4);
    });
    S.sph.scale.setScalar(r); S.sph.children[0].material.opacity = 0.16 * ol * fade(t, s0.start + 0.9, Infinity, 0.5);
    S.sph.ring.setOpacity(ol * fade(t, s0.start + 0.9, Infinity, 0.5));
    S.lines.children[0].children.forEach(m => { m.material.opacity = (m.userData.o0 ??= m.material.opacity) * ol; });
  }

  // build (stays through the first result sentence)
  const ob = fade(t, bb.start, S.cmpFrom + 0.05, 0.3); S.build.visible = ob > 0;
  if (ob > 0) {
    const { bs0, bs1, bs2 } = S.bt;
    L.fadeGroup(S.bstar, ob);
    L.fadeGroup(S.sqA, ob * fade(t, bb.start + 0.3, Infinity, 0.5));
    L.fadeGroup(S.sqB, ob * fade(t, bs1.start + 0.2, Infinity, 0.5));
    const pe = smooth(prog(t, bs1.start, bs1.start + 1.2));
    S.edges.forEach(e => { e.draw(0.5 * smooth(prog(t, bb.start + 0.3, bb.start + 1.2)) + 0.5 * pe); e.setOpacity(ob); });
    S.bl.forEach((ar, k) => {
      const p = smooth(prog(t, bs0.start + 0.2 + 0.12 * k, bs0.start + 1.3 + 0.12 * k));
      ar.set(ar.far, ar.far.clone().lerp(ar.near, p)); ar.setOpacity(ob * (p > 0.01 ? 1 : 0));
    });
    S.dA.forEach(d => { d.material.opacity = ob * fade(t, bs0.start + 1.4, Infinity, 0.4); });
    S.dB.forEach(d => { d.material.opacity = ob * fade(t, bs1.start + 1.0, Infinity, 0.4); });
    S.cells.forEach((m, k) => {
      const tk = bs2.start + 0.1 + 0.35 * k, pulse = fade(t, tk, Infinity, 0.3) * (0.55 + 0.45 * Math.cos(Math.max(0, t - tk) * 3));
      m.material.opacity = 0.34 * ob * pulse * (1 - smooth(prog(t, rb.start, rb.start + 0.8)) * 0.6);
    });
  }

  // result: compare owns its groups
  S.cmp.update(t);

  // summary
  const oe = fade(t, eb.start, Infinity, 0.3); S.end.visible = oe > 0;
  if (oe > 0) {
    const R = S.eR(t), pos = S.ePos(t).sub(v3(160, 0, 0));
    S.eRing.scale.setScalar(R); S.eRing.setOpacity(oe);
    S.efl.forEach(a => a.setOpacity(oe * 0.9));
    S.eP.position.copy(pos);
    const pull = 1.6 * Math.pow(1.6 / R, 2), dir = pos.clone().sub(S.eC).normalize().negate();
    S.eA.set(pos.clone().add(dir.clone().multiplyScalar(0.25)), pos.clone().add(dir.clone().multiplyScalar(0.25 + pull))); S.eA.setOpacity(oe);
    S.end.children[0].children.forEach(m => { m.material.opacity = (m.userData.o0 ??= m.material.opacity) * oe; });
    S.eP.children.forEach(m => { m.material.opacity = (m.userData.o0 ??= m.material.opacity) * oe; });
  }
}
