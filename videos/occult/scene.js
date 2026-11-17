// Occultation (unit 4, c1 part c1occ): hook -> Kuiper belt -> occultation geometry -> Fresnel scale -> ringing dip -> history -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

let S = {};
const TAU = Math.PI * 2;
const circ = (c, r, n = 96) => L.arcPoints(c, r, 0, TAU, n);
const sstep = (a, b, x) => { const p = clamp((x - a) / (b - a)); return p * p * (3 - 2 * p); };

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
  const g = new THREE.Group(); g.add(L.glow(color, size, 0.8), L.glow(core, size * 0.38, 1)); return g;
}
function setStar(g, o) { g.children.forEach((c, i) => { c.material.opacity = (i ? 1 : 0.8) * o; }); }
function fanMesh(n, color, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
  const idx = []; for (let i = 0; i < n; i++) idx.push(0, 1 + i, 1 + ((i + 1) % n));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: true, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  m.setOutline = pts => {
    const p = geo.attributes.position; let cx = 0, cy = 0;
    pts.forEach(q => { cx += q[0]; cy += q[1]; }); cx /= pts.length; cy /= pts.length;
    p.setXYZ(0, cx, cy, 0); pts.forEach((q, i) => p.setXYZ(1 + i, q[0], q[1], 0)); p.needsUpdate = true;
  };
  return m;
}
/** lumpy icy rock, radius r, built once. */
function rock(seed, r, body = '#8497B5', light = '#B9C8E0') {
  const g = new THREE.Group(), rr = L.rng(seed), N = 40;
  const ph = [rr() * TAU, rr() * TAU, rr() * TAU];
  const rad = a => r * (1 + 0.16 * Math.sin(2 * a + ph[0]) + 0.1 * Math.sin(3 * a + ph[1]) + 0.06 * Math.sin(5 * a + ph[2]));
  const pts = []; for (let i = 0; i < N; i++) { const a = i / N * TAU; pts.push([Math.cos(a) * rad(a), Math.sin(a) * rad(a)]); }
  const m = fanMesh(N, body); m.setOutline(pts); g.add(m);
  const hl = fanMesh(N, light); hl.setOutline(pts.map(p => [p[0] * 0.62 - r * 0.14, p[1] * 0.62 + r * 0.16])); hl.position.z = 0.01; g.add(hl);
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(r * (0.08 + rr() * 0.1), 20), new THREE.MeshBasicMaterial({ color: '#56688A' }));
    const a = rr() * TAU, d = r * (0.2 + rr() * 0.5); c.position.set(Math.cos(a) * d, Math.sin(a) * d, 0.02); g.add(c);
  }
  return g;
}
function dotTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t;
}
const bracket = (x0, x1, y, color, tick = 0.2) => { const g = new THREE.Group(); const o = { color, width: 4, halo: 3, haloOpacity: 0.22 };
  g.add(L.glowLine([v3(x0, y, 0), v3(x1, y, 0)], o)); g.add(L.glowLine([v3(x0, y - tick, 0), v3(x0, y + tick, 0)], o)); g.add(L.glowLine([v3(x1, y - tick, 0), v3(x1, y + tick, 0)], o)); return g; };
