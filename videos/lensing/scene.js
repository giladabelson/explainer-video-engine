// Lensing (unit 3, c6 p6a): eclipse 1919 -> light bends -> Einstein ring -> area/brightness -> light curve -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const PAPER_TITLE = 'Eclipse of 1919';
let S = {};

function arrow(a, b, color, width = 6, head = 0.4) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const back = b.clone().sub(d.clone().multiplyScalar(head));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.setOpacity = o => g.children.forEach(c => c.setOpacity(o));
  return g;
}
const circ = (c, r, n = 96) => L.arcPoints(c, r, 0, Math.PI * 2, n);
function polyAt(pts, f) { // point at fraction f along polyline
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const d = clamp(f) * cum[cum.length - 1]; let i = 1; while (i < pts.length - 1 && cum[i] < d) i++;
  const a = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return pts[i - 1].clone().lerp(pts[i], clamp(a));
}
function star(color, size, core = '#FFFFFF') {
  const g = new THREE.Group(); const a = L.glow(color, size, 0.8), b = L.glow(core, size * 0.38, 1); g.add(a, b); return g;
}
/** triangle-fan mesh whose outline can be updated each frame */
function fanMesh(n, color, opacity = 0.95) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
  const idx = []; for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.userData.n = n;
  m.setOutline = pts => {
    const p = geo.attributes.position; let cx = 0, cy = 0;
    pts.forEach(q => { cx += q[0]; cy += q[1]; }); cx /= pts.length; cy /= pts.length;
    p.setXYZ(0, cx, cy, 0); pts.forEach((q, i) => p.setXYZ(1 + i, q[0], q[1], 0)); p.needsUpdate = true;
  };
  return m;
}

