// life: two stars, two endings. Light star -> red giant -> planetary nebula -> white dwarf. Heavy star -> onion -> supernova.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;
let S = {};

const SUNC = '#FFC25A', SUNH = '#FF9A3C', BLUEB = '#86B2F2', BLUEH = '#4574E0';
const DISC = () => L.glowTexture([[0, 'rgba(255,255,255,1)'], [0.8, 'rgba(255,255,255,1)'], [0.86, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]);
function spr(tex, color, size, op, ro, add) {
  const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); s.renderOrder = ro; s.userData.b = op; return s;
}
const setK = (s, k) => { s.visible = k > 0.003; s.material.opacity = s.userData.b * k; };
const lc = (a, b, p) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), clamp(p)).getHexString();

/** glowing star: halo + disc + hot core */
function star(ro = 5) {
  const g = new THREE.Group();
  const halo = spr(L.glowTexture(), '#fff', 1, 0.38, ro, true), body = spr(DISC(), '#fff', 1, 0.95, ro + 1, false), core = spr(L.glowTexture(), '#fff', 1, 0.8, ro + 2, true);
  g.add(halo, body, core);
  g.upd = ({ r = 1, body: bc = '#fff', halo: hc = '#fff', haloK = 1, coreK = 1, coreS = 2, k = 1, bodyK = 1 }) => {
    body.scale.setScalar(r * 2.41); body.material.color.set(bc); body.userData.b = 0.95 * bodyK; setK(body, k);
    halo.scale.setScalar(r * 5.5 * haloK); halo.material.color.set(hc); setK(halo, k);
    core.scale.setScalar(r * coreS); setK(core, k * coreK);
    g.visible = k > 0.003;
  };
  return g;
}
function gauge(x, w, h, y0, color) {
  const g = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
  const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  fill.position.z = 0.01;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#0b1430', transparent: true, opacity: 0.55, depthWrite: false }));
  bg.position.set(0, h / 2, 0);
  const outline = L.glowLine([v3(-w / 2, 0, 0.02), v3(w / 2, 0, 0.02), v3(w / 2, h, 0.02), v3(-w / 2, h, 0.02), v3(-w / 2, 0, 0.02)], { color: C.white, width: 5, halo: 3, haloOpacity: 0.2 });
  g.add(bg, fill, outline); g.position.set(x, y0, 0); g.outline = outline;
  g.set = f => { fill.scale.set(w * 0.88, Math.max(0.0001, h * 0.94 * f), 1); fill.position.y = h * 0.03; };
  g.set(1); return g;
}
function pnebula(seed, n = 90) {
  const r = L.rng(seed), g = new THREE.Group(), cols = ['#5EEAD4', '#F9A8D4', '#7DD3FC', '#86EFAC'], items = [];
  const bubble = spr(L.glowTexture(), '#6EE7F9', 1, 0.12, 2, true); g.add(bubble);
  for (let i = 0; i < n; i++) {
    const it = { a: r() * Math.PI * 2, rj: 0.85 + 0.3 * r(), sz: 0.7 + 0.8 * r(), s: spr(L.glowTexture(), cols[i % 4], 1, 0.34, 3, true) };
    g.add(it.s); items.push(it);
  }
  g.upd = (R, k) => {
    g.visible = k > 0.003;
    items.forEach(it => { it.s.position.set(Math.cos(it.a) * R * it.rj, Math.sin(it.a) * R * it.rj * 0.9, 0); it.s.scale.setScalar(R * 0.26 * it.sz); setK(it.s, k); });
    bubble.scale.setScalar(R * 2.4); setK(bubble, k);
  };
  return g;
}
/** supernova burst; upd(u) with u = seconds since the explosion */
function burst(seed, n = 70) {
  const r = L.rng(seed), g = new THREE.Group();
  const flash = spr(L.glowTexture(), '#FFFFFF', 1, 1, 8, true), orange = spr(L.glowTexture(), '#FF8A3C', 1, 0.7, 7, true);
  const ring = L.glowLine(L.arcPoints(v3(), 1, 0, Math.PI * 2, 96), { color: '#FFD9A0', width: 6, halo: 4, haloOpacity: 0.3 });
  g.add(orange, flash, ring);
  const deb = [];
  for (let i = 0; i < n; i++) { const d = { a: r() * 6.283, sp: 1.5 + r() * 8, s: spr(L.glowTexture(), i % 2 ? '#FFB36B' : '#FFE9B0', 0.3 + r() * 0.8, 0.5, 6, true) }; g.add(d.s); deb.push(d); }
  g.upd = u => {
    g.visible = u > 0;
    if (u <= 0) return;
    flash.scale.setScalar(2 + 14 * easeOut(prog(u, 0, 0.6))); flash.material.opacity = 1 - prog(u, 0.1, 2.5);
    orange.scale.setScalar(4 + 16 * prog(u, 0, 3)); orange.material.opacity = 0.7 * (1 - prog(u, 0.3, 3.0));
    const R = 0.5 + 9 * easeOut(prog(u, 0, 3)); ring.scale.setScalar(R); ring.setOpacity(1 - prog(u, 1.2, 3.5));
    deb.forEach(d => { const q = d.sp * easeOut(prog(u, 0, 3.5)); d.s.position.set(Math.cos(d.a) * q, Math.sin(d.a) * q * 0.9, 0); d.s.material.opacity = 0.5 * (1 - prog(u, 0.8, 3.6)); });
  };
  return g;
}
function arrow(a, b, color, width = 4) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(0.2), back = b.clone().sub(d.clone().multiplyScalar(0.34));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  return g;
}

