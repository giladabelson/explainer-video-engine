// MOND (unit 4, c6): galaxy edge too fast -> tiny accelerations -> new rule below a0 -> flat curve -> twist -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const V0 = 2.4, RC = 2.4, RE = 8.6, TILT = 0.55;
let S = {};

function arrow(a, b, color, width = 6, head = 0.4) {
  const g = new THREE.Group();
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const back = b.clone().sub(d.clone().multiplyScalar(head));
  g.add(L.glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 }));
  g.add(L.glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 }));
  return g;
}
function setArrow(g, a, b, head = 0.4) {
  const d = b.clone().sub(a).normalize(), n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const back = b.clone().sub(d.clone().multiplyScalar(head));
  g.children[0].setPoints([a, b]);
  g.children[1].setPoints([back.clone().add(n), b, back.clone().sub(n)]);
}
function disc(r, color, op = 1) {
  return new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
}
function rect(x0, x1, y0, y1, color, op) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.1); return m;
}
function dotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
const speed = r => V0 * Math.min(1, r / RC);               // flat rotation curve, solid-body core
const omega = r => speed(r) / Math.max(r, 0.05);
const gp = (r, ph, X = 0) => v3(X + r * Math.cos(ph), TILT * r * Math.sin(ph), 0);

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 0.85;
  scene.add(L.starfield(2600, 140, 11));
  S.neb = L.nebula(5, 7, 50); scene.add(S.neb);
  const hb = b('hook'), sb_ = b('scale'), ub = b('rule'), rb = b('result'), wb = b('twist'), tb = b('trap'), eb = b('end');
  const hs = hb.sentences, ss = sb_.sentences, us = ub.sentences, rs = rb.sentences, ws = wb.sentences;

  // ---------- galaxy (origin)
  const rnd = L.rng(21), N = 2400;
  S.gr = new Float32Array(N); S.gp0 = new Float32Array(N);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const cA = new THREE.Color('#FFE2B0'), cB = new THREE.Color('#9DC4FF');
  for (let i = 0; i < N; i++) {
    const u = rnd(); const r = 0.4 + (-Math.log(1 - u * 0.97)) * 2.6;
    S.gr[i] = Math.min(r, RE + 0.2); S.gp0[i] = rnd() * 6.2832;
    const c = cA.clone().lerp(cB, clamp(S.gr[i] / 9)); col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  S.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.3, map: dotTex(), vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  S.pts.frustumCulled = false; scene.add(S.pts); S.N = N;
  S.core = L.glow('#FFD9A0', 5, 0.28); scene.add(S.core);
  S.core2 = L.glow('#FFFFFF', 2.2, 0.6); scene.add(S.core2);
  S.disk = L.glow('#6D8FE0', 22, 0.06); S.disk.scale.set(22, 22 * TILT * 1.2, 1); scene.add(S.disk);
  S.halo = L.glow('#9B8CF0', 40, 0.5); S.halo.scale.set(32, 26, 1); S.halo.position.z = -1; scene.add(S.halo);
  S.haloRing = L.glowLine(L.arcPoints(v3(0, 0, 0), 15, 0, 6.2832, 120).map(p => v3(p.x * 1.15, p.y * 0.9, 0)), { color: '#B3A6FF', width: 3, halo: 3, haloOpacity: 0.15, dashed: true });
  scene.add(S.haloRing);
  // highlighted edge star + velocity arrow
  S.es = L.glow(C.orange, 1.4, 1); scene.add(S.es);
  S.es2 = L.glow('#FFFFFF', 0.5, 1); scene.add(S.es2);
  S.ev = arrow(v3(0, 0, 0), v3(1, 0, 0), C.orange, 7, 0.5); scene.add(S.ev);
  S.trail = []; for (let k = 0; k < 14; k++) { const g = L.glow(C.orange, 0.7 * (1 - k / 16), 0.5 * (1 - k / 14)); scene.add(g); S.trail.push(g); }
  S.ph0 = -0.55; S.esPh = t => S.ph0 + omega(RE) * t; S.esP = t => gp(RE, S.esPh(t));
  // the Sun in the galaxy (smaller radius), tiny acceleration arrow toward the center
  S.sunR = 5.6; S.sunPh = t => 0.9 + omega(S.sunR) * t; S.sunP = t => gp(S.sunR, S.sunPh(t));
  S.sun = L.glow(C.yellow, 1.3, 1); S.sun2 = L.glow('#FFFFFF', 0.45, 1); scene.add(S.sun, S.sun2);
  S.sunA = arrow(v3(0, 0, 0), v3(0.5, 0, 0), C.yellow, 6, 0.3); scene.add(S.sunA);
  S.sunRing = L.glowLine(L.arcPoints(v3(0, 0, 0), S.sunR, 0, 6.2832, 120).map(p => v3(p.x, p.y * TILT, 0)), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.15, dashed: true });
  scene.add(S.sunRing);

  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: hs[0].end + 0.3 });
  L.label('edge stars: too fast!', () => S.esP(S.t).clone().add(v3(1.3, -0.2, 0)), { from: 1.9, to: 5.0, color: C.orange, size: 36, anchor: 'left' });
  L.label('invisible matter?', v3(0, 6.7, 0), { from: hs[1].start + 0.2, to: hs[2].start - 0.2, color: '#CDBFFF', size: 38, anchor: 'above' });
  L.label('$F = ma$ is wrong?', v3(0, 6.8, 0), { from: hs[2].start + 1.0, to: hs[3].start - 0.1, color: C.white, size: 46, anchor: 'above' });
  L.label('Milgrom', v3(-6.4, 4.0, 0), { from: hs[3].start + 0.5, to: hb.end - 0.2, color: C.yellow, size: 40, anchor: 'right' });
  L.label('Bekenstein', v3(6.4, 4.0, 0), { from: hs[3].start + 2.0, to: hb.end - 0.2, color: C.yellow, size: 40 });
  L.label('Israeli physicists', v3(0, 6.4, 0), { from: hs[3].start + 0.3, to: hb.end - 0.2, color: C.white, size: 40, anchor: 'above' });

  // ---------- Earth around the Sun (X=40)
  const EX = 40; S.EX = EX; S.eg = new THREE.Group(); scene.add(S.eg);
  const sunBody = disc(1.15, '#FFB45A'); sunBody.position.z = 0.02; S.eg.add(sunBody);
  S.eg.add(L.glow('#FFC878', 5.5, 0.9));
  S.eorb = L.glowLine(L.arcPoints(v3(0, 0, 0), 5.2, 0, 6.2832, 120), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.15, dashed: true }); S.eg.add(S.eorb);
  S.earthG = new THREE.Group(); S.earthG.add(disc(0.5, '#2E78C8'), L.glow(C.teal, 2.0, 0.55)); S.eg.add(S.earthG);
  S.eA = arrow(v3(0, 0, 0), v3(1, 0, 0), C.yellow, 8, 0.5); S.eg.add(S.eA);
  S.eg.position.set(EX, 0, 0);
  S.eP = t => { const a = 0.6 + 0.55 * t; return v3(5.2 * Math.cos(a), 5.2 * Math.sin(a), 0.05); };
  L.label('Earth', () => S.eP(S.t).clone().add(v3(EX, 0, 0)).add(v3(0.9, -0.2, 0)), { from: ss[0].start + 0.5, to: ss[0].end, color: C.teal, size: 36 });
  L.label('Sun', v3(EX, -1.9, 0), { from: ss[0].start + 0.5, to: ss[0].end, color: C.orange, size: 34, anchor: 'center' });
  L.label('pull toward the Sun', () => { const p = S.eP(S.t); return v3(EX + p.x * 0.45, p.y * 0.45 + 0.9, 0); }, { from: ss[0].start + 2.0, to: ss[0].end, color: C.yellow, size: 30, anchor: 'above' });
  L.label('$a \\approx 0.6\\ \\mathrm{cm/s^2}$', v3(EX, 7.3, 0), { from: ss[0].start + 3.2, to: ss[0].end, color: C.yellow, size: 46, anchor: 'above' });
  L.label('Sun', () => S.sunP(S.t).clone().add(v3(0.6, -0.3, 0)), { from: ss[1].start + 0.2, to: ss[1].start + 4.2, color: C.yellow, size: 34, anchor: 'left' });
  L.label('galactic center', v3(0, -2.2, 0), { from: ss[1].start + 0.2, to: ss[1].start + 4.2, color: C.white, size: 30, anchor: 'below' });
  L.label('tiny pull', () => S.sunP(S.t).clone().add(v3(-1.1, 0.7, 0)), { from: ss[1].start + 1.5, to: ss[1].start + 4.4, color: C.yellow, size: 34, anchor: 'above' });

  // ---------- log ruler (X=80)
  const RX = 80, xr = a => RX + (Math.log10(a) + 4.5) * 1.4; S.xr = xr;
  S.ruler = new THREE.Group(); scene.add(S.ruler);
  S.ruler.add(L.glowLine([v3(xr(1e-10), 0, 0), v3(xr(10), 0, 0)], { color: C.white, width: 5, halo: 3, haloOpacity: 0.2 }));
  for (let k = -10; k <= 1; k++) S.ruler.add(L.glowLine([v3(xr(10 ** k), -0.25, 0), v3(xr(10 ** k), 0.25, 0)], { color: C.white, width: 4, halo: 2, haloOpacity: 0.15 }));
  for (let k = -10; k <= 1; k += 2) L.label(`$10^{${k}}$`, v3(xr(10 ** k), -0.4, 0), { from: ss[2].start - 1.8, to: us[2].start - 0.1, color: C.white, size: 38, anchor: 'below' });
  L.label('acceleration $a$ in cm/s$^2$ (log scale)', v3(RX, -3.4, 0), { from: ss[2].start - 1.6, to: ss[2].end, color: C.white, size: 32, anchor: 'below' });
  S.mE = arrow(v3(xr(0.6), 3.0, 0), v3(xr(0.6), 0.35, 0), C.yellow, 8, 0.5); S.mS = arrow(v3(xr(2.2e-8), 3.0, 0), v3(xr(2.2e-8), 0.35, 0), C.yellow, 8, 0.5);
  S.ruler.add(S.mE, S.mS);
  S.solar = rect(xr(1e-3), xr(10), -0.9, 0.9, C.teal, 0.12); S.ruler.add(S.solar);
  S.solarFrame = L.glowLine([v3(xr(1e-3), 0.9, 0), v3(xr(10), 0.9, 0), v3(xr(10), -0.9, 0), v3(xr(1e-3), -0.9, 0), v3(xr(1e-3), 0.9, 0)], { color: C.teal, width: 3, halo: 3, haloOpacity: 0.18 }); S.ruler.add(S.solarFrame);
  S.bracket = L.glowLine([v3(xr(2.2e-8), 4.7, 0), v3(xr(0.6), 4.7, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.2 }); S.ruler.add(S.bracket);
  const rl = ss[2].start - 1.6; S.rl = rl;
  L.label('Sun around the galaxy', v3(xr(2.2e-8), 3.15, 0), { from: rl + 1.0, to: ss[2].end, color: C.yellow, size: 32, anchor: 'above', dx: 20 });
  L.label('Earth around the Sun', v3(xr(0.6), 3.15, 0), { from: rl + 0.3, to: ss[2].end, color: C.yellow, size: 32, anchor: 'above', dx: -20 });
  L.label('tens of millions of times smaller', v3((xr(2.2e-8) + xr(0.6)) / 2, 4.8, 0), { from: rl + 1.8, to: ss[2].end, color: C.purple, size: 34, anchor: 'above' });
  L.label('Newton tested only here', v3(xr(0.03), -1.9, 0), { from: ss[2].start + 0.2, to: ss[2].end, color: C.teal, size: 34, anchor: 'below' });
  // rule beat: a0 line and the low-acceleration zone
  S.a0line = L.glowLine([v3(xr(1e-8), -1.6, 0), v3(xr(1e-8), 2.6, 0)], { color: C.yellow, width: 5, halo: 3, haloOpacity: 0.25, dashed: true }); scene.add(S.a0line);
  S.zone = rect(xr(1e-10) - 0.4, xr(1e-8), -0.9, 0.9, C.orange, 0.22); scene.add(S.zone);
  L.label('$a_0$', v3(xr(1e-8), 2.7, 0), { from: us[0].start + 0.3, to: us[2].start + 0.2, color: C.yellow, size: 52, anchor: 'above' });
  L.label('below $a_0$: the second law changes', v3(xr(1e-8) - 1.2, 1.2, 0), { from: us[0].start + 0.6, to: us[2].start - 0.1, color: C.orange, size: 36, anchor: 'right', dy: -10 });
  L.label('new rule here', v3(xr(1e-9), -0.9, 0), { from: us[0].start + 2.4, to: us[1].end + 0.3, color: C.orange, size: 34, anchor: 'below', dy: 6 });
  L.label('one fixed number', v3(xr(1e-8) + 0.9, 1.9, 0), { from: us[1].start + 0.2, to: us[2].start - 0.1, color: C.white, size: 34, anchor: 'left' });
  L.label('tuned to fit rotation curves', v3(xr(1e-8) + 0.9, 1.3, 0), { from: us[1].start + 1.2, to: us[2].start - 0.1, color: C.teal, size: 34, anchor: 'left' });
  L.formulaCard('F = \\frac{m\\,a^{2}}{a_0} \\quad (a \\ll a_0)', { from: us[2].start + 0.3, to: ub.end - 0.1, pos: 'center', size: 92,
    notes: ['$a_0 \\approx 10^{-8}\\ \\mathrm{cm/s^2}$', 'below $a_0$ only'] });

  // ---------- orbit diagram (X=120)
  const OX = 120; S.OX = OX; S.og = new THREE.Group(); S.og.position.set(OX, 0, 0); scene.add(S.og);
  const M = disc(0.9, '#FFB45A'); S.og.add(M); S.og.add(L.glow(C.orange, 4.5, 0.85));
  S.og.add(L.glowLine(L.arcPoints(v3(0, 0, 0), 4.6, 0, 6.2832, 120), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.15, dashed: true }));
  S.ost = L.glow(C.orange, 1.3, 1); S.ost2 = L.glow('#FFFFFF', 0.45, 1); S.og.add(S.ost, S.ost2);
  S.oV = arrow(v3(0, 0, 0), v3(1, 0, 0), C.orange, 7, 0.45); S.oA = arrow(v3(0, 0, 0), v3(1, 0, 0), C.yellow, 8, 0.45); S.og.add(S.oV, S.oA);
  S.orad = L.glowLine([v3(0, 0, 0), v3(4.6, 0, 0)], { color: C.purple, width: 6, halo: 3, haloOpacity: 0.25 }); S.og.add(S.orad);
  S.oPh = t => 0.3 + 0.28 * (t - rb.start);
  const sp = t => { const a = S.oPh(t); return v3(4.6 * Math.cos(a), 4.6 * Math.sin(a), 0); };
  S.oSp = sp;
  L.label('mass $M$', v3(OX, -1.3, 0), { from: rs[0].start + 0.2, to: rs[1].start - 0.1, color: C.orange, size: 34, anchor: 'below' });
  L.label('a star', () => sp(S.t).clone().add(v3(OX + 0.7, 0.7, 0)), { from: rs[0].start + 0.2, to: rs[1].start - 0.2, color: C.orange, size: 32 });
  L.label('speed $v$', () => { const p = sp(S.t); return v3(OX + p.x - p.y * 0.3 - 0.5, p.y + p.x * 0.3 + 1.7, 0); }, { from: rs[0].start + 1.0, to: rs[1].start - 0.2, color: C.orange, size: 36, anchor: 'above' });
  L.label('gravity pulls', () => { const p = sp(S.t); return v3(OX + p.x * 0.5 - 0.3, p.y * 0.5 - 0.9, 0); }, { from: rs[0].start + 2.0, to: rs[1].start - 0.1, color: C.yellow, size: 36, anchor: 'below' });
  L.label('radius $r$', () => { const p = sp(S.t); return v3(OX + p.x * 0.5, p.y * 0.5, 0); }, { from: rs[1].start - 0.1, to: rs[2].start + 0.2, color: C.purple, size: 40, anchor: 'above', dy: -4 });
  L.label('the radius cancels out!', v3(OX, 5.4, 0), { from: rs[1].start + 0.1, to: rs[2].start + 0.05, color: C.purple, size: 50, anchor: 'above' });

  // ---------- rotation-curve plot (X=160)
  const PX = 160, px = r => PX - 6 + r * 0.95, py = v => -2.4 + v * 4.6; S.PX = PX;
  S.axX = arrow(v3(px(0), py(0), 0), v3(px(12.5), py(0), 0), C.dim, 3, 0.35); S.axY = arrow(v3(px(0), py(0), 0), v3(px(0), py(1.2), 0), C.dim, 3, 0.35); scene.add(S.axX, S.axY);
  const crv = f => { const a = []; for (let i = 0; i <= 90; i++) { const r = 0.4 + 11.4 * i / 90; a.push(v3(px(r), py(f(r)), 0)); } return a; };
  const vN = r => 0.95 * Math.min(r / 2.5, 1) * Math.pow(Math.max(r / 2.5, 1), -0.5);
  const vM = r => 0.95 * Math.min(r / 2.5, 1);
  S.cN = L.glowLine(crv(vN), { color: C.dim, width: 5, halo: 3, haloOpacity: 0.15, dashed: true });
  S.cM = L.glowLine(crv(vM), { color: C.orange, width: 7, halo: 4, haloOpacity: 0.28 });
  scene.add(S.cN, S.cM);
  const rr = L.rng(77); S.dots = [];
  for (let i = 0; i < 14; i++) { const r = 1.0 + i * 0.84; const g = L.glow(C.teal, 0.8, 0.95); g.position.set(px(r), py(vM(r)) + (rr() - 0.5) * 0.16, 0.05); scene.add(g); S.dots.push(g); }
  const p0 = rs[2].start;
  L.label('distance $r$', v3(px(11.5), py(0) - 0.15, 0), { from: p0 - 0.3, to: rb.end, color: C.purple, size: 34, anchor: 'below' });
  L.label('speed $v$', v3(px(0) - 0.1, py(1.2), 0), { from: p0 - 0.3, to: rb.end, color: C.orange, size: 34, anchor: 'right' });
  L.label('visible matter, plain Newton', v3(px(11.8), py(vN(11.8)) - 0.45, 0), { from: p0 + 1.5, to: rb.end, color: C.dim, size: 30, anchor: 'right', dy: 8 });
  L.label('measured', v3(px(12.2), py(0.95) + 0.5, 0), { from: p0 + 0.8, to: rb.end, color: C.teal, size: 34, anchor: 'right' });
  L.label('flat, no dark matter', v3(px(7.2), py(0.95) - 0.1, 0), { from: p0 + 2.8, to: rb.end - 0.1, color: C.orange, size: 34, anchor: 'below' });
  L.formulaCard('v^{4} = G\\,M\\,a_0', { from: p0 + 3.0, to: rb.end - 0.1, pos: 'top', size: 88 });

  // ---------- twist (galaxy again)
  S.q = [v3(-5.5, 3.2, 0), v3(5.8, 2.6, 0), v3(0.5, -3.6, 0)];
  S.qt = ['other galaxies?', 'other phenomena?', 'even the relativistic version?'];
  S.q.forEach((p, i) => L.label(S.qt[i], p, { from: ws[0].start + 1.2 + i * 1.5, to: ws[1].start - 0.2, color: C.red, size: 36, anchor: 'center' }));
  L.label('beautiful idea', v3(0, 6.7, 0), { from: ws[1].start + 0.2, to: wb.end - 0.2, color: C.yellow, size: 52, anchor: 'above' });
  L.label('taken seriously', v3(0, -5.7, 0), { from: ws[1].start + 1.3, to: wb.end - 0.2, color: C.white, size: 44, anchor: 'below' });

  // ---------- trap
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.sentences[1].start + 0.9, to: tb.end - 0.1,
    right: { label: 'planets: huge accelerations', tex: 'F = m\\,a', note: 'Newton still holds' },
    wrong: { label: 'new rule everywhere', tex: 'F = \\frac{m\\,a^{2}}{a_0}', note: 'would wreck the solar system' },
    why: 'In the solar system $a \\gg a_0$, so Newton must still hold.' });

  // ---------- summary
  const s0 = eb.sentences[0];
  S.sumT = [eb.start + 0.3, s0.start + 0.4, s0.start + 3.7];
  L.bigText([{ html: 'Either galaxies hide <span style="color:#CDBFFF">dark matter</span>...', at: S.sumT[1] },
    { html: '...or gravity changes when the pull is <span class="c-ye">incredibly weak</span>.', at: S.sumT[2] }],
    { from: eb.start + 0.2, css: { left: '110px', top: '330px' }, size: 68 });

  // ---------- camera
  S.cam = camPath([
    { t: 0, pos: [0, -3.5, 26], look: [0, 0, 0], fov: 40 },
    { t: hs[2].start - 0.05, pos: [0.5, -2.5, 23], look: [0, 0.5, 0], fov: 40 },
    { t: hs[2].start, pos: [0, -1.5, 22], look: [0, 1.0, 0], fov: 40, ease: 'cut' },
    { t: hs[3].start - 0.05, pos: [0.5, -1.0, 21], look: [0, 1.0, 0], fov: 40 },
    { t: hs[3].start, pos: [0, 0.5, 24], look: [0, 1.5, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [0, 0.2, 21.5], look: [0, 1.5, 0], fov: 40 },
    { t: ss[0].start, pos: [EX - 2, 2, 20], look: [EX, 0.5, 0], fov: 40, ease: 'cut' },
    { t: ss[1].start - 0.01, pos: [EX + 1.5, 1.5, 15], look: [EX, 0.5, 0], fov: 40 },
    { t: ss[1].start, pos: [0, -6, 16], look: [0, -0.5, 0], fov: 40, ease: 'cut' },
    { t: ss[2].start - 1.7, pos: [1.0, -3.5, 12], look: [0.2, -0.5, 0], fov: 40 },
    { t: ss[2].start - 1.6, pos: [RX - 2, 1.5, 22], look: [RX - 1, 0.5, 0], fov: 40, ease: 'cut' },
    { t: sb_.end, pos: [RX + 0.5, 1.3, 19], look: [RX, 0.5, 0], fov: 40 },
    { t: ub.start, pos: [xr(1e-8) + 1, 1.5, 13.5], look: [xr(1e-8), 0.6, 0], fov: 40, ease: 'cut' },
    { t: ub.end, pos: [xr(1e-8) - 0.5, 1.4, 14.5], look: [xr(1e-8) - 0.8, 0.5, 0], fov: 40 },
    { t: rb.start, pos: [OX - 2, 1.5, 19], look: [OX, 0.8, 0], fov: 40, ease: 'cut' },
    { t: rs[1].start - 0.01, pos: [OX + 0.5, 1.5, 16], look: [OX + 0.5, 0.8, 0], fov: 40 },
    { t: rs[1].start, pos: [OX + 0.5, 1.9, 16], look: [OX + 0.5, 1.9, 0], fov: 40, ease: 'cut' },
    { t: rs[2].start - 0.01, pos: [OX + 0.2, 1.9, 14.5], look: [OX + 0.4, 1.9, 0], fov: 40 },
    { t: rs[2].start, pos: [PX - 2, 0.4, 17], look: [PX, 0.0, 0], fov: 40, ease: 'cut' },
    { t: rb.end, pos: [PX + 1, 0.2, 15], look: [PX, 0.1, 0], fov: 40 },
    { t: wb.start, pos: [7, -4, 21], look: [0, 0, 0], fov: 40, ease: 'cut' },
    { t: ws[1].start - 0.01, pos: [-3, -3, 19], look: [0, 0.3, 0], fov: 40 },
    { t: ws[1].start, pos: [0, 0, 25], look: [0, 0.2, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [0, -0.5, 22], look: [0, 0.2, 0], fov: 40 },
    { t: tb.start, pos: [EX - 1, 1.5, 22], look: [EX, 0.5, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [EX + 1, 1, 19], look: [EX, 0.5, 0], fov: 40 },
    { t: eb.start, pos: [-1, -2.5, 24], look: [0, 0.8, 0], fov: 40, ease: 'cut' },
    { t: eb.end, pos: [1, -1.5, 20], look: [0, 0.8, 0], fov: 40 },
  ]);
  S.t = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.t = t;
  const hb = T.beat('hook'), sb_ = T.beat('scale'), ub = T.beat('rule'), rb = T.beat('result'), wb = T.beat('twist'), tb = T.beat('trap'), eb = T.beat('end');
  const hs = hb.sentences, ss = sb_.sentences, us = ub.sentences, rs = rb.sentences, ws = wb.sentences;
  const st = S.cam(t);
  if (t >= hs[2].start && t < hs[3].start) { const p = S.esP(t); st.pos.x += p.x * 0.55; st.pos.y += p.y * 0.55; st.look.x += p.x * 0.55; st.look.y += p.y * 0.55; }
  applyCam(camera, st, t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  const hookOn = t < ss[0].start, scaleB = t >= ss[1].start && t < ss[2].start - 1.6, twOn = t >= wb.start && t < tb.start, sumOn = t >= eb.start;
  const gOn = hookOn || scaleB || twOn || sumOn;
  [S.pts, S.core, S.core2, S.disk].forEach(o => { o.visible = gOn; });
  if (gOn) {
    const p = S.pts.geometry.attributes.position;
    for (let i = 0; i < S.N; i++) { const r = S.gr[i], ph = S.gp0[i] + omega(r) * t; p.setXYZ(i, r * Math.cos(ph), TILT * r * Math.sin(ph), 0.0); }
    p.needsUpdate = true;
  }
  // dark halo: hook sentence 2, again in the summary first line
  const hOp = (hookOn ? fade(t, hs[1].start + 0.1, hs[2].start + 0.4, 0.5) : 0) + (sumOn ? fade(t, S.sumT[1], S.sumT[2] - 0.4, 0.5) : 0);
  S.halo.material.opacity = 0.12 * clamp(hOp); S.halo.visible = hOp > 0.01;
  S.haloRing.setOpacity(clamp(hOp)); S.haloRing.visible = hOp > 0.01;
  // edge star + velocity
  const esOn = hookOn || sumOn;
  [S.es, S.es2].forEach(o => { o.visible = esOn; });
  const ep = S.esP(t);
  S.es.position.copy(ep); S.es2.position.copy(ep);
  S.trail.forEach((g, k) => { g.visible = esOn; g.position.copy(S.esP(t - 0.22 * (k + 1))); });
  const evOn = (hookOn && t > 1.4 && t < hs[1].end + 0.5) || (t >= hs[2].start && t < hs[3].start + 1.5);
  S.ev.visible = evOn;
  if (evOn) { const ph = S.esPh(t), tg = v3(-Math.sin(ph), TILT * Math.cos(ph), 0).normalize(); setArrow(S.ev, ep.clone().add(tg.clone().multiplyScalar(0.7)), ep.clone().add(tg.clone().multiplyScalar(3.0)), 0.55); }
  // Sun in the galaxy (scale shot B)
  [S.sun, S.sun2, S.sunA, S.sunRing].forEach(o => { o.visible = scaleB; });
  if (scaleB) {
    const sp = S.sunP(t); S.sun.position.copy(sp); S.sun2.position.copy(sp);
    const toC = v3(-sp.x, -sp.y, 0).normalize();
    setArrow(S.sunA, sp.clone().add(toC.clone().multiplyScalar(0.3)), sp.clone().add(toC.clone().multiplyScalar(1.1)), 0.3);
    S.sunRing.setOpacity(fade(t, ss[1].start, ss[2].start - 1.6, 0.4));
  }

  // Earth-Sun (shot A of scale + trap background)
  const eOn = (t >= ss[0].start && t < ss[1].start) || (t >= tb.start && t < tb.end);
  S.eg.visible = eOn;
  if (eOn) {
    const p = S.eP(t); S.earthG.position.copy(p);
    const d = p.clone().normalize();
    setArrow(S.eA, p.clone().sub(d.clone().multiplyScalar(0.8)), p.clone().sub(d.clone().multiplyScalar(2.8)), 0.5);
    L.fadeGroup(S.eg, t < tb.start ? 1 : 0.22);
    S.eA.visible = t < ss[1].start;
  }
  // ruler (scale ruler shot + rule beat)
  const aOn = t >= ub.start && t < ub.end + 0.1, aLine = t < us[2].start + 0.2;
  const rOn = (t >= ss[2].start - 1.6 && t < ss[2].end + 0.2) || aOn;
  L.fadeGroup(S.ruler, rOn ? (t > us[2].start + 0.2 ? 0.35 : 1) : 0);
  const rl = S.rl;
  if (rOn && !aOn) {
    S.mE.visible = t > rl + 0.3; S.mS.visible = t > rl + 1.0;
    S.bracket.draw(easeOut(prog(t, rl + 1.8, rl + 2.6))); S.bracket.visible = t > rl + 1.8;
    const sOn = t > ss[2].start + 0.2; S.solar.visible = sOn; S.solarFrame.visible = sOn;
  }
  if (aOn) { S.mE.visible = false; S.mS.visible = false; S.solar.visible = false; S.solarFrame.visible = false; S.bracket.visible = false; }
  S.a0line.draw(easeOut(prog(t, us[0].start, us[0].start + 0.8))); S.a0line.visible = aOn && aLine && t > us[0].start; S.zone.visible = aOn && aLine;
  S.zone.material.opacity = 0.22 * fade(t, us[0].start + 0.8, ub.end, 0.5);

  // orbit diagram
  const oOn = t >= rb.start && t < rs[2].start;
  S.og.visible = oOn;
  if (oOn) {
    const sp = S.oSp(t); S.ost.position.copy(sp); S.ost2.position.copy(sp);
    const ph = S.oPh(t), tg = v3(-Math.sin(ph), Math.cos(ph), 0);
    setArrow(S.oV, sp.clone().add(tg.clone().multiplyScalar(0.6)), sp.clone().add(tg.clone().multiplyScalar(3.0)), 0.5);
    const d = sp.clone().normalize();
    setArrow(S.oA, sp.clone().sub(d.clone().multiplyScalar(0.7)), sp.clone().sub(d.clone().multiplyScalar(2.9)), 0.5);
    S.orad.setPoints([v3(0, 0, 0), sp.clone().multiplyScalar(0.92)]);
    S.orad.visible = t > rs[1].start - 0.3; S.oA.visible = t > rs[0].start + 1.8; S.oV.visible = t > rs[0].start + 0.8;
  }
  // plot
  const pOn = t >= rs[2].start && t < rb.end + 0.1, p0 = rs[2].start;
  [S.axX, S.axY].forEach(a => { a.visible = pOn; });
  S.cN.visible = S.cM.visible = pOn;
  if (pOn) { S.cN.draw(easeInOut(prog(t, p0 + 1.0, p0 + 2.6))); S.cM.draw(easeInOut(prog(t, p0 + 1.8, p0 + 3.6))); }
  S.dots.forEach((g, i) => { g.visible = pOn && t > p0 + 0.9 + 0.07 * i; });
}
