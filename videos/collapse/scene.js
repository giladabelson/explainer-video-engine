// Core collapse (Unit 2, ch. 5, part a): electron pressure fails -> neutron star -> bounce -> supernova.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, easeIn, lerp, clamp, smooth } = L;

const TAU = Math.PI * 2;
const X = { push: 40, fall: 80, part: 100, dens: 120, spin: 160, bnc: 200, rem: 240, trap: 280, end: -40 };
const NEU = '#D8D2F5', NU = '#FFE27A';
let S = {};

// ---------- helpers ----------
function discTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(100, 96, 8, 128, 128, 126);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const T_ORANGE = () => discTex([[0, '#FFE9BE'], [0.35, '#FFC27A'], [0.8, '#F58A2E'], [0.95, '#C8601A'], [1, 'rgba(200,96,26,0)']]);
const T_BLUE = () => discTex([[0, '#FFFFFF'], [0.4, '#DCEBFF'], [0.85, '#8FB8FF'], [0.95, '#6C95E8'], [1, 'rgba(108,149,232,0)']]);
const T_RED = () => discTex([[0, '#FFD2B8'], [0.45, '#F2784B'], [0.9, '#B83A24'], [0.96, '#8A2A1C'], [1, 'rgba(138,42,28,0)']]);
const T_BLACK = () => discTex([[0, '#000'], [0.96, '#000'], [1, 'rgba(0,0,0,0)']]);
function ball(tex, d = 1, order = 3) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(d); s.renderOrder = order; return s;
}
function coreObj() {
  const g = new THREE.Group();
  const h1 = L.glow('#FB923C', 1, 0.3), h2 = L.glow('#FFE9B8', 1, 0.2), b = ball(T_ORANGE(), 1, 3);
  h1.renderOrder = 1; h2.renderOrder = 4; g.add(h1, b, h2);
  g.setR = (r, gl = 1) => { b.scale.setScalar(2 * r); h1.scale.setScalar(r * 4.5 * gl); h2.scale.setScalar(r * 1.9 * gl); };
  g.b = b; g.h1 = h1; g.h2 = h2; g.setR(1); return g;
}
function shell(r, color, op = 0.14) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  const o = { color, width: 3, halo: 3, haloOpacity: 0.15, opacity: 0.8 };
  const r1 = L.glowLine(L.arcPoints(v3(), r, 0, TAU, 96), o), r2 = L.glowLine(L.arcPoints(v3(), r, 0, TAU, 96, 'xz'), o);
  const hl = L.glow(color, r * 2.6, 0.03);
  g.add(m, r1, r2, hl);
  g.setO = k => { g.visible = k > 0.002; m.material.opacity = op * k; r1.setOpacity(k); r2.setOpacity(k); hl.material.opacity = 0.03 * k; };
  g.setS = s => g.scale.setScalar(s);
  return g;
}
function dotTex() {
  return L.glowTexture([[0, 'rgba(255,255,255,1)'], [0.42, 'rgba(255,255,255,0.95)'], [0.6, 'rgba(255,255,255,0.3)'], [1, 'rgba(255,255,255,0)']]);
}
function dots(N, color, size, op = 1, add = true) {
  const geo = new THREE.BufferGeometry(); const arr = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({ map: dotTex(), color, size, transparent: true, opacity: op, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; p.arr = arr; p.N = N; p.op = op;
  p.put = (i, x, y, z) => { arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z; };
  p.commit = () => { geo.attributes.position.needsUpdate = true; };
  p.setO = k => { p.visible = k > 0.002; mat.opacity = op * k; };
  return p;
}
function ballPts(n, rnd, rad = 1) {
  const out = [];
  while (out.length < n) { const x = rnd() * 2 - 1, y = rnd() * 2 - 1, z = rnd() * 2 - 1; if (x * x + y * y + z * z <= 1) out.push([x * rad, y * rad, z * rad]); }
  return out;
}
function unitDirs(n, rnd) {
  const out = [];
  for (let i = 0; i < n; i++) { const u = rnd() * 2 - 1, th = rnd() * TAU, s = Math.sqrt(1 - u * u); out.push([s * Math.cos(th), u, s * Math.sin(th)]); }
  return out;
}
/** arrow of length 1 along +x from the origin; scale and rotate the group */
function arrowUnit(color, width = 6) {
  const g = new THREE.Group();
  g.add(L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([v3(0.72, 0.17, 0), v3(1, 0, 0), v3(0.72, -0.17, 0)], { color, width, halo: 3, haloOpacity: 0.25 }));
  return g;
}
function place(arrow, x, y, ang, len) { arrow.position.set(x, y, 0); arrow.rotation.z = ang; arrow.scale.set(Math.max(len, 0.001), Math.max(len, 0.001), 1); arrow.visible = len > 0.02; }
function person(mat) {
  const g = new THREE.Group();
  const sh = new THREE.Shape(); sh.moveTo(-0.17, 0); sh.lineTo(-0.17, 0.34); sh.quadraticCurveTo(-0.17, 0.5, 0, 0.5); sh.quadraticCurveTo(0.17, 0.5, 0.17, 0.34); sh.lineTo(0.17, 0); sh.closePath();
  g.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), mat));
  const hd = new THREE.Mesh(new THREE.CircleGeometry(0.115, 20), mat); hd.position.y = 0.64; g.add(hd);
  return g;
}

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id), sn = (id, i) => T.sent(id, i);
  scene.background = L.spaceBackground([[0, '#243f7a'], [0.38, '#182c5c'], [0.7, '#0f1f46'], [1, '#081230']]);
  L.nebula.gain = 0.7;
  S.stars = L.starfield(2600, 140, 11); scene.add(S.stars);
  S.neb = L.nebula(13, 7, 50); scene.add(S.neb);
  const hb = b('hook'), pb = b('push'), fb = b('fall'), sp = b('spin'), bb = b('bounce'), tb = b('trap'), sb = b('end');
  const h = i => sn('hook', i), p = i => sn('push', i), f = i => sn('fall', i), s = i => sn('spin', i), o = i => sn('bounce', i);

  // ================= HOOK: onion star, iron core, shrink =================
  S.hook = new THREE.Group(); scene.add(S.hook);
  S.onion = [[7.4, '#6D8BFF', 0.06], [5.9, '#9B7BFF', 0.07], [4.5, '#E879A8', 0.08], [3.2, '#F59E0B', 0.09]].map(([r, c, op]) => { const sh = shell(r, c, op); S.hook.add(sh); return sh; });
  S.hCore = coreObj(); S.hook.add(S.hCore);
  S.hRing = L.glowLine(L.arcPoints(v3(), 1.5, 0, TAU, 96), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); S.hook.add(S.hRing);
  S.hFlash = L.glow('#FFFFFF', 1, 1); S.hFlash.renderOrder = 6; S.hook.add(S.hFlash);
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: 5.6 });
  L.label('outer layers of the giant star', v3(-5.0, 5.3, 0), { from: 1.0, to: 6.3, color: C.white, size: 32, anchor: 'right' });
  L.label('iron core: as wide as the Earth', v3(1.7, -0.1, 0), { from: 3.2, to: 6.4, color: C.orange, size: 34 });
  L.label('mass: more than the Sun', v3(1.75, 0.0, 0), { from: h(1).start + 0.1, to: h(2).start - 0.1, color: C.orange, size: 36 });
  L.label('Earth size', v3(1.15, 1.2, 0), { from: h(2).start - 0.2, to: 11.5, color: C.purple, size: 32 });
  L.label('a city: about 10 km', v3(0.4, -0.15, 0), { from: 11.9, to: hb.end, color: C.orange, size: 34 });

  // ================= PUSH: electron pressure vs gravity =================
  S.push = new THREE.Group(); S.push.position.set(X.push, 0, 0); scene.add(S.push);
  S.pDisc = ball(T_ORANGE(), 1, 2); S.pDisc.material.opacity = 0.45; S.push.add(S.pDisc);
  S.pGlow = L.glow('#FB923C', 1, 0.35); S.push.add(S.pGlow);
  S.pRim = L.glowLine(L.arcPoints(v3(), 1, 0, TAU, 96), { color: C.orange, width: 5, halo: 4, haloOpacity: 0.25 }); S.push.add(S.pRim);
  const rd = L.rng(21);
  S.pBase = ballPts(190, rd, 1); S.pDots = dots(190, C.teal, 0.4, 1, false); S.pDots.renderOrder = 5; S.push.add(S.pDots);
  S.pT = []; S.pO = [];
  for (let k = 0; k < 8; k++) {
    const a = arrowUnit(C.teal, 7), g = arrowUnit(C.orange, 7); S.push.add(a, g); S.pT.push(a); S.pO.push(g);
  }
  S.gx = 6.6;
  S.gBack = L.glowLine([v3(S.gx, -2.6, 0), v3(S.gx, 2.6, 0)], { color: '#5B6B8C', width: 16, halo: 1.5, haloOpacity: 0.1, opacity: 0.8 });
  S.gFill = L.glowLine([v3(S.gx, -2.6, 0), v3(S.gx, 2.6, 0)], { color: C.orange, width: 16, halo: 2.5, haloOpacity: 0.25 });
  S.gTick = L.glowLine([v3(S.gx - 0.7, 0.6, 0), v3(S.gx + 0.7, 0.6, 0)], { color: C.yellow, width: 6, halo: 3, haloOpacity: 0.3 });
  S.push.add(S.gBack, S.gFill, S.gTick);
  const PX = (x, y) => v3(X.push + x, y, 0);
  L.label('the core', PX(-2.5, 2.7), { from: p(0).start + 0.1, to: p(1).start, color: C.orange, size: 34, anchor: 'right' });
  L.label('electrons', PX(-2.5, -1.9), { from: p(0).start + 1.0, to: p(1).start, color: C.teal, size: 34, anchor: 'right' });
  L.label('electrons push outward', PX(3.1, -3.0), { from: p(1).start, to: p(2).start + 2.2, color: C.teal, size: 32 });
  L.label('gravity pulls inward', PX(-2.0, 4.9), { from: p(1).start + 0.9, to: p(3).start, color: C.orange, size: 32, anchor: 'right' });
  L.label('core mass', PX(S.gx, 3.1), { from: p(2).start - 0.1, to: pb.end, color: C.orange, size: 32, anchor: 'above' });
  L.label('limit: $1.4\\,M_\\odot$', PX(S.gx - 0.95, 0.6), { from: p(2).start, to: pb.end, color: C.yellow, size: 34, anchor: 'right' });
  L.label('the electrons lose', PX(-3.2, -3.2), { from: p(2).start + 3.0, to: p(3).start - 0.1, color: C.teal, size: 32, anchor: 'right' });
  L.label('gravity wins', PX(-3.6, -0.0), { from: p(3).start, to: pb.end, color: C.orange, size: 40, anchor: 'right' });

  // ================= FALL: log ruler, e + p -> n + nu, density =================
  S.fall = new THREE.Group(); S.fall.position.set(X.fall, 0, 0); scene.add(S.fall);
  S.rulerY = -3.3;
  S.xAt = lg => lerp(-5.4, 5.4, (lg - 1) / 3);
  S.ruler = new THREE.Group(); S.fall.add(S.ruler);
  S.ruler.add(L.glowLine([v3(-6.4, S.rulerY, 0), v3(6.4, S.rulerY, 0)], { color: '#9AA8C6', width: 3, halo: 2, haloOpacity: 0.12 }));
  for (let d = 1; d <= 4; d++) {
    S.ruler.add(L.glowLine([v3(S.xAt(d), S.rulerY - 0.25, 0), v3(S.xAt(d), S.rulerY + 0.25, 0)], { color: C.white, width: 5, halo: 2, haloOpacity: 0.15 }));
    if (d < 4) for (let k = 2; k <= 9; k++) { const x = S.xAt(d + Math.log10(k)); S.ruler.add(L.glowLine([v3(x, S.rulerY - 0.1, 0), v3(x, S.rulerY + 0.1, 0)], { color: '#7C8BB0', width: 2, halo: 1.5, haloOpacity: 0.08 })); }
  }
  S.fCore = coreObj(); S.fCore.position.set(0, 0.9, 0); S.fall.add(S.fCore);
  S.fMark = L.glow(C.yellow, 0.8, 1); S.fMark.renderOrder = 6; S.fall.add(S.fMark);
  S.fArr = []; for (let k = 0; k < 8; k++) { const a = arrowUnit(C.orange, 6); S.fall.add(a); S.fArr.push(a); }
  S.fFlash = L.glow('#FFFFFF', 1, 1); S.fFlash.position.set(0, 0.9, 0); S.fall.add(S.fFlash);
  const FX = (x, y) => v3(X.fall + x, y, 0);
  [[4, '$10^4$ km'], [3, '$10^3$ km'], [2, '$10^2$ km'], [1, '10 km']].forEach(([d, t]) =>
    L.label(t, FX(S.xAt(d), S.rulerY - 0.35), { from: f(0).start - 0.2, to: f(0).end + 1.6, color: C.white, size: 30, anchor: 'below' }));
  L.label('core radius', FX(-6.6, S.rulerY), { from: f(0).start - 0.2, to: f(0).end + 1.6, color: C.dim, size: 30, anchor: 'right' });
  L.label('iron core: Earth-sized', FX(2.3, 2.0), { from: f(0).start - 0.3, to: f(0).start + 2.0, color: C.orange, size: 32 });
  L.label('falling inward', FX(2.7, 0.2), { from: f(0).start + 1.0, to: f(0).start + 3.6, color: C.orange, size: 32 });
  L.label('city-sized', FX(0.5, 0.9), { from: f(0).start + 4.0, to: f(0).end + 1.4, color: C.orange, size: 34 });

  // particles at X.part
  S.part = new THREE.Group(); S.part.position.set(X.part, 0, 0); scene.add(S.part);
  const rp = L.rng(33), N = 80;
  S.pc = ballPts(N, rp, 2.5); S.po = unitDirs(N, rp); S.pph = Array.from({ length: N }, () => rp() * TAU);
  S.pe = dots(N, C.teal, 0.5, 1, false); S.pp = dots(N, C.orange, 0.55, 1, false); S.pn = dots(N, NEU, 0.5, 1, false);
  S.pFlash = L.glow('#FFFFFF', 1, 0.6); S.part.add(S.pFlash);
  S.part.add(S.pe, S.pp, S.pn);
  S.nuD = unitDirs(110, rp); S.nuP = Array.from({ length: 110 }, () => rp());
  S.nu = [dots(110, NU, 0.34, 1), dots(110, NU, 0.26, 0.6), dots(110, NU, 0.18, 0.35)]; S.nu.forEach(d => S.part.add(d));
  const PP = (x, y) => v3(X.part + x, y, 0);
  L.label('electrons', PP(-3.4, 2.3), { from: f(1).start - 0.2, to: f(1).start + 3.3, color: C.teal, size: 36, anchor: 'right' });
  L.label('protons', PP(3.4, 2.3), { from: f(1).start - 0.2, to: f(1).start + 3.3, color: C.orange, size: 36 });
  L.label('neutrons', PP(2.6, -1.9), { from: f(1).start + 2.6, to: f(2).end, color: C.white, size: 36 });
  L.label('neutrinos escape', PP(-3.8, -2.3), { from: f(1).start + 3.0, to: f(2).start + 0.6, color: C.yellow, size: 34, anchor: 'right' });
  L.label('as dense as an atomic nucleus', PP(0, 1.5), { from: f(2).start + 0.1, to: f(2).end + 0.6, color: C.white, size: 36, anchor: 'above' });

  // sugar cube vs crowd at X.dens
  S.dens = new THREE.Group(); S.dens.position.set(X.dens, 0, 0); scene.add(S.dens);
  const shade = ['#F4F0E4', '#E6E0CF', '#FFFDF6', '#CFC8B3', '#EDE8D8', '#BDB6A0'];
  S.cube = new THREE.Group(); S.cube.position.set(-3.6, 0.3, 0);
  S.cube.add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 2.0), shade.map(c => new THREE.MeshBasicMaterial({ color: c }))));
  const hw = 1.0, E = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { E.push([[sx, sy, -1], [sx, sy, 1]], [[sx, -1, sy], [sx, 1, sy]], [[-1, sx, sy], [1, sx, sy]]); }
  E.forEach(([a, c]) => S.cube.add(L.glowLine([v3(...a.map(q => q * hw * 1.001)), v3(...c.map(q => q * hw * 1.001))], { color: C.yellow, width: 3, halo: 3, haloOpacity: 0.2 })));
  S.cubeGlow = L.glow('#FFFFFF', 6, 0.15); S.cubeGlow.position.set(-3.6, 0.3, -0.5);
  S.dens.add(S.cube, S.cubeGlow);
  const pm = [new THREE.MeshBasicMaterial({ color: '#8AA2DA' }), new THREE.MeshBasicMaterial({ color: '#6F88C8' })];
  S.crowd = new THREE.Group(); const rc = L.rng(5);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 15; c++) {
    const pr = person(pm[(r + c) % 2]); const sc = 0.82 + 0.05 * r + rc() * 0.1;
    pr.scale.setScalar(sc); pr.position.set(1.0 + c * 0.5 + (r % 2) * 0.25 + (rc() - 0.5) * 0.1, -1.9 + r * 0.62, -r * 0.01); S.crowd.add(pr);
  }
  S.dens.add(S.crowd);
  const DX = (x, y) => v3(X.dens + x, y, 0);
  L.label('a sugar cube of the core', DX(-3.6, -1.35), { from: f(3).start - 0.3, to: fb.end, color: C.yellow, size: 34, anchor: 'below' });
  L.label('every human on Earth', DX(4.6, 2.55), { from: f(3).start + 0.8, to: fb.end, color: C.white, size: 36, anchor: 'above' });
  L.label('=', DX(-0.5, 0.2), { from: f(3).start + 0.6, to: fb.end, color: C.white, size: 110, anchor: 'center', weight: 700 });

  // ================= SPIN: skater and core =================
  S.spin = new THREE.Group(); S.spin.position.set(X.spin, 0, 0); scene.add(S.spin);
  S.sx = -3.7; S.cx = 3.7;
  S.sBody = ball(discTex([[0, '#FFFFFF'], [0.7, '#B7C3E0'], [1, 'rgba(160,175,215,0)']]), 0.7, 3); S.sBody.position.set(S.sx, 0, 0);
  S.sArm = [0, 1].map(() => L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: C.white, width: 8, halo: 3, haloOpacity: 0.2 }));
  S.sHand = [0, 1].map(() => { const g = L.glow(C.yellow, 0.7, 1); g.renderOrder = 5; return g; });
  S.sRing = L.glowLine(L.arcPoints(v3(), 1, 0, TAU, 80), { color: C.purple, width: 3, halo: 2, haloOpacity: 0.15, dashed: true, opacity: 0.7 });
  S.spGlow = L.glow('#6D8BFF', 20, 0.0); S.spGlow.position.set(0, 0, -1); S.spin.add(S.spGlow);
  S.spin.add(S.sBody, ...S.sArm, ...S.sHand, S.sRing);
  S.cDisc = coreObj(); S.cDisc.position.set(S.cx, 0, 0); S.spin.add(S.cDisc);
  S.cMark = Array.from({ length: 7 }, (_, i) => { const g = L.glow(i ? C.yellow : '#FFFFFF', 0.55 - i * 0.04, 1 - i * 0.13); g.renderOrder = 6; S.spin.add(g); return g; });
  S.cSpoke = L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.2, opacity: 0.7 }); S.spin.add(S.cSpoke);
  // spin angle table (omega ~ 1/r^2), deterministic in t
  const ss = s(0).start + 2.0;
  S.shr = t => easeInOut(prog(t, ss, ss + 4.8));
  S.rr = t => lerp(1, 0.28, S.shr(t));
  S.tab0 = sp.start; S.dt = 1 / 120; S.tab = [0];
  for (let t = S.tab0; t < sp.end + 1; t += S.dt) S.tab.push(S.tab[S.tab.length - 1] + 0.85 / Math.pow(S.rr(t), 2) * S.dt);
  S.theta = t => { const u = (t - S.tab0) / S.dt, i = clamp(Math.floor(u), 0, S.tab.length - 2); return lerp(S.tab[i], S.tab[i + 1], u - i); };
  const SP = (x, y) => v3(X.spin + x, y, 0);
  L.label('ice skater, from above', SP(S.sx, -2.6), { from: sp.start + 0.5, to: s(1).start, color: C.white, size: 32, anchor: 'below' });
  L.label('iron core, from above', SP(S.cx, -2.6), { from: sp.start + 0.5, to: s(2).start - 0.3, color: C.orange, size: 32, anchor: 'below' });
  L.label('arms pulled in: spins faster', SP(S.sx, 2.7), { from: s(0).start + 3.0, to: s(1).start - 0.2, color: C.yellow, size: 32, anchor: 'above' });
  L.label('smaller radius: faster spin', SP(S.cx, 2.6), { from: s(1).start + 0.2, to: s(2).start - 0.3, color: C.yellow, size: 32, anchor: 'above' });
  L.label('turns once an hour', SP(S.cx, 2.7), { from: sp.start + 0.4, to: s(0).start + 3.0, color: C.orange, size: 32, anchor: 'above' });
  L.label('hundreds of turns every second', SP(S.cx, -1.5), { from: s(3).start + 0.8, to: sp.end, color: C.yellow, size: 40, anchor: 'below' });
  L.formulaCard('P_{\\text{after}} = P_{\\text{before}}\\left(\\frac{\\textcolor{#FB923C}{R_{\\text{after}}}}{\\textcolor{#FB923C}{R_{\\text{before}}}}\\right)^{2}',
    { from: s(2).start - 0.1, to: s(3).start + 1.5, pos: 'top', size: 76, notes: ['assumed: the core turns once an hour', '$R$ falls 1000 fold, $P$ falls $10^6$ fold'] });

  // ================= BOUNCE =================
  S.bnc = new THREE.Group(); S.bnc.position.set(X.bnc, 0, 0); scene.add(S.bnc);
  S.Tb = o(1).start - 0.35;
  S.bShell = [[5.4, '#6D8BFF', 0.12], [4.3, '#9B7BFF', 0.13], [3.4, '#E879A8', 0.14], [2.6, '#F59E0B', 0.16]].map(([r, c, op]) => { const sh = shell(1, c, op); sh.r0 = r; S.bnc.add(sh); return sh; });
  S.bCore = ball(T_BLUE(), 1, 3); S.bGlow = L.glow('#9CC4FF', 1, 0.8); S.bGlow.renderOrder = 1; S.bnc.add(S.bGlow, S.bCore);
  S.bShock = shell(1, '#FFF4C8', 0.035); S.bnc.add(S.bShock);
  S.bFlash = L.glow('#FFFFFF', 1, 1); S.bFlash.renderOrder = 7; S.bnc.add(S.bFlash);
  S.bSN = L.glow('#FFE7A8', 1, 0.9); S.bSN.renderOrder = 2; S.bnc.add(S.bSN);
  const rb = L.rng(77);
  S.bnD = unitDirs(120, rb); S.bnP = Array.from({ length: 120 }, () => 0.6 + rb() * 0.9);
  S.bnu = [dots(120, NU, 0.3, 1), dots(120, NU, 0.22, 0.55)]; S.bnu.forEach(d => S.bnc.add(d));
  // galaxy
  S.gal = new THREE.Group(); S.gal.position.set(-12.5, 0.3, -1); S.gal.rotation.x = 1.05; S.gal.rotation.z = 0.3; S.bnc.add(S.gal);
  const gp = dots(900, '#CFE0FF', 0.26, 0.95), gr2 = L.rng(9);
  for (let i = 0; i < 900; i++) { const arm = i % 2, u = Math.pow(gr2(), 0.8), r = 0.3 + u * 6.2, a = u * 5.2 + arm * Math.PI + (gr2() - 0.5) * 0.5; gp.put(i, r * Math.cos(a) + (gr2() - 0.5) * 0.7, (gr2() - 0.5) * 0.25, r * Math.sin(a) + (gr2() - 0.5) * 0.7); }
  gp.commit(); S.gal.add(gp, L.glow('#FFE2A8', 7, 0.7), L.glow('#8FA8FF', 15, 0.18)); S.galP = gp;
  const BX = (x, y) => v3(X.bnc + x, y, 0);
  L.label('outer layers fall in', BX(4.6, 2.9), { from: o(0).start + 0.2, to: S.Tb - 0.2, color: C.orange, size: 32 });
  L.label('stiff neutron core', BX(0.9, -0.9), { from: o(0).start + 1.8, to: S.Tb + 0.1, color: C.white, size: 32 });
  L.label('shock wave', BX(7.2, 4.0), { from: S.Tb + 0.5, to: o(2).start, color: C.yellow, size: 36 });
  L.label('neutrinos', BX(-6.0, -3.6), { from: S.Tb + 0.6, to: o(2).start, color: C.yellow, size: 34, anchor: 'right' });
  L.label('one star: a supernova', BX(0, -3.2), { from: o(2).start + 0.2, to: o(2).end + 1.0, color: C.yellow, size: 36, anchor: 'below' });
  L.label('a whole galaxy', BX(-12.5, -5.2), { from: o(2).start + 1.4, to: o(2).end + 1.0, color: C.white, size: 36, anchor: 'below' });

  // remnant at X.rem
  S.rem = new THREE.Group(); S.rem.position.set(X.rem, 0, 0); scene.add(S.rem);
  S.nsGlow = L.glow('#9CC4FF', 1, 0.8); S.nsGlow.renderOrder = 1; S.nsBall = ball(T_BLUE(), 1, 3);
  S.bhBall = ball(T_BLACK(), 1, 4); S.bhHalo = L.glow('#FFB05A', 1, 0.0); S.bhHalo.renderOrder = 2;
  S.bhRing = L.glowLine(L.arcPoints(v3(), 1, 0, TAU, 96), { color: '#FFE2A8', width: 6, halo: 5, haloOpacity: 0.3 }); S.bhRing.renderOrder = 5;
  S.rem.add(S.nsGlow, S.nsBall, S.bhHalo, S.bhBall, S.bhRing);
  S.dia = L.glowLine([v3(-1.5, 2.2, 0), v3(1.5, 2.2, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25 });
  S.diaE = [-1.5, 1.5].map(x => L.glowLine([v3(x, 2.0, 0), v3(x, 2.4, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.25 }));
  S.rem.add(S.dia, ...S.diaE);
  S.rArr = []; for (let k = 0; k < 8; k++) { const a = arrowUnit(C.orange, 6); S.rem.add(a); S.rArr.push(a); }
  const RX = (x, y) => v3(X.rem + x, y, 0);
  L.label('neutron star', RX(2.0, 0.9), { from: o(3).start, to: o(4).start, color: C.white, size: 38 });
  L.label('about 10 km wide', RX(0, 2.45), { from: o(3).start + 0.5, to: o(4).start, color: C.purple, size: 34, anchor: 'above' });
  L.label('mass: about $1.4\\,M_\\odot$', RX(2.0, 0.2), { from: o(3).start + 1.8, to: o(4).start, color: C.orange, size: 36 });
  L.label('mass above $2$ to $3\\,M_\\odot$', RX(0, 2.9), { from: o(4).start, to: o(5).start, color: C.orange, size: 40, anchor: 'above' });
  L.label('neutrons give up', RX(3.1, -0.4), { from: o(4).start + 1.4, to: o(5).start + 0.4, color: C.white, size: 36 });
  L.label('black hole', RX(2.6, 0.0), { from: o(5).start + 0.6, to: bb.end, color: C.white, size: 44 });

  // ================= TRAP backdrop: Type Ia binary =================
  S.trap = new THREE.Group(); S.trap.position.set(X.trap, 0, 0); scene.add(S.trap);
  S.wd = ball(T_BLUE(), 0.9, 3); S.wd.position.set(2.6, 0, 0);
  S.wdG = L.glow('#9CC4FF', 3.2, 0.75); S.wdG.position.set(2.6, 0, 0);
  S.cmp = ball(T_RED(), 2.4, 3); S.cmp.position.set(-3.4, 0.2, 0);
  S.cmpG = L.glow('#F2784B', 5, 0.3); S.cmpG.position.set(-3.4, 0.2, -0.2);
  S.disc = L.glowLine(Array.from({ length: 65 }, (_, i) => v3(2.6 + 0.9 * Math.cos(i / 64 * TAU), -0.12 + 0.28 * Math.sin(i / 64 * TAU), 0.1)), { color: C.orange, width: 4, halo: 4, haloOpacity: 0.3 });
  S.trap.add(S.cmpG, S.cmp, S.wdG, S.wd, S.disc);
  S.st = dots(70, '#FFB27A', 0.2, 0.95); S.trap.add(S.st); S.stP = Array.from({ length: 70 }, (_, i) => i / 70);
  const TXf = (x, y) => v3(X.trap + x, y, 0);
  L.label('companion star', TXf(-4.9, 0.2), { from: tb.start + 0.2, to: tb.end - 0.1, color: C.white, size: 32, anchor: 'right' });
  L.label('white dwarf', TXf(3.7, 0.0), { from: tb.start + 0.2, to: tb.end - 0.1, color: C.white, size: 32, anchor: 'left' });
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.55, to: tb.end - 0.1,
    right: { label: 'Type Ia: white dwarf', tex: '\\text{no hydrogen lines}', note: 'white dwarf fed by a companion' },
    wrong: { label: 'Type Ia: collapsing giant', tex: '\\text{core collapse}', note: 'that is Type II (has hydrogen)' },
    why: 'Hydrogen lines mean a collapsing massive star. No hydrogen means a white dwarf.' });

  // ================= SUMMARY =================
  S.end = new THREE.Group(); S.end.position.set(X.end, 0, 0); scene.add(S.end);
  S.eBall = ball(T_BLUE(), 1, 3); S.eBall.position.set(3.8, 0.1, 0); S.eBall.scale.setScalar(0.9);
  S.eG = L.glow('#9CC4FF', 3.6, 0.8); S.eG.position.set(3.8, 0.1, 0);
  S.eRings = [0, 1, 2].map(() => { const r = L.glowLine(L.arcPoints(v3(), 1, 0, TAU, 96), { color: C.yellow, width: 5, halo: 4, haloOpacity: 0.25 }); r.position.set(3.8, 0.1, 0); return r; });
  S.end.add(S.eG, S.eBall, ...S.eRings);
  L.label('neutron star, 10 km', v3(X.end + 3.8, -1.3, 0), { from: sb.start + 0.6, to: Infinity, color: C.white, size: 32, anchor: 'below', cls: 'chip' });
  L.bigText([{ html: 'When electrons <span class="c-te">give up</span>,', at: sb.start + 0.5 },
    { html: 'the core falls to the size of a <span class="c-or">city</span>...', at: sn('end', 0).start + 2.0 },
    { html: 'and the star <span class="c-ye">explodes</span>.', at: sn('end', 0).start + 4.0 }],
    { from: sb.start + 0.2, css: { left: '110px', top: '330px' }, size: 68 });

  // ================= camera =================
  const K = (t, pos, look, ease, fov = 40) => ({ t, pos, look, fov, ease });
  S.cam = camPath([
    K(0, [0.4, 1.4, 27], [0, 0.6, 0]), K(h(1).start - 0.01, [-0.2, 1.0, 19.5], [0, 0.4, 0]),
    K(h(1).start, [0.8, 0.5, 10.5], [0, 0, 0], 'cut'), K(h(2).start - 0.01, [0, 0.3, 9], [0, 0, 0]),
    K(h(2).start, [0.3, 0.2, 6.2], [0, 0, 0], 'cut'), K(hb.end - 0.01, [0, 0.1, 5.0], [0.1, 0, 0]),
    K(pb.start, [X.push + 1, 0.5, 15.5], [X.push, 0.3, 0], 'cut'), K(p(2).start - 0.01, [X.push - 0.6, 0.3, 13.5], [X.push, 0.2, 0]),
    K(p(2).start, [X.push + 2.4, 0.4, 19], [X.push + 2.2, 0.2, 0], 'cut'), K(pb.end, [X.push + 1.8, 0.2, 17], [X.push + 1.8, 0.2, 0]),
    K(fb.start, [X.fall + 0.2, 0.3, 17.5], [X.fall, -0.5, 0], 'cut'), K(f(1).start - 0.21, [X.fall - 0.4, 0.2, 14.5], [X.fall, -0.6, 0]),
    K(f(1).start - 0.2, [X.part + 0.3, 0.3, 11.5], [X.part, 0, 0], 'cut'), K(f(2).start, [X.part - 0.3, 0.2, 9.5], [X.part, 0, 0]),
    K(f(3).start - 0.3, [X.part, 0.1, 7.0], [X.part, 0, 0]),
    K(f(3).start - 0.29, [X.dens + 0.2, 0.4, 15.5], [X.dens + 0.4, 0.4, 0], 'cut'), K(fb.end, [X.dens + 0.8, 0.5, 12.8], [X.dens + 0.9, 0.4, 0]),
    K(sp.start, [X.spin, 0.3, 17.5], [X.spin, 0, 0], 'cut'), K(s(1).start - 0.01, [X.spin + 0.6, 0.2, 14.5], [X.spin + 0.5, 0, 0]),
    K(s(1).start, [X.spin + 3.7, 0.2, 9.5], [X.spin + 3.7, 0, 0], 'cut'), K(s(2).start - 0.11, [X.spin + 3.2, 0.1, 8.2], [X.spin + 3.4, 0, 0]),
    K(s(2).start - 0.1, [X.spin, 2.0, 12.5], [X.spin, 2.0, 0], 'cut'), K(s(3).start - 0.01, [X.spin + 0.3, 1.9, 11.8], [X.spin + 0.2, 1.9, 0]),
    K(s(3).start, [X.spin + 3.0, 0.0, 9.5], [X.spin + 3.0, -0.1, 0], 'cut'), K(sp.end, [X.spin + 3.2, -0.1, 7.8], [X.spin + 3.0, -0.1, 0]),
    K(bb.start, [X.bnc, 0.5, 17], [X.bnc, 0, 0], 'cut'), K(S.Tb - 0.01, [X.bnc, 0.3, 12.5], [X.bnc, 0, 0]),
    K(S.Tb, [X.bnc + 1, 0.6, 20], [X.bnc, 0, 0], 'cut'), K(o(2).start - 0.5, [X.bnc, 0.4, 24], [X.bnc, 0, 0]),
    K(o(2).start - 0.4, [X.bnc - 5, 0.8, 33], [X.bnc - 5, 0, 0], 'cut'), K(o(3).start - 0.02, [X.bnc - 4, 0.6, 30], [X.bnc - 5, 0, 0]),
    K(o(3).start, [X.rem - 1, 0.4, 11.5], [X.rem + 0.4, -0.3, 0], 'cut'), K(o(4).start - 0.01, [X.rem + 0.6, 0.3, 10.5], [X.rem + 0.5, -0.2, 0]),
    K(o(4).start, [X.rem - 0.6, 0.4, 12.5], [X.rem + 0.6, 0.1, 0], 'cut'), K(bb.end, [X.rem + 0.4, 0.2, 10.5], [X.rem + 0.8, 0.1, 0]),
    K(tb.start, [X.trap - 0.3, 2.6, 15], [X.trap - 0.2, 2.6, 0], 'cut'), K(tb.end, [X.trap + 0.4, 2.4, 13.5], [X.trap + 0.3, 2.5, 0]),
    K(sb.start, [X.end + 1.0, 0.2, 10.5], [X.end + 0.6, 0, 0], 'cut'), K(sb.end, [X.end + 0.6, 0, 9.6], [X.end + 0.6, 0, 0]),
  ]);
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  const b = id => T.beat(id), sn = (id, i) => T.sent(id, i);
  const hb = b('hook'), pb = b('push'), fb = b('fall'), sp = b('spin'), bb = b('bounce'), tb = b('trap'), sb = b('end');
  const h = i => sn('hook', i), p = i => sn('push', i), f = i => sn('fall', i), s = i => sn('spin', i), o = i => sn('bounce', i);
  applyCam(camera, S.cam(t), t, 0.025);
  S.stars.position.copy(camera.position); S.neb.position.set(camera.position.x, camera.position.y, 0);
  ctx.scene.children.forEach(q => q.update && q.update(t));
  const inW = (a, z) => t >= a - 0.01 && t < z + 0.3;

  // ---------- hook
  S.hook.visible = t < hb.end + 0.2;
  if (S.hook.visible) {
    const shO = t < 6.5 ? 1 : lerp(0.22, 0.08, smooth(prog(t, 8.8, 10.0)));
    S.onion.forEach((sh, i) => { sh.setO(shO * (0.8 + 0.2 * Math.sin(t * 0.8 + i))); sh.rotation.y = t * (0.05 + 0.03 * i); sh.rotation.x = 0.35; });
    const r = lerp(1.5, 0.07, easeInOut(prog(t, 9.6, 11.5)));
    const pulse = 1 + 0.025 * Math.sin(t * 3.2);
    S.hCore.setR(r * pulse, 1 + 0.5 * prog(t, 9.6, 11.5));
    S.hRing.setOpacity(fade(t, h(2).start - 0.2, 12.2, 0.4));
    const fl = t > 11.5 ? Math.exp(-(t - 11.5) * 2.6) : 0;
    S.hFlash.visible = fl > 0.01; S.hFlash.scale.setScalar(0.5 + 8 * fl); S.hFlash.material.opacity = fl;
  }

  // ---------- push
  S.push.visible = inW(pb.start, pb.end);
  if (S.push.visible) {
    const R = 2.2 - 0.75 * easeIn(prog(t, 23.3, 26.0));
    S.pDisc.scale.setScalar(2 * R); S.pGlow.scale.setScalar(R * 4.5); S.pRim.scale.setScalar(R);
    const tS = smooth(prog(t, 16.2, 17.2)) * (1 - 0.7 * smooth(prog(t, 22.3, 23.5)));
    const oS = smooth(prog(t, 15.4, 16.5)) * (1 + 0.85 * smooth(prog(t, 22.4, 24.6)));
    const dO = smooth(prog(t, 13.7, 14.6));
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      place(S.pT[k], 2.5 * Math.cos(a), 2.5 * Math.sin(a), a, 1.2 * tS * (R > 2 ? 1 : 0.8));
      const a2 = a + Math.PI / 8;
      place(S.pO[k], 5.0 * Math.cos(a2), 5.0 * Math.sin(a2), a2 + Math.PI, 1.2 * oS);
    }
    const amp = 0.2 * (0.35 + 0.65 * tS) * 1;
    const D = S.pDots;
    for (let i = 0; i < D.N; i++) {
      const bp = S.pBase[i], w = 3 + (i % 5), ph = i * 1.7;
      D.put(i, bp[0] * R * 0.92 + Math.sin(t * w + ph) * amp, bp[1] * R * 0.92 + Math.sin(t * (w + 1.3) + ph * 1.3) * amp, bp[2] * R * 0.92 + Math.cos(t * w + ph) * amp * 0.5);
    }
    D.commit(); D.setO(dO);
    const mass = lerp(0.3, 0.8, easeInOut(prog(t, 20.3, 23.5)));
    S.gFill.draw(smooth(prog(t, 19.9, 20.6)) * mass);
    L.fadeGroup(S.gBack, fade(t, 19.9, pb.end + 0.3, 0.4)); S.gTick.setOpacity(fade(t, 19.9, pb.end + 0.3, 0.4));
    S.gFill.setOpacity(fade(t, 19.9, pb.end + 0.3, 0.4));
  }

  // ---------- fall
  const fOn = t >= fb.start - 0.01 && t < f(1).start - 0.2;
  S.fall.visible = fOn;
  if (fOn) {
    const q = prog(t, 27.0, 30.6), lg = 4 - 3 * Math.pow(q, 1.8);
    const r = 0.12 + 1.7 * (lg - 1) / 3;
    S.fCore.setR(r, 1 + 1.2 * q);
    S.fMark.position.set(S.xAt(lg), S.rulerY, 0.1); S.fMark.scale.setScalar(0.7 + 0.2 * Math.sin(t * 5));
    const aO = fade(t, 27.0, 30.7, 0.3);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; place(S.fArr[k], (r + 1.9) * Math.cos(a), 0.9 + (r + 1.9) * Math.sin(a), a + Math.PI, 0.95 * aO); }
    const fl = t > 30.6 ? Math.exp(-(t - 30.6) * 3.5) : 0;
    S.fFlash.visible = fl > 0.01; S.fFlash.scale.setScalar(0.5 + 6 * fl); S.fFlash.material.opacity = fl;
  }
  const pOn = t >= f(1).start - 0.21 && t < f(3).start - 0.29;
  S.part.visible = pOn;
  if (pOn) {
    const t0 = f(1).start - 0.2, q = easeInOut(prog(t, t0 + 0.8, t0 + 3.2));
    const N = S.pe.N, eO = fade(t, t0, 1e9, 0.4) * (1 - smooth(prog(q, 0.82, 1)));
    for (let i = 0; i < N; i++) {
      const c = S.pc[i], o0 = S.po[i], j = Math.sin(t * 4 + S.pph[i]) * 0.07;
      const off = (1 - q) * 0.95 + 0.0;
      const cx = c[0] + j, cy = c[1] + Math.cos(t * 3 + S.pph[i]) * 0.07, cz = c[2];
      S.pe.put(i, cx + o0[0] * off, cy + o0[1] * off, cz + o0[2] * off);
      S.pp.put(i, cx - o0[0] * off, cy - o0[1] * off, cz - o0[2] * off);
      S.pn.put(i, cx, cy, cz);
    }
    S.pe.commit(); S.pp.commit(); S.pn.commit();
    S.pe.setO(eO); S.pp.setO(eO); S.pn.setO(smooth(prog(q, 0.8, 1)) * fade(t, t0, 1e9, 0.4));
    const comp = smooth(prog(t, f(2).start - 0.1, f(2).end - 0.2));
    S.pn.scale.setScalar(lerp(1, 0.42, comp)); S.pn.material.size = lerp(0.5, 0.62, comp);
    const mf = Math.exp(-Math.pow((q - 0.9) * 7, 2)) * smooth(prog(q, 0.5, 0.85));
    S.pFlash.scale.setScalar(2 + 6 * mf); S.pFlash.material.opacity = 0.5 * mf;
    // neutrinos
    const nuO = smooth(prog(t, t0 + 3.2, t0 + 3.8)) * (1 - smooth(prog(t, f(2).start, f(2).start + 1.2)));
    S.nu.forEach((d, li) => {
      for (let i = 0; i < d.N; i++) {
        const dir = S.nuD[i], rr = 0.3 + (((t - t0) * (4 + 3 * S.nuP[i]) + S.nuP[i] * 9) % 9) - li * 0.45;
        const rv = Math.max(rr, 0.05); d.put(i, dir[0] * rv, dir[1] * rv, dir[2] * rv);
      }
      d.commit(); d.setO(nuO);
    });
  }
  const dOn = t >= f(3).start - 0.3 && t < fb.end + 0.3;
  S.dens.visible = dOn;
  if (dOn) {
    S.cube.rotation.y = 0.5 + t * 0.7; S.cube.rotation.x = 0.45 + Math.sin(t * 0.6) * 0.15;
    const cr = S.crowd.children;
    cr.forEach((pr, i) => { pr.position.y += 0; });
    S.crowd.visible = true;
    S.crowd.position.y = 0.05 * Math.sin(t * 1.2);
    L.fadeGroup(S.crowd, fade(t, f(3).start + 0.4, fb.end + 0.3, 0.6));
  }

  // ---------- spin
  const spOn = t >= sp.start - 0.01 && t < sp.end + 0.3;
  S.spin.visible = spOn;
  if (spOn) {
    S.spGlow.material.opacity = 0.42 * fade(t, s(2).start - 0.1, s(3).start + 1.5, 0.4);
    const th = S.theta(t), rr = S.rr(t);
    const ra = 2.0 * rr, cR = 1.7 * rr;
    S.sBody.scale.setScalar(0.7);
    for (let k = 0; k < 2; k++) {
      const a = th + k * Math.PI, hx = S.sx + ra * Math.cos(a), hy = ra * Math.sin(a);
      S.sArm[k].setPoints([v3(S.sx, 0, 0.05), v3(hx, hy, 0.05)]);
      S.sHand[k].position.set(hx, hy, 0.1);
    }
    S.sRing.position.set(S.sx, 0, 0); S.sRing.scale.set(ra, ra, 1);
    S.cDisc.setR(cR, 0.8 + 0.3 * (1 - rr));
    const mr = cR * 0.8, mz = 0.2;
    S.cMark.forEach((g, i) => { const a = th - i * Math.min(0.2, 0.012 * (1 / rr) ** 2 * 0.5 + 0.03); g.position.set(S.cx + mr * Math.cos(a), mr * Math.sin(a), mz + 0.3); });
    S.cSpoke.setPoints([v3(S.cx, 0, 0.25), v3(S.cx + mr * Math.cos(th), mr * Math.sin(th), 0.25)]);
  }

  // ---------- bounce
  const bnOn = t >= bb.start - 0.01 && t < o(3).start - 0.02;
  S.bnc.visible = bnOn;
  if (bnOn) {
    const Tb = S.Tb, tt = t - Tb;
    S.bShell.forEach((sh, k) => {
      let r, op;
      if (t < Tb) { r = lerp(sh.r0, 0.55, easeIn(prog(t, bb.start + 0.5 + 0.18 * k, Tb))); op = 0.5; }
      else { r = 0.55 + (3.2 + 1.2 * k) * tt + 0.15 * tt * tt * 0; op = 0.4 * (1 - smooth(prog(t, Tb + 0.3 + 0.2 * k, Tb + 3.0))); }
      sh.setS(Math.max(r, 0.01)); sh.setO(op); sh.rotation.y = t * 0.1;
    });
    { const gs = smooth(prog(t, o(2).start - 0.5, o(2).start + 1.2)); S.bCore.scale.setScalar(0.95 + 1.0 * gs); S.bGlow.scale.setScalar(3.2 + 5 * gs); }
    S.bCore.visible = S.bGlow.visible = t < o(2).start + 3;
    const sk = t >= Tb ? 1 : 0;
    const sr = 0.5 + 15 * easeOut(prog(t, Tb, Tb + 5.5));
    S.bShock.setS(sr); S.bShock.setO(sk * (1 - smooth(prog(t, Tb + 2.0, Tb + 4.5))));
    const fl = t >= Tb ? Math.exp(-tt * 1.6) : 0;
    S.bFlash.visible = fl > 0.01; S.bFlash.scale.setScalar(2 + 12 * fl); S.bFlash.material.opacity = Math.min(1, fl * 1.2);
    const snO = t >= Tb ? Math.min(smooth(prog(t, Tb + 0.8, Tb + 3.5)), 1) * (1 - 0.55 * smooth(prog(t, o(2).start + 1.5, o(3).start))) : 0;
    S.bSN.visible = snO > 0.01; S.bSN.scale.setScalar(7 + 6 * smooth(prog(t, Tb, o(2).start))); S.bSN.material.opacity = (0.4 + 0.35 * smooth(prog(t, o(2).start - 0.5, o(2).start + 1.2))) * snO;
    S.bnu.forEach((d, li) => {
      for (let i = 0; i < d.N; i++) { const dir = S.bnD[i], rv = Math.max(0, tt) * (7 + 8 * S.bnP[i]) - li * 0.5; const q = Math.max(rv, 0.05); d.put(i, dir[0] * q, dir[1] * q, dir[2] * q); }
      d.commit(); d.setO(t >= Tb ? 1 - smooth(prog(t, Tb + 3.0, Tb + 5.5)) : 0);
    });
    S.gal.visible = t > o(2).start - 0.3;
    S.galP.material.opacity = 0.95 * fade(t, o(2).start + 0.3, o(3).start - 0.1, 0.8);
    S.gal.children.forEach(c => { if (c.isSprite) c.material.opacity = (c.scale.x > 10 ? 0.18 : 0.7) * fade(t, o(2).start + 0.3, o(3).start - 0.1, 0.8); });
    S.gal.rotation.y = t * 0.12;
  }
  const remOn = t >= o(3).start - 0.01 && t < bb.end + 0.3;
  S.rem.visible = remOn;
  if (remOn) {
    const R0 = 1.4, to4 = o(4).start, to5 = o(5).start + 0.1;
    const sq = easeIn(prog(t, to4 + 0.8, to5));
    const R = R0 * (1 - 0.18 * sq) * (1 + 0.012 * Math.sin(t * 5));
    const bh = smooth(prog(t, to5, to5 + 0.6));
    S.nsBall.scale.setScalar(2 * R); S.nsBall.visible = bh < 0.98; S.nsBall.material.opacity = 1 - bh;
    S.nsGlow.scale.setScalar(R * 5 * (1 - 0.5 * bh)); S.nsGlow.material.opacity = 0.55 * (1 - bh);
    S.bhBall.scale.setScalar(2 * R); S.bhBall.visible = bh > 0.02; S.bhBall.material.opacity = bh;
    S.bhRing.scale.set(R * 1.12, R * 1.12, 1); S.bhRing.setOpacity(bh);
    S.bhHalo.scale.setScalar(R * 5.2); S.bhHalo.material.opacity = 0.55 * bh;
    const dO = fade(t, o(3).start + 0.4, to4, 0.35);
    S.dia.setOpacity(dO); S.diaE.forEach(e => e.setOpacity(dO));
    S.dia.scale.set(1, 1, 1);
    const gO = fade(t, to4 + 0.2, to5 + 0.1, 0.4);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; place(S.rArr[k], (R + 1.3) * Math.cos(a), (R + 1.3) * Math.sin(a), a + Math.PI, (0.45 + 0.4 * sq) * gO); }
  }

  // ---------- trap backdrop
  const trOn = t >= tb.start - 0.01 && t < tb.end + 0.3;
  S.trap.visible = trOn;
  if (trOn) {
    S.stP.forEach((u0, i) => {
      const u = ((u0 + (t - tb.start) * 0.22) % 1);
      const x = lerp(-1.7, 2.3, u), y = 0.45 * Math.sin(u * Math.PI) * (i % 2 ? 1 : 0.6) - 0.1 * u + Math.sin(i * 7.1) * 0.25 * (1 - u);
      S.st.put(i, x, y + Math.sin(i * 3.3) * 0.12 * (1 - u), 0.15);
    });
    S.st.commit();
    S.wdG.material.opacity = 0.7 + 0.1 * Math.sin(t * 2);
  }

  // ---------- summary
  const eOn = t >= sb.start - 0.01;
  S.end.visible = eOn;
  if (eOn) {
    const u = t - sb.start;
    S.eG.scale.setScalar(3.6 + 0.4 * Math.sin(u * 3));
    S.eRings.forEach((r, k) => {
      const q = ((u * 0.45 + k / 3) % 1), sc = 0.6 + q * 6.5;
      r.scale.set(sc, sc, 1); r.setOpacity((1 - q) * 0.5 * smooth(prog(u, 0.2, 1.0)));
    });
  }
}