// ---------- microlensing event: sky view (lens, source, images) + light curve below ----------
const Amag = u => (u * u + 2) / (u * Math.sqrt(u * u + 4));
function makeEvent(scene, X, { S = 2.4, hw = 8.2, cy = 0.9, lensY = 3.3, baseY = -5.3 } = {}) {
  const E = { X, S, hw, lensY }; E.g = new THREE.Group(); scene.add(E.g);
  const lens = new THREE.Group(); lens.position.set(X, lensY, 0);
  lens.add(L.glow(C.orange, 3.2, 0.7)); lens.add(L.glow('#FFE2B0', 1.1, 0.95)); E.g.add(lens);
  E.ring = L.glowLine(circ(v3(X, lensY, 0), S, 120), { color: C.teal, width: 3, halo: 3, haloOpacity: 0.15, opacity: 0.55, dashed: true }); E.g.add(E.ring);
  E.src = star(C.yellow, 1.5); E.g.add(E.src);
  E.im1 = star('#BFF3EA', 1.2); E.im2 = star('#BFF3EA', 1.2); E.g.add(E.im1, E.im2);
  E.uline = L.glowLine([v3(X, lensY, 0), v3(X + 1, lensY, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); E.g.add(E.uline);
  E.path = L.glowLine([v3(X - hw, lensY + 1, 0), v3(X + hw, lensY + 1, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.5, dashed: true }); E.g.add(E.path);
  // light-curve axes
  const ax = baseY - 0.3, aX0 = X - hw - 0.5, aX1 = X + hw + 0.7;
  E.axes = new THREE.Group();
  E.axes.add(arrow(v3(aX0, ax, 0), v3(aX1, ax, 0), C.dim, 3, 0.35));
  E.axes.add(arrow(v3(aX0, ax, 0), v3(aX0, baseY + cy * 5.6, 0), C.dim, 3, 0.35));
  E.axes.add(L.glowLine([v3(aX0, baseY + cy, 0), v3(aX1 - 0.4, baseY + cy, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6, dashed: true }));
  E.g.add(E.axes);
  E.c1 = L.glowLine([v3(), v3(1, 0, 0)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.25 });
  E.c2 = L.glowLine([v3(), v3(1, 0, 0)], { color: C.yellow, width: 6, halo: 4, haloOpacity: 0.25 });
  E.cb = L.glowLine([v3(), v3(1, 0, 0)], { color: '#7DB4FF', width: 5, halo: 3, haloOpacity: 0.2, opacity: 0.95 });
  E.cr = L.glowLine([v3(), v3(1, 0, 0)], { color: '#FF7A6B', width: 5, halo: 3, haloOpacity: 0.2, opacity: 0.95 });
  E.g.add(E.cr, E.cb, E.c1, E.c2);
  E.dot = L.glow(C.yellow, 0.9, 0.95); E.g.add(E.dot);
  E.curveXY = (ux, u0) => { const A = Amag(Math.hypot(ux, u0)); return v3(X + ux * S, baseY + cy * A, 0.02); };
  E.srcPos = (p, u0) => { const ux = lerp(-hw / S, hw / S, p); return v3(X + ux * S, lensY + u0 * S, 0.05); };
  E.curvePts = (p, u0) => { const n = Math.max(2, Math.ceil(p * 140)); const a = []; for (let i = 0; i <= n; i++) a.push(E.curveXY(lerp(-hw / S, hw / S, p * i / n), u0)); return a; };
  E.labelPos = (p, u0) => E.srcPos(p, u0);
  /** cfg: {vis, p1:[a,b,u0], p2:[a,b,u0], uline, braid} */
  E.upd = (t, cfg) => {
    const vis = cfg.vis ?? 1; E.g.visible = vis > 0.001; if (!E.g.visible) return;
    const [a1, b1, u1] = cfg.p1, p2 = cfg.p2;
    const inP2 = p2 && t >= p2[0];
    const cur = inP2 ? p2 : cfg.p1;
    const p = clamp((t - cur[0]) / (cur[1] - cur[0])), u0 = cur[2];
    const sp = E.srcPos(p, u0); E.src.position.copy(sp);
    const ux = (sp.x - X) / S, uy = u0, u = Math.hypot(ux, uy), sq = Math.sqrt(u * u + 4);
    const bx = ux / u, by = uy / u;
    const tp = (u + sq) / 2, tm = (u - sq) / 2, A = Amag(u);
    const mu1 = (A + 1) / 2, mu2 = (A - 1) / 2;
    E.im1.position.set(X + bx * tp * S, lensY + by * tp * S, 0.05); E.im2.position.set(X + bx * tm * S, lensY + by * tm * S, 0.05);
    E.im1.scale.setScalar(0.55 + 0.5 * Math.sqrt(mu1)); E.im2.scale.setScalar(0.4 + 0.9 * Math.sqrt(Math.max(mu2, 0.02)));
    E.src.scale.setScalar(1.0);
    E.im1.visible = E.im2.visible = !!cfg.images;
    E.uline.setPoints([v3(X, lensY, 0), sp.clone().setZ(0)]); E.uline.setOpacity(cfg.uline ? 1 : 0);
    E.path.setPoints([v3(X - hw, lensY + u0 * S, 0), v3(X + hw, lensY + u0 * S, 0)]);
    E.uPos = v3(X + ux * S * 0.5, lensY + uy * S * 0.5, 0); E.cur = { sp, u, A, ux };
    E.axes.visible = !!cfg.curve;
    const c1p = inP2 ? 1 : p;
    E.c1.visible = !!cfg.curve; E.c2.visible = !!cfg.curve && inP2;
    if (cfg.curve) {
      const full1 = inP2 ? 1 : p;
      const pts1 = E.curvePts(full1, u1); E.c1.setPoints(pts1); E.c1.setOpacity(inP2 ? 0.4 : 1);
      const braid = cfg.braid ?? 0;
      [[E.cb, 0.16], [E.cr, -0.16]].forEach(([l, off]) => { l.visible = braid > 0.01 && !inP2; if (l.visible) { l.setPoints(pts1.map(q => q.clone().add(v3(0, off * braid, 0)))); l.setOpacity(braid); } });
      if (inP2) { E.c2.setPoints(E.curvePts(p, p2[2])); }
      const cp = E.curveXY(ux, u0); E.dot.position.copy(cp); E.dot.visible = true;
      E.dot.material.color.set(inP2 ? C.yellow : C.teal);
    } else E.dot.visible = false;
  };
  return E;
}

// ---------- bending path past a mass (weak-field, exaggerated) ----------
function bendPath(X, b, k, x0 = -13, x1 = 10, n = 200) {
  const a = k / b; const pts = []; let y = b;
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, th = -(a / 2) * (1 + x / Math.sqrt(x * x + b * b));
    if (i) y += Math.tan(th) * ((x1 - x0) / n);
    pts.push(v3(X + x, y, 0));
  }
  return pts;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  S.T = T;
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 0.95;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const b = id => T.beat(id);
  const hb = b('hook'), eb = b('eddington'), bb = b('bend'), rb = b('ring'), wb = b('why'), cb = b('curve'), tb = b('trap'), sb = b('end');

  // =============== HOOK: eclipse (X = 0)
  const h0 = hb.sentences[0], h1 = hb.sentences[1];
  S.sun = new THREE.Group(); scene.add(S.sun);
  S.sun.add(L.glow('#FFB070', 11, 0.3)); S.sun.add(L.glow('#FFFFFF', 7, 0.2));
  const rr = L.rng(11);
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + rr() * 0.2, r0 = 1.95, r1 = 2.7 + rr() * 2.0;
    S.sun.add(L.glowLine([v3(Math.cos(a) * r0, Math.sin(a) * r0, 0.05), v3(Math.cos(a + 0.05) * r1, Math.sin(a + 0.05) * r1, 0.05)], { color: '#FFD9A8', width: 3, halo: 4, haloOpacity: 0.14, opacity: 0.42 }));
  }
  const disk = new THREE.Mesh(new THREE.CircleGeometry(1.9, 96), new THREE.MeshBasicMaterial({ color: '#03050c', transparent: true, opacity: 1, depthTest: false, depthWrite: false })); disk.position.z = 0.2; disk.renderOrder = 10; S.sun.add(disk);
  const rim = L.glowLine(circ(v3(0, 0, 0.21), 1.9, 96), { color: '#FFC27A', width: 3, halo: 5, haloOpacity: 0.3 }); rim.children.forEach(c => c.renderOrder = 11); S.sun.add(rim);
  S.hs = [];
  const sp = [[3.4, 40], [4.4, 110], [3.2, 170], [5.4, 25], [4.8, 250], [3.6, 305], [6.2, 150], [5.8, 335], [6.6, 80], [5.2, 205]];
  sp.forEach(([r, ang], i) => {
    const a = ang * Math.PI / 180, p0 = v3(Math.cos(a) * r, Math.sin(a) * r * 0.9, 0.1);
    const st = star('#E8F0FF', 0.9); st.position.copy(p0); scene.add(st);
    const gh = L.glowLine(circ(p0, 0.3, 40), { color: '#AEB9D6', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.7, dashed: true }); scene.add(gh);
    S.hs.push({ p0, st, gh, d: p0.clone().normalize().multiplyScalar(1.7 * (1.9 / r) * 0.9 + 0.15) });
  });
  S.hs[0].isKey = true;
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.3, to: h0.start + 3.2 });
  L.label('total solar eclipse', v3(0, -2.5, 0), { from: h0.start + 0.8, to: h1.start, color: C.white, size: 34, anchor: 'below' });
  L.label('the Sun, hidden', v3(-2.2, -0.9, 0.3), { from: h0.start + 1.0, to: h1.start, color: C.orange, size: 30, anchor: 'right' });
  L.label('stars beside the Sun', () => S.hs[0].p0.clone().add(v3(0.5, 0.9, 0)), { from: h0.start + 1.5, to: h1.start, color: C.white, size: 30, anchor: 'above' });
  L.label('where it should be', () => S.hs[0].p0.clone().add(v3(0.0, 0.0, 0)), { from: h1.start - 0.4, to: hb.end - 0.1, color: '#C8D2EA', size: 29, anchor: 'below', dx: 20, dy: 14 });
  L.label('where it appears', () => S.hs[0].p0.clone().add(S.hs[0].d), { from: h1.start + 0.6, to: hb.end - 0.1, color: C.teal, size: 30, anchor: 'left', dx: 14 });
  L.label('?', v3(6.4, -1.6, 0), { from: h1.start + 0.5, to: hb.end - 0.1, color: C.yellow, size: 130, anchor: 'center', weight: 700 });

  // =============== HISTORY (paper)
  L.paperCard({ from: eb.start, to: eb.end, kicker: 'Principe and Sobral · May 1919', title: PAPER_TITLE, subtitle: 'Eddington tests Einstein',
    lines: [
      { html: 'Prediction: <b>1.75″</b> at the Sun\'s edge', at: eb.sentences[1].start + 2.2 },
      { html: 'Newtonian guess: <b>half of that</b>', at: eb.sentences[1].start + 4.6 },
      { html: 'Measured: <span class="acc">Einstein was right</span>', at: eb.sentences[2].start },
      { html: 'NYT: “Lights all askew in the heavens”', at: eb.sentences[2].start + 1.2 }],
    svg: `<svg viewBox="0 0 400 400"><circle cx="200" cy="210" r="62"/><circle cx="200" cy="210" r="86"/>
      <circle cx="310" cy="95" r="6"/><circle cx="326" cy="80" r="6"/><circle cx="92" cy="300" r="6"/><circle cx="76" cy="318" r="6"/>
      <line x1="334" y1="70" x2="352" y2="52"/><line x1="68" y1="326" x2="50" y2="344"/>
      <circle cx="100" cy="110" r="6"/><circle cx="88" cy="96" r="6"/><line x1="82" y1="90" x2="66" y2="74"/>
      <circle cx="320" cy="320" r="6"/><circle cx="334" cy="334" r="6"/><line x1="340" y1="340" x2="356" y2="356"/></svg>` });

  // =============== BEND (X = 40)
  const BX = 40; S.BX = BX; S.bg = new THREE.Group(); scene.add(S.bg);
  const bs = bb.sentences;
  S.mass = new THREE.Group(); S.mass.position.set(BX, 0, 0);
  S.mass.add(L.glow(C.orange, 5.0, 0.6)); S.mass.add(L.glow('#FFE2B0', 1.9, 0.95));
  const sph = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.MeshBasicMaterial({ color: '#FFB066' })); sph.position.z = 0.1; S.mass.add(sph);
  S.bg.add(S.mass);
  S.rays = [[3.6, 0.7], [2.5, 0.7], [1.7, 0.7]].map(([bb_, k]) => {
    const pts = bendPath(BX, bb_, k); const ln = L.glowLine(pts, { color: C.yellow, width: 4, halo: 4, haloOpacity: 0.26 }); S.bg.add(ln); return { b: bb_, pts, ln };
  });
  S.newton = (() => { const pts = bendPath(BX, 2.5, 0.35); const ln = L.glowLine(pts, { color: '#AEB9D6', width: 4, halo: 3, haloOpacity: 0.15, dashed: true, opacity: 0.9 }); S.bg.add(ln); return { pts, ln }; })();
  // incoming straight reference + angle arc on the b = 2.5 ray
  const rp = S.rays[1].pts, pe = rp[rp.length - 1], pq = rp[rp.length - 2];
  const slope = (pe.y - pq.y) / (pe.x - pq.x), xc = pe.x + (2.5 - pe.y) / slope;
  S.xc = xc; S.alpha = Math.atan(-slope);
  S.ref = L.glowLine([v3(BX - 2, 2.5, 0), v3(BX + 11, 2.5, 0)], { color: C.purple, width: 3, halo: 2, haloOpacity: 0.15, dashed: true, opacity: 0.85 }); S.bg.add(S.ref);
  S.asym = L.glowLine([v3(xc, 2.5, 0), pe.clone()], { color: C.purple, width: 3, halo: 2, haloOpacity: 0.15, dashed: true, opacity: 0.85 }); S.bg.add(S.asym);
  S.arc = L.glowLine(L.arcPoints(v3(xc, 2.5, 0), 5.0, -S.alpha, 0, 30), { color: C.purple, width: 6, halo: 4, haloOpacity: 0.28 }); S.bg.add(S.arc);
  S.bBar = L.glowLine([v3(BX, 0.3, 0), v3(BX, S.rays[1].pts[130].y, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25 }); S.bg.add(S.bBar);
  S.bPulse = L.lightPulse({ color: C.yellow, size: 0.6, trail: false }); S.bg.add(S.bPulse);
  L.label('mass $M$', v3(BX, -0.95, 0), { from: bb.start + 0.5, to: tb.start, color: C.orange, size: 34, anchor: 'below' });
  L.label('light from a far star', v3(BX - 9.0, 3.85, 0), { from: bs[0].start + 0.2, to: bs[0].start + 3.6, color: C.yellow, size: 30, anchor: 'above' });
  L.label('$b$', v3(BX - 0.15, 1.0, 0), { from: bs[0].start + 2.7, to: bs[1].start - 0.2, color: C.purple, size: 42, anchor: 'right' });
  L.label('far: small bend', S.rays[0].pts[200].clone(), { from: bs[0].start + 1.4, to: bs[0].end + 0.2, color: C.yellow, size: 30, anchor: 'left' });
  L.label('close: big bend', S.rays[2].pts[200].clone(), { from: bs[0].start + 2.0, to: bs[0].end + 0.2, color: C.yellow, size: 30, anchor: 'left' });
  L.label('bend angle $\\alpha$', v3(xc + 5.4, 2.5, 0), { from: bs[0].end + 0.4, to: bb.end, color: C.purple, size: 34, anchor: 'above', dy: -6 });
  L.label('Einstein', S.rays[1].pts[200].clone(), { from: bs[1].start + 0.4, to: bb.end, color: C.yellow, size: 32, anchor: 'left' });
  L.label('Newton\'s guess', S.newton.pts[200].clone(), { from: bs[1].start + 0.4, to: bb.end, color: '#C8D2EA', size: 30, anchor: 'left' });
  L.formulaCard('\\textcolor{#C4A8FF}{\\alpha} = \\frac{4G\\,\\textcolor{#FB923C}{M}}{c^2\\,\\textcolor{#C4A8FF}{b}}',
    { from: bs[0].end + 0.6, to: bb.end - 0.1, pos: 'top', size: 84, notes: ['$b$: how close the ray passes', 'closer means more bending'] });

  // =============== RING geometry (X = 80) and sky view (X = 100)
  const RX = 80, KX = 100; S.RX = RX; S.KX = KX;
  const rs = rb.sentences;
  S.rg = new THREE.Group(); scene.add(S.rg);
  S.obs = new THREE.Group(); S.obs.position.set(RX - 9.5, 0, 0);
  S.obs.add(L.glow(C.teal, 2.6, 0.5)); const earth = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshBasicMaterial({ color: '#2F8FC8' })); earth.position.z = 0.1; S.obs.add(earth);
  S.lensR = new THREE.Group(); S.lensR.position.set(RX, 0, 0);
  S.lensR.add(L.glow(C.orange, 4.2, 0.6)); S.lensR.add(L.glow('#FFE2B0', 1.5, 0.95));
  const ls_ = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), new THREE.MeshBasicMaterial({ color: '#FFB066' })); ls_.position.z = 0.1; S.lensR.add(ls_);
  S.srcR = star(C.yellow, 2.0); S.srcR.position.set(RX + 8, 0, 0);
  S.axis = L.glowLine([v3(RX - 9.5, 0, -0.1), v3(RX + 8, 0, -0.1)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.55, dashed: true });
  S.rg.add(S.obs, S.lensR, S.srcR, S.axis);
  S.lp = [1, -1].map(s => [v3(RX + 8, 0, 0), v3(RX, 1.55 * s, 0), v3(RX - 9.5, 0, 0)]);
  S.lpl = S.lp.map(p => { const l = L.glowLine(p, { color: C.yellow, width: 5, halo: 4, haloOpacity: 0.28 }); S.rg.add(l); return l; });
  S.lpp = S.lp.map(() => { const p = L.lightPulse({ color: C.yellow, size: 0.6, trail: false }); S.rg.add(p); return p; });
  const bracket = (x0, x1, y) => { const g = new THREE.Group(); g.add(L.glowLine([v3(x0, y, 0), v3(x1, y, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.22 }));
    g.add(L.glowLine([v3(x0, y - 0.22, 0), v3(x0, y + 0.22, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.22 })); g.add(L.glowLine([v3(x1, y - 0.22, 0), v3(x1, y + 0.22, 0)], { color: C.purple, width: 4, halo: 3, haloOpacity: 0.22 })); return g; };
  S.brk = [bracket(RX - 9.5, RX, -2.3), bracket(RX, RX + 8, -2.3), bracket(RX - 9.5, RX + 8, -4.0)]; S.brk.forEach(g => S.rg.add(g));
  L.label('us, on Earth', v3(RX - 9.5, -0.9, 0), { from: rb.start + 0.5, to: rs[2].start - 3.0, color: C.teal, size: 32, anchor: 'below' });
  L.label('lens star', v3(RX, -0.8, 0), { from: rb.start + 0.9, to: rs[2].start - 3.0, color: C.orange, size: 32, anchor: 'below' });
  L.label('distant star', v3(RX + 8, 1.2, 0), { from: rb.start + 1.3, to: rs[2].start - 3.0, color: C.yellow, size: 32, anchor: 'above' });
  L.label('perfectly lined up', v3(RX - 2.5, 3.2, 0), { from: rb.start + 2.0, to: rs[1].start + 2.5, color: C.white, size: 32, anchor: 'above' });
    L.label('$D_{OL}$', v3(RX - 4.75, -2.3, 0), { from: rb.start + 2.7, to: rs[1].start + 2.5, color: C.purple, size: 36, anchor: 'below' });
  L.label('$D_{LS}$', v3(RX + 4, -2.3, 0), { from: rb.start + 2.9, to: rs[1].start + 2.5, color: C.purple, size: 36, anchor: 'below' });
  L.label('$D_{OS}$', v3(RX - 0.75, -4.0, 0), { from: rb.start + 3.1, to: rs[1].start + 2.5, color: C.purple, size: 36, anchor: 'below' });

  // sky view: face-on ring
  const kC = v3(KX, -1.0, 0); S.kC = kC; const RR = 2.0; S.RR = RR;
  S.kg = new THREE.Group(); scene.add(S.kg);
  S.kLens = new THREE.Group(); S.kLens.position.copy(kC); S.kLens.add(L.glow(C.orange, 3.0, 0.65)); S.kLens.add(L.glow('#FFE2B0', 1.0, 0.95)); S.kg.add(S.kLens);
  S.kRingG = new THREE.Group(); S.kRingG.position.copy(kC); S.kg.add(S.kRingG);
  S.kRing = L.glowLine(circ(v3(0, 0, 0), RR, 140), { color: C.teal, width: 9, halo: 4, haloOpacity: 0.3 }); S.kRingG.add(S.kRing);
  S.kRingG.add(L.glow(C.teal, RR * 2.3, 0.14));
  S.kArrow = arrow(v3(0.5, 0.35, 0.1), v3(RR * Math.cos(0.65), RR * Math.sin(0.65), 0.1), C.purple, 6, 0.4); S.kRingG.add(S.kArrow);
  S.kIm = [1, -1].map(s => { const g = star('#BFF3EA', 0.5); g.position.set(s * RR, 0, 0.1); S.kRingG.add(g); return g; });
  S.kBlur = L.glowLine(circ(v3(KX, -1.0, 0), 1.25, 80), { color: '#E8F0FF', width: 4, halo: 3, haloOpacity: 0.15, dashed: true, opacity: 0.8 }); S.kg.add(S.kBlur);
  S.kPoint = L.glow('#BFF3EA', 1.1, 0.95); S.kPoint.position.copy(kC); S.kg.add(S.kPoint);
  const shr = rs[3].start;
  L.label('what we see: a ring', v3(KX + 2.3, -1.6, 0), { from: rs[1].start + 2.9, to: rs[2].start + 2.3, color: C.teal, size: 34, anchor: 'left' });
  L.label('$\\theta_E$', v3(KX + 1.15, -0.2, 0), { from: rs[2].start + 0.3, to: shr + 0.3, color: C.purple, size: 56, anchor: 'right', dy: -26 });
  L.label('Einstein radius', v3(KX + 2.45, -0.15, 0), { from: rs[2].start + 0.5, to: shr + 0.4, color: C.purple, size: 32, anchor: 'left' });
  L.label('about 1 milliarcsecond', v3(KX, -1.0 + 1.4, 0), { from: shr + 1.0, to: rs[4].start + 0.9, color: C.teal, size: 36, anchor: 'above' });
  L.label('what a telescope sees', v3(KX, -1.0 - 1.35, 0), { from: rs[3].start + 2.4, to: rs[4].start + 4.5, color: C.white, size: 32, anchor: 'below' });
  L.label('one point', v3(KX, -1.0 + 1.4, 0), { from: rs[4].start + 1.2, to: rb.end, color: C.teal, size: 40, anchor: 'above' });
  L.formulaCard('\\textcolor{#C4A8FF}{\\theta_E} = \\sqrt{\\frac{4G\\,\\textcolor{#FB923C}{M}}{c^2}\\,\\frac{\\textcolor{#C4A8FF}{D_{LS}}}{\\textcolor{#C4A8FF}{D_{OL}}\\,\\textcolor{#C4A8FF}{D_{OS}}}}',
    { from: rs[2].start + 0.1, to: shr + 1.2, pos: 'top', size: 72, notes: ['angle of the ring seen from Earth'] });

  // =============== WHY: area vs brightness (X = 120)
  const WX = 120; S.WX = WX; S.wS = 3.4; S.wu = 1; S.wrho = 0.2;
  S.wg = new THREE.Group(); scene.add(S.wg);
  const wc = v3(WX, -0.3, 0); S.wc = wc;
  const ws = wb.sentences;
  S.wLens = new THREE.Group(); S.wLens.position.copy(wc); S.wLens.add(L.glow(C.orange, 3.0, 0.65)); S.wLens.add(L.glow('#FFE2B0', 1.0, 0.95)); S.wg.add(S.wLens);
  S.wRing = L.glowLine(circ(wc, S.wS, 120), { color: C.teal, width: 3, halo: 3, haloOpacity: 0.15, opacity: 0.5, dashed: true }); S.wg.add(S.wRing);
  const NB = 72;
  S.fSrc = fanMesh(NB, '#FFE9A8'); S.fI1 = fanMesh(NB, '#FFE9A8'); S.fI2 = fanMesh(NB, '#FFE9A8');
  S.fCopy = fanMesh(NB, '#FFE9A8');
  S.wg.add(S.fSrc, S.fI1, S.fI2, S.fCopy);
  S.wGhost = L.glowLine(circ(v3(WX + S.wu * S.wS, -0.3, 0), S.wrho * S.wS, 60), { color: C.yellow, width: 3, halo: 2, haloOpacity: 0.1, dashed: true, opacity: 0.8 }); S.wg.add(S.wGhost);
  S.wU = L.glowLine([wc.clone(), v3(WX + S.wu * S.wS, -0.3, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25 }); S.wg.add(S.wU);
  S.wOutline = (e) => { // fan outlines for source / images, morph e in 0..1
    const N = NB, src = [], i1 = [], i2 = [], cp = [];
    for (let k = 0; k < N; k++) {
      const f = k / N * Math.PI * 2, bx = S.wu + S.wrho * Math.cos(f), by = S.wrho * Math.sin(f), r = Math.hypot(bx, by), sq = Math.sqrt(r * r + 4);
      const tp = (r + sq) / 2 / r, tm = (r - sq) / 2 / r;
      const mk = (x, y) => [wc.x + x * S.wS, wc.y + y * S.wS];
      const s0 = mk(bx, by);
      const a = mk(bx * tp, by * tp), c = mk(bx * tm, by * tm);
      src.push(s0); i1.push([lerp(s0[0], a[0], e), lerp(s0[1], a[1], e)]); i2.push([lerp(s0[0], c[0], e), lerp(s0[1], c[1], e)]);
      cp.push([WX - 5.4 + S.wrho * S.wS * Math.cos(f), 0.2 + S.wrho * S.wS * Math.sin(f)]);
    }
    S.fSrc.setOutline(src); S.fI1.setOutline(i1); S.fI2.setOutline(i2); S.fCopy.setOutline(cp);
  };
  // true area ratio (for the readout) comes from the formula: A(1) = 3/sqrt(5)
  L.label('lens star', wc.clone().add(v3(0, -0.9, 0)), { from: wb.start + 0.4, to: ws[3].start, color: C.orange, size: 30, anchor: 'below' });
  L.label('background star', v3(WX + S.wu * S.wS, -0.3 + 1.0, 0), { from: ws[0].start + 0.2, to: ws[0].end + 1.2, color: C.yellow, size: 30, anchor: 'above' });
  L.label('source alone', v3(WX - 5.4, 0.2 - 0.8, 0), { from: ws[1].start + 1.0, to: wb.end, color: C.yellow, size: 30, anchor: 'below' });
  L.label('two stretched images', v3(WX + 2.6, -0.3 - 2.3, 0), { from: ws[1].start + 2.0, to: ws[2].start, color: C.teal, size: 32, anchor: 'below' });
  L.label('same brightness per area', v3(WX + 2.6, -0.3 - 2.3, 0), { from: ws[2].start + 0.1, to: ws[3].start, color: C.teal, size: 32, anchor: 'below' });
  L.label('bigger area = more light', v3(WX + 2.6, -0.3 - 3.4, 0), { from: ws[2].start + 1.3, to: ws[3].start, color: C.yellow, size: 32, anchor: 'below' });
  L.label('$u$', v3(WX + S.wu * S.wS * 0.5, -0.3, 0), { from: ws[3].start + 0.2, to: wb.end, color: C.purple, size: 50, anchor: 'above', dy: 6 });
    L.label('$u = 1$: about 34% brighter', v3(WX + 2.2, -0.3 - 3.9, 0), { from: ws[4].start + 0.2, to: wb.end, color: C.yellow, size: 40, anchor: 'below' });
  L.label('source sits on the Einstein ring', v3(WX + S.wS, -0.3 + 1.1, 0), { from: ws[4].start + 1.0, to: wb.end, color: C.purple, size: 30, anchor: 'above' });
  L.formulaCard('\\textcolor{#2DD4BF}{A}(\\textcolor{#C4A8FF}{u}) = \\frac{\\textcolor{#C4A8FF}{u}^2+2}{\\textcolor{#C4A8FF}{u}\\sqrt{\\textcolor{#C4A8FF}{u}^2+4}}',
    { from: ws[3].start + 0.5, to: ws[4].start + 0.3, pos: 'top', size: 84, notes: ['$u$: separation in Einstein radii', '$A$: how many times brighter'] });

  // =============== CURVE (X = 160) and SUMMARY (X = -40)
  const CX = 160; S.CX = CX;
  S.ev = makeEvent(scene, CX, { S: 2.4, hw: 8.2 });
  const cs = cb.sentences;
  S.cfg = { p1: [cb.start + 0.7, cs[1].start + 3.0, 0.55], p2: [cs[2].start - 0.8, cb.end - 0.2, 0.2] };
  L.label('lens star', v3(CX, 3.3 - 0.9, 0.3), { from: cb.start + 0.3, to: cb.end, color: C.orange, size: 30, anchor: 'below' });
  L.label('background star', () => S.ev.cur.sp.clone().add(v3(0, 0.6, 0)), { from: cb.start + 0.5, to: cs[1].start + 0.5, color: C.yellow, size: 30, anchor: 'above' });
  L.label('$u$', () => S.ev.uPos, { from: cb.start + 1.2, to: cs[1].start + 0.5, color: C.purple, size: 46, anchor: 'above', dy: 4 });
  L.label('brightness', v3(CX - 8.7, -5.3 + 0.9 * 5.6 + 0.05, 0), { from: cs[1].start - 0.4, to: cb.end, color: C.teal, size: 32, anchor: 'above', dx: 62 });
  L.label('time: weeks', v3(CX + 7.4, -5.6, 0), { from: cs[1].start - 0.2, to: cb.end, color: '#B7C3E0', size: 30, anchor: 'below' });
  L.label('without the lens', v3(CX + 6.4, -5.3 + 0.9, 0), { from: cs[1].start + 0.2, to: cs[2].start - 0.8, color: '#B7C3E0', size: 28, anchor: 'above', dy: -16 });
  L.label('smooth, symmetric bump', v3(CX, -5.3 + 0.9 * Amag(0.55) + 0.1, 0), { from: cs[1].start + 2.6, to: cs[2].start - 0.3, color: C.teal, size: 34, anchor: 'above', dy: -16 });
  L.label('same shape in every color', v3(CX + 3.4, -5.3 + 0.9 - 0.3, 0), { from: cs[1].start + 3.0, to: cs[2].start - 0.3, color: C.white, size: 30, anchor: 'below' });
  L.label('closer pass, taller peak', v3(CX + 3.4, -5.3 + 0.9 * Amag(0.2) - 0.6, 0), { from: cs[2].start, to: cb.end - 0.1, color: C.yellow, size: 34, anchor: 'left' });

  const SX = -40; S.SX = SX;
  S.sev = makeEvent(scene, SX, { S: 1.5, hw: 4.8, cy: 0.8, lensY: 3.0, baseY: -4.2 });
  S.scfg = { p1: [sb.start + 0.3, sb.end - 0.4, 0.32] };
  L.label('lens: never seen', v3(SX, 3.0 - 1.95, 0.3), { from: sb.start + 0.5, to: Infinity, color: C.orange, size: 30, anchor: 'below' });
  L.bigText([{ html: 'Any star can be a <span class="c-or">lens</span>.', at: sb.start + 0.3 },
    { html: 'A star passes <span class="c-ye">behind</span> it:', at: sb.sentences[0].start + 1.6 },
    { html: 'a brief, symmetric <span class="c-te">brightening</span>.', at: sb.sentences[0].start + 3.8 }],
    { from: sb.start + 0.2, css: { left: '100px', top: '330px' }, size: 58 });

  // =============== TRAP
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.55, to: tb.end - 0.1,
    right: { label: 'Einstein: bends twice as much', tex: '\\alpha = \\frac{4GM}{c^2\\,b}', note: 'matches the eclipse measurement' },
    wrong: { label: 'Newtonian guess', tex: '\\alpha = \\frac{2GM}{c^2\\,b}', note: 'only half of the real bending' },
    why: 'Half comes from the bending of space itself, which Newton\'s picture leaves out.' });

  // =============== CAMERAS
  S.cam = camPath([
    { t: 0, pos: [0.3, 0.2, 17], look: [0.2, 0.2, 0], fov: 40 },
    { t: h1.start - 0.3, pos: [0.8, 0.3, 12.5], look: [0.6, 0.2, 0], fov: 40 },
    { t: h1.start, pos: [2.6, 1.0, 13.5], look: [2.0, 0.9, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [2.4, 1.0, 11.5], look: [2.0, 0.9, 0], fov: 40 },
    { t: bb.start, pos: [BX - 0.8, 1.2, 22.5], look: [BX + 0.5, 0.8, 0], fov: 40, ease: 'cut' },
    { t: bs[0].end, pos: [BX + 0.8, 1.0, 20.5], look: [BX + 0.8, 0.8, 0], fov: 40 },
    { t: bs[0].end + 0.01, pos: [BX + 3.5, 3.3, 20], look: [BX + 3.2, 3.3, 0], fov: 40, ease: 'cut' },
    { t: bb.end, pos: [BX + 4.4, 3.2, 18.2], look: [BX + 3.4, 3.2, 0], fov: 40 },
    { t: rb.start, pos: [RX - 2.0, 0.4, 21], look: [RX - 1.3, 0, 0], fov: 40, ease: 'cut' },
    { t: rs[1].start + 2.55, pos: [RX - 0.5, 0.2, 18.5], look: [RX - 1.2, -0.2, 0], fov: 40 },
    { t: rs[1].start + 2.6, pos: [KX - 0.6, 0.4, 12.5], look: [KX, 0.3, 0], fov: 40, ease: 'cut' },
    { t: shr, pos: [KX + 0.4, 0.3, 12.0], look: [KX, 0.2, 0], fov: 40 },
    { t: rs[4].start, pos: [KX, -0.6, 14.5], look: [KX, -0.9, 0], fov: 40, ease: 'inout' },
    { t: rb.end, pos: [KX, -0.9, 11.5], look: [KX, -1.0, 0], fov: 40 },
    { t: wb.start, pos: [WX + 1.4, -0.3, 19.5], look: [WX + 1.6, -0.3, 0], fov: 40, ease: 'cut' },
    { t: ws[1].start + 3.0, pos: [WX + 1.0, -0.3, 17.5], look: [WX + 1.6, -0.3, 0], fov: 40 },
    { t: ws[1].start + 3.05, pos: [WX + 1.2, -0.6, 13.5], look: [WX + 1.6, -0.9, 0], fov: 40, ease: 'cut' },
    { t: ws[3].start, pos: [WX + 2.0, -0.6, 15.5], look: [WX + 1.6, -0.9, 0], fov: 40 },
    { t: ws[3].start + 0.05, pos: [WX + 2.4, 2.3, 22.5], look: [WX + 1.8, 2.2, 0], fov: 40, ease: 'cut' },
    { t: ws[4].start, pos: [WX + 1.8, 2.1, 21.0], look: [WX + 1.8, 2.0, 0], fov: 40 },
    { t: ws[4].start + 0.05, pos: [WX + 3.0, -0.6, 15.0], look: [WX + 2.2, -1.0, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [WX + 2.4, -0.7, 13.4], look: [WX + 2.2, -1.1, 0], fov: 40 },
    { t: cb.start, pos: [CX - 0.4, -0.7, 22.5], look: [CX, -0.7, 0], fov: 40, ease: 'cut' },
    { t: cs[1].start - 0.2, pos: [CX + 0.6, -0.5, 20.5], look: [CX, -0.7, 0], fov: 40 },
    { t: cs[1].start, pos: [CX + 0.8, -2.0, 18.0], look: [CX + 0.4, -2.2, 0], fov: 40, ease: 'cut' },
    { t: cs[2].start - 0.9, pos: [CX - 0.2, -1.9, 19.0], look: [CX, -2.1, 0], fov: 40 },
    { t: cs[2].start - 0.85, pos: [CX, -1.0, 22.0], look: [CX, -0.8, 0], fov: 40, ease: 'cut' },
    { t: cb.end, pos: [CX + 0.6, -0.9, 20.0], look: [CX, -0.8, 0], fov: 40 },
    { t: tb.start, pos: [BX - 1.5, 0.5, 21], look: [BX + 0.5, 0.6, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [BX + 1.0, 0.4, 19], look: [BX + 0.5, 0.6, 0], fov: 40 },
    { t: sb.start, pos: [SX - 6.4, 0.2, 21], look: [SX - 6.7, -0.3, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [SX - 6.0, 0.3, 19.5], look: [SX - 6.7, -0.3, 0], fov: 40 },
  ]);
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const hb = T.beat('hook'), eb = T.beat('eddington'), bb = T.beat('bend'), rb = T.beat('ring'), wb = T.beat('why'),
    cb = T.beat('curve'), tb = T.beat('trap'), sb = T.beat('end');
  const st = S.cam(t); applyCam(camera, st, t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---- hook
  const h1 = hb.sentences[1];
  const hOn = t < eb.start;
  S.sun.visible = hOn;
  const sh = easeInOut(prog(t, h1.start + 0.3, h1.start + 1.5));
  S.hs.forEach((h, i) => {
    h.st.visible = t < eb.start + 0.2; h.st.position.copy(h.p0).addScaledVector(h.d, sh);
    h.gh.visible = hOn && t > h1.start - 0.5; h.gh.setOpacity(fade(t, h1.start - 0.5, hb.end, 0.3));
  });

  // ---- bend
  const bs = bb.sentences;
  const bOn = t >= bb.start - 0.01 && t < eb.start + 1e9 && ((t >= bb.start - 0.01 && t < bb.end) || (t >= tb.start && t < tb.end));
  L.fadeGroup(S.bg, bOn ? (t < bb.end ? 1 : 0.2) : 0);
  if (bOn) {
    const inTrap = t >= tb.start;
    S.rays.forEach((r, k) => { const a = bb.start + 0.9 + 1.5 * k; r.ln.draw(inTrap ? 1 : easeOut(prog(t, a, a + 1.1))); });
    S.bBar.visible = !inTrap && t > bs[0].start + 2.6 && t < bs[1].start; if (S.bBar.visible) S.bBar.setOpacity(1);
    const aOn = !inTrap && t > bs[0].end + 0.2;
    [S.ref, S.asym, S.arc].forEach(o => { if (!aOn) o.visible = false; else { o.visible = true; } });
    if (aOn) { S.ref.draw(easeOut(prog(t, bs[0].end + 0.2, bs[0].end + 0.9))); S.asym.draw(easeOut(prog(t, bs[0].end + 0.3, bs[0].end + 1.0))); S.arc.draw(easeOut(prog(t, bs[0].end + 0.7, bs[0].end + 1.3))); }
    const nOn = !inTrap && t > bs[1].start;
    S.newton.ln.visible = nOn; if (nOn) S.newton.ln.draw(easeOut(prog(t, bs[1].start + 0.1, bs[1].start + 1.0)));
    const pf = ((t - bb.start) * 0.17) % 1;
    S.bPulse.visible = !inTrap && t > bb.start + 1.5; S.bPulse.set(polyAt(S.rays[1].pts, pf).setZ(0.1));
  }

  // ---- ring geometry
  const rs = rb.sentences;
  const rgOn = t >= rb.start - 0.01 && t < rs[1].start + 2.6;
  S.rg.visible = rgOn;
  if (rgOn) {
    const o1 = easeOut(prog(t, rb.start + 0.4, rb.start + 1.2));
    S.obs.scale.setScalar(Math.max(o1, 0.001)); S.lensR.scale.setScalar(Math.max(easeOut(prog(t, rb.start + 0.8, rb.start + 1.6)), 0.001));
    S.srcR.scale.setScalar(Math.max(easeOut(prog(t, rb.start + 1.2, rb.start + 2.0)), 0.001));
    S.axis.draw(easeOut(prog(t, rb.start + 1.4, rb.start + 2.4)));
    S.lpl.forEach(l => l.draw(easeOut(prog(t, rs[1].start - 0.2, rs[1].start + 0.9))));
    S.lpp.forEach((p, i) => { const on = t > rs[1].start + 0.6; p.visible = on; if (on) p.set(polyAt(S.lp[i], ((t - rs[1].start - 0.6) * 0.32) % 1).setZ(0.1)); });
    S.brk.forEach((g, i) => { g.visible = t > rb.start + 2.6 + 0.25 * i; });
  }
  // ---- ring sky view
  const kOn = t >= rs[1].start + 2.6 - 0.01 && t < rb.end;
  S.kg.visible = kOn;
  if (kOn) {
    const rp = easeOut(prog(t, rs[1].start + 2.7, rs[1].start + 3.8));
    S.kRing.draw(rp);
    const shr = rs[3].start, RR_ = S.RR;
    const sc = lerp(1, 0.09, easeInOut(prog(t, shr + 0.3, shr + 2.6)));
    S.kRingG.scale.setScalar(sc);
    const early = t < shr;
    S.kArrow.visible = t > rs[2].start + 0.2 && t < shr + 0.6; if (S.kArrow.visible) S.kArrow.setOpacity(fade(t, rs[2].start + 0.2, shr + 0.5, 0.3));
    const mg = easeInOut(prog(t, rs[4].start + 0.2, rs[4].start + 1.6));
    S.kIm.forEach((g, i) => { g.visible = t > shr + 1.4 && t < rs[4].start + 1.9; g.scale.setScalar(1 / Math.max(sc, 0.05)); g.position.x = (i ? -1 : 1) * RR_ * lerp(1, 0.12, mg); });
    S.kRingG.children.forEach(c => { if (c.isSprite && c.material.opacity < 0.2) c.visible = early; });
    S.kBlur.visible = t > shr + 1.5; if (S.kBlur.visible) S.kBlur.setOpacity(fade(t, shr + 1.5, Infinity, 0.5));
    S.kPoint.visible = t > rs[4].start + 0.8; S.kPoint.material.opacity = 0.95 * easeOut(prog(t, rs[4].start + 0.8, rs[4].start + 1.8));
    S.kRing.setOpacity(1 - easeOut(prog(t, shr + 1.6, shr + 2.6)));
  }

  // ---- why
  const ws = wb.sentences;
  const wOn = t >= wb.start - 0.01 && t < wb.end;
  S.wg.visible = wOn;
  if (wOn) {
    const e = easeInOut(prog(t, ws[1].start + 0.1, ws[1].start + 2.2));
    S.wOutline(e);
    S.fSrc.visible = e < 0.02 ? true : false;
    S.fI1.visible = S.fI2.visible = e >= 0.02; S.fI1.material.opacity = S.fI2.material.opacity = 0.95;
    S.fSrc.material.opacity = 0.95 * fade(t, wb.start, Infinity, 0.5);
    S.wGhost.visible = e >= 0.02; if (S.wGhost.visible) S.wGhost.setOpacity(1);
    S.fCopy.visible = t > ws[1].start + 0.8; S.fCopy.material.opacity = 0.95 * easeOut(prog(t, ws[1].start + 0.8, ws[1].start + 1.6));
    S.wU.visible = t > ws[3].start && t < wb.end; if (S.wU.visible) S.wU.draw(easeOut(prog(t, ws[3].start + 0.1, ws[3].start + 0.8)));
  }

  // ---- curve + summary
  const cOn = t >= cb.start - 0.01 && t < cb.end;
  const cs = cb.sentences;
  S.ev.upd(t, { vis: cOn ? 1 : 0, p1: S.cfg.p1, p2: S.cfg.p2, images: t > cb.start + 0.4, uline: t < cs[1].start + 0.5, curve: t > cb.start + 0.9, braid: easeOut(prog(t, cs[1].start + 2.9, cs[1].start + 3.7)) });
  const sOn = t >= sb.start - 0.01;
  S.sev.upd(t, { vis: sOn ? 1 : 0, p1: S.scfg.p1, images: true, uline: false, curve: true, braid: 0 });
}