// ringing light-curve shape (stylised Fresnel/Fraunhofer pattern): dip in the middle, dips and bumps around it
const ring = u => { const a = Math.abs(u); return 1 - 0.88 * Math.exp(-u * u / 1.5) + 0.4 * Math.exp(-u * u / 7) * Math.sin(1.25 * Math.pow(a, 1.5)); };
const boxC = (u, w = 1.3) => 1 - 0.88 * (1 - sstep(w - 0.12, w + 0.12, Math.abs(u)));

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  S.T = T;
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 1.1;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  const B = id => T.beat(id);
  const hb = B('hook'), bb = B('belt'), ob = B('occ'), wb = B('why'), rb = B('result'), hi = B('history'), tb = B('trap'), sb = B('end');
  const hs = hb.sentences, bs = bb.sentences, os = ob.sentences, ws = wb.sentences, rs = rb.sentences;

  // =============== HOOK (X = 0): a dark rock drifts across a star
  const SXH = 6;
  S.hStar = star(C.yellow, 5.2); S.hStar.position.set(SXH, 0.3, 0); scene.add(S.hStar);
  S.hRock = rock(5, 0.85, '#6F82A2', '#94A6C4'); scene.add(S.hRock);
  S.hFar = [[-4.5, 3.3, 0.5, 8], [12, -3.0, 0.6, 12], [-1.5, -3.6, 0.38, 3]].map(([x, y, r, s]) => { const g = rock(s, r, '#5E7092', '#7F92B2'); g.position.set(x, y, -0.5); scene.add(g); return g; });
  S.hRockX = t => -7 + (t - 0.5) * 0.98;
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.3, to: hs[0].end + 0.6 });
  L.label('an icy rock', () => S.hRock.position.clone().add(v3(0, 1.1, 0)), { from: hs[0].start + 2.2, to: hs[2].start - 0.3, color: C.orange, size: 32, anchor: 'above' });
  L.label('the size of a town', () => S.hRock.position.clone().add(v3(0, -1.2, 0)), { from: hs[1].start, to: hs[2].start + 2.4, color: C.orange, size: 34, anchor: 'below' });
  L.label('too dark to photograph', () => S.hRock.position.clone().add(v3(0, 1.2, 0)), { from: hs[2].start + 0.2, to: hs[3].start - 0.1, color: C.white, size: 32, anchor: 'above' });
  L.label('a distant star', v3(SXH, 0.3 + 1.6, 0), { from: hs[3].start - 3.0, to: hb.end, color: C.yellow, size: 34, anchor: 'above' });
  L.label('the star blinks out', v3(SXH, 0.3 - 1.9, 0), { from: hs[3].start + 0.9, to: hb.end, color: C.white, size: 36, anchor: 'below' });

  // =============== BELT (X = 40): solar system from above, then zoom to one rock
  const BX = 40; S.BX = BX;
  S.bg = new THREE.Group(); S.bg.position.set(BX, 0, 0); scene.add(S.bg);
  S.bSun = L.glow('#FFD9A0', 1.9, 0.95); S.bg.add(S.bSun); S.bg.add(L.glow(C.orange, 3.4, 0.35));
  const rad = [1.2, 1.75, 2.4, 3.1, 4.4];
  S.bOrb = rad.map((r, i) => { const l = L.glowLine(circ(v3(0, 0, 0), r, 120), { color: i === 4 ? C.teal : '#7F93BC', width: i === 4 ? 4 : 2.5, halo: 2, haloOpacity: 0.1, opacity: i === 4 ? 0.95 : 0.7 }); S.bg.add(l); return l; });
  S.bPl = rad.map((r, i) => { const a = 0.6 + i * 1.7, g = L.glow(i === 4 ? '#6FA8FF' : '#C9D6F2', i === 4 ? 0.8 : 0.45, 1); g.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.1); S.bg.add(g); return g; });
  const rr = L.rng(21), NP = 900, pp = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) { const a = rr() * TAU, r = 5.2 + 2.5 * Math.pow(rr(), 0.8); pp[i * 3] = Math.cos(a) * r; pp[i * 3 + 1] = Math.sin(a) * r; pp[i * 3 + 2] = (rr() - 0.5) * 0.2; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  S.bPts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, color: '#CFDDF5', map: dotTex(), transparent: true, opacity: 0.95, depthWrite: false }));
  S.bg.add(S.bPts);
  const pa = 2.45; S.plutoP = v3(Math.cos(pa) * 5.9, Math.sin(pa) * 5.9, 0.1);
  S.pluto = L.glow('#FFE9C4', 0.55, 1); S.pluto.position.copy(S.plutoP); S.bg.add(S.pluto);
  S.rockP = v3(Math.cos(0.7) * 6.6, Math.sin(0.7) * 6.6, 0.2);
  S.bRock = rock(12, 0.3, '#9BB0D0', '#C7D6EC'); S.bRock.position.copy(S.rockP); S.bg.add(S.bRock);
  S.bMark = L.glowLine(circ(S.rockP, 0.5, 40), { color: C.yellow, width: 3, halo: 3, haloOpacity: 0.2 }); S.bg.add(S.bMark);
  const W3 = p => p.clone().add(v3(BX, 0, 0));
  L.label('Neptune\'s orbit', v3(BX - 4.4 * Math.cos(0.9), -4.4 * Math.sin(0.9), 0), { from: bb.start + 0.3, to: bs[0].start + 4.0, color: C.teal, size: 30, anchor: 'right' });
  L.label('the Kuiper belt', v3(BX - 6.6, 4.7, 0), { from: bs[0].start + 1.6, to: bs[0].end + 1.0, color: C.orange, size: 38, anchor: 'right' });
  L.label('small icy bodies', v3(BX - 6.9, 3.5, 0), { from: bs[0].start + 2.2, to: bs[0].end + 0.5, color: C.white, size: 30, anchor: 'right' });
  L.label('Pluto', () => W3(S.plutoP), { from: bs[0].start + 2.7, to: bs[0].end + 0.6, color: '#FFE9C4', size: 30, anchor: 'right' });
  L.label('the Sun', v3(BX, -0.6, 0), { from: bb.start + 0.4, to: bs[0].start + 2.2, color: C.yellow, size: 28, anchor: 'below' });
  L.label('one small rock', () => W3(S.rockP), { from: bs[0].end + 0.6, to: bb.end - 0.05, color: C.orange, size: 36, anchor: 'above', dy: -290 });
  L.label('about the size of a town', () => W3(S.rockP), { from: bs[0].end + 1.2, to: bb.end - 0.05, color: C.white, size: 34, anchor: 'below', dy: 280 });

  // =============== OCCULTATION (X = 80)
  const OX = 80, Y0 = 2.9; S.OX = OX; S.OY = Y0;
  S.og = new THREE.Group(); scene.add(S.og);
  const ex = OX - 11.6, er = 3.7;
  S.oEarth = new THREE.Group(); S.oEarth.position.set(ex, Y0, 0);
  S.oEarth.add(L.glow(C.teal, er * 2.8, 0.3));
  const eMesh = new THREE.Mesh(new THREE.CircleGeometry(er, 72), new THREE.MeshBasicMaterial({ color: '#2B7FC0' })); eMesh.position.z = 0.02; S.oEarth.add(eMesh);
  const eLand = new THREE.Mesh(new THREE.CircleGeometry(er * 0.55, 40), new THREE.MeshBasicMaterial({ color: '#3FA27A' })); eLand.position.set(-0.7, -0.9, 0.03); S.oEarth.add(eLand);
  S.og.add(S.oEarth);
  S.oObs = L.glow(C.teal, 0.75, 1); S.oObs.position.set(ex + er + 0.05, Y0, 0.2); S.og.add(S.oObs);
  S.oStar = star(C.yellow, 3.4); S.oStar.position.set(OX + 9.6, Y0, 0); S.og.add(S.oStar);
  S.oSight = L.glowLine([v3(OX + 9.6, Y0, 0), v3(ex + er + 0.05, Y0, 0)], { color: C.purple, width: 3, halo: 2, haloOpacity: 0.12, dashed: true, opacity: 0.9 }); S.og.add(S.oSight);
  S.oRock = rock(33, 0.5, '#AFC0DA', '#D3DEF0'); S.og.add(S.oRock);
  S.oShade = fanMesh(4, '#0A1330', 0.78); S.oShade.position.z = 0.05; S.og.add(S.oShade);
  S.oShEdge = L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: '#9DB4E8', width: 2, halo: 2, haloOpacity: 0.1, opacity: 0.6 }); S.og.add(S.oShEdge);
  // light curve
  const cb0 = -2.45, cd = 1.9, cx0 = OX - 7.2, cx1 = OX + 7.2; S.oC = { y0: cb0, d: cd, x0: cx0, x1: cx1 };
  S.oAx = new THREE.Group();
  S.oAx.add(arrow(v3(cx0 - 0.6, cb0 - cd - 0.7, 0), v3(cx1 + 0.8, cb0 - cd - 0.7, 0), C.dim, 3, 0.32));
  S.oAx.add(arrow(v3(cx0 - 0.6, cb0 - cd - 0.7, 0), v3(cx0 - 0.6, cb0 + 0.9, 0), C.dim, 3, 0.32));
  S.oAx.add(L.glowLine([v3(cx0 - 0.6, cb0, 0), v3(cx1, cb0, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.08, dashed: true, opacity: 0.5 }));
  S.og.add(S.oAx);
  S.oCurve = L.glowLine([v3(cx0, cb0, 0), v3(cx0 + 0.1, cb0, 0)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.25 }); S.og.add(S.oCurve);
  S.oDot = L.glow(C.teal, 0.8, 1); S.og.add(S.oDot);
  S.oRockY = t => { const p = prog(t, os[0].start + 1.3, os[2].end + 0.4); return Y0 + 2.7 * (1 - 2 * easeInOut(p) * 0.0 - 2 * p); };
  S.oS = t => { const dy = Math.abs(S.oRockY(t) - Y0); return 1 - sstep(0.34, 0.62, dy); };
  S.oP = t => prog(t, os[0].start + 1.3, os[2].end + 0.4);
  L.label('us, on Earth', v3(ex + er + 2.2, Y0 - 0.7, 0), { from: ob.start + 0.4, to: os[1].start + 0.2, color: C.teal, size: 32, anchor: 'below', dx: 0 });
  L.label('far star', v3(OX + 9.6, Y0 + 1.1, 0), { from: ob.start + 0.5, to: os[2].end, color: C.yellow, size: 32, anchor: 'above' });
  L.label('line of sight', v3(OX + 3.6, Y0 + 0.05, 0), { from: ob.start + 0.9, to: os[0].end + 0.6, color: C.purple, size: 32, anchor: 'above' });
  L.label('the rock', () => S.oRock.position.clone().add(v3(0.9, 0.0, 0)), { from: ob.start + 0.7, to: os[1].start + 0.2, color: C.orange, size: 32, anchor: 'left' });
  L.label('its shadow', v3(OX - 5.6, Y0 + 2.0, 0), { from: os[1].start, to: os[2].start - 0.2, color: C.white, size: 32, anchor: 'above' });
  L.label('the star dims', v3(OX + 9.6, Y0 - 1.5, 0), { from: os[1].start + 0.9, to: os[2].start + 0.4, color: C.white, size: 32, anchor: 'below' });
  L.label('starlight we measure', v3(cx0 - 0.4, cb0 + 0.9, 0), { from: os[1].start + 1.0, to: ob.end, color: C.teal, size: 30, anchor: 'right', dx: 330, dy: -12 });
  L.label('time', v3(cx1 + 0.2, cb0 - cd - 0.7, 0), { from: os[2].start - 0.5, to: ob.end, color: '#B7C3E0', size: 30, anchor: 'below', dy: 10 });
  L.label('the light curve dips', v3(OX, cb0 - cd - 0.2, 0), { from: os[2].start + 0.3, to: ob.end, color: C.teal, size: 36, anchor: 'below', dy: 70 });

  // =============== WHY (X = 120): waves bend around a small rock; Fresnel scale
  const WX = 120; S.WX = WX;
  S.wg = new THREE.Group(); scene.add(S.wg);
  S.wRockX = WX - 1.2; S.wR = 0.6;
  S.wRock = rock(41, 0.66, '#AFC0DA', '#D3DEF0'); S.wRock.position.set(S.wRockX, 0, 0.1); S.wg.add(S.wRock);
  S.wWaves = []; for (let k = 0; k < 15; k++) { const a = L.glowLine([v3(0, 0, 0), v3(0, 1, 0)], { color: '#9CC4FF', width: 3, halo: 2, haloOpacity: 0.12, opacity: 0.6 }); const b = L.glowLine([v3(0, 0, 0), v3(0, 1, 0)], { color: '#9CC4FF', width: 3, halo: 2, haloOpacity: 0.12, opacity: 0.6 }); S.wg.add(a, b); S.wWaves.push([a, b]); }
  S.wSharp = [1, -1].map(s => { const l = L.glowLine([v3(S.wRockX, s * S.wR, 0), v3(WX + 9, s * S.wR, 0)], { color: '#C8D2EA', width: 2, halo: 2, haloOpacity: 0.08, dashed: true, opacity: 0.75 }); S.wg.add(l); return l; });
  S.wBend = [1, -1].map(s => { const pts = L.arcPoints(v3(S.wRockX + 0.35, s * (S.wR + 1.1), 0), 1.1, -Math.PI / 2 * s * 0.0 + (s > 0 ? -Math.PI / 2 : Math.PI / 2), (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (s > 0 ? 0.9 : -0.9), 20);
    const g = arrow(pts[0], pts[pts.length - 1], C.yellow, 5, 0.32); S.wg.add(g); return g; });
  S.wScr = L.glowLine([v3(0, -3.6, 0), v3(0, 3.6, 0)], { color: C.teal, width: 3, halo: 2, haloOpacity: 0.15, dashed: true, opacity: 0.8 }); S.wg.add(S.wScr);
  S.wBox = L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: '#C8D2EA', width: 3, halo: 2, haloOpacity: 0.1, dashed: true, opacity: 0.85 }); S.wg.add(S.wBox);
  S.wProf = L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); S.wg.add(S.wProf);
  S.wA = arrow(v3(S.wRockX, -3.9, 0), v3(WX + 7, -3.9, 0), C.purple, 5, 0.32); S.wg.add(S.wA);
  S.wAt = L.glowLine([v3(0, 0, 0), v3(1, 0, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.2 });
  S.wFb = bracket(-1, 1, 0, C.purple, 0.22); S.wg.add(S.wFb);
  S.wFbV = L.glowLine([v3(0, -1, 0), v3(0, 1, 0)], { color: C.purple, width: 6, halo: 4, haloOpacity: 0.28 }); S.wg.add(S.wFbV);
  S.wRb = L.glowLine([v3(S.wRockX - 0.25, -S.wR, 0), v3(S.wRockX - 0.25, S.wR, 0)], { color: C.orange, width: 5, halo: 3, haloOpacity: 0.25 }); S.wg.add(S.wRb);
  S.wXS = t => WX + 7 + 2.6 * easeInOut(prog(t, ws[4].start + 0.2, ws[4].start + 1.9));
  S.wF = t => 0.62 * Math.sqrt(S.wXS(t) - S.wRockX);
  L.label('a small rock', v3(S.wRockX, 0.9, 0), { from: wb.start + 0.3, to: ws[2].start + 1.4, color: C.orange, size: 32, anchor: 'above' });
  L.label('light, coming in', v3(WX - 7.3, 1.1, 0), { from: wb.start + 0.5, to: ws[1].start, color: '#9CC4FF', size: 30, anchor: 'above' });
  L.label('a sharp shadow?', v3(WX + 4.5, 1.2, 0), { from: wb.start + 0.9, to: ws[1].start + 0.2, color: '#C8D2EA', size: 32, anchor: 'above' });
  L.label('light bends in', v3(WX + 2.2, 2.2, 0), { from: ws[1].start + 0.9, to: ws[2].start + 1.2, color: C.yellow, size: 32, anchor: 'above' });
  L.label('Earth', () => v3(S.wXS(S.lastT) + 1.6, -3.5, 0), { from: ws[2].start + 0.3, to: wb.end, color: C.teal, size: 32, anchor: 'below' });
  L.label('shadow smeared out', () => v3(S.wXS(S.lastT) + 4.4, 0.8, 0), { from: ws[2].start + 1.0, to: ws[3].start - 0.1, color: C.teal, size: 32, anchor: 'left' });
  L.label('$a$', () => v3((S.wRockX + S.wXS(S.lastT)) / 2, -3.9, 0), { from: ws[2].start + 2.2, to: wb.end, color: C.purple, size: 48, anchor: 'above', dy: 2 });
  L.label('$F$', () => v3(S.wXS(S.lastT) + 0.2, S.wF(S.lastT) * 0.0 + 0.0, 0), { from: ws[3].start - 0.2, to: wb.end, color: C.purple, size: 56, anchor: 'right', dx: -2 });
  L.label('the Fresnel scale', () => v3(S.wXS(S.lastT) + 4.4, 0.8, 0), { from: ws[3].start + 0.2, to: ws[4].start - 0.1, color: C.purple, size: 32, anchor: 'left' });
  L.label('farther: bigger smear', () => v3(S.wXS(S.lastT) + 4.4, 0.8, 0), { from: ws[4].start + 0.2, to: wb.end, color: C.purple, size: 32, anchor: 'left' });
  L.label('rock', v3(S.wRockX, -0.95, 0), { from: ws[2].start + 1.5, to: wb.end, color: C.orange, size: 30, anchor: 'below' });
  L.formulaCard('\\textcolor{#C4A8FF}{F} = \\sqrt{\\frac{\\textcolor{#2DD4BF}{\\lambda}\\,\\textcolor{#C4A8FF}{a}}{2}}',
    { from: ws[3].start + 0.1, to: wb.end - 0.1, pos: 'top', size: 84, notes: ['$a$: distance to the belt', '$\\lambda$: wavelength of the light'] });

  // =============== RESULT (X = 160): ringing curve, duration; then Earth's motion (X = 200)
  const RX = 160, EX = 200; S.RX = RX;
  S.rg = new THREE.Group(); scene.add(S.rg);
  const ry0 = 0.0, rsc = 3.0, ax0 = RX - 9, ax1 = RX + 9, ayb = -4.4; S.R = { y0: ry0, sc: rsc };
  S.rAx = new THREE.Group();
  S.rAx.add(arrow(v3(ax0, ayb, 0), v3(ax1 + 0.6, ayb, 0), C.dim, 3, 0.35));
  S.rAx.add(arrow(v3(ax0, ayb, 0), v3(ax0, ry0 + 1.9, 0), C.dim, 3, 0.35));
  S.rAx.add(L.glowLine([v3(ax0, ry0, 0), v3(ax1, ry0, 0)], { color: '#8090B0', width: 2, halo: 2, haloOpacity: 0.08, dashed: true, opacity: 0.55 }));
  S.rg.add(S.rAx);
  const mk = (fn, color, dashed = false) => { const pts = []; for (let i = 0; i <= 200; i++) { const u = -8 + 16 * i / 200; pts.push(v3(RX + u * 1.05, ry0 + (fn(u) - 1) * rsc, 0.02)); } return L.glowLine(pts, { color, width: dashed ? 3 : 6, halo: dashed ? 2 : 4, haloOpacity: dashed ? 0.1 : 0.28, dashed, opacity: dashed ? 0.8 : 1 }); };
  S.rBox = mk(u => boxC(u, 1.5), '#C8D2EA', true); S.rg.add(S.rBox);
  S.rRing = mk(ring, C.teal); S.rg.add(S.rRing);
  S.rDt = bracket(RX - 1.5 * 1.05, RX + 1.5 * 1.05, ry0 - 0.88 * rsc - 0.65, C.purple, 0.22); S.rg.add(S.rDt);
  L.label('a plain box?', v3(RX, ry0 - 0.88 * rsc - 0.1, 0), { from: rb.start + 0.5, to: rs[1].start + 0.1, color: '#C8D2EA', size: 32, anchor: 'below', dy: 6 });
  L.label('brightness', v3(ax0, ry0 + 1.9, 0), { from: rb.start + 0.3, to: rs[3].start, color: C.teal, size: 30, anchor: 'above', dx: 70 });
  L.label('time', v3(ax1 + 0.6, ayb, 0), { from: rb.start + 0.3, to: rs[3].start, color: '#B7C3E0', size: 30, anchor: 'below', dy: 6 });
  L.label('dips', v3(RX - 3.6, ry0 - 0.5, 0), { from: rs[1].start + 1.6, to: rs[2].start + 0.8, color: C.teal, size: 36, anchor: 'below' });
  L.label('bumps', v3(RX - 5.9, ry0 + 0.1, 0), { from: rs[1].start + 1.6, to: rs[2].start + 0.8, color: C.yellow, size: 36, anchor: 'above' });
  L.label('a ringing pattern', v3(RX + 4.6, ry0 + 0.5, 0), { from: rs[1].start + 0.9, to: rs[2].start + 0.8, color: C.teal, size: 34, anchor: 'above' });
  L.label('over in a blink', v3(RX, ry0 - 0.88 * rsc - 1.0, 0), { from: rs[2].start, to: rs[3].start - 0.1, color: C.white, size: 40, anchor: 'below' });
  L.label('$\\Delta t$', v3(RX, ry0 - 0.88 * rsc - 0.65, 0), { from: rs[3].start + 0.3, to: rs[4].start, color: C.purple, size: 50, anchor: 'below', dy: 6 });
  L.formulaCard('\\Delta t \\approx \\frac{\\textcolor{#C4A8FF}{F}}{\\textcolor{#C4A8FF}{v_\\perp}}',
    { from: rs[3].start + 0.1, to: rs[4].start + 0.25, pos: 'top', size: 90, notes: ['$F$: the smear', '$v_\\perp$: shadow speed across us'] });
  // Earth's motion shot
  S.eg = new THREE.Group(); scene.add(S.eg);
  S.eSunC = v3(EX, -3.4, 0);
  const sg = new THREE.Group(); sg.position.copy(S.eSunC); sg.add(L.glow('#FFD9A0', 3.0, 0.95)); sg.add(L.glow(C.orange, 6.5, 0.35)); S.eg.add(sg);
  S.eOrb = L.glowLine(circ(S.eSunC, 7.4, 160), { color: '#7F93BC', width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.7 }); S.eg.add(S.eOrb);
  S.eEarth = new THREE.Group(); S.eEarth.add(L.glow(C.teal, 1.8, 0.35));
  const em = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), new THREE.MeshBasicMaterial({ color: '#2B7FC0' })); em.position.z = 0.02; S.eEarth.add(em); S.eg.add(S.eEarth);
  S.eV = arrow(v3(0, 0, 0), v3(3.0, 0, 0), C.teal, 6, 0.4); S.eg.add(S.eV);
  S.eAng = t => Math.PI / 2 + 0.25 - 0.22 * prog(t, rs[4].start, rb.end);
  S.eEarthP = t => { const a = S.eAng(t); return v3(EX + 7.4 * Math.cos(a), -3.4 + 7.4 * Math.sin(a), 0.1); };
  L.label('the Sun', v3(EX, -3.4, 0), { from: rs[4].start + 0.2, to: rb.end, color: C.orange, size: 34, anchor: 'below', dy: 70 });
  L.label('Earth', () => S.eEarthP(S.lastT).add(v3(0, 0.75, 0)), { from: rs[4].start + 0.3, to: rb.end, color: C.teal, size: 34, anchor: 'above' });
  L.label('Earth\'s own motion', () => S.eEarthP(S.lastT).add(v3(3.3, 0.2, 0)), { from: rs[4].start + 0.9, to: rb.end, color: C.teal, size: 34, anchor: 'left' });
  L.label('sets the shadow speed', () => S.eEarthP(S.lastT).add(v3(3.3, -0.7, 0)), { from: rs[4].start + 1.4, to: rb.end, color: C.white, size: 32, anchor: 'left' });

  // =============== HISTORY (paper)
  L.paperCard({ from: hi.start, to: hi.end, kicker: 'Archive data · 2009', title: 'One event found', subtitle: 'Schlichting and colleagues',
    lines: [
      { html: 'Searched <b>old archive data</b> for blinks', at: hi.sentences[0].start + 1.2 },
      { html: 'Found <span class="acc">a single event</span>', at: hi.sentences[1].start },
      { html: 'Radius about <b>500 m</b>, at about <b>45 AU</b>', at: hi.sentences[1].start + 2.2 },
      { html: 'Few small bodies: <span class="acc">collisions grind them down</span>', at: hi.sentences[2].start }],
    svg: `<svg viewBox="0 0 400 400"><path d="M 20 330 L 380 330"/><path d="M 20 330 L 20 60"/>
      <path d="M 20 130 L 120 130 L 140 128 L 156 190 L 172 250 L 184 262 L 198 236 L 212 150 L 226 108 L 240 134 L 252 120 L 264 130 L 380 130" style="stroke:#B4532A"/>
      <path d="M 20 130 L 380 130" style="stroke-dasharray:8 8;stroke-width:2"/>
      <circle cx="300" cy="260" r="6"/><circle cx="330" cy="285" r="4"/><circle cx="282" cy="296" r="4"/></svg>` });

  // =============== TRAP (reuse the "why" scene, dimmed)
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.55, to: tb.end - 0.1,
    right: { label: 'Ringing dip, width set by F', tex: '\\text{dip width} \\sim F', note: 'light bends around the rock' },
    wrong: { label: 'Sharp box, width of the rock', tex: '\\text{dip width} = \\text{rock size}', note: 'ignores the bending of light' },
    why: 'Below the Fresnel scale, light bends around the rock, so the shadow\'s size is set by F, not by the rock.' });

  // =============== SUMMARY (X = -40): ripples around a dark rock
  const SX = -40; S.SX = SX;
  S.sg = new THREE.Group(); scene.add(S.sg);
  S.sStar = star(C.yellow, 9); S.sStar.position.set(SX + 6.0, 0.4, -0.3); S.sg.add(S.sStar);
  S.sRock = rock(77, 0.9, '#64779A', '#8497B8'); S.sRock.position.set(SX + 6.0, 0.4, 0.3); S.sg.add(S.sRock);
  S.sRings = []; for (let k = 0; k < 6; k++) { const l = L.glowLine(circ(v3(0, 0, 0), 1, 96), { color: C.teal, width: 5, halo: 3, haloOpacity: 0.2 }); l.position.set(SX + 6.0, 0.4, 0.1); S.sg.add(l); S.sRings.push(l); }
  const s0 = sb.sentences[0].start;
  L.bigText([{ html: 'A rock too <span class="c-or">small</span> to see', at: s0 },
    { html: 'can still <span class="c-ye">betray</span> itself...', at: s0 + 1.9 },
    { html: 'by the <span class="c-te">ripple</span> of starlight.', at: s0 + 3.0 }],
    { from: sb.start + 0.2, css: { left: '100px', top: '330px' }, size: 58 });

  // =============== CAMERAS
  const FX = (x, y, z, lx, ly) => ({ pos: [x, y, z], look: [lx, ly, 0], fov: 40 });
  S.cam = camPath([
    // hook
    { t: 0, ...FX(-1.0, 0.8, 21, 0.0, 0.4) },
    { t: hs[1].start - 0.2, ...FX(-0.5, 0.5, 18, 0.2, 0.3) },
    { t: hs[1].start, ...FX(0.5, 0.3, 17, 1.5, 0.2), ease: 'cut' },
    { t: hs[2].end - 0.4, ...FX(2.0, 0.2, 15, 3.0, 0.2) },
    { t: hs[2].end - 0.39, ...FX(5.0, 0.4, 13.5, 6.0, 0.3), ease: 'cut' },
    { t: hb.end, ...FX(6.6, 0.4, 10.5, 6.6, 0.3) },
    // belt
    { t: bb.start, ...FX(BX - 0.5, -5.5, 20, BX, 0), ease: 'cut' },
    { t: bs[0].start + 3.2, ...FX(BX + 0.4, -4.5, 17.5, BX + 0.5, 0) },
    { t: bs[0].end - 1.2, ...FX(BX + 2.5, 1.0, 11.0, BX + 3.5, 2.0), ease: 'inout' },
    { t: bs[1].start + 0.8, ...FX(BX + S.rockP.x + 0.15, S.rockP.y - 0.1, 2.6, BX + S.rockP.x + 0.1, S.rockP.y - 0.1), ease: 'inout' },
    { t: bb.end, ...FX(BX + S.rockP.x + 0.1, S.rockP.y - 0.1, 2.3, BX + S.rockP.x + 0.1, S.rockP.y - 0.1) },
    // occultation
    { t: ob.start, ...FX(OX - 1.5, 0.3, 24, OX - 1.0, 0.3), ease: 'cut' },
    { t: os[1].start, ...FX(OX - 1.0, 0.3, 23, OX - 1.0, 0.3) },
    { t: os[1].start + 0.01, ...FX(OX - 0.7, 0.3, 21, OX - 0.7, 0.3), ease: 'cut' },
    { t: os[2].start - 0.2, ...FX(OX - 0.5, 0.2, 20, OX - 0.5, 0.2) },
    { t: os[2].start, ...FX(OX + 0.3, -3.2, 17.5, OX, -3.4), ease: 'cut' },
    { t: ob.end, ...FX(OX + 0.6, -3.0, 19, OX, -3.0) },
    // why
    { t: wb.start, ...FX(WX - 2.2, 0.3, 21, WX - 2.0, 0.3), ease: 'cut' },
    { t: ws[1].start, ...FX(WX - 1.2, 0.3, 17.5, WX - 0.8, 0.3) },
    { t: ws[1].start + 0.01, ...FX(WX + 0.5, 0.3, 17.5, WX + 0.5, 0.3), ease: 'cut' },
    { t: ws[2].start - 0.1, ...FX(WX + 1.8, 0.4, 19.5, WX + 2.4, 0.4) },
    { t: ws[2].start, ...FX(WX + 4.4, 0.3, 20.5, WX + 4.4, 0.3), ease: 'cut' },
    { t: ws[3].start - 0.05, ...FX(WX + 4.7, 0.3, 21, WX + 4.7, 0.3) },
    { t: ws[3].start, ...FX(WX + 4.0, 2.9, 26.5, WX + 4.0, 2.9), ease: 'cut' },
    { t: wb.end, ...FX(WX + 4.2, 3.0, 25, WX + 4.2, 3.0) },
    // result
    { t: rb.start, ...FX(RX - 0.5, 0.6, 21.5, RX, 0.6), ease: 'cut' },
    { t: rs[1].start, ...FX(RX - 0.2, 0.6, 20.5, RX, 0.6) },
    { t: rs[1].start + 0.01, ...FX(RX + 0.4, 0.8, 20.5, RX, 0.8), ease: 'cut' },
    { t: rs[2].start, ...FX(RX + 0.2, 0.8, 19.5, RX, 0.8) },
    { t: rs[2].start + 0.01, ...FX(RX + 0.2, 0.8, 21.5, RX, 0.8), ease: 'cut' },
    { t: rs[4].start - 0.1, ...FX(RX + 0.6, 0.8, 19.5, RX, 0.8) },
    { t: rs[4].start, ...FX(EX + 1.5, -0.2, 21.5, EX + 0.5, 0.0), ease: 'cut' },
    { t: rb.end, ...FX(EX + 1.2, 0.2, 20, EX + 0.6, 0.0) },
    // trap (why scene, dimmed)
    { t: tb.start, ...FX(WX + 3.0, 0.5, 24, WX + 3.0, 0.5), ease: 'cut' },
    { t: tb.end, ...FX(WX + 3.8, 0.5, 22.5, WX + 3.4, 0.5) },
    // summary
    { t: sb.start, ...FX(SX + 1.6, 0.3, 19, SX + 1.2, 0.3), ease: 'cut' },
    { t: sb.end, ...FX(SX + 2.4, 0.3, 17.5, SX + 1.9, 0.3) },
  ]);
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const hb = T.beat('hook'), bb = T.beat('belt'), ob = T.beat('occ'), wb = T.beat('why'), rb = T.beat('result'),
    hi = T.beat('history'), tb = T.beat('trap'), sb = T.beat('end');
  const hs = hb.sentences, bs = bb.sentences, os = ob.sentences, ws = wb.sentences, rs = rb.sentences;
  const st = S.cam(t); applyCam(camera, st, t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));

  // ---- hook
  const hOn = t < bb.start + 0.2;
  S.hStar.visible = S.hRock.visible = hOn; S.hFar.forEach(g => g.visible = hOn);
  S.hRock.position.set(S.hRockX(t), 0.3 + 0.12 * Math.sin(t * 0.9), 0.3); S.hRock.rotation.z = t * 0.25;
  S.hFar.forEach((g, i) => { g.rotation.z = t * (0.12 + 0.05 * i); g.position.x += 0.0; });
  const hd = sstep(1.35, 0.6, Math.abs(S.hRockX(t) - 6));
  setStar(S.hStar, 1 - 0.9 * hd);

  // ---- belt
  const bOn = t >= bb.start - 0.01 && t < ob.start;
  S.bg.visible = bOn;
  if (bOn) {
    S.bOrb.forEach((l, i) => l.draw(easeOut(prog(t, bb.start + 0.2 + 0.25 * i, bb.start + 1.2 + 0.25 * i))));
    S.bPl.forEach((g, i) => { g.visible = t > bb.start + 0.7 + 0.2 * i; });
    S.bPts.material.opacity = 0.95 * easeOut(prog(t, bs[0].start + 1.2, bs[0].start + 2.6));
    S.pluto.visible = t > bs[0].start + 2.2;
    S.bMark.visible = t > bs[0].end + 0.2 && t < bs[1].start + 1.2; if (S.bMark.visible) S.bMark.setOpacity(fade(t, bs[0].end + 0.2, bs[1].start + 1.2, 0.3));
    S.bRock.scale.setScalar(lerp(0.5, 1.0, easeInOut(prog(t, bs[0].end - 1.0, bs[1].start + 1.0))));
  }

  // ---- occultation
  const oOn = t >= ob.start - 0.01 && t < wb.start;
  S.og.visible = oOn;
  if (oOn) {
    const y = S.oRockY(t), p = S.oP(t), s = S.oS(t), Y0 = S.OY, OX = S.OX;
    const ex = OX - 11.6 + 3.7 + 0.05, rx = OX;
    const gOn = t < os[2].start; [S.oEarth, S.oObs, S.oStar, S.oSight, S.oRock].forEach(o => o.visible = gOn);
    const appear = easeOut(prog(t, ob.start + 0.4, ob.start + 1.3));
    S.oRock.position.set(rx, y, 0.3); S.oRock.scale.setScalar(Math.max(appear, 0.001)); S.oRock.rotation.z = t * 0.3;
    // shadow band from the rock to Earth's limb (sharp, rock-wide)
    const w = 0.5, showSh = t > os[1].start - 0.4;
    S.oShade.setOutline([[ex, y - w], [rx - 0.3, y - w], [rx - 0.3, y + w], [ex, y + w]]);
    S.oShade.material.opacity = 0.78 * fade(t, os[1].start - 0.4, Infinity, 0.5);
    S.oShEdge.setPoints([v3(ex, y + w, 0.06), v3(rx - 0.3, y + w, 0.06), v3(rx - 0.3, y - w, 0.06), v3(ex, y - w, 0.06)]);
    S.oShEdge.setOpacity(0.7);
    S.oShade.visible = showSh && gOn; S.oShEdge.visible = showSh && gOn;
    setStar(S.oStar, 1 - 0.82 * s);
    S.oSight.visible = gOn && t > ob.start + 0.5; S.oSight.setOpacity(0.9 * fade(t, ob.start + 0.5, Infinity, 0.5));
    // light curve
    const C0 = S.oC, showC = t > os[1].start + 0.5;
    S.oAx.visible = showC; S.oCurve.visible = showC; S.oDot.visible = showC;
    if (showC) {
      const pf = clamp((t - (os[1].start + 0.5)) / (os[2].end + 0.4 - (os[1].start + 0.5)));
      const pc = prog(t, os[0].start + 1.3, os[2].end + 0.4);
      const pts = []; const n = 160;
      const pStart = prog(os[1].start + 0.5, os[0].start + 1.3, os[2].end + 0.4);
      const pEnd = Math.max(pc, pStart + 0.01);
      for (let i = 0; i <= n; i++) {
        const q = lerp(pStart, pEnd, i / n); const tt = os[0].start + 1.3 + q * (os[2].end + 0.4 - os[0].start - 1.3);
        pts.push(v3(lerp(C0.x0, C0.x1, q), C0.y0 - C0.d * S.oS(tt), 0.03));
      }
      S.oCurve.setPoints(pts); S.oDot.position.copy(pts[pts.length - 1]);
      S.oAx.children.forEach(c => c.setOpacity && c.setOpacity(fade(t, os[1].start + 0.5, Infinity, 0.5)));
    }
  }

  // ---- why / trap scene
  const inTrap = t >= tb.start && t < tb.end;
  const wOn = (t >= wb.start - 0.01 && t < rb.start) || inTrap;
  S.wg.visible = wOn;
  if (wOn) {
    S.wRock.visible = !inTrap;
    const tt = inTrap ? wb.end - 0.05 : t; // frozen parameters during trap, waves still flow with t
    const XS = S.wXS(tt), F = S.wF(tt), r = S.wR, rx = S.wRockX, WX = S.WX;
    const e = inTrap ? 1 : easeInOut(prog(t, ws[1].start + 0.2, ws[1].start + 2.6));
    const waveOn = fade(t, wb.start + 0.1, Infinity, 0.5);
    const lam = 1.15, span = WX + 5.5 - (WX - 9);
    S.wWaves.forEach(([a, b], k) => {
      if (inTrap) { a.visible = b.visible = false; return; }
      const x0 = (WX - 9) + (((k * lam + t * 0.9) % (15 * lam)) / (15 * lam)) * (15 * lam);
      const xx = (WX - 9) + (((x0 - (WX - 9)) % (15 * lam) + 15 * lam) % (15 * lam));
      const x = xx > WX + 8 ? xx - 15 * lam : xx;
      const vis = x > WX - 9 && x < WX + 8;
      a.visible = b.visible = vis; if (!vis) return;
      const d = x - rx; const yT = 3.4;
      let h = 0; if (d > -0.05) h = r * (1 - e * Math.min(1, Math.max(0, d) / 4.2));
      if (d > -0.05) { // two pieces with a hole of half-width h; edges curl inward when smearing
        const curl = e * Math.min(1, Math.max(0, d) / 4.2) * 0.35;
        a.setPoints([v3(x, yT, 0), v3(x, h + 0.5, 0), v3(x + curl, h, 0)]); b.setPoints([v3(x + curl, -h, 0), v3(x, -h - 0.5, 0), v3(x, -yT, 0)]);
      } else { a.setPoints([v3(x, yT, 0), v3(x, 0.0, 0)]); b.setPoints([v3(x, 0.0, 0), v3(x, -yT, 0)]); }
      a.setOpacity(0.65 * waveOn); b.setOpacity(0.65 * waveOn);
    });
    S.wSharp.forEach(l => { l.setPoints([v3(rx, l === S.wSharp[0] ? r : -r, 0), v3(XS, l === S.wSharp[0] ? r : -r, 0)]); l.visible = !inTrap && t > wb.start + 0.7 && !(t > ws[3].start + 0.2); l.setOpacity(inTrap ? 0.5 : 0.75); });
    S.wBend.forEach(g => { g.visible = !inTrap && t > ws[1].start + 0.6 && t < ws[2].start + 1.4; g.setOpacity(fade(t, ws[1].start + 0.6, ws[2].start + 1.4, 0.4)); });
    // Earth screen + profile
    const scrOn = inTrap || t > ws[2].start + 0.1;
    S.wScr.visible = scrOn && !inTrap; if (scrOn && !inTrap) { S.wScr.setPoints([v3(XS, -3.6, 0), v3(XS, 3.6, 0)]); S.wScr.setOpacity(inTrap ? 0.4 : 0.8 * fade(t, ws[2].start + 0.1, Infinity, 0.4)); }
    const bx = XS + 0.9, amp = 2.3, pts = [], bpts = [];
    for (let i = 0; i <= 160; i++) { const y = -3.4 + 6.8 * i / 160; pts.push(v3(bx + (ring(y / F * 1.5) - 1) * amp * 0.0 + ring(y / F * 1.5) * amp, y, 0.03)); bpts.push(v3(bx + boxC(y / (r), 1.0) * amp, y, 0.02)); }
    const profOn = inTrap || t > ws[2].start + 0.4, boxOn = inTrap || (t > ws[0].start + 1.6);
    S.wProf.visible = profOn && !inTrap; S.wBox.visible = boxOn && !inTrap;
    if (profOn && !inTrap) { S.wProf.setPoints(pts); S.wProf.setOpacity(inTrap ? 0.3 : fade(t, ws[2].start + 0.4, Infinity, 0.5)); }
    if (boxOn && !inTrap) { S.wBox.setPoints(bpts); S.wBox.setOpacity(inTrap ? 0.22 : (t > ws[2].start + 0.6 ? 0.55 : 0.9)); }
    // distance arrow a and F bracket
    S.wA.visible = !inTrap && t > ws[2].start + 1.8; S.wA.children.forEach(c => c.setOpacity(fade(t, ws[2].start + 1.8, Infinity, 0.4)));
    if (S.wA.visible) {
      const A = S.wA.children; A[0].setPoints([v3(rx, -3.9, 0), v3(XS, -3.9, 0)]);
      const hd = v3(-1, 0, 0).multiplyScalar(0.35), n = v3(0, 0.21, 0), tip = v3(XS, -3.9, 0), bk = tip.clone().add(hd);
      A[1].setPoints([bk.clone().add(n), tip, bk.clone().sub(n)]);
    }
    const fOn = !inTrap && t > ws[3].start - 0.1;
    S.wFbV.visible = fOn; S.wFb.visible = false;
    if (fOn) { const bxm = bx + 0.0; const lo = F * 1.5 * 0 - F * 0.0; S.wFbV.setPoints([v3(bx - 0.25, -F * 0.8, 0), v3(bx - 0.25, F * 0.8, 0)]); S.wFbV.setOpacity(fade(t, ws[3].start - 0.1, Infinity, 0.4)); }
    S.wRb.visible = false;
    // F label follows the bracket centre: handled by label at (XS+0.2, 0); push it left of bracket
  }

  // ---- result
  const rOn = t >= rb.start - 0.01 && t < rs[4].start;
  S.rg.visible = rOn;
  if (rOn) {
    S.rBox.visible = true; S.rBox.setOpacity(t < rs[1].start ? 0.9 * easeOut(prog(t, rb.start + 0.3, rb.start + 1.2)) : 0.45);
    const dr = easeOut(prog(t, rs[1].start - 0.05, rs[1].start + 1.5)); S.rRing.visible = dr > 0; S.rRing.draw(dr);
    S.rDt.visible = t > rs[3].start + 0.1; S.rDt.children.forEach(c => c.setOpacity(fade(t, rs[3].start + 0.1, Infinity, 0.4)));
    S.rAx.children.forEach(c => c.setOpacity && c.setOpacity(1));
  }
  const eOn = t >= rs[4].start - 0.01 && t < hi.start;
  S.eg.visible = eOn;
  if (eOn) {
    const p = S.eEarthP(t); S.eEarth.position.copy(p);
    const a = S.eAng(t), tan = v3(Math.sin(a), -Math.cos(a), 0); // clockwise direction of motion
    S.eV.children[0].setPoints([p.clone(), p.clone().addScaledVector(tan, 3.0)]);
    const tip = p.clone().addScaledVector(tan, 3.0), bk = tip.clone().addScaledVector(tan, -0.4), nn = v3(-tan.y, tan.x, 0).multiplyScalar(0.24);
    S.eV.children[1].setPoints([bk.clone().add(nn), tip, bk.clone().sub(nn)]);
    S.eV.setOpacity(fade(t, rs[4].start + 0.6, Infinity, 0.4));
    S.eOrb.draw(easeOut(prog(t, rs[4].start, rs[4].start + 1.0)));
  }

  // ---- summary
  const sOn = t >= sb.start - 0.01;
  S.sg.visible = sOn;
  if (sOn) {
    const rk = easeOut(prog(t, sb.start, sb.start + 0.8));
    S.sRock.scale.setScalar(Math.max(rk, 0.001)); S.sRock.rotation.z = t * 0.2;
    S.sRings.forEach((l, k) => { const ph = (((t - sb.start) * 0.32 + k / 6) % 1); const rad = 1.3 + ph * 4.6; l.scale.setScalar(rad); l.setOpacity(0.85 * Math.sin(Math.PI * Math.pow(1 - ph, 0.7)) * Math.pow(1 - ph, 0.4) * clamp((t - sb.start - 0.3) / 0.8)); });
  }
}
