// MACHOs (unit 4, c5): dark halo bodies -> LMC experiment -> counting targets -> mass cancels -> duration knows the mass -> surveys -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

let S = {};
const circ = (c, r, n = 96) => L.arcPoints(c, r, 0, Math.PI * 2, n);
const Amag = u => (u * u + 2) / (u * Math.sqrt(u * u + 4));

function arrow(a, b, color, width = 5, head = 0.35) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const back = b.clone().sub(d.clone().multiplyScalar(head));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.setOpacity = o => g.children.forEach(c => c.setOpacity(o));
  return g;
}
function star(color, size, core = '#FFFFFF') {
  const g = new THREE.Group(); const a = L.glow(color, size, 0.8), b = L.glow(core, size * 0.38, 1); g.add(a, b); g.a = a; g.b = b; return g;
}
/** a dark compact body: dark disc, orange rim, faint orange halo */
function macho(r, rim = C.orange, w = 4) {
  const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color: '#120d26', transparent: true, opacity: 1, depthWrite: false }));
  g.add(d, L.glow(rim, r * 4.2, 0.26));
  g.add(L.glowLine(circ(v3(0, 0, 0.02), r, 40), { color: rim, width: w, halo: 3, haloOpacity: 0.25 }));
  return g;
}
function dots(n, w, h, cx, cy, seed, color = '#CFE0FF', size = 3, op = 0.85, round = false) {
  const r = L.rng(seed), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    let x, y;
    do { x = (r() * 2 - 1); y = (r() * 2 - 1); } while (round && x * x + y * y > 1);
    pos[i * 3] = cx + x * w; pos[i * 3 + 1] = cy + y * h; pos[i * 3 + 2] = -0.2;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, opacity: op, depthWrite: false }));
  p.frustumCulled = false; return p;
}
function polyAt(pts, f) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const d = clamp(f) * cum[cum.length - 1]; let i = 1; while (i < pts.length - 1 && cum[i] < d) i++;
  const a = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return pts[i - 1].clone().lerp(pts[i], clamp(a));
}
function bracket(x0, x1, y, color = C.purple) {
  const g = new THREE.Group(); const o = { color, width: 4, halo: 3, haloOpacity: 0.22 };
  g.add(L.glowLine([v3(x0, y, 0), v3(x1, y, 0)], o), L.glowLine([v3(x0, y - 0.22, 0), v3(x0, y + 0.22, 0)], o), L.glowLine([v3(x1, y - 0.22, 0), v3(x1, y + 0.22, 0)], o));
  g.setOpacity = op => g.children.forEach(c => c.setOpacity(op)); return g;
}
/** light-curve bump: A(u(x)) with u = sqrt(u0^2 + (x/w)^2) */
function bumpPts(cx, base, cy, u0, w, hw, n = 400) {
  const a = []; for (let i = 0; i <= n; i++) { const x = lerp(-hw, hw, i / n); a.push(v3(cx + x, base + cy * (Amag(Math.hypot(u0, x / w)) - 1), 0.02)); } return a;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  S.T = T;
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 0.7;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const b = id => T.beat(id);
  const hb = b('hook'), sb_ = b('setup'), cb = b('count'), rb = b('result'), wb = b('twist'), hi = b('history'), tb = b('trap'), eb = b('end');

  // =============== HOOK (X = 0): the dark halo full of MACHOs
  const hs = hb.sentences;
  S.hg = new THREE.Group(); scene.add(S.hg);
  const halo = L.glow('#6D8CFF', 1, 0.05); halo.scale.set(26, 15, 1); S.hg.add(halo);
  const disc = L.glow('#FFF1D0', 1, 0.3); disc.scale.set(9, 1.0, 1); S.hg.add(disc);
  S.hg.add(L.glowLine(L.arcPoints(v3(0, 0, 0), 1, 0, Math.PI * 2, 120).map(p => v3(p.x * 11, p.y * 5.6, 0)), { color: '#AEB9D6', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.6, dashed: true }));
  const rr = L.rng(21); S.hm = [];
  const keyM = v3(3.6, 0.5, 0), fixed = [[-4.6, 2.8, 0.42], [-7.4, -1.6, 0.34], [-1.8, -3.0, 0.5], [-3.2, 1.9, 0.3]];
  fixed.forEach(([x, y, r]) => S.hm.push({ p: v3(x, y, 0.05), r }));
  for (let i = 0; i < 30; i++) {
    let x, y, tries = 0;
    do { x = (rr() * 2 - 1) * 10; y = (rr() * 2 - 1) * 5.2; tries++; }
      while ((((x / 10.6) ** 2 + (y / 5.4) ** 2 > 1) || (Math.abs(y) < 0.9 && Math.abs(x) < 4.5) || Math.hypot(x - keyM.x, y - keyM.y) < 2.2 || Math.hypot(x - 5.4, y - 0.7) < 1.6 || S.hm.some(m => Math.hypot(m.p.x - x, m.p.y - y) < 1.5)) && tries < 80);
    S.hm.push({ p: v3(x, y, 0.05), r: 0.25 + rr() * 0.22 });
  }
  S.hm.push({ p: keyM.clone().setZ(0.05), r: 0.5 });
  S.hm.forEach((m, i) => { m.g = macho(m.r); m.g.position.copy(m.p); S.hg.add(m.g); m.t0 = hs[0].start + 0.3 + (i % 14) * 0.18; });
  S.hStar = star(C.yellow, 1.6); S.hStar.position.set(5.5, 0.5, -0.1); S.hg.add(S.hStar);
  S.hObs = new THREE.Group(); S.hObs.position.set(-3.0, 0.5, 0); S.hObs.add(L.glow(C.teal, 1.8, 0.6), L.glow('#BFF3EA', 0.7, 0.95)); S.hg.add(S.hObs);
  const hr = (sgn) => [v3(5.5, 0.5, 0), v3(3.6, 0.5 + sgn * 1.15, 0), v3(-3.0, 0.5, 0)];
  S.hRay = [hr(1), hr(-1)].map(p => { const l = L.glowLine(p, { color: C.yellow, width: 5, halo: 4, haloOpacity: 0.26 }); S.hg.add(l); return l; });
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.3, to: hs[0].start + 3.0 });
  L.label('the dark halo', v3(-9.8, 5.3, 0), { from: hs[0].start + 0.9, to: hs[1].start, color: C.white, size: 34, anchor: 'above' });
  L.label('MACHO', S.hm[7].p.clone().add(v3(0, S.hm[7].r + 0.15, 0)), { from: hs[0].start + 1.6, to: hs[0].start + 3.6, color: C.orange, size: 34, anchor: 'above' });
  L.label('brown dwarf', S.hm[1].p.clone().add(v3(0, S.hm[1].r + 0.1, 0)), { from: hs[0].start + 3.2, to: hs[1].start, color: C.orange, size: 30, anchor: 'above' });
  L.label('planet', S.hm[3].p.clone().add(v3(0, S.hm[3].r + 0.1, 0)), { from: hs[0].start + 3.9, to: hs[1].start, color: C.orange, size: 30, anchor: 'above' });
  L.label('black hole', S.hm[2].p.clone().add(v3(0, -S.hm[2].r - 0.1, 0)), { from: hs[0].start + 4.6, to: hs[1].start, color: C.orange, size: 30, anchor: 'below' });
  L.label('?', v3(0, 0.1, 0.5), { from: hs[1].start + 0.2, to: hs[2].start - 0.4, color: C.yellow, size: 150, anchor: 'center', weight: 700 });
  L.label('us', v3(-3.0, 0.5 - 0.5, 0), { from: hs[2].start + 0.4, to: hb.end, color: C.teal, size: 32, anchor: 'below' });
  L.label('a MACHO in front', v3(3.6, -1.55, 0), { from: hs[2].start + 0.6, to: hb.end, color: C.orange, size: 30, anchor: 'below' });
  L.label('star behind', v3(5.5, 0.5 + 0.9, 0), { from: hs[2].start + 0.6, to: hs[2].start + 2.2, color: C.yellow, size: 30, anchor: 'above' });
  L.label('brighter!', v3(5.5, 0.5 + 0.9, 0), { from: hs[2].start + 2.3, to: hb.end, color: C.teal, size: 36, anchor: 'above' });

  // =============== SETUP (X = 40): Earth, halo, LMC; then target circle close-up (X = 70)
  const SX = 40, ss = sb_.sentences; S.SX = SX;
  S.sg = new THREE.Group(); scene.add(S.sg);
  S.sEarth = new THREE.Group(); S.sEarth.position.set(SX - 12.5, 0, 0);
  S.sEarth.add(L.glow(C.teal, 3.2, 0.5)); const ed = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.MeshBasicMaterial({ color: '#2F8FC8' })); ed.position.z = 0.1; S.sEarth.add(ed);
  S.sg.add(S.sEarth);
  S.sLMC = new THREE.Group(); S.sLMC.position.set(SX + 11, 0, 0);
  const lg = L.glow('#9DB8FF', 1, 0.35); lg.scale.set(9, 6.5, 1); S.sLMC.add(lg);
  S.sLMC.add(dots(260, 3.3, 2.3, 0, 0, 5, '#E8F0FF', 3, 0.9, true));
  S.sg.add(S.sLMC);
  S.sLos = L.glowLine([v3(SX - 12, 0, -0.1), v3(SX + 8.5, 0, -0.1)], { color: C.purple, width: 3, halo: 3, haloOpacity: 0.18, dashed: true, opacity: 0.9 }); S.sg.add(S.sLos);
  S.sBr = bracket(SX - 12.5, SX + 11, -5.6); S.sg.add(S.sBr);
  const sr = L.rng(33); S.sm = [];
  for (let i = 0; i < 26; i++) {
    let x, y, tries = 0;
    do { x = SX - 8.5 + sr() * 15; y = (sr() * 2 - 1) * 4.6; tries++; } while ((Math.abs(y) < 0.9 || S.sm.some(m => Math.hypot(m.p.x - x, m.p.y - y) < 1.3)) && tries < 80);
    const g = macho(0.3 + sr() * 0.2, C.orange, 3); g.position.set(x, y, 0.05); S.sg.add(g); S.sm.push({ g, p: g.position, t0: ss[1].start + 0.4 + i * 0.07 });
  }
  const sk = SX; // labels
  L.label('us', v3(SX - 12.5, -1.0, 0), { from: sb_.start + 0.6, to: ss[2].start - 0.2, color: C.teal, size: 34, anchor: 'below' });
  L.label('Large Magellanic Cloud', v3(SX + 11, 3.0, 0), { from: ss[0].start + 0.5, to: ss[2].start - 0.2, color: C.white, size: 32, anchor: 'above' });
  L.label('ten million stars', v3(SX + 11, -2.8, 0), { from: ss[0].start + 2.8, to: ss[2].start - 0.2, color: C.yellow, size: 32, anchor: 'below' });
  L.label('about 50 kpc', v3(SX - 0.5, -5.6, 0), { from: ss[0].start + 1.4, to: ss[2].start - 0.2, color: C.purple, size: 34, anchor: 'above', dy: -10 });
  L.label('the halo, full of MACHOs', v3(SX - 1.0, 5.2, 0), { from: ss[1].start + 0.4, to: ss[2].start - 0.2, color: C.orange, size: 34, anchor: 'above' });
  L.label('line of sight', v3(SX - 7.5, 0.1, 0), { from: ss[1].start + 0.2, to: ss[2].start - 0.2, color: C.purple, size: 30, anchor: 'above', dy: -8 });

  // close-up (X = 70)
  const TX = 70; S.TXc = TX; S.tg = new THREE.Group(); scene.add(S.tg);
  S.tM = macho(0.7, C.orange, 5); S.tM.position.set(TX, 0, 0.05); S.tg.add(S.tM);
  const ER = 2.6; S.ER = ER;
  S.tRing = L.glowLine(circ(v3(TX, 0, 0), ER, 120), { color: C.purple, width: 6, halo: 4, haloOpacity: 0.28 }); S.tg.add(S.tRing);
  S.tFill = new THREE.Mesh(new THREE.CircleGeometry(ER, 96), new THREE.MeshBasicMaterial({ color: C.purple, transparent: true, opacity: 0.13, depthWrite: false })); S.tFill.position.set(TX, 0, -0.1); S.tg.add(S.tFill);
  S.tRad = L.glowLine([v3(TX, 0, 0.02), v3(TX + ER * Math.cos(-0.55), ER * Math.sin(-0.55), 0.02)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2 }); S.tg.add(S.tRad);
  S.tIn = star(C.yellow, 1.3); S.tIn.position.set(TX + 1.25, 1.15, 0.1); S.tg.add(S.tIn);
  [[TX + 4.3, -1.4], [TX - 4.0, 2.0], [TX - 3.2, -2.8], [TX + 3.4, 3.0], [TX - 5.6, -0.6], [TX + 5.3, 1.6]].forEach(([x, y]) => { const s = star('#E8F0FF', 0.9); s.position.set(x, y, 0.1); S.tg.add(s); });
  S.tOut = new THREE.Group(); S.tOut.position.set(TX + 4.3, -1.4, 0.1); // marker for label only
  L.label('MACHO', v3(TX, -0.85, 0), { from: ss[2].start - 0.2, to: ss[3].start, color: C.orange, size: 32, anchor: 'below' });
  L.label('target circle', v3(TX - 1.8, ER * 0.72, 0), { from: ss[2].start + 0.5, to: ss[2].start + 2.4, color: C.purple, size: 34, anchor: 'right' });
  L.label('Einstein radius', v3(TX + 1.5, -1.9, 0), { from: ss[2].start + 1.9, to: ss[3].start, color: C.purple, size: 32, anchor: 'left', dx: 6 });
  L.label('star inside the circle', v3(TX + 1.25, 1.15 + 0.8, 0), { from: ss[3].start + 0.3, to: ss[3].start + 1.8, color: C.yellow, size: 30, anchor: 'above' });
  L.label('outside: unchanged', v3(TX + 4.3, -1.4 - 0.6, 0), { from: ss[3].start + 0.9, to: sb_.end, color: C.white, size: 30, anchor: 'below' });
  L.label('at least 34% brighter', v3(TX + 2.2, 1.15, 0), { from: ss[3].start + 1.8, to: sb_.end, color: C.teal, size: 32, anchor: 'left', dx: 8 });
  L.formulaCard('\\textcolor{#C4A8FF}{\\sigma} = \\pi\\,\\big(\\textcolor{#C4A8FF}{\\theta_E}\\,\\textcolor{#C4A8FF}{D_{OL}}\\big)^2',
    { from: ss[3].start + 0.2, to: sb_.end - 0.15, pos: 'top', size: 84, notes: ['$\\sigma$: area of the target circle'] });

  // =============== COUNT (X = 100): forest from above
  const FX = 100, cs = cb.sentences; S.FX = FX;
  S.fg = new THREE.Group(); scene.add(S.fg);
  S.fg.add(L.glowLine([v3(FX - 9.2, -3.6, -0.1), v3(FX + 9.2, -3.6, -0.1), v3(FX + 9.2, 3.6, -0.1), v3(FX - 9.2, 3.6, -0.1), v3(FX - 9.2, -3.6, -0.1)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.5, dashed: true }));
  const fr = L.rng(77); S.trunks = [];
  const blocked = [[-4.5, 0.12, 0.36], [0.6, -0.15, 0.36], [5.2, 0.1, 0.36]];
  const mkTrunk = (x, y, r, isB) => {
    const g = new THREE.Group(); g.position.set(FX + x, y, 0);
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshBasicMaterial({ color: '#6B4A32', transparent: true, opacity: 0.95, depthWrite: false })); g.add(d);
    const rb_ = L.glowLine(circ(v3(0, 0, 0.02), r, 36), { color: '#D9A878', width: 4, halo: 3, haloOpacity: 0.2 });
    const rp = L.glowLine(circ(v3(0, 0, 0.03), r * 1.45, 40), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.22 }); rp.setOpacity(0);
    g.add(rb_, rp); g.rp = rp; g.rb = rb_; g.d = d; S.fg.add(g); S.trunks.push(g); return g;
  };
  S.fBlk = blocked.map(([x, y, r]) => { const g = mkTrunk(x, y, r); const h = L.glow(C.teal, 2.2, 0.8); h.position.set(FX + x, y, 0.2); S.fg.add(h); g.h = h; return g; });
  for (let i = 0; i < 20; i++) {
    let x, y, tries = 0;
    do { x = (fr() * 2 - 1) * 8.6; y = (fr() * 2 - 1) * 3.0; tries++; } while ((Math.abs(y) < 1.1 || S.trunks.some(m => Math.hypot(m.position.x - FX - x, m.position.y - y) < 1.7)) && tries < 400);
    mkTrunk(x, y, 0.3 + fr() * 0.06);
  }
  S.fEye = new THREE.Group(); S.fEye.position.set(FX - 10.8, 0, 0); S.fEye.add(L.glow(C.teal, 2.8, 0.55)); const ey = new THREE.Mesh(new THREE.CircleGeometry(0.45, 40), new THREE.MeshBasicMaterial({ color: '#2F8FC8' })); ey.position.z = 0.1; S.fEye.add(ey); S.fg.add(S.fEye);
  S.fLos = L.glowLine([v3(FX - 10.2, 0, 0.1), v3(FX + 9.4, 0, 0.1)], { color: C.yellow, width: 4, halo: 4, haloOpacity: 0.26 }); S.fg.add(S.fLos);
  S.fBr = bracket(FX - 9.2, FX + 9.2, -4.3); S.fg.add(S.fBr);
  L.label('you', v3(FX - 10.8, -0.7, 0), { from: cb.start + 0.5, to: cb.end, color: C.teal, size: 32, anchor: 'below' });
  L.label('one line of sight', v3(FX - 7, 0.5, 0), { from: cs[0].start + 0.4, to: cs[1].start + 0.2, color: C.yellow, size: 32, anchor: 'above' });
  L.label('blocked!', v3(FX + 0.6, 0.55, 0), { from: cs[0].start + 1.6, to: cs[1].start + 0.4, color: C.teal, size: 34, anchor: 'above' });
  L.label('$n$: how many', v3(FX - 7.2, 4.5, 0), { from: cs[1].start + 0.3, to: cb.end, color: C.orange, size: 34, anchor: 'above' });
  L.label('$\\sigma$: how big', v3(FX + 7.6, 4.5, 0), { from: cs[1].start + 1.2, to: cb.end, color: C.purple, size: 34, anchor: 'above' });
  L.label('$l$: how deep', v3(FX, -4.4, 0), { from: cs[1].start + 2.0, to: cb.end, color: C.purple, size: 34, anchor: 'below' });
  L.formulaCard('\\textcolor{#2DD4BF}{N} \\approx \\textcolor{#FB923C}{n}\\,\\textcolor{#C4A8FF}{\\sigma}\\,\\textcolor{#C4A8FF}{l}',
    { from: cs[1].start + 0.9, to: cb.end - 0.15, pos: 'top', size: 90, notes: ['$N$: chance a line of sight is blocked'] });

  // =============== RESULT: panels (X = 140), spin (X = 180), dots (X = 220)
  const PX = 140, rs = rb.sentences; S.PX = PX;
  S.pg = new THREE.Group(); scene.add(S.pg);
  const box = (cx) => L.glowLine([v3(cx - 5.6, -3.4, -0.1), v3(cx + 5.6, -3.4, -0.1), v3(cx + 5.6, 3.4, -0.1), v3(cx - 5.6, 3.4, -0.1), v3(cx - 5.6, -3.4, -0.1)], { color: '#8090B0', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.7 });
  S.pg.add(box(PX - 6.6), box(PX + 6.6));
  const target = (x, y, R, mr) => {
    const g = new THREE.Group(); g.position.set(x, y, 0);
    const f = new THREE.Mesh(new THREE.CircleGeometry(R, 56), new THREE.MeshBasicMaterial({ color: C.purple, transparent: true, opacity: 0.2, depthWrite: false })); f.position.z = -0.05;
    g.add(f, L.glowLine(circ(v3(0, 0, 0.01), R, 56), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.22 }), L.glow(C.orange, mr * 5, 0.55));
    const dd = new THREE.Mesh(new THREE.CircleGeometry(mr, 28), new THREE.MeshBasicMaterial({ color: C.orange })); dd.position.z = 0.03; g.add(dd); return g;
  };
  S.pTargets = [];
  [[-1.9, 0.9], [1.9, -1.0]].forEach(([x, y]) => { const g = target(PX - 6.6 + x, y, 1.5, 0.3); S.pg.add(g); S.pTargets.push(g); });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const g = target(PX + 6.6 - 3.5 + i * 2.35, (j ? -1 : 1) * 1.35 + (i % 2 ? 0.5 : -0.5) * 0.9, 0.75, 0.15); S.pg.add(g); S.pTargets.push(g); }
  L.label('heavy MACHOs: big targets, few', v3(PX - 6.6, 3.5, 0), { from: rb.start + 0.5, to: rs[1].start, color: C.orange, size: 32, anchor: 'above' });
  L.label('light MACHOs: small targets, many', v3(PX + 6.6, 3.5, 0), { from: rs[0].start + 2.0, to: rs[1].start, color: C.orange, size: 32, anchor: 'above' });
  L.label('same halo mass', v3(PX, -3.6, 0), { from: rs[0].start + 2.2, to: rs[1].start - 0.1, color: C.white, size: 34, anchor: 'below' });
  L.label('mass cancels!', v3(PX, 4.9, 0), { from: rs[1].start - 0.1, to: rs[2].start, color: C.yellow, size: 70, anchor: 'above', weight: 700 });
  L.label('same total cover', v3(PX, -3.6, 0), { from: rs[1].start + 0.3, to: rs[2].start, color: C.teal, size: 36, anchor: 'below' });

  // spin (X = 180)
  const KX = 180; S.KX = KX; S.kg = new THREE.Group(); scene.add(S.kg);
  const kd = L.glow('#9DB8FF', 1, 0.3); kd.scale.set(22, 10, 1); kd.position.set(KX, 0, -0.3); S.kg.add(kd);
  S.kg.add(L.glowLine(L.arcPoints(v3(0, 0, 0), 1, 0, Math.PI * 2, 120).map(p => v3(KX + p.x * 10.6, p.y * 4.5, 0)), { color: '#AEB9D6', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.6, dashed: true }));
  const kr = L.rng(41); S.kStars = [];
  for (let i = 0; i < 110; i++) { const r = 1.0 + kr() * 5.2, a0 = kr() * 6.283; const s = L.glow('#CFE0FF', 0.5, 0.8); S.kg.add(s); S.kStars.push({ r, a0, s }); }
  S.kHalo = [];
  for (let i = 0; i < 13; i++) { const r = 7.4 + kr() * 2.6, a0 = kr() * 6.283; const m = macho(0.26, C.orange, 3); S.kg.add(m); S.kHalo.push({ r, a0, m }); }
  S.kHi = star(C.yellow, 1.0); S.kg.add(S.kHi);
  S.kA1 = L.glowLine([v3(), v3(1, 0, 0)], { color: C.orange, width: 6, halo: 3, haloOpacity: 0.25 }); S.kA2 = L.glowLine([v3(), v3(1, 0, 0)], { color: C.orange, width: 6, halo: 3, haloOpacity: 0.25 }); S.kg.add(S.kA1, S.kA2);
  S.kPos = a => ({ x: KX + 5.0 * Math.cos(a) * 1.0, y: 5.0 * Math.sin(a) * 0.42 });
  S.kAng = t => 0.4 + (t - rs[2].start) * 0.28;
  L.label('the halo spins', v3(KX, 4.5, 0), { from: rs[2].start + 0.2, to: rs[2].start + 3.0, color: C.orange, size: 34, anchor: 'above' });
  L.label('speed $v$', () => { const p = S.kPos(S.kAng(S.lastT)); return v3(p.x + 0.9, p.y - 0.5, 0); }, { from: rs[2].start + 0.9, to: rs[2].start + 3.2, color: C.orange, size: 38, anchor: 'below' });

  // dots (X = 220)
  const DX = 220; S.DX = DX; S.dg = new THREE.Group(); scene.add(S.dg);
  S.dg.add(dots(2400, 8.5, 2.7, DX, -2.0, 9, '#E8F0FF', 3, 0.85));
  S.dFlash = new THREE.Group(); S.dFlash.position.set(DX + 1.4, -1.9, 0.1); S.dFlash.add(L.glow(C.teal, 2.6, 0.9), L.glow('#FFFFFF', 0.8, 1)); S.dg.add(S.dFlash);
  S.dRing = L.glowLine(circ(v3(DX + 1.4, -1.9, 0.1), 0.9, 48), { color: C.teal, width: 4, halo: 3, haloOpacity: 0.25 }); S.dg.add(S.dRing);
  L.label('one lensed star', v3(DX + 1.4, -0.7, 0), { from: rs[2].start + 3.1, to: rb.end, color: C.teal, size: 36, anchor: 'above' });
  L.label('about 1 in 1,000,000', v3(DX, -4.9, 0), { from: rs[2].start + 3.4, to: rb.end, color: C.white, size: 36, anchor: 'below' });
  L.formulaCard('\\textcolor{#2DD4BF}{N} \\approx \\left(\\frac{\\textcolor{#FB923C}{v}}{c}\\right)^2 \\sim 10^{-6}',
    { from: rs[2].start + 2.4, to: rb.end - 0.15, pos: 'top', size: 90, notes: ['$v$: rotation speed of the halo', 'no MACHO mass in it'] });

  // =============== TWIST (X = 260): crossing, curves (X = 260, lower), flashes (X = 300)
  const WX = 260, ws = wb.sentences; S.WX = WX;
  S.wg = new THREE.Group(); scene.add(S.wg);
  S.wStar = star(C.yellow, 1.3); S.wStar.position.set(WX, 0.2, 0.1); S.wg.add(S.wStar);
  S.wLens = new THREE.Group(); S.wLens.add(macho(0.5, C.orange, 4));
  S.wRingG = L.glowLine(circ(v3(0, 0, 0), 2.6, 100), { color: C.purple, width: 5, halo: 4, haloOpacity: 0.26 }); S.wLens.add(S.wRingG);
  const wf = new THREE.Mesh(new THREE.CircleGeometry(2.6, 80), new THREE.MeshBasicMaterial({ color: C.purple, transparent: true, opacity: 0.12, depthWrite: false })); wf.position.z = -0.1; S.wLens.add(wf);
  S.wg.add(S.wLens);
  S.wX = t => lerp(WX - 11.5, WX + 11.5, easeInOut(prog(t, wb.start + 1.0, ws[2].start - 0.6)));
  S.wTrack = L.glowLine([v3(WX - 13, 0.2, -0.1), v3(WX + 13, 0.2, -0.1)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.4, dashed: true }); S.wg.add(S.wTrack);
  L.label('MACHO moves', () => v3(S.wX(S.lastT), 0.2 + 0.8, 0), { from: wb.start + 1.0, to: ws[2].start - 0.6, color: C.orange, size: 30, anchor: 'above', dy: -4 });
  L.label('Einstein circle', () => v3(S.wX(S.lastT), 0.2 - 2.7, 0), { from: wb.start + 1.5, to: ws[2].start - 0.6, color: C.purple, size: 32, anchor: 'below' });
  L.label('background star', v3(WX, 0.2 + 0.7, 0), { from: wb.start + 0.5, to: ws[1].start + 2.0, color: C.yellow, size: 30, anchor: 'above', dy: -4 });
  L.label('star brightens while inside', v3(WX, 0.2 - 3.5, 0), { from: ws[1].start + 1.6, to: ws[2].start - 0.6, color: C.teal, size: 32, anchor: 'below' });
  // light curves (same X, lower region used by camera shot)
  const base = -3.2, hw = 9.0; S.cvBase = base;
  S.cg = new THREE.Group(); scene.add(S.cg); S.cg.position.set(0, -14, 0);
  const cw = (n) => bumpPts(WX, base, 2.35, 0.35, n, hw, 700);
  S.cAx = new THREE.Group(); S.cAx.add(arrow(v3(WX - hw - 0.5, base - 0.3, 0), v3(WX + hw + 0.9, base - 0.3, 0), C.dim, 3, 0.35), arrow(v3(WX - hw - 0.5, base - 0.3, 0), v3(WX - hw - 0.5, base + 5.0, 0), C.dim, 3, 0.35),
    L.glowLine([v3(WX - hw - 0.5, base, 0), v3(WX + hw + 0.5, base, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6, dashed: true })); S.cg.add(S.cAx);
  S.cWide = L.glowLine(cw(4.6), { color: C.teal, width: 7, halo: 4, haloOpacity: 0.25 }); S.cNarrow = L.glowLine(cw(0.15), { color: C.yellow, width: 7, halo: 4, haloOpacity: 0.25 }); S.cg.add(S.cWide, S.cNarrow);
  const cy_ = -14; S.cy_ = cy_;
  L.label('brightness', v3(WX - hw - 0.5, base + 5.0 + cy_, 0), { from: ws[2].start - 0.4, to: wb.end, color: C.teal, size: 32, anchor: 'above', dx: 70 });
  L.label('time', v3(WX + hw + 0.9, base - 0.3 + cy_, 0), { from: ws[2].start - 0.4, to: wb.end, color: '#B7C3E0', size: 30, anchor: 'below' });
  L.label('Sun-mass: about 5 months', v3(WX + 3.4, base + 1.9 + cy_, 0), { from: ws[2].start + 0.2, to: ws[3].start, color: C.teal, size: 34, anchor: 'left' });
  L.label('Jupiter-mass: about 5 days', v3(WX - 0.7, base + 3.9 + cy_, 0), { from: ws[2].start + 3.0, to: ws[3].start, color: C.yellow, size: 34, anchor: 'right' });
  L.formulaCard('\\textcolor{#2DD4BF}{\\tau} = \\frac{2\\,\\textcolor{#C4A8FF}{\\theta_E}\\,\\textcolor{#C4A8FF}{D_{OL}}}{\\textcolor{#FB923C}{v}}',
    { from: ws[1].start + 0.6, to: ws[3].start - 0.2, pos: 'top', size: 84, notes: ['$\\tau$: how long the event lasts', '$v$: MACHO speed'] });
  // flashes (X = 300)
  const FLX = 300; S.FLX = FLX; S.lg = new THREE.Group(); scene.add(S.lg);
  S.lg.add(dots(1800, 8.8, 3.6, FLX, 0.3, 14, '#E8F0FF', 3, 0.8));
  const fr2 = L.rng(55); S.fl = [];
  const addFl = (t0, d, col, big) => { const s = star(col, big); s.position.set(FLX + (fr2() * 2 - 1) * 8.2, 0.3 + (fr2() * 2 - 1) * 3.2, 0.1); S.lg.add(s); S.fl.push({ s, t0, d }); };
  for (let i = 0; i < 7; i++) addFl(ws[3].start + 0.2 + i * 0.28, 1.7, C.teal, 2.0);
  for (let i = 0; i < 34; i++) addFl(ws[3].start + 2.3 + i * 0.07, 0.45, C.yellow, 1.5);
  L.label('about 100 long events', v3(FLX, -4.2, 0), { from: ws[3].start + 0.4, to: ws[3].start + 2.3, color: C.teal, size: 36, anchor: 'below' });
  L.label('or thousands of short ones', v3(FLX, -4.2, 0), { from: ws[3].start + 2.6, to: wb.end, color: C.yellow, size: 36, anchor: 'below' });
  L.label('10 million stars, 5 years', v3(FLX, 4.4, 0), { from: ws[3].start + 0.2, to: wb.end, color: C.white, size: 32, anchor: 'above' });

  // =============== HISTORY (paper)
  const hs2 = hi.sentences;
  L.paperCard({ from: hi.start, to: hi.end, kicker: 'OGLE · MOA · EROS · from the 1990s', title: 'The MACHO search', subtitle: 'Small telescopes, millions of stars',
    lines: [
      { html: 'Small telescopes, about <b>1 meter</b>', at: hs2[0].start + 1.2 },
      { html: 'Wide fields: <b>millions</b> of light curves', at: hs2[0].start + 3.2 },
      { html: 'Found: only a <b>handful</b> of events', at: hs2[1].start + 0.4 },
      { html: 'Lasting: a month to a few months', at: hs2[1].start + 2.2 },
      { html: 'Far too few: <span class="acc">MACHOs are not the dark matter</span>', at: hs2[2].start + 0.5 }],
    svg: `<svg viewBox="0 0 400 400"><line x1="110" y1="270" x2="290" y2="150"/><line x1="124" y1="292" x2="304" y2="172"/><line x1="110" y1="270" x2="124" y2="292"/><line x1="290" y1="150" x2="304" y2="172"/>
      <line x1="215" y1="236" x2="170" y2="350"/><line x1="215" y1="236" x2="230" y2="350"/><line x1="215" y1="236" x2="270" y2="340"/>
      <circle cx="330" cy="70" r="6"/><circle cx="70" cy="90" r="6"/><circle cx="350" cy="150" r="6"/><circle cx="90" cy="150" r="6"/><circle cx="60" cy="330" r="6"/>
      <line x1="340" y1="60" x2="356" y2="44"/><line x1="80" y1="80" x2="96" y2="64"/></svg>` });

  // =============== TRAP
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.5, to: tb.end - 0.1,
    right: { label: 'The mass cancels', tex: 'N \\approx \\left(\\frac{v}{c}\\right)^2', note: 'no $m$ anywhere' },
    wrong: { label: 'Chance grows with mass', tex: 'N \\propto m', note: 'forgets that heavy lenses are fewer' },
    why: 'A heavier lens is a bigger target, but there are fewer of them for the same halo mass.' });

  // =============== SUMMARY (X = -60)
  const EX = -60, es = eb.sentences; S.EX = EX;
  S.eg = new THREE.Group(); scene.add(S.eg);
  const er = L.rng(88); S.em = [];
  for (let i = 0; i < 9; i++) { const g = macho(0.28 + er() * 0.18, C.orange, 3); g.position.set(EX + 0.9 + (i % 5) * 2.1 + er() * 0.7, 1.4 + Math.floor(i / 5) * 1.9 + er() * 0.5, 0.05); S.eg.add(g); S.em.push(g); }
  S.eg.add(dots(560, 5.4, 1.0, EX + 5.5, -0.5, 4, '#E8F0FF', 3, 0.8));
  const ebase = -3.4; S.ebase = ebase;
  S.eAx = new THREE.Group(); S.eAx.add(arrow(v3(EX, ebase - 0.3, 0), v3(EX + 11.2, ebase - 0.3, 0), C.dim, 3, 0.35), arrow(v3(EX, ebase - 0.3, 0), v3(EX, ebase + 2.9, 0), C.dim, 3, 0.35)); S.eg.add(S.eAx);
  S.eExp = L.glowLine(bumpPts(EX + 5.5, ebase, 0.9, 0.35, 1.2, 5.0, 300), { color: C.yellow, width: 5, halo: 3, haloOpacity: 0.2, dashed: true, opacity: 0.85 }); S.eg.add(S.eExp);
  S.eFlat = L.glowLine([v3(EX, ebase, 0.02), v3(EX + 10.8, ebase, 0.02)], { color: C.teal, width: 7, halo: 4, haloOpacity: 0.25 }); S.eg.add(S.eFlat);
  L.label('expected: many bumps', v3(EX + 4.6, ebase + 1.0, 0), { from: eb.start + 1.0, to: Infinity, color: C.yellow, size: 30, anchor: 'right', dy: -6 });
  L.label('seen: almost none', v3(EX + 9.4, ebase - 0.1, 0), { from: es[0].start + 3.8, to: Infinity, color: C.teal, size: 32, anchor: 'above', dy: -4 });
  L.label('MACHOs in the halo', v3(EX + 5.5, 4.4, 0), { from: eb.start + 0.5, to: Infinity, color: C.orange, size: 32, anchor: 'above' });
  L.bigText([{ html: 'A halo of <span class="c-or">MACHOs</span> would lens stars.', at: eb.start + 0.3 },
    { html: 'We <span class="c-te">do not see</span> enough lensing:', at: es[0].start + 3.9 },
    { html: 'dark matter is <span class="c-ye">something else</span>.', at: es[0].start + 5.6 }],
    { from: eb.start + 0.2, css: { left: '100px', top: '330px' }, size: 54 });

  // =============== CAMERAS
  S.cam = camPath([
    // hook
    { t: 0, pos: [0.4, 0.3, 24.5], look: [0.2, 0.2, 0], fov: 40 },
    { t: hs[2].start - 0.3, pos: [0.0, 0.2, 21.0], look: [0.0, 0.2, 0], fov: 40 },
    { t: hs[2].start, pos: [1.3, 0.5, 13.6], look: [1.4, 0.45, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [1.5, 0.5, 12.2], look: [1.5, 0.45, 0], fov: 40 },
    // setup: wide, then halo, then close-up
    { t: sb_.start, pos: [SX - 0.5, -0.2, 27], look: [SX - 0.5, -0.2, 0], fov: 40, ease: 'cut' },
    { t: ss[1].start, pos: [SX + 0.5, 0.0, 25], look: [SX + 0.5, 0, 0], fov: 40 },
    { t: ss[2].start - 0.05, pos: [SX - 1.5, 0.3, 21.5], look: [SX - 1.5, 0.3, 0], fov: 40 },
    { t: ss[2].start, pos: [TX + 0.4, 1.3, 18.0], look: [TX + 0.3, 1.3, 0], fov: 40, ease: 'cut' },
    { t: ss[3].start, pos: [TX + 0.8, 1.2, 17.2], look: [TX + 0.6, 1.2, 0], fov: 40 },
    { t: sb_.end, pos: [TX + 0.9, 1.1, 16.4], look: [TX + 0.7, 1.1, 0], fov: 40 },
    // count
    { t: cb.start, pos: [FX - 0.5, -0.2, 25.5], look: [FX - 0.5, -0.4, 0], fov: 40, ease: 'cut' },
    { t: cs[1].start - 0.05, pos: [FX + 0.3, -0.3, 23], look: [FX + 0.3, -0.4, 0], fov: 40 },
    { t: cs[1].start, pos: [FX + 0.6, -0.5, 19.5], look: [FX + 0.6, -0.8, 0], fov: 40, ease: 'cut' },
    { t: cb.end, pos: [FX + 0.4, -0.7, 21.0], look: [FX + 0.4, -0.9, 0], fov: 40 },
    // result: panels, spin, dots
    { t: rb.start, pos: [PX - 0.3, 0.0, 25.5], look: [PX - 0.3, 0, 0], fov: 40, ease: 'cut' },
    { t: rs[1].start, pos: [PX + 0.3, 0.0, 22.5], look: [PX + 0.3, 0, 0], fov: 40 },
    { t: rs[2].start - 0.05, pos: [PX, 0, 21.5], look: [PX, 0, 0], fov: 40 },
    { t: rs[2].start, pos: [KX + 0.5, -0.4, 26.5], look: [KX + 0.3, -0.4, 0], fov: 40, ease: 'cut' },
    { t: rs[2].start + 2.35, pos: [KX + 0.2, -0.4, 24.0], look: [KX + 0.2, -0.4, 0], fov: 40 },
    { t: rs[2].start + 2.4, pos: [DX + 0.4, -0.6, 19.5], look: [DX + 0.4, -0.6, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [DX + 0.2, -0.6, 17.5], look: [DX + 0.2, -0.6, 0], fov: 40 },
    // twist: crossing, curves, flashes
    { t: wb.start, pos: [WX - 0.3, 1.0, 23.5], look: [WX - 0.3, 1.0, 0], fov: 40, ease: 'cut' },
    { t: ws[2].start - 0.45, pos: [WX + 0.3, 1.0, 21.5], look: [WX + 0.3, 1.0, 0], fov: 40 },
    { t: ws[2].start - 0.4, pos: [WX + 0.3, -12.8, 21.0], look: [WX + 0.3, -12.8, 0], fov: 40, ease: 'cut' },
    { t: ws[3].start - 0.05, pos: [WX + 0.5, -12.9, 19.5], look: [WX + 0.4, -12.9, 0], fov: 40 },
    { t: ws[3].start, pos: [FLX - 0.3, 0.0, 22.0], look: [FLX - 0.3, 0.0, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [FLX + 0.3, 0.0, 19.8], look: [FLX + 0.3, 0.0, 0], fov: 40 },
    // history (paper card in front)
    { t: hi.start, pos: [-100, 0, 22], look: [-100, 0, 0], fov: 40, ease: 'cut' },
    { t: hi.end, pos: [-98, 0.5, 20], look: [-98, 0.4, 0], fov: 40 },
    // trap: panels dimmed
    { t: tb.start, pos: [PX - 1.0, 0.2, 23.5], look: [PX - 0.5, 0, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [PX + 1.0, 0.2, 21.5], look: [PX + 0.5, 0, 0], fov: 40 },
    // summary
    { t: eb.start, pos: [EX - 2.2, 0.4, 22.0], look: [EX - 2.2, 0.4, 0], fov: 40, ease: 'cut' },
    { t: eb.end, pos: [EX - 2.0, 0.4, 21.0], look: [EX - 2.0, 0.4, 0], fov: 40 },
  ]);
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const hb = T.beat('hook'), sb_ = T.beat('setup'), cb = T.beat('count'), rb = T.beat('result'), wb = T.beat('twist'), hi = T.beat('history'), tb = T.beat('trap'), eb = T.beat('end');
  const st = S.cam(t); applyCam(camera, st, t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---- hook
  const hs = hb.sentences;
  S.hg.visible = t < sb_.start + 0.3;
  if (S.hg.visible) {
    S.hm.forEach(m => { const o = easeOut(prog(t, m.t0, m.t0 + 0.7)); m.g.visible = o > 0.01; m.g.scale.setScalar(Math.max(o, 0.001)); });
    const lensOn = t > hs[2].start + 0.4;
    S.hRay.forEach(r => { r.visible = lensOn; if (lensOn) r.draw(easeOut(prog(t, hs[2].start + 0.6, hs[2].start + 2.0))); });
    S.hObs.visible = t > hs[2].start - 0.4;
    const br = 1 + 0.9 * easeInOut(prog(t, hs[2].start + 2.2, hs[2].start + 3.4));
    S.hStar.a.scale.setScalar(1.6 * br); S.hStar.b.scale.setScalar(0.6 * br);
  }

  // ---- setup: wide + close-up
  const ss = sb_.sentences;
  const wideOn = t >= sb_.start - 0.01 && t < ss[2].start;
  S.sg.visible = wideOn;
  if (wideOn) {
    S.sEarth.scale.setScalar(Math.max(easeOut(prog(t, sb_.start + 0.3, sb_.start + 1.0)), 0.001));
    S.sLMC.visible = t > ss[0].start + 0.3; S.sLMC.scale.setScalar(Math.max(easeOut(prog(t, ss[0].start + 0.3, ss[0].start + 1.4)), 0.001));
    S.sLos.draw(easeOut(prog(t, ss[0].start + 1.0, ss[0].start + 2.2)));
    S.sBr.visible = t > ss[0].start + 1.3; if (S.sBr.visible) S.sBr.setOpacity(easeOut(prog(t, ss[0].start + 1.3, ss[0].start + 2.0)));
    S.sm.forEach(m => { const o = easeOut(prog(t, m.t0, m.t0 + 0.6)); m.g.visible = o > 0.01; m.g.scale.setScalar(Math.max(o, 0.001)); });
  }
  const closeOn = t >= ss[2].start && t < sb_.end;
  S.tg.visible = closeOn;
  if (closeOn) {
    S.tRing.draw(easeOut(prog(t, ss[2].start + 0.3, ss[2].start + 1.3)));
    S.tFill.material.opacity = 0.13 * easeOut(prog(t, ss[2].start + 0.8, ss[2].start + 1.6));
    S.tRad.visible = t > ss[2].start + 1.6; if (S.tRad.visible) S.tRad.draw(easeOut(prog(t, ss[2].start + 1.6, ss[2].start + 2.3)));
    const br = 1 + 0.95 * easeInOut(prog(t, ss[3].start + 0.4, ss[3].start + 1.4));
    S.tIn.a.scale.setScalar(1.3 * br); S.tIn.b.scale.setScalar(0.5 * br);
  }

  // ---- count
  const cs = cb.sentences;
  const fOn = t >= cb.start - 0.01 && t < cb.end;
  S.fg.visible = fOn;
  if (fOn) {
    S.fEye.scale.setScalar(Math.max(easeOut(prog(t, cb.start + 0.2, cb.start + 0.9)), 0.001));
    S.trunks.forEach((g, i) => { const o = easeOut(prog(t, cb.start + 0.3 + (i % 12) * 0.05, cb.start + 1.0 + (i % 12) * 0.05)); g.scale.setScalar(Math.max(o, 0.001)); });
    S.fLos.draw(easeOut(prog(t, cs[0].start + 0.2, cs[0].start + 1.5)));
    S.fBlk.forEach((g, i) => { const o = easeOut(prog(t, cs[0].start + 1.5 + i * 0.25, cs[0].start + 2.0 + i * 0.25)); g.h.visible = o > 0.01; g.h.material.opacity = 0.8 * o * (1 - 0.6 * prog(t, cs[1].start + 1.5, cs[1].start + 2.2)); });
    const pu = easeOut(prog(t, cs[1].start + 1.0, cs[1].start + 1.8));
    S.trunks.forEach(g => { g.rp.setOpacity(pu); g.rp.visible = pu > 0.01; });
    S.fBr.visible = t > cs[1].start + 1.8; if (S.fBr.visible) S.fBr.setOpacity(easeOut(prog(t, cs[1].start + 1.8, cs[1].start + 2.4)));
  }

  // ---- result: panels / spin / dots
  const rs = rb.sentences;
  const pOn = (t >= rb.start - 0.01 && t < rs[2].start) || (t >= tb.start && t < tb.end);
  const inTrap = t >= tb.start;
  S.pg.visible = pOn;
  if (pOn) {
    S.pTargets.forEach((g, i) => { const t0 = inTrap ? -1e9 : (i < 2 ? rb.start + 0.4 + 0.3 * i : rs[0].start + 1.6 + (i - 2) * 0.12); const o = easeOut(prog(t, t0, t0 + 0.6)); g.visible = o > 0.01; g.scale.setScalar(Math.max(o, 0.001)); });
    L.fadeGroup(S.pg, inTrap ? 0.1 : 1);
  }
  const kOn = t >= rs[2].start - 0.01 && t < rs[2].start + 2.4;
  S.kg.visible = kOn;
  if (kOn) {
    const tt = t - rs[2].start;
    S.kStars.forEach(s => { const a = s.a0 + 1.25 / s.r * tt * 0.9; s.s.position.set(S.KX + Math.cos(a) * s.r * 1.0, Math.sin(a) * s.r * 0.42, 0.05); });
    S.kHalo.forEach(h => { const a = h.a0 + 1.25 / h.r * tt * 0.9; h.m.position.set(S.KX + Math.cos(a) * h.r * 1.28 * 0.82, Math.sin(a) * h.r * 0.45 * 0.82, 0.05); });
    const a = S.kAng(t), p = S.kPos(a);
    S.kHi.position.set(p.x, p.y, 0.1);
    const tx = -Math.sin(a), ty = Math.cos(a) * 0.42, tl = Math.hypot(tx, ty), d = v3(tx / tl, ty / tl, 0), o = v3(p.x, p.y, 0.1), e = o.clone().addScaledVector(d, 2.0);
    const nrm = v3(-d.y, d.x, 0).multiplyScalar(0.25), back = e.clone().addScaledVector(d, -0.4);
    const ap = easeOut(prog(t, rs[2].start + 0.7, rs[2].start + 1.4));
    S.kA1.setPoints([o, o.clone().lerp(e, Math.max(ap, 0.02))]); S.kA2.setPoints([back.clone().add(nrm), e, back.clone().sub(nrm)]);
    S.kA1.setOpacity(ap); S.kA2.setOpacity(ap);
  }
  const dOn = t >= rs[2].start + 2.4 - 0.01 && t < rb.end;
  S.dg.visible = dOn;
  if (dOn) {
    const f = easeOut(prog(t, rs[2].start + 2.9, rs[2].start + 3.4));
    S.dFlash.visible = f > 0.01; S.dFlash.scale.setScalar(Math.max(f, 0.001) * (1 + 0.1 * Math.sin((t - rs[2].start) * 6)));
    S.dRing.visible = f > 0.01; S.dRing.setOpacity(f);
  }

  // ---- twist
  const ws = wb.sentences;
  const crOn = t >= wb.start - 0.01 && t < ws[2].start - 0.4;
  S.wg.visible = crOn;
  if (crOn) {
    const x = S.wX(t); S.wLens.position.set(x, 0.2, 0.05);
    const dx = Math.abs(x - S.WX), br = dx < 2.6 ? 1 + 1.0 * Math.sqrt(1 - (dx / 2.6) ** 2) : 1;
    S.wStar.a.scale.setScalar(1.3 * br); S.wStar.b.scale.setScalar(0.5 * br);
    S.wStar.a.material.color.set(dx < 2.6 ? '#9FF5E8' : C.yellow);
  }
  const cvOn = t >= ws[2].start - 0.45 && t < ws[3].start;
  S.cg.visible = cvOn;
  if (cvOn) {
    S.cAx.visible = true;
    S.cWide.draw(easeOut(prog(t, ws[2].start + 0.0, ws[2].start + 1.9)));
    S.cNarrow.visible = t > ws[2].start + 2.7; if (S.cNarrow.visible) S.cNarrow.draw(easeOut(prog(t, ws[2].start + 2.7, ws[2].start + 3.9)));
  }
  const flOn = t >= ws[3].start - 0.01 && t < wb.end;
  S.lg.visible = flOn;
  if (flOn) S.fl.forEach(f => { const p = (t - f.t0) / f.d, o = p < 0 || p > 1 ? 0 : Math.sin(p * Math.PI); f.s.visible = o > 0.01; f.s.scale.setScalar(Math.max(o, 0.001)); });

  // ---- summary
  const eOn = t >= eb.start - 0.01;
  S.eg.visible = eOn;
  if (eOn) {
    const es = eb.sentences;
    S.em.forEach((g, i) => { g.visible = true; });
    S.eFlat.draw(easeOut(prog(t, eb.start + 0.6, eb.end - 0.5)));
    S.eExp.visible = t > eb.start + 0.8; if (S.eExp.visible) S.eExp.draw(easeOut(prog(t, eb.start + 0.8, eb.start + 2.4)));
  }
}