const OR = [3.0, 2.55, 2.1, 1.65, 1.25, 0.9, 0.5];
const OCOL = ['#3F6CB8', '#A88A25', '#66708A', '#A03A68', '#1C8860', '#B5621F', '#AEB8CC'];
const OSYM = ['H', 'He', 'C', 'Ne', 'O', 'Si', 'Fe'];

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const B = id => T.beat(id), Sn = (id, i) => T.sent(id, i);
  S.T = T;
  scene.background = L.spaceBackground([[0, '#233c74'], [0.38, '#182b57'], [0.7, '#0e1c40'], [1, '#08112a']]);
  L.nebula.gain = 0.8;
  scene.add(L.starfield(2600, 140, 11));
  S.neb = L.nebula(21, 7, 50); S.neb.children.forEach(c => { c.material.opacity *= 0.8; }); scene.add(S.neb);
  const hb = B('hook'), bb = B('burn'), lb = B('life'), gb = B('light'), vb = B('heavy'), wb = B('why'), tb = B('trap'), eb = B('end');
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: 4.2 });

  // ================= A: hook / burn / life  (x = 0)
  S.sun = star(5); S.sun.position.set(-4.2, 1.4, 0); scene.add(S.sun);
  S.big = star(5); S.big.position.set(4.2, 1.4, 0); scene.add(S.big);
  S.cloud = new THREE.Group();
  const cr = L.rng(5), ccol = ['#8B6CFF', '#FF8FB1', '#3BA7FF', '#B28BFF'];
  S.cloudS = [];
  for (let i = 0; i < 9; i++) { const s = spr(L.glowTexture(), ccol[i % 4], 5 + cr() * 5, 0.3, 1, true); s.position.set((cr() - 0.5) * 5, 1.4 + (cr() - 0.5) * 3, 0); S.cloud.add(s); S.cloudS.push(s); }
  scene.add(S.cloud);
  S.gS = gauge(-4.2, 0.8, 1.5, -3.7, SUNC); S.gB = gauge(4.2, 1.5, 2.7, -3.7, '#8FB8FF');
  scene.add(S.gS, S.gB);
  const h0 = Sn('hook', 0), h1 = Sn('hook', 1);
  L.label('a cloud of gas', v3(0, 3.7, 0), { from: 0.9, to: 4.2, color: C.white, size: 34, anchor: 'above' });
  L.label('like our Sun', v3(-4.2, 3.2, 0), { from: h0.start + 3.6, to: hb.end, color: SUNC, size: 34, anchor: 'above' });
  L.label('about 30 solar masses', v3(4.2, 3.7, 0), { from: h0.start + 5.2, to: hb.end, color: BLUEB, size: 34, anchor: 'above' });
  L.label('who dies first?', v3(0, 1.4, 0), { from: h1.start + 1.6, to: hb.end, color: C.yellow, size: 52, anchor: 'center', weight: 700 });
  const b0 = Sn('burn', 0), b1 = Sn('burn', 1);
  L.label('fusing hydrogen', v3(-4.2, 3.2, 0), { from: b0.start, to: b0.end + 0.6, color: C.white, size: 32, anchor: 'above' });
  L.label('fusing hydrogen', v3(4.2, 3.7, 0), { from: b0.start + 0.3, to: b0.end + 0.6, color: C.white, size: 32, anchor: 'above' });
  L.label('small tank<br>slow burn', v3(-3.6, -2.9, 0), { from: b1.start + 0.4, to: lb.end, color: SUNC, size: 30 });
  L.label('big tank<br>fast burn', v3(3.4, -2.2, 0), { from: b1.start + 0.4, to: lb.end, color: '#8FB8FF', size: 30, anchor: 'right' });
  L.label('much brighter: $L \\propto M^4$', v3(4.2, 3.3, 0), { from: b1.start + 0.6, to: b1.start + 4.2, color: C.orange, size: 34, anchor: 'above' });
  L.label('hydrogen gone', v3(4.2, -4.15, 0), { from: lb.start + 4.4, to: lb.end, color: C.red, size: 30, anchor: 'center' });
  L.formulaCard('t_{\\text{life}} \\quad \\propto\\quad  \\frac{\\textcolor{#FB923C}{M}}{\\textcolor{#FB923C}{L}} \\quad \\propto\\quad  \\textcolor{#FB923C}{M}^{-3}',
    { from: lb.sentences[0].start + 0.2, to: lb.end - 0.15, pos: 'top', size: 84, notes: ['$M$: size of the tank', '$L$: how fast it burns', 'the course uses $L \\propto M^4$'] });

  // ================= B: light star (x = 40)
  const LX = 40, LY = 0.5; S.LX = LX; S.LY = LY;
  S.env = star(5); S.env.position.set(LX, LY, 0); scene.add(S.env);
  S.core = star(12); S.core.position.set(LX, LY, 0); scene.add(S.core);
  S.pn = pnebula(33); S.pn.position.set(LX, LY, 0); scene.add(S.pn);
  const l0 = Sn('light', 0), l1 = Sn('light', 1), l2 = Sn('light', 2), l3 = Sn('light', 3);
  L.label('Sun-like star', v3(LX, LY + 1.6, 0), { from: gb.start + 0.2, to: l0.start + 2.4, color: SUNC, size: 34, anchor: 'above' });
  L.label('core: hydrogen gone', v3(LX + 1.2, LY - 0.2, 0), { from: l0.start + 0.6, to: l0.start + 2.4, color: C.white, size: 30 });
  L.label('red giant', v3(LX, LY + 3.9, 0), { from: l0.start + 4.4, to: l1.start + 0.0, color: '#FF8A6B', size: 40, anchor: 'above' });
  L.label('about 100x wider', v3(LX + 3.9, LY + 0.2, 0), { from: l0.start + 4.4, to: l1.start + 0.0, color: C.orange, size: 32 });
  L.label('helium fuses into carbon and oxygen', v3(LX, LY + 0.7, 0), { from: l1.start + 0.2, to: l1.start + 2.6, color: C.yellow, size: 34, anchor: 'above' });
  L.label('too cool to go further', v3(LX, LY - 0.7, 0), { from: l1.start + 2.7, to: l2.start, color: C.white, size: 34, anchor: 'below' });
  L.label('planetary nebula', v3(LX, LY + 6.4, 0), { from: l2.start + 1.2, to: l3.start, color: '#7DE8D8', size: 42, anchor: 'above' });
  L.label('nothing to do with planets', v3(LX, LY - 6.5, 0), { from: l2.start + 2.6, to: l3.start, color: C.dim, size: 30, anchor: 'below' });
  L.label('white dwarf', v3(LX, LY + 0.4, 0), { from: l3.start + 0.2, to: gb.end, color: C.white, size: 44, anchor: 'above', weight: 700 });
  L.label('as big as Earth,<br>made of carbon and oxygen', v3(LX, LY - 0.4, 0), { from: l3.start + 1.6, to: gb.end, color: C.teal, size: 32, anchor: 'below' });

  // ================= C: heavy star onion (x = 80)
  const OX = 78.6, OY = 0.6; S.OX = OX; S.OY = OY;
  S.oHalo = spr(L.glowTexture(), BLUEH, 11, 0.5, 9, true); S.oHalo.position.set(OX, OY, 0); scene.add(S.oHalo);
  S.onion = new THREE.Group(); S.onion.position.set(OX, OY, 0); scene.add(S.onion);
  S.sh = OR.map((r, k) => { const s = spr(DISC(), OCOL[k], r * 2.41, 0.96, 10 + k, false); s.position.z = 0; S.onion.add(s); return s; });
  S.oCore = spr(L.glowTexture(), '#BFD8FF', 6.5, 0.55, 30, true); S.oCore.position.set(OX, OY, 0); scene.add(S.oCore);
  S.feGlow = spr(L.glowTexture(), '#FFFFFF', 3, 0.0, 30, true); S.feGlow.position.set(OX, OY, 0); scene.add(S.feGlow);
  const mid = k => (OR[k] + (OR[k + 1] || 0)) / 2;
  const v0 = Sn('heavy', 0), v1 = Sn('heavy', 1), v2 = Sn('heavy', 2), v3s = Sn('heavy', 3), v4 = Sn('heavy', 4);
  S.appear = OR.map((_, k) => k === 0 ? vb.start : v1.start + 0.15 + 0.66 * (k - 1) + (k === 6 ? 0.2 : 0));
  OSYM.forEach((sym, k) => {
    const y = k === 6 ? OY : OY + mid(k);
    L.label(sym, v3(OX, y, 0.2), { from: (k === 0 ? v1.start - 0.2 : S.appear[k]) + 0.35, to: v3s.start + 1.0, color: k === 6 ? '#0B1430' : '#FFFFFF', size: 32, anchor: 'center', weight: 800 });
  });
  L.label('a heavy star, cut open', v3(OX + 4.3, OY + 2.2, 0), { from: vb.start + 0.5, to: v1.start, color: C.white, size: 32 });
  L.label('fuses lighter into heavier,<br>layer by layer', v3(OX + 3.7, OY + 0.6, 0), { from: v0.start + 1.6, to: v1.start + 0.4, color: C.white, size: 30 });
  L.label('iron: fusing it<br>costs energy', v3(OX + 1.5, OY - 0.2, 0), { from: v2.start + 0.1, to: v2.end + 0.6, color: C.yellow, size: 36 });
  L.label('nothing holds the core up', v3(OX + 3.4, OY + 1.2, 0), { from: v3s.start + 0.0, to: v3s.start + 2.0, color: C.white, size: 30 });
  S.burst = burst(9); S.burst.position.set(OX, OY, 0.5); scene.add(S.burst);
  S.tBoom = v3s.start + 2.6; // flash lands with the word supernova
  L.label('SUPERNOVA', v3(OX, OY + 3.5, 0), { from: S.tBoom + 0.2, to: v4.start - 0.2, color: C.yellow, size: 60, anchor: 'above', weight: 800 });
  S.ns = star(14); S.ns.position.set(OX - 1.9, OY, 0.6); scene.add(S.ns);
  S.bhDisc = spr(DISC(), '#000000', 0.62 * 2.41, 1, 14, false); S.bhDisc.position.set(OX + 1.9, OY, 0.6); scene.add(S.bhDisc);
  S.bhRing = L.glowLine(L.arcPoints(v3(OX + 1.9, OY, 0.62), 0.85, 0, Math.PI * 2, 80), { color: C.purple, width: 7, halo: 5, haloOpacity: 0.3 });
  scene.add(S.bhRing);
  S.bhGlow = spr(L.glowTexture(), '#9B7BFF', 4.5, 0.35, 13, true); S.bhGlow.position.set(OX + 1.9, OY, 0.55); scene.add(S.bhGlow);
  L.label('neutron star', v3(OX - 1.9, OY + 0.9, 0), { from: v4.start + 0.4, to: vb.end, color: BLUEB, size: 38, anchor: 'above' });
  L.label('or a black hole', v3(OX + 1.9, OY + 1.6, 0), { from: v4.start + 1.9, to: vb.end, color: C.purple, size: 38, anchor: 'above' });

  // ================= D: HR diagram (x = 120)
  const HX = 120; S.HX = HX;
  const hr = (u, v) => v3(HX + (u - 0.5) * 13, (v - 0.5) * 5.4 + 0.5, 0); S.hr = hr;
  S.axX = arrow(v3(HX - 6.9, -2.0, 0), v3(HX + 7.0, -2.0, 0), C.dim, 4);
  S.axY = arrow(v3(HX - 6.9, -2.0, 0), v3(HX - 6.9, 3.7, 0), C.dim, 4);
  scene.add(S.axX, S.axY);
  S.ms = L.glowLine(new THREE.CatmullRomCurve3([hr(0.1, 0.93), hr(0.3, 0.74), hr(0.6, 0.42), hr(0.92, 0.1)].map(p => p), false, 'centripetal').getPoints(60), { color: '#7C8FC0', width: 14, halo: 2.5, haloOpacity: 0.2, opacity: 0.45 });
  scene.add(S.ms);
  const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => hr(...p)), false, 'centripetal').getPoints(160);
  S.pSun = curve([[0.6, 0.42], [0.66, 0.46], [0.75, 0.53], [0.81, 0.6], [0.84, 0.66], [0.78, 0.7], [0.62, 0.7], [0.42, 0.66], [0.27, 0.55], [0.17, 0.38], [0.14, 0.24], [0.2, 0.15]]);
  S.pBig = curve([[0.13, 0.9], [0.3, 0.935], [0.55, 0.95], [0.78, 0.945], [0.92, 0.93]]);
  S.tSun = L.glowLine(S.pSun, { color: C.yellow, width: 7, halo: 4, haloOpacity: 0.3 });
  S.tBig = L.glowLine(S.pBig, { color: '#9CC4FF', width: 7, halo: 4, haloOpacity: 0.3 });
  scene.add(S.tSun, S.tBig);
  S.dSun = spr(L.glowTexture(), SUNC, 1.1, 1, 6, true); S.dBig = spr(L.glowTexture(), '#BBD6FF', 1.5, 1, 6, true);
  S.hSun = spr(DISC(), SUNC, 0.5, 1, 7, false); S.hBig = spr(DISC(), '#E8F1FF', 0.6, 1, 7, false);
  scene.add(S.dSun, S.dBig, S.hSun, S.hBig);
  S.hrBurst = burst(17, 40); S.hrBurst.scale.setScalar(0.18); S.hrBurst.position.copy(hr(0.92, 0.93)); scene.add(S.hrBurst);
  const w0 = Sn('why', 0), w1 = Sn('why', 1), w2 = Sn('why', 2);
  S.wSun = w1.start + 0.0; S.wSunEnd = w1.start + 3.3; S.wBig = w2.start + 0.1; S.wBigEnd = w2.start + 1.5;
  L.label('luminosity ↑', v3(HX - 6.9, 3.9, 0), { from: wb.start + 0.5, to: w1.start + 3.2, color: C.orange, size: 32, anchor: 'above', dx: 40 });
  L.label('hot  ←  surface temperature  →  cool', v3(HX, -2.2, 0), { from: wb.start + 0.5, to: w1.start + 3.2, color: C.orange, size: 30, anchor: 'below' });
  L.label('main sequence', hr(0.3, 0.84), { from: w0.start, to: w1.start + 0.1, color: '#A9B8DE', size: 30, anchor: 'center' });
  L.label('1 solar mass', hr(0.6, 0.42), { from: w0.start + 0.6, to: w1.end, color: C.yellow, size: 32, anchor: 'below', dy: 16, dx: -50 });
  L.label('30 solar masses', hr(0.13, 0.9), { from: w0.start + 0.8, to: wb.end, color: '#BBD6FF', size: 32, anchor: 'above', dx: 40 });
  L.label('red giant', hr(0.85, 0.64), { from: w1.start + 1.1, to: w1.end + 0.4, color: '#FF8A6B', size: 34 });
  L.label('white dwarf', hr(0.2, 0.15), { from: w1.start + 2.9, to: wb.end, color: C.white, size: 38, anchor: 'left', dx: 10, dy: 0 });
  L.label('below about 8 solar masses', hr(0.55, 0.83), { from: w1.start + 0.2, to: w2.start - 0.2, color: C.yellow, size: 32, anchor: 'center' });
  L.label('above that: supergiant', hr(0.5, 0.95), { from: w2.start + 0.3, to: wb.end, color: '#9CC4FF', size: 32, anchor: 'above' });
  L.label('core collapse!', hr(0.92, 0.93), { from: S.wBigEnd, to: wb.end, color: C.yellow, size: 38, anchor: 'above', dy: -125, weight: 800 });

  // ================= E: trap backdrop (x = 160)
  const TX = 160; S.TX = TX;
  S.tStar = star(5); S.tStar.position.set(TX - 5, -1.5, 0); scene.add(S.tStar);
  S.tWD = star(5); S.tWD.position.set(TX + 5, -1.5, 0); scene.add(S.tWD);
  S.shed = []; const sr = L.rng(41);
  for (let i = 0; i < 40; i++) { const s = spr(L.glowTexture(), i % 2 ? '#9CC4FF' : '#CFE3FF', 0.6 + sr() * 0.8, 0.5, 4, true); scene.add(s); S.shed.push({ s, a: sr() * 6.283, ph: sr(), sp: 3.5 + sr() * 2 }); }
  S.tArrow = arrow(v3(TX - 2.3, -1.5, 0), v3(TX + 2.8, -1.5, 0), C.dim, 4); scene.add(S.tArrow);
  L.label('star: 5 solar masses', v3(TX - 5, -2.9, 0), { from: tb.start + 0.4, to: tb.end, color: '#BBD6FF', size: 32, anchor: 'below' });
  L.label('remnant', v3(TX + 5, -2.3, 0), { from: tb.start + 0.4, to: tb.end, color: C.white, size: 32, anchor: 'below' });
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 6.7, to: tb.end - 0.1,
    right: { label: 'compare the remnant', tex: 'M_{\\text{remnant}} \\text{ vs } 1.4\\,M_\\odot', note: 'the mass of what is left' },
    wrong: { label: 'compare the star', tex: '5\\,M_\\odot > 1.4\\,M_\\odot', note: 'wrong: a 5 solar-mass star still leaves a white dwarf' },
    why: 'Stars lose most of their mass on the way. The limit applies to what is left.' });

  S.shade = spr(L.glowTexture(), '#040a1c', 46, 0.32, 0, false); S.shade.position.set(0, 0, -4); scene.add(S.shade);
  S.bg = [[HX, 0.4, 30, 0.32], [TX, -0.5, 32, 0.3], [0, -0.6, 30, 0.12]].map(([x, y, sz, o]) => { const g = spr(L.glowTexture(), '#3B62C8', sz, o, 0, true); g.position.set(x, y, -3); scene.add(g); return g; });
  // ================= F: summary (x = -40)
  const SX = -40; S.SX = SX;
  S.sPn = pnebula(55, 60); S.sPn.position.set(SX + 6.8, 2.3, 0); S.sPn.scale.setScalar(0.5); scene.add(S.sPn);
  S.sWD = star(14); S.sWD.position.set(SX + 6.8, 2.3, 0.5); scene.add(S.sWD);
  S.sBurst = burst(61, 50); S.sBurst.position.set(SX + 6.8, -1.4, 0); S.sBurst.scale.setScalar(0.2); scene.add(S.sBurst);
  L.label('white dwarf', v3(SX + 5.0, 2.3, 0), { from: eb.start + 0.5, to: Infinity, color: C.white, size: 32, anchor: 'right' });
  L.label('supernova', v3(SX + 4.9, -1.4, 0), { from: eb.start + 0.5, to: Infinity, color: C.yellow, size: 32, anchor: 'right' });
  const s0 = eb.sentences[0];
  L.bigText([{ html: 'Light stars fade <span class="c-te">gently</span> into white dwarfs.', at: eb.start + 0.3 },
    { html: 'Heavy stars burn <span class="c-or">fast</span>...', at: s0.start + 2.8 },
    { html: 'and die in a <span class="c-ye">supernova</span>.', at: s0.start + 4.3 }],
    { from: eb.start + 0.2, css: { left: '110px', top: '300px', width: '900px' }, size: 64 });

  // ================= camera
  S.cam = camPath([
    { t: 0, pos: [0, 2.0, 17], look: [0, 1.4, 0], fov: 40 },
    { t: 7.5, pos: [0, 1.8, 13.5], look: [0, 1.4, 0], fov: 40 },
    { t: bb.start, pos: [0, -0.3, 15.5], look: [0, -0.2, 0], fov: 40, ease: 'cut' },
    { t: b1.start + 0.3, pos: [1.0, -0.2, 14], look: [0.4, -0.2, 0], fov: 40 },
    { t: b1.start + 0.4, pos: [3.2, 0.3, 13], look: [2.6, -0.2, 0], fov: 40, ease: 'cut' },
    { t: lb.start, pos: [2.6, 0.2, 14.5], look: [2.2, -0.2, 0], fov: 40 },
    { t: lb.start + 0.01, pos: [0, -0.4, 15.5], look: [0, -0.3, 0], fov: 40, ease: 'cut' },
    { t: lb.end, pos: [0.6, -0.6, 13.5], look: [0.2, -0.4, 0], fov: 40 },
    { t: gb.start, pos: [LX, LY + 0.1, 11], look: [LX, LY, 0], fov: 40, ease: 'cut' },
    { t: l0.start + 1.9, pos: [LX, LY + 0.2, 10], look: [LX, LY, 0], fov: 40 },
    { t: l0.start + 3.6, pos: [LX + 0.5, LY + 0.5, 21], look: [LX + 0.6, LY, 0], fov: 40 },
    { t: l1.start - 0.05, pos: [LX, LY + 0.3, 18.5], look: [LX + 0.2, LY, 0], fov: 40 },
    { t: l1.start, pos: [LX, LY + 0.1, 8.4], look: [LX, LY, 0], fov: 40, ease: 'cut' },
    { t: l2.start - 0.02, pos: [LX, LY + 0.1, 6.4], look: [LX, LY, 0], fov: 40 },
    { t: l2.start, pos: [LX, LY + 0.2, 17], look: [LX, LY, 0], fov: 40, ease: 'cut' },
    { t: l3.start, pos: [LX, LY + 0.4, 24], look: [LX, LY, 0], fov: 40 },
    { t: l3.start + 0.01, pos: [LX, LY + 0.2, 12], look: [LX, LY, 0], fov: 40, ease: 'cut' },
    { t: gb.end, pos: [LX, LY + 0.1, 6.5], look: [LX, LY, 0], fov: 40 },
    { t: vb.start, pos: [OX + 1.2, OY, 17], look: [OX + 1.2, OY, 0], fov: 40, ease: 'cut' },
    { t: v1.start, pos: [OX + 1.2, OY, 14], look: [OX + 1.0, OY, 0], fov: 40 },
    { t: v1.start + 0.01, pos: [OX + 1.1, OY, 11.5], look: [OX + 1.1, OY, 0], fov: 40, ease: 'cut' },
    { t: v2.start, pos: [OX + 1.0, OY, 10], look: [OX + 1.0, OY, 0], fov: 40 },
    { t: v2.start + 0.01, pos: [OX + 1.5, OY, 11.5], look: [OX + 1.2, OY, 0], fov: 40, ease: 'cut' },
    { t: v3s.start, pos: [OX + 1.5, OY, 12.5], look: [OX + 1.2, OY, 0], fov: 40 },
    { t: v3s.start + 0.01, pos: [OX + 0.6, OY + 0.4, 16], look: [OX, OY, 0], fov: 40, ease: 'cut' },
    { t: v4.start, pos: [OX, OY + 0.4, 20], look: [OX, OY, 0], fov: 40 },
    { t: v4.start + 0.01, pos: [OX, OY + 0.2, 10.5], look: [OX, OY, 0], fov: 40, ease: 'cut' },
    { t: vb.end, pos: [OX, OY + 0.2, 8.5], look: [OX, OY, 0], fov: 40 },
    { t: wb.start, pos: [HX, 0.3, 17], look: [HX, 0.3, 0], fov: 40, ease: 'cut' },
    { t: w1.start + 3.3, pos: [HX + 0.4, 0.3, 15.5], look: [HX + 0.2, 0.3, 0], fov: 40 },
    { t: w1.start + 3.31, pos: [HX + 0.3, 0.6, 14.5], look: [HX + 0.2, 0.7, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [HX + 0.2, 0.7, 13.5], look: [HX + 0.1, 0.7, 0], fov: 40 },
    { t: tb.start, pos: [TX - 0.5, 1.4, 17], look: [TX, 1.0, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [TX + 0.8, 1.2, 15], look: [TX, 1.0, 0], fov: 40 },
    { t: eb.start, pos: [SX + 0.6, 0.2, 13], look: [SX + 2.8, 0.2, 0], fov: 40, ease: 'cut' },
    { t: eb.end, pos: [SX + 1.0, 0.1, 11.5], look: [SX + 2.8, 0.1, 0], fov: 40 },
  ]);
  S.nHD = hr; // keep
}

const trackAt = (pts, p) => { const f = clamp(p) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i); };

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  const B = id => T.beat(id), Sn = (id, i) => T.sent(id, i);
  const hb = B('hook'), bb = B('burn'), lb = B('life'), gb = B('light'), vb = B('heavy'), wb = B('why'), tb = B('trap'), eb = B('end');
  applyCam(camera, S.cam(t), t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));
  const pulse = (f, a = 0.05) => 1 + a * Math.sin(t * f);

  // ---- A
  S.shade.material.opacity = 0.34 - 0.3 * fade(t, lb.start, Infinity, 0.5);
  const aOn = t < gb.start;
  const emerge = easeInOut(prog(t, 1.4, 5.8));
  S.cloudS.forEach((s, i) => { s.position.x += 0; setK(s, 1 - prog(t, 3.0, 7.0)); s.scale.setScalar((5 + (i % 3) * 2) * (1 + 0.04 * Math.sin(t * 0.8 + i))); });
  S.cloud.visible = t < 7.2;
  const sunBorn = easeOut(prog(t, 1.6, 4.6)), bigBorn = easeOut(prog(t, 2.2, 5.8));
  S.sun.position.set(lerp(0, -4.2, emerge), 1.4, 0);
  S.big.position.set(lerp(0, 4.2, emerge), 1.4, 0);
  const b1 = Sn('burn', 1), bright = easeOut(prog(t, b1.start + 0.5, b1.start + 2.2));
  const dimL = 1 - 0.55 * fade(t, lb.start + 0.1, Infinity, 0.5);
  S.sun.upd({ r: 0.8 * sunBorn + 0.001, body: SUNC, halo: SUNH, haloK: pulse(2.1), coreK: 0.9, coreS: 2.2, k: aOn ? sunBorn * dimL : 0 });
  S.big.upd({ r: 1.55 * bigBorn + 0.001, body: BLUEB, halo: BLUEH, haloK: pulse(2.6, 0.05) * (1 + 0.55 * bright), coreK: 0.7, coreS: 2.3, k: aOn ? bigBorn * dimL : 0 });
  const gOn = t > bb.start + 0.3 && aOn ? fade(t, bb.start + 0.3, Infinity, 0.5) : 0;
  L.fadeGroup(S.gS, gOn); L.fadeGroup(S.gB, gOn);
  const dr = prog(t, bb.start + 2.0, lb.sentences[1].start - 0.3);
  const fB = 1 - Math.pow(dr, 1.1), fS = 1 - 0.1 * prog(t, bb.start + 2.0, gb.start);
  S.gB.set(fB); S.gS.set(fS);
  S.gB.outline.setColor(fB < 0.02 ? C.red : C.white);

  // ---- B light star
  const l0 = Sn('light', 0), l1 = Sn('light', 1), l2 = Sn('light', 2), l3 = Sn('light', 3);
  const bOn = t >= gb.start - 0.01 && t < vb.start;
  const swell = easeInOut(prog(t, l0.start + 2.0, l0.start + 4.8)), drift = prog(t, l2.start, l2.end);
  const envR = lerp(1.0, 3.6, swell) + 1.2 * drift;
  const envK = (1 - easeInOut(prog(t, l2.start + 0.2, l2.start + 3.8))) * (bOn ? 1 : 0);
  const shrink = easeInOut(prog(t, l0.start + 0.4, l0.start + 2.0));
  const coreShow = fade(t, l0.start + 0.8, Infinity, 0.6);
  const wdF = easeInOut(prog(t, l2.start + 2.5, l3.start + 0.8));
  const coreR = lerp(lerp(0.5, 0.3, shrink), 0.13, wdF);
  const flick = 1 + 0.12 * Math.sin(t * 9) * prog(t, l1.start, l1.start + 1) * (1 - wdF);
  S.env.upd({ r: envR, body: lc(SUNC, '#E8452A', swell), halo: lc(SUNH, '#FF4A2A', swell), haloK: pulse(1.8, 0.04) * (1 + 0.3 * swell) * (1 - 0.65 * fade(t, l1.start, l2.end, 0.4)), coreK: 0.15, coreS: 1.4, bodyK: lerp(1, 0.78, swell) * (1 - 0.75 * fade(t, l1.start, l2.start, 0.3)), k: envK });
  S.env.position.set(S.LX, S.LY, 0);
  S.core.upd({ r: coreR, body: lc('#FFF1C2', '#DFF1FF', wdF), halo: lc('#FFD27A', '#8FC4FF', wdF), haloK: lerp(1.0, 2.2, wdF) * flick, coreK: 1, coreS: lerp(4.5, 7, wdF) * flick, k: bOn ? coreShow : 0 });
  S.pn.upd(lerp(3.2, 8.2, easeOut(prog(t, l2.start + 0.3, gb.end))), bOn ? fade(t, l2.start + 0.3, Infinity, 1.6) : 0);

  // ---- C heavy star
  const v2 = Sn('heavy', 2), v3s = Sn('heavy', 3);
  const cOn = t >= vb.start - 0.01 && t < wb.start;
  const collapse = easeInOut(prog(t, v3s.start + 1.5, S.tBoom)), preFe = prog(t, v2.start, v3s.start + 1.5);
  const alive = cOn && t < S.tBoom ? 1 : 0;
  const born = easeOut(prog(t, vb.start, vb.start + 1.2));
  S.onion.visible = alive > 0;
  S.onion.scale.setScalar((1 - 0.9 * collapse) * (0.9 + 0.1 * born) * pulse(2.2, 0.01));
  S.sh.forEach((s, k) => {
    const a = k === 0 ? born : easeOut(prog(t, S.appear[k], S.appear[k] + 0.4));
    s.visible = a > 0.01; s.material.opacity = 0.96 * a;
    if (k > 0) s.scale.setScalar(OR[k] * 2.41 * lerp(1.15, 1, a));
  });
  const feS = OR[6] * 2.41 * (1 + 0.55 * preFe);
  S.sh[6].scale.setScalar(feS);
  S.oHalo.position.set(S.OX, S.OY, 0);
  S.oHalo.scale.setScalar((11 - 8 * collapse) * pulse(2.4, 0.03)); S.oHalo.visible = alive > 0; S.oHalo.material.opacity = 0.5 * born;
  const feOn = alive * (S.appear[6] < t ? 1 : 0);
  S.feGlow.visible = feOn > 0; S.feGlow.material.opacity = 0.55 * feOn * (0.5 + 0.5 * preFe) * pulse(7, 0.25);
  S.feGlow.scale.setScalar(2.0 + 2.2 * preFe);
  S.oCore.visible = alive > 0; S.oCore.material.opacity = 0.55 * born * (1 - prog(t, S.appear[1], S.appear[2])) * pulse(2.5, 0.08);
  S.burst.upd(cOn ? t - S.tBoom : -1);
  const v4 = Sn('heavy', 4);
  const nsK = fade(t, v4.start + 0.2, Infinity, 0.5) * (cOn ? 1 : 0), bhK = fade(t, v4.start + 1.7, Infinity, 0.5) * (cOn ? 1 : 0);
  S.ns.upd({ r: 0.14, body: '#FFFFFF', halo: '#8FC4FF', haloK: 3.2 * pulse(5, 0.12), coreK: 1, coreS: 9, k: nsK });
  S.bhDisc.visible = S.bhRing.visible = S.bhGlow.visible = bhK > 0.01;
  S.bhDisc.material.opacity = bhK; S.bhGlow.material.opacity = 0.35 * bhK * pulse(3, 0.1); S.bhRing.setOpacity(bhK);

  // ---- D HR diagram
  const dOn = t >= wb.start - 0.01 && t < tb.start;
  L.fadeGroup(S.axX, dOn ? fade(t, wb.start, Infinity, 0.5) : 0); L.fadeGroup(S.axY, dOn ? fade(t, wb.start, Infinity, 0.5) : 0);
  S.ms.setOpacity(dOn ? fade(t, wb.start + 0.3, Infinity, 0.6) : 0);
  const pS = easeInOut(prog(t, S.wSun, S.wSunEnd)), pB = easeInOut(prog(t, S.wBig, S.wBigEnd));
  S.tSun.draw(dOn ? pS : 0); S.tBig.draw(dOn ? pB : 0);
  const starts = fade(t, wb.start + 0.5, Infinity, 0.5) * (dOn ? 1 : 0);
  const pSun = trackAt(S.pSun, pS), pBig = trackAt(S.pBig, pB);
  S.hSun.position.copy(pSun); S.hBig.position.copy(pBig); S.dSun.position.copy(pSun); S.dBig.position.copy(pBig);
  [S.hSun, S.dSun, S.hBig, S.dBig].forEach(s => { s.visible = starts > 0.01; });
  S.hSun.material.opacity = S.hBig.material.opacity = starts;
  S.dSun.material.opacity = 0.9 * starts * pulse(4, 0.1); S.dBig.material.opacity = 0.9 * starts * pulse(4.5, 0.1);
  S.dSun.scale.setScalar(lerp(1.1, 1.4, 0)); 
  S.hrBurst.upd(dOn ? t - S.wBigEnd : -1);

  // ---- E trap
  const eOn = t >= tb.start - 0.01 && t < tb.end;
  const loss = easeInOut(prog(t, tb.start, tb.start + 12));
  const dim = 0.42;
  S.tStar.upd({ r: lerp(1.5, 0.9, loss), body: BLUEB, halo: BLUEH, haloK: pulse(2.2, 0.05), coreK: 0.8, coreS: 2.2, k: eOn ? dim * 1.6 : 0 });
  S.tWD.upd({ r: 0.2, body: '#FFFFFF', halo: '#9CC4FF', haloK: 3.4 * pulse(4, 0.1), coreK: 1, coreS: 8, k: eOn ? dim * 1.6 : 0 });
  S.tStar.position.set(S.TX - 5, -1.5, 0);
  S.shed.forEach(d => {
    const u = ((t * 0.18 * d.sp / 4 + d.ph) % 1), q = 1.2 + u * 5.5;
    d.s.visible = eOn; d.s.position.set(S.TX - 5 + Math.cos(d.a) * q, -1.5 + Math.sin(d.a) * q * 0.8, 0);
    d.s.material.opacity = 0.5 * dim * 1.6 * (1 - u) * Math.min(1, u * 5);
  });
  L.fadeGroup(S.tArrow, eOn ? dim * 1.6 : 0);

  // ---- F summary
  const fOn = t >= eb.start - 0.01;
  const u = t - eb.start;
  S.sPn.upd(3.4 + 0.1 * u, fOn ? fade(t, eb.start, Infinity, 0.8) * 0.9 : 0);
  S.sWD.upd({ r: 0.16, body: '#FFFFFF', halo: '#8FC4FF', haloK: 3.2 * pulse(4, 0.1), coreK: 1, coreS: 8, k: fOn ? 1 : 0 });
  S.sBurst.upd(fOn ? ((u + 1.2) % 5.5) : -1);
}
