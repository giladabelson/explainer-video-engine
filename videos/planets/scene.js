// Planets (u3 ch5 p5a): glare -> 51 Peg b on paper -> wobble + Doppler -> mass formula -> transit -> density -> trap -> summary.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, lerp, clamp } = L;

const TAU = Math.PI * 2;
const BLUE = '#7DB4FF', REDW = '#FF7A6B', DARK = '#0b1230';
let S = {};

// ---------------- helpers ----------------
function mkTex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bandTex(seed, pal) {
  const r = L.rng(seed);
  return mkTex(512, 256, (g, w, h) => {
    let y = 0;
    while (y < h) { const bh = 6 + r() * 22; g.fillStyle = pal[Math.floor(r() * pal.length)]; g.fillRect(0, y, w, bh + 1); y += bh; }
    for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${(r() * 0.08).toFixed(3)})`; g.beginPath(); g.ellipse(r() * w, r() * h, 20 + r() * 50, 2 + r() * 5, 0, 0, TAU); g.fill(); }
  });
}
function earthTex() {
  const r = L.rng(11);
  return mkTex(512, 256, (g, w, h) => {
    g.fillStyle = '#2468b8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = '#4c9a52'; g.beginPath(); g.ellipse(r() * w, 40 + r() * (h - 80), 14 + r() * 44, 8 + r() * 24, r() * 3, 0, TAU); g.fill(); }
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(r() * w, r() * h, 16 + r() * 40, 3 + r() * 6, 0, 0, TAU); g.fill(); }
  });
}
function rockTex() {
  const r = L.rng(5);
  return mkTex(512, 256, (g, w, h) => {
    g.fillStyle = '#9a7b66'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const a = r(); g.fillStyle = a < 0.5 ? 'rgba(60,40,30,0.35)' : 'rgba(230,200,170,0.25)'; g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 14, 0, TAU); g.fill(); }
  });
}
function starTex() {
  return mkTex(256, 256, (g, w) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 126);
    gr.addColorStop(0, '#FFF6DE'); gr.addColorStop(0.6, '#FFD08A'); gr.addColorStop(0.92, '#F2994A'); gr.addColorStop(1, '#E8782A');
    g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill();
  });
}
function sphere(r, map) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshLambertMaterial({ map }));
}
function starDisk(R, k = 0.74) {
  const g = Math.round(255 * k).toString(16).padStart(2, '0');
  const m = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshBasicMaterial({ map: S.starTex, transparent: true, color: '#' + g + g + g }));
  return m;
}
/** dark planet disk + orange rim, facing the camera (xy plane). */
function shadowDisk(r) {
  const g = new THREE.Group();
  const d = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: DARK }));
  const rim = new THREE.Mesh(new THREE.RingGeometry(r, r * 1.16 + 0.015, 48), new THREE.MeshBasicMaterial({ color: C.orange }));
  rim.position.z = 0.01; g.add(d, rim); return g;
}
function circ(center, r, plane = 'xy', n = 72) { return L.arcPoints(center, r, 0, TAU, n, plane); }
function dynArrow(color, width = 6) {
  const g = new THREE.Group();
  const shaft = L.glowLine([v3(), v3(1, 0, 0)], { color, width, halo: 3, haloOpacity: 0.25 });
  const head = L.glowLine([v3(), v3(1, 0, 0), v3(1, 1, 0)], { color, width, halo: 3, haloOpacity: 0.25 });
  g.add(shaft, head);
  g.set = (a, b, hs = 0.4) => {
    const d = b.clone().sub(a), len = d.length();
    if (len < 0.06) { g.visible = false; return; }
    g.visible = true; d.normalize();
    let n = new THREE.Vector3().crossVectors(d, v3(0, 1, 0)); if (n.length() < 0.2) n = new THREE.Vector3().crossVectors(d, v3(0, 0, 1));
    n.normalize().multiplyScalar(Math.min(hs, len * 0.45) * 0.6);
    const back = b.clone().sub(d.clone().multiplyScalar(Math.min(hs, len * 0.6)));
    shaft.setPoints([a, back.clone().lerp(b, 0.5)]);
    head.setPoints([back.clone().add(n), b, back.clone().sub(n)]);
  };
  return g;
}
function staticArrow(a, b, color, width = 6, hs = 0.45) { const g = dynArrow(color, width); g.set(a, b, hs); return g; }
/** fraction of the star's light that is blocked: planet radius r at centre distance d from a star of radius R */
function dip(d, R, r) {
  if (d >= R + r) return 0;
  if (d <= R - r) return (r * r) / (R * R);
  const a = r * r * Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r), -1, 1)) + R * R * Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R), -1, 1))
    - 0.5 * Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)));
  return a / (Math.PI * R * R);
}
const inWin = (t, a, b) => t >= a - 0.01 && t < b + 0.15;

// ---------------- setup ----------------
export function setup(ctx) {
  const { scene, timing: T } = ctx;
  S.T = T; S.starTex = starTex();
  scene.background = L.spaceBackground([[0, '#2b4686'], [0.38, '#1d3366'], [0.7, '#12234f'], [1, '#0a1534']]);
  L.nebula.gain = 1.1;
  scene.add(L.starfield(2600, 140, 7));
  S.neb = L.nebula(9, 7, 50); scene.add(S.neb);
  scene.add(new THREE.AmbientLight('#ffffff', 0.9));
  const sun = new THREE.DirectionalLight('#fff2dd', 1.3); sun.position.set(-4, 6, 8); scene.add(sun);
  const b = id => T.beat(id);
  const hb = b('hook'), mb = b('mayor'), wb = b('wobble'), yb = b('why'), xb = b('transit'), gb = b('together'), tb = b('trap'), sb = b('end');
  S.beats = { hb, mb, wb, yb, xb, gb, tb, sb };
  const grp = () => { const g = new THREE.Group(); scene.add(g); return g; };

  // =============== HOOK (X=0) ===============
  const HX = 0; S.G = {}; const GH = S.G.h = grp();
  const h0 = hb.sentences[0], h1 = hb.sentences[1], h2 = hb.sentences[2];
  S.hStar = starDisk(0.8, 0.66); S.hStar.position.set(HX, 0.3, 0); GH.add(S.hStar);
  S.hGl = [L.glow('#FFD9A0', 5.5, 0.22), L.glow('#FFB060', 9, 0.09), L.glow('#FFFFFF', 2.2, 0.22)];
  S.hGl.forEach(s => { s.position.set(HX, 0.3, 0.3); GH.add(s); });
  S.hPl = sphere(0.17, bandTex(3, ['#c97a3d', '#e0a060', '#a85d2c'])); S.hPl.position.set(HX + 2.5, -0.15, 0.1); GH.add(S.hPl);
  S.hPlRing = L.glowLine(circ(v3(HX + 2.5, -0.15, 0.4), 0.42), { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.25 }); GH.add(S.hPlRing);
  S.hRings = []; S.hDots = [];
  { const r = L.rng(77);
    for (let i = 0; i < 34; i++) {
      let x, y, ok; do { x = (r() - 0.5) * 36; y = (r() - 0.5) * 17; ok = Math.hypot(x, y) > 3.2 && Math.abs(y) < 7.5 && !(y < -5 && Math.abs(x) < 8); } while (!ok);
      const d = L.glow('#FFFFFF', 0.7 + r() * 0.5, 0.9); d.position.set(HX + x, y, -5); GH.add(d); S.hDots.push(d);
      const ring = L.glowLine(circ(v3(HX + x, y, -5), 0.55, 'xy', 40), { color: C.yellow, width: 4, halo: 3, haloOpacity: 0.25 }); GH.add(ring);
      S.hRings.push({ ring, at: h1.start + 0.3 + 0.07 * i });
    } }
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: h0.start + 4.8 });
  L.label('the star: dazzling', v3(HX, -1.2, 0), { from: h0.start + 0.4, to: h1.start, color: C.orange, size: 34, anchor: 'below', dy: 24 });
  L.label('a planet', v3(HX + 2.5, -0.15, 0), { from: h0.start + 1.0, to: h1.start, color: C.orange, size: 34, anchor: 'below', dy: 62 });
  L.label('$10^9$ times fainter', v3(HX + 2.9, 1.5, 0), { from: h0.start + 2.2, to: h1.start, color: C.yellow, size: 36, anchor: 'above', dy: -20 });
  L.label('thousands of known planets', v3(HX, -7.2, -5), { from: h1.start + 0.4, to: hb.end, color: C.yellow, size: 40, anchor: 'center' });
  L.label('?', v3(HX + 3.4, 2.0, 0), { from: h2.start, to: hb.end, color: C.yellow, size: 150, anchor: 'center', weight: 700 });

  // =============== MAYOR (paper) ===============
  { const pts = [], pts2 = [];
    for (let i = 0; i <= 90; i++) { const x = 40 + i * 3.7, y = 200 - 100 * Math.sin(i / 90 * TAU * 2.5 + 0.3); pts.push(`${x.toFixed(1)},${y.toFixed(1)}`); }
    const dots = [0.07, 0.21, 0.33, 0.47, 0.6, 0.74, 0.88].map(u => { const x = 40 + u * 330, y = 200 - 100 * Math.sin(u * TAU * 2.5 + 0.3); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`; }).join('');
    const svg = `<svg viewBox="0 0 400 400"><polyline points="${pts.join(' ')}"/><line x1="30" y1="200" x2="385" y2="200"/><line x1="40" y1="60" x2="40" y2="340"/>
      <polyline points="372,192 385,200 372,208"/><polyline points="32,72 40,58 48,72"/>${dots}</svg>`;
    L.paperCard({ from: mb.start, to: mb.end, kicker: 'Geneva Observatory · 1995', title: 'Mayor and Queloz', subtitle: '<span style="display:inline-block;margin-top:18px">51 Pegasi b: the first planet found around a Sun-like star</span>',
      lines: [{ html: 'A planet as big as <b>Jupiter</b>', at: mb.sentences[0].end - 0.4 },
        { html: 'One orbit: about <span class="acc">4 days</span>, closer than Mercury', at: mb.sentences[1].start + 0.6 },
        { html: 'Nobel prize <b>2019</b>', at: mb.sentences[2].start }], svg }); }

  // =============== WOBBLE (X=40) ===============
  const WX = 40; S.WX = WX; const GW = S.G.w = grp();
  const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2], w3 = wb.sentences[3];
  S.wP = 4.2; S.wTm = w2.start + S.wP / 4;
  S.wph = t => TAU * (t - S.wTm) / S.wP;
  S.ap = 4.2; S.as = 0.65;
  S.wOrb = L.glowLine(circ(v3(WX, 0, 0), S.ap, 'xz', 96), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); GW.add(S.wOrb);
  S.wSOrb = L.glowLine(circ(v3(WX, 0, 0), S.as, 'xz', 48), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.25 }); GW.add(S.wSOrb);
  S.wStar = new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshBasicMaterial({ color: '#FFC070' })); GW.add(S.wStar);
  S.wStarGl = L.glow(C.orange, 4.2, 0.7); GW.add(S.wStarGl);
  S.wPl = sphere(0.27, bandTex(3, ['#c97a3d', '#e0a060', '#a85d2c'])); GW.add(S.wPl);
  S.wLine = L.glowLine([v3(), v3(1, 0, 0)], { color: C.purple, width: 3, halo: 2.5, haloOpacity: 0.18, dashed: true }); GW.add(S.wLine);
  S.wCom = [L.glowLine([v3(WX - 0.35, 0, 0), v3(WX + 0.35, 0, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.3 }), L.glowLine([v3(WX, 0, -0.35), v3(WX, 0, 0.35)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.3 })];
  S.wCom.forEach(c => GW.add(c));
  S.earth = sphere(0.7, earthTex()); S.earth.position.set(WX - 9.6, 0, 0); GW.add(S.earth);
  S.earthGl = L.glow(C.teal, 3.0, 0.4); S.earthGl.position.copy(S.earth.position); GW.add(S.earthGl);
  S.los = L.glowLine([v3(WX - 8.7, 0, 0), v3(WX - 1.0, 0, 0)], { color: C.teal, width: 3, halo: 2.5, haloOpacity: 0.15, dashed: true }); GW.add(S.los);
  S.wVel = dynArrow(C.teal, 7); GW.add(S.wVel);
  S.starPos = t => { const f = S.wph(t); return v3(WX - S.as * Math.cos(f), 0, -S.as * Math.sin(f)); };
  S.plPos = t => { const f = S.wph(t); return v3(WX + S.ap * Math.cos(f), 0, S.ap * Math.sin(f)); };
  L.label('planet', t => S.plPos(t), { from: w0.start + 0.3, to: w1.start, color: C.orange, size: 34, anchor: 'above', dy: -10 });
  L.label('star', t => S.starPos(t), { from: w0.start + 1.2, to: w1.start, color: C.orange, size: 34, anchor: 'right', dx: -46 });
  L.label('common center of mass', v3(WX, 0, -2.3), { from: w0.start + 2.2, to: w1.start, color: C.purple, size: 32, anchor: 'above' });
  L.label('star', t => S.starPos(t).add(v3(-0.9, 0, 0.0)), { from: w1.start, to: w2.start, color: C.orange, size: 34, anchor: 'right' });
  L.label('the heavy star only<br>moves in a tiny circle', v3(WX, 0, 1.6), { from: w1.start + 0.3, to: w2.start, color: C.purple, size: 34, anchor: 'below' });
  L.label('Earth', v3(WX - 9.6, 0, 0), { from: w2.start - 0.2, to: w3.start, color: C.teal, size: 36, anchor: 'above', dy: -16 });
  L.label('to Earth', v3(WX - 5.2, 0, 0), { from: w2.start + 0.2, to: w3.start, color: C.teal, size: 28, anchor: 'above', dy: -4 });
  S.lTo = L.label('moving toward us', v3(WX + 2.2, 0, -5.3), { from: w2.start + 0.2, to: w3.start, color: C.teal, size: 36, anchor: 'center' });
  S.lAway = L.label('moving away', v3(WX + 2.2, 0, -5.3), { from: w2.start + 0.2, to: w3.start, color: C.teal, size: 36, anchor: 'center' });

  // spectrum + velocity curve (X=80)
  const SPX = 80; S.SPX = SPX; const GS = S.G.s = grp();
  S.strip = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 1.8), new THREE.MeshBasicMaterial({
    map: mkTex(1024, 64, (g, w, h) => { for (let x = 0; x < w; x++) { g.fillStyle = `hsl(${270 * (1 - x / w)}, 85%, 52%)`; g.fillRect(x, 0, 1, h); } }), color: '#c8c8c8' }));
  S.strip.position.set(SPX, 2.2, 0); GS.add(S.strip);
  S.sRest = [-5.4, -3.3, -1.4, 0.8, 2.7, 4.9];
  S.sLines = S.sRest.map(x => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.8), new THREE.MeshBasicMaterial({ color: DARK })); m.position.set(SPX + x, 2.2, 0.02); GS.add(m); return m; });
  S.sTicks = S.sRest.map(x => { const l = L.glowLine([v3(SPX + x, 1.0, 0), v3(SPX + x, 0.55, 0)], { color: C.white, width: 4, halo: 2, haloOpacity: 0.15, opacity: 0.8 }); GS.add(l); return l; });
  S.vAmp = 1.0; S.vBase = -2.7; S.vT0 = w3.start + 0.25; S.vDur = 5.0; S.vX = u => SPX - 6.4 + u * 12.2;
  S.vAxis = L.glowLine([v3(SPX - 6.6, S.vBase, 0), v3(SPX + 6.2, S.vBase, 0)], { color: C.dim, width: 3, halo: 2, haloOpacity: 0.1, opacity: 0.7 }); GS.add(S.vAxis);
  { const pts = []; for (let i = 0; i <= 240; i++) { const u = i / 240; pts.push(v3(S.vX(u), S.vBase + S.vAmp * Math.sin(S.wph(S.vT0 + u * S.vDur)), 0)); }
    S.vCurve = L.glowLine(pts, { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GS.add(S.vCurve); S.vPts = pts; }
  S.vDot = L.glow(C.yellow, 0.8, 0.95); GS.add(S.vDot);
  L.label('light of the star, split into colors', v3(SPX, 3.2, 0), { from: w3.start + 0.1, to: wb.end, color: C.white, size: 32, anchor: 'above' });
  L.label('bluer', v3(SPX - 6.4, 0.3, 0), { from: w3.start + 0.8, to: wb.end, color: BLUE, size: 34, anchor: 'center' });
  L.label('redder', v3(SPX + 6.4, 0.3, 0), { from: w3.start + 0.8, to: wb.end, color: REDW, size: 34, anchor: 'center' });
  L.label('rest position', v3(SPX, 0.35, 0), { from: w3.start + 0.8, to: wb.end, color: C.white, size: 28, anchor: 'center' });
  L.label('velocity of the star', v3(SPX - 6.6, S.vBase + 1.35, 0), { from: w3.start + 1.0, to: wb.end, color: C.teal, size: 32, anchor: 'right', dx: 330 });
  L.label('away', v3(SPX + 6.5, S.vBase + 1.0, 0), { from: w3.start + 1.4, to: wb.end, color: REDW, size: 30, anchor: 'center' });
  L.label('toward', v3(SPX + 6.5, S.vBase - 1.0, 0), { from: w3.start + 1.4, to: wb.end, color: BLUE, size: 30, anchor: 'center' });

  // =============== WHY ===============
  const y0 = yb.sentences[0], y1 = yb.sentences[1], y2 = yb.sentences[2], y3 = yb.sentences[3];
  S.y = { y0, y1, y2, y3 };
  const YX = 120; S.YX = YX; const GY = S.G.y = grp();   // lever
  GY.add(L.glowLine([v3(YX - 4, 0, 0), v3(YX + 8.4, 0, 0)], { color: C.purple, width: 6, halo: 4, haloOpacity: 0.25 }));
  GY.add(L.glowLine([v3(YX, 0, 0), v3(YX - 0.5, -0.9, 0), v3(YX + 0.5, -0.9, 0), v3(YX, 0, 0)], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.22 }));
  S.yStar = starDisk(1.0); S.yStar.position.set(YX - 0.6, 1.0, 0); GY.add(S.yStar);
  S.yStarGl = L.glow(C.orange, 5.5, 0.6); S.yStarGl.position.set(YX - 0.6, 1.0, -0.1); GY.add(S.yStarGl);
  S.yPl = sphere(0.42, bandTex(3, ['#c97a3d', '#e0a060', '#a85d2c'])); S.yPl.position.set(YX + 3.6, 0.45, 0); GY.add(S.yPl);
  S.yA1 = staticArrow(v3(YX - 0.6, 2.55, 0), v3(YX - 1.5, 2.55, 0), C.teal, 7, 0.4); GY.add(S.yA1);
  S.yA2 = staticArrow(v3(YX + 3.6, 1.6, 0), v3(YX + 8.0, 1.6, 0), C.teal, 7, 0.5); GY.add(S.yA2);
  L.label('heavy star: slow', v3(YX - 0.9, 3.0, 0), { from: y0.start + 0.3, to: y0.start + 3.9, color: C.orange, size: 36, anchor: 'above', dx: -50 });
  L.label('light planet: fast', v3(YX + 5.8, 1.6, 0), { from: y0.start + 0.8, to: y0.start + 3.9, color: C.orange, size: 36, anchor: 'above', dy: -22 });
  L.label('equal push', v3(YX + 1.6, 0.0, 0), { from: y0.start + 2.0, to: y0.start + 3.9, color: C.yellow, size: 40, anchor: 'below', dy: 38 });
  // two systems with different planet mass
  const SYX = 150; S.SYX = SYX; const GY2 = S.G.y2 = grp();
  S.sys = [[-3.6, 0.2, 0.2, 0.28, 'small planet: small wobble', '#c97a3d'], [3.6, 0.45, 0.75, 0.0, 'big planet: big wobble', '#e0a060']].map(([dx, pr, as, , txt]) => {
    const cx = SYX + dx, o = {};
    o.cx = cx; o.as = as; o.ap = 1.6;
    GY2.add(L.glowLine(circ(v3(cx, 0, 0), 1.6, 'xz', 72), { color: C.purple, width: 3, halo: 2.5, haloOpacity: 0.15, dashed: true }));
    GY2.add(L.glowLine(circ(v3(cx, 0, 0), as, 'xz', 40), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.25 }));
    o.star = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), new THREE.MeshBasicMaterial({ color: '#FFC070' })); GY2.add(o.star);
    o.gl = L.glow(C.orange, 3.2, 0.6); GY2.add(o.gl);
    o.pl = sphere(pr, bandTex(3, ['#c97a3d', '#e0a060', '#a85d2c'])); GY2.add(o.pl);
    L.label(txt, v3(cx, 0, -2.6), { from: y0.start + 4.0, to: y1.start - 0.1, color: C.orange, size: 32, anchor: 'above' });
    return o;
  });
  L.formulaCard('\\textcolor{#FB923C}{M_p}\\,\\sin\\textcolor{#C4A8FF}{i} \\approx \\left(\\frac{\\textcolor{#2DD4BF}{T}}{2\\pi G}\\right)^{1/3} \\left|\\textcolor{#2DD4BF}{v_{\\ast}}\\right|\\, \\textcolor{#FB923C}{M_{\\ast}}^{2/3}',
    { from: y1.start - 0.1, to: y2.start - 0.15, pos: 'top', size: 70, notes: ['$T$, $v_\\ast$: measured on Earth', '$i$: tilt of the orbit'] });
  // velocity bars
  const BX = 185; S.BX = BX; const GB = S.G.b = grp();
  S.bJ = sphere(1.05, bandTex(8, ['#d9b48a', '#c58a55', '#efd9b8', '#b0703c'])); S.bJ.position.set(BX - 6.9, 1.8, 0); GB.add(S.bJ);
  S.bE = sphere(0.42, earthTex()); S.bE.position.set(BX - 6.9, -1.9, 0); GB.add(S.bE);
  S.bk = 0.5; // units per m/s
  S.barJ = L.glowLine([v3(BX - 4.9, 1.8, 0), v3(BX - 4.9 + 12 * S.bk, 1.8, 0)], { color: C.teal, width: 18, halo: 2.5, haloOpacity: 0.25 }); GB.add(S.barJ);
  S.barE = L.glowLine([v3(BX - 4.9, -1.9, 0), v3(BX - 4.9 + 0.09 * S.bk, -1.9, 0)], { color: C.teal, width: 18, halo: 2.5, haloOpacity: 0.25 }); GB.add(S.barE);
  L.label('how fast the Sun wobbles', v3(BX - 0.5, 3.9, 0), { from: y2.start - 0.2, to: yb.end, color: C.teal, size: 38, anchor: 'above' });
  L.label('Jupiter', v3(BX - 6.9, 0.6, 0), { from: y2.start + 0.2, to: yb.end, color: C.orange, size: 34, anchor: 'below' });
  L.label('12 m/s', v3(BX - 4.9 + 12 * S.bk + 0.2, 1.8, 0), { from: y2.start + 1.9, to: yb.end, color: C.teal, size: 52, weight: 700 });
  L.label('Earth', v3(BX - 6.9, -2.55, 0), { from: y3.start - 0.2, to: yb.end, color: C.orange, size: 34, anchor: 'below' });
  L.label('9 cm/s', v3(BX - 4.9 + 0.9, -1.9, 0), { from: y3.start + 0.6, to: yb.end, color: C.teal, size: 52, weight: 700 });
  L.label('a tiny sliver', v3(BX - 4.9 + 0.9, -2.5, 0), { from: y3.start + 1.2, to: yb.end, color: C.dim, size: 30, anchor: 'below', dx: 80, dy: 30 });

  // =============== TRANSIT (X=200) ===============
  const x0 = xb.sentences[0], x1 = xb.sentences[1], x2 = xb.sentences[2], x3 = xb.sentences[3];
  S.x = { x0, x1, x2, x3 };
  const XX = 200; S.XX = XX; const GX = S.G.x = grp();
  S.xR = 1.6; S.xr = 0.45; S.xRo = 4.4; S.xSy = 1.0; S.xTc = x0.start + 3.2; S.xP = 14;
  S.xph = t => TAU * (t - S.xTc) / S.xP;
  S.xStar = starDisk(S.xR, 0.68); S.xStar.position.set(XX, S.xSy, 0); GX.add(S.xStar);
  S.xGl = L.glow('#FFB060', 9, 0.5); S.xGl.position.set(XX, S.xSy, -0.4); GX.add(S.xGl);
  { const pts = []; for (let i = 0; i <= 120; i++) { const f = TAU * i / 120; pts.push(v3(XX + S.xRo * Math.sin(f), S.xSy - 0.35 * Math.cos(f), 1.0 * Math.cos(f))); }
    S.xOrb = L.glowLine(pts, { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true }); GX.add(S.xOrb); }
  S.xPl = shadowDisk(S.xr); GX.add(S.xPl);
  S.xPos = t => { const f = S.xph(t); return v3(XX + S.xRo * Math.sin(f), S.xSy - 0.35 * Math.cos(f), 1.0 * Math.cos(f)); };
  S.xFlux = t => { const p = S.xPos(t); return p.z > 0 ? dip(Math.hypot(p.x - XX, p.y - S.xSy), S.xR, S.xr) : 0; };
  S.xBase = -2.7; S.xScale = 13; S.xW = 5.0;
  { const pts = []; for (let i = 0; i <= 300; i++) { const u = i / 300, tau = S.xTc - S.xW + u * 2 * S.xW; pts.push(v3(XX - 6 + 12 * u, S.xBase - S.xScale * S.xFlux(tau), 0)); }
    S.xCurve = L.glowLine(pts, { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GX.add(S.xCurve); S.xPts = pts; }
  S.xAxis = L.glowLine([v3(XX - 6, S.xBase, 0), v3(XX + 6, S.xBase, 0)], { color: C.dim, width: 2, halo: 2, haloOpacity: 0.08, opacity: 0.5, dashed: true }); GX.add(S.xAxis);
  S.xDot = L.glow(C.yellow, 0.8, 0.95); GX.add(S.xDot);
  S.xRingS = L.glowLine(circ(v3(XX, S.xSy, 0.05), S.xR * 1.04, 'xy', 80), { color: C.yellow, width: 5, halo: 3, haloOpacity: 0.25 }); GX.add(S.xRingS);
  S.xRingP = L.glowLine(circ(v3(0, 0, 0), S.xr * 1.35, 'xy', 40), { color: C.yellow, width: 5, halo: 3, haloOpacity: 0.25 }); GX.add(S.xRingP);
  L.label('planet', t => S.xPos(t).add(v3(0, 0, 0)), { from: xb.start + 0.4, to: x0.start + 2.4, color: C.orange, size: 34, anchor: 'above', dy: -26 });
  L.label('star', v3(XX, S.xSy + S.xR, 0), { from: xb.start + 0.4, to: x0.start + 2.4, color: C.orange, size: 34, anchor: 'above' });
  L.label('to Earth ↓', v3(XX, -0.6, 3), { from: xb.start + 0.6, to: x0.start + 2.5, color: C.teal, size: 34, anchor: 'center' });
  L.label('orbit seen edge-on', v3(XX - 5.4, S.xSy + 0.9, 0), { from: xb.start + 0.9, to: x0.start + 2.5, color: C.purple, size: 30, anchor: 'right', dx: -30 });
  L.label('brightness of the star', v3(XX - 5.8, S.xBase + 1.1, 0), { from: x0.start + 2.6, to: x1.end, color: C.teal, size: 30, anchor: 'left' });
  L.label('light dips', v3(XX + 1.3, S.xBase - 1.3, 0), { from: x0.start + 3.4, to: x1.start + 0.2, color: C.teal, size: 36, anchor: 'left' });
  L.label('star disk', v3(XX - S.xR * 0.74, S.xSy - S.xR * 0.74, 0), { from: x1.start + 0.3, to: x1.end + 0.5, color: C.yellow, size: 30, anchor: 'right', dx: -10 });
  L.label('planet disk', t => S.xPos(t), { from: x1.start + 0.3, to: x1.end + 0.5, color: C.yellow, size: 30, anchor: 'above', dy: -36 });
  L.formulaCard('\\frac{\\textcolor{#2DD4BF}{\\Delta f}}{\\textcolor{#2DD4BF}{f}} = \\left(\\frac{\\textcolor{#FB923C}{r_p}}{\\textcolor{#FB923C}{r_{\\ast}}}\\right)^{2}',
    { from: x1.start + 0.1, to: x2.start - 0.15, pos: 'left', size: 70, notes: ['$\\Delta f / f$: dip in brightness', '$r_p$, $r_\\ast$: radius of planet and star'] });

  // compare stage (X=240): Jupiter vs Earth
  const CX = 240; S.CX = CX; const GC = S.G.c = grp();
  S.cR = 2.0; S.cSy = 1.7; S.cBase = -2.2; S.cK = 50; S.cDur = 2.7;
  S.cStar = starDisk(S.cR, 0.66); S.cStar.position.set(CX, S.cSy, 0); GC.add(S.cStar);
  S.cGl = L.glow('#FFB060', 11, 0.35); S.cGl.position.set(CX, S.cSy, -0.4); GC.add(S.cGl);
  S.cJ = shadowDisk(0.24); GC.add(S.cJ);
  S.cE = shadowDisk(0.0221); GC.add(S.cE);
  S.cEring = L.glowLine(circ(v3(0, 0, 0), 0.26, 'xy', 32), { color: C.yellow, width: 5, halo: 3, haloOpacity: 0.3 }); GC.add(S.cEring);
  S.cAxis = L.glowLine([v3(CX - 6.2, S.cBase, 0), v3(CX + 6.2, S.cBase, 0)], { color: C.dim, width: 2, halo: 2, haloOpacity: 0.08, opacity: 0.55, dashed: true }); GC.add(S.cAxis);
  S.cT0J = x2.start + 0.15; S.cT0E = x3.start + 0.25;
  S.cPx = (t, t0) => CX - 5.2 + 10.4 * clamp((t - t0) / S.cDur);
  const mkCurve = (r) => { const pts = []; for (let i = 0; i <= 240; i++) { const u = i / 240, x = CX - 5.2 + 10.4 * u; pts.push(v3(CX - 5.7 + 11.4 * u, S.cBase - S.cK * dip(Math.abs(x - CX), S.cR, r), 0.02)); } return pts; };
  S.cCJ = L.glowLine(mkCurve(0.24), { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GC.add(S.cCJ);
  S.cCE = L.glowLine(mkCurve(0.0221), { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GC.add(S.cCE);
  L.label('Jupiter', t => v3(S.cPx(t, S.cT0J), S.cSy - S.cR, 0), { from: x2.start, to: x2.start + 2.9, color: C.orange, size: 36, anchor: 'below' });
  L.label('light dips by about $1\\,\\%$', v3(CX, S.cBase - 0.75, 0), { from: x2.start + 1.4, to: x3.start + 0.2, color: C.teal, size: 40, anchor: 'below' });
  L.label('Earth: a tiny dot', t => v3(S.cPx(t, S.cT0E), S.cSy - S.cR, 0), { from: x3.start, to: x3.start + 2.9, color: C.orange, size: 36, anchor: 'below' });
  L.label('dip: less than $0.01\\,\\%$', v3(CX, S.cBase - 0.55, 0), { from: x3.start + 1.0, to: xb.end, color: C.teal, size: 40, anchor: 'below' });
  L.label('almost no change', v3(CX + 3.2, S.cBase + 0.5, 0), { from: x3.start + 1.6, to: xb.end, color: C.dim, size: 30, anchor: 'above', dy: -2 });

  // =============== TOGETHER (X=280) ===============
  const g0 = gb.sentences[0], g1 = gb.sentences[1];
  const TX = 280; S.TX = TX; const GT = S.G.t = grp();
  { const pts = []; for (let i = 0; i <= 100; i++) { const u = i / 100; pts.push(v3(TX - 7.8 + 4.4 * u, 3.0 + 0.8 * Math.sin(u * TAU * 1.5 + 0.4), 0)); }
    S.tWob = L.glowLine(pts, { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GT.add(S.tWob); }
  S.tStar = starDisk(0.9); S.tStar.position.set(TX + 3.3, 3.0, 0); GT.add(S.tStar);
  S.tPl = shadowDisk(0.3); S.tPl.position.set(TX + 3.3, 3.0, 0.1); GT.add(S.tPl);
  S.tDip = L.glowLine([v3(TX + 4.7, 3.5, 0), v3(TX + 5.6, 3.5, 0), v3(TX + 5.8, 2.9, 0), v3(TX + 6.9, 2.9, 0), v3(TX + 7.1, 3.5, 0), v3(TX + 7.9, 3.5, 0)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GT.add(S.tDip);
  S.tA1 = staticArrow(v3(TX - 5.6, 1.5, 0), v3(TX - 5.6, 0.55, 0), C.yellow, 6, 0.4); GT.add(S.tA1);
  S.tA2 = staticArrow(v3(TX + 5.6, 1.5, 0), v3(TX + 5.6, 0.55, 0), C.yellow, 6, 0.4); GT.add(S.tA2);
  S.tRock = sphere(0.9, rockTex()); S.tRock.position.set(TX - 4.4, -2.2, 0); GT.add(S.tRock);
  S.tGas = sphere(1.55, bandTex(14, ['#d9b48a', '#c58a55', '#efd9b8', '#b0703c'])); S.tGas.position.set(TX + 4.4, -2.2, 0); GT.add(S.tGas);
  L.label('wobble', v3(TX - 5.6, 2.1, 0), { from: gb.start + 0.5, to: gb.end, color: C.teal, size: 38, anchor: 'below', dy: -6 });
  L.label('transit', v3(TX + 5.6, 2.1, 0), { from: g0.start + 2.2, to: gb.end, color: C.teal, size: 38, anchor: 'below', dy: -6 });
  L.label('mass', v3(TX - 5.6, 0.0, 0), { from: g0.start + 1.0, to: gb.end, color: C.orange, size: 64, anchor: 'center', weight: 700 });
  L.label('size', v3(TX + 5.6, 0.0, 0), { from: g0.start + 3.0, to: gb.end, color: C.orange, size: 64, anchor: 'center', weight: 700 });
  L.label('mass and size give the density', v3(TX, -0.15, 0), { from: g1.start - 0.1, to: gb.end, color: C.yellow, size: 38, anchor: 'center' });
  L.label('dense: rock', v3(TX - 4.4, -3.2, 0), { from: g1.start + 1.6, to: gb.end, color: C.orange, size: 34, anchor: 'below' });
  L.label('light: gas', v3(TX + 4.4, -3.85, 0), { from: g1.start + 1.6, to: gb.end, color: C.orange, size: 34, anchor: 'below' });
  L.label('?', v3(TX, -2.2, 0), { from: g1.start + 1.0, to: gb.end, color: C.yellow, size: 150, anchor: 'center', weight: 700 });

  // =============== TRAP (X=320) ===============
  const KX = 320; S.KX = KX; const GK = S.G.k = grp();
  S.kI = 38 * Math.PI / 180; S.kR = 1.9; S.kY = 0;
  S.kN = v3(Math.cos(S.kI), Math.sin(S.kI), 0); S.kE1 = v3(0, 0, 1); S.kE2 = new THREE.Vector3().crossVectors(S.kN, S.kE1);
  S.kPos = th => S.kE1.clone().multiplyScalar(S.kR * Math.cos(th)).add(S.kE2.clone().multiplyScalar(S.kR * Math.sin(th))).add(v3(KX, S.kY, 0));
  { const pts = []; for (let i = 0; i <= 120; i++) pts.push(S.kPos(TAU * i / 120));
    GK.add(L.glowLine(pts, { color: C.purple, width: 4, halo: 3, haloOpacity: 0.2, dashed: true })); }
  S.kStar = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), new THREE.MeshBasicMaterial({ color: '#FFC070' })); S.kStar.position.set(KX, S.kY, 0); GK.add(S.kStar);
  { const kg = L.glow(C.orange, 4, 0.6); kg.position.set(KX, S.kY, 0); GK.add(kg); }
  S.kPl = sphere(0.26, bandTex(3, ['#c97a3d', '#e0a060', '#a85d2c'])); GK.add(S.kPl);
  S.kEarth = sphere(0.65, earthTex()); S.kEarth.position.set(KX - 9.5, S.kY, 0); GK.add(S.kEarth);
  GK.add(L.glowLine([v3(KX - 8.7, S.kY, 0), v3(KX - 0.7, S.kY, 0)], { color: C.teal, width: 3, halo: 2.5, haloOpacity: 0.15, dashed: true }));
  S.kVfull = dynArrow(C.orange, 6); S.kVlos = dynArrow(C.teal, 8); S.kVhid = dynArrow(C.purple, 6); GK.add(S.kVfull, S.kVlos, S.kVhid);
  L.label('Earth', v3(KX - 9.5, S.kY, 0), { from: tb.start + 0.5, to: tb.end, color: C.teal, size: 34, anchor: 'below', dy: 28 });
  L.label('what we see', t => S.kLosTip, { from: tb.start + 6.4, to: tb.end, color: C.teal, size: 36, anchor: 'below' });
  L.label('hidden', t => S.kHidTip, { from: tb.start + 6.4, to: tb.end, color: C.purple, size: 36, anchor: 'below', dy: 6 });
  S.kLosTip = v3(); S.kHidTip = v3();
  L.trapCard({ from: tb.start + 0.25, panelsAt: tb.start + 3.4, to: tb.end - 0.1,
    right: { label: 'only a lower limit', tex: 'M_p \\sin i \\;(\\text{lower limit})', note: 'we see only part of the motion' },
    wrong: { label: 'the full planet mass', tex: 'M_p \\text{ measured directly}', note: 'a tilted orbit hides the rest' },
    why: 'We only see the part of the motion along our line of sight; a tilted orbit hides the rest.' });

  // =============== SUMMARY (X=360) ===============
  const SX = 360; S.SX = SX; const GE = S.G.e = grp();
  S.eC = v3(SX + 6.0, 1.2, 0); S.eR = 1.5; S.er = 0.5; S.eWob = 0.45; S.eP = 7.0;
  S.eStar = starDisk(S.eR, 0.66); GE.add(S.eStar);
  S.eGl = L.glow('#FFB060', 10, 0.5); GE.add(S.eGl);
  S.ePl = shadowDisk(S.er); GE.add(S.ePl);
  S.eOrb = L.glowLine(circ(v3(SX + 6.0, 1.2, 0.0), S.eWob, 'xy', 40), { color: C.purple, width: 4, halo: 3, haloOpacity: 0.3 }); GE.add(S.eOrb);
  S.eAxis = L.glowLine([v3(SX + 2.3, -2.5, 0), v3(SX + 9.8, -2.5, 0)], { color: C.dim, width: 2, halo: 2, haloOpacity: 0.08, opacity: 0.5, dashed: true }); GE.add(S.eAxis);
  S.eTr = L.glowLine([v3(SX + 2.3, -2.5, 0), v3(SX + 9.8, -2.5, 0)], { color: C.teal, width: 6, halo: 4, haloOpacity: 0.28 }); GE.add(S.eTr);
  S.ePh = t => TAU * (t - sb.start) / S.eP;
  S.eFlux = t => { const f = S.ePh(t), x = 3.2 * Math.sin(f), z = Math.cos(f); return z > 0 ? dip(Math.hypot(x, 0.35 * Math.cos(f)), S.eR, S.er) : 0; };
  const s0 = sb.sentences[0];
  L.label('the wobble: mass', v3(SX + 6.0, 3.3, 0), { from: s0.start + 3.2, to: Infinity, color: C.purple, size: 34, anchor: 'above' });
  L.label('the shadow: size', v3(SX + 6.0, -3.3, 0), { from: s0.start + 4.3, to: Infinity, color: C.teal, size: 34, anchor: 'below' });
  L.bigText([{ html: 'We find planets by what they do to their <span class="c-or">star</span>.', at: sb.start + 0.3 },
    { html: 'The <span class="c-pu">wobble</span> weighs them.', at: s0.start + 3.2 },
    { html: 'The <span class="c-te">shadow</span> measures them.', at: s0.start + 4.3 }],
    { from: sb.start + 0.2, css: { left: '110px', top: '300px', width: '850px' }, size: 60 });

  // =============== CAMERA ===============
  const s1h = h1.start;
  S.cam = camPath([
    { t: 0, pos: [0.4, 0.4, 12.5], look: [1.0, 0.2, 0], fov: 40 },
    { t: s1h - 0.01, pos: [0.9, 0.3, 9.2], look: [1.2, 0.1, 0], fov: 40 },
    { t: s1h, pos: [0, 0, 31], look: [0, 0.2, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [0.5, 0.2, 27], look: [0, 0.2, 0], fov: 40 },
    { t: mb.start, pos: [0, 0, 20], look: [0, 0, 0], fov: 40, ease: 'cut' },
    { t: mb.end, pos: [0, 0, 19], look: [0, 0, 0], fov: 40 },
    // wobble A top-down
    { t: wb.start, pos: [WX + 0.8, 15.5, 5.6], look: [WX, 0, 1.5], fov: 40, ease: 'cut' },
    { t: w1.start - 0.01, pos: [WX + 0.3, 14.0, 5.2], look: [WX, 0, 1.3], fov: 40 },
    // B close-up of the star's circle
    { t: w1.start, pos: [WX - 0.4, 6.0, 3.8], look: [WX - 0.1, 0, 0.3], fov: 40, ease: 'cut' },
    { t: w2.start - 0.01, pos: [WX + 0.2, 5.2, 3.2], look: [WX, 0, 0.3], fov: 40 },
    // C wide with Earth
    { t: w2.start, pos: [WX - 3.4, 13.5, 10], look: [WX - 3.4, 0, -0.2], fov: 40, ease: 'cut' },
    { t: w3.start - 0.01, pos: [WX - 3.0, 12, 9], look: [WX - 3.2, 0, -0.2], fov: 40 },
    // D spectrum
    { t: w3.start, pos: [SPX, -0.2, 17], look: [SPX, -0.1, 0], fov: 40, ease: 'cut' },
    { t: wb.end, pos: [SPX + 0.4, -0.1, 15.6], look: [SPX, -0.1, 0], fov: 40 },
    // why: lever
    { t: yb.start, pos: [YX + 1.2, 1.4, 14], look: [YX + 1.8, 1.0, 0], fov: 40, ease: 'cut' },
    { t: y0.start + 3.9, pos: [YX + 2.2, 1.2, 12.5], look: [YX + 2.0, 0.9, 0], fov: 40 },
    { t: y0.start + 4.0, pos: [SYX, 11.0, 3.6], look: [SYX, 0, 0.0], fov: 40, ease: 'cut' },
    { t: y1.start - 0.1, pos: [SYX + 0.3, 10.4, 3.4], look: [SYX, 0, 0.0], fov: 40 },
    { t: y1.start, pos: [SYX - 0.3, 11.2, 2.8], look: [SYX, 0, -1.0], fov: 40, ease: 'cut' },
    { t: y2.start - 0.12, pos: [SYX + 0.4, 10.4, 2.6], look: [SYX, 0, -1.0], fov: 40 },
    { t: y2.start - 0.1, pos: [BX - 1.6, 0.8, 14.5], look: [BX - 1.6, 0.4, 0], fov: 40, ease: 'cut' },
    { t: y3.start - 0.1, pos: [BX - 1.2, 0.6, 13.2], look: [BX - 1.4, 0.3, 0], fov: 40 },
    { t: y3.start, pos: [BX - 2.0, -0.1, 12.2], look: [BX - 1.9, -0.4, 0], fov: 40, ease: 'cut' },
    { t: yb.end, pos: [BX - 1.8, -0.2, 10.6], look: [BX - 1.8, -0.7, 0], fov: 40 },
    // transit A wide, B close, C card, D compare
    { t: xb.start, pos: [XX + 0.6, 2.8, 16.5], look: [XX, 0.4, 0], fov: 40, ease: 'cut' },
    { t: x0.start + 2.4, pos: [XX + 0.3, 2.4, 14.5], look: [XX, 0.4, 0], fov: 40 },
    { t: x0.start + 2.5, pos: [XX + 0.3, 0.4, 10.6], look: [XX, -0.7, 0], fov: 40, ease: 'cut' },
    { t: x1.start - 0.01, pos: [XX - 0.2, 0.2, 10.0], look: [XX, -0.7, 0], fov: 40 },
    { t: x1.start, pos: [XX - 3.4, 0.9, 15.5], look: [XX - 3.4, 0.0, 0], fov: 40, ease: 'cut' },
    { t: x2.start - 0.12, pos: [XX - 3.0, 0.8, 14.5], look: [XX - 3.2, 0.0, 0], fov: 40 },
    { t: x2.start - 0.1, pos: [CX + 0.3, 1.0, 14.5], look: [CX, 0.4, 0], fov: 40, ease: 'cut' },
    { t: x3.start - 0.01, pos: [CX - 0.2, 0.9, 13.4], look: [CX, 0.4, 0], fov: 40 },
    { t: x3.start, pos: [CX - 0.6, 0.8, 12.2], look: [CX - 0.4, 0.2, 0], fov: 40, ease: 'cut' },
    { t: xb.end, pos: [CX - 0.2, 0.7, 11.2], look: [CX - 0.2, 0.2, 0], fov: 40 },
    // together
    { t: gb.start, pos: [TX, 0.4, 17.5], look: [TX, 0.2, 0], fov: 40, ease: 'cut' },
    { t: g1.start - 0.1, pos: [TX + 0.3, 0.3, 16], look: [TX, 0.1, 0], fov: 40 },
    { t: g1.start - 0.09, pos: [TX, 0.0, 14.5], look: [TX, -0.9, 0], fov: 40, ease: 'cut' },
    { t: gb.end, pos: [TX + 0.3, 0.0, 13.2], look: [TX, -0.9, 0], fov: 40 },
    // trap
    { t: tb.start, pos: [KX - 3.5, 3.8, 14.0], look: [KX - 3.5, 2.6, 0], fov: 40, ease: 'cut' },
    { t: tb.start + 6.5, pos: [KX - 3.0, 3.6, 13.0], look: [KX - 3.2, 2.7, 0], fov: 40 },
    { t: tb.start + 6.51, pos: [KX - 2.4, 3.8, 12.0], look: [KX - 2.4, 2.8, 0], fov: 40, ease: 'cut' },
    { t: tb.end, pos: [KX - 2.0, 3.7, 11.4], look: [KX - 2.2, 2.85, 0], fov: 40 },
    // summary
    { t: sb.start, pos: [SX + 2.0, 0.5, 15], look: [SX + 2.2, 0.0, 0], fov: 40, ease: 'cut' },
    { t: sb.end, pos: [SX + 2.4, 0.4, 13.6], look: [SX + 2.3, 0.0, 0], fov: 40 },
  ]);
}

// ---------------- render ----------------
export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  const { hb, mb, wb, yb, xb, gb, tb, sb } = S.beats;
  applyCam(camera, S.cam(t), t, 0.03);
  ctx.scene.children.forEach(o => o.update && o.update(t));
  const G = S.G;
  const w1 = wb.sentences[1], w2 = wb.sentences[2], w3 = wb.sentences[3];
  const { y0, y1, y2, y3 } = S.y, { x0, x1, x2, x3 } = S.x;

  // ---- hook
  G.h.visible = t < hb.end + 0.2;
  if (G.h.visible) {
    const h1 = hb.sentences[1];
    const wide = t >= h1.start;
    S.hStar.scale.setScalar(wide ? 0.6 : 1); S.hGl.forEach((s, i) => { s.visible = true; s.material.opacity = [0.22, 0.09, 0.22][i] * (wide ? 0.45 : 1) * (0.92 + 0.08 * Math.sin(t * 3.1 + i)); });
    S.hPl.visible = !wide; S.hPlRing.visible = !wide; S.hPlRing.setOpacity(t > hb.sentences[0].start + 1.6 ? 0.55 + 0.45 * Math.sin(t * 4) ** 2 : 0);
    S.hPl.rotation.y = t * 0.5;
    S.hDots.forEach(d => d.visible = wide);
    S.hRings.forEach(r => { r.ring.visible = wide; r.ring.draw(wide ? easeOut(prog(t, r.at, r.at + 0.6)) : 0); });
  }

  // ---- wobble
  const wOn = inWin(t, wb.start, wb.end) && t < w3.start;
  G.w.visible = wOn;
  if (wOn) {
    const f = S.wph(t), sp = S.starPos(t), pp = S.plPos(t);
    S.wStar.position.copy(sp); S.wStarGl.position.copy(sp); S.wPl.position.copy(pp); S.wPl.rotation.y = t * 0.7;
    S.wLine.setPoints([sp, pp]);
    S.wLine.setOpacity(fade(t, wb.start + 0.6, w1.start, 0.4));
    S.wOrb.setOpacity(1); S.wSOrb.setOpacity(fade(t, wb.start + 1.5, Infinity, 0.5));
    S.wCom.forEach(c => c.setOpacity(fade(t, wb.start + 1.8, Infinity, 0.5)));
    const cin = t >= w2.start - 0.3;
    S.earth.visible = S.earthGl.visible = cin; S.los.setOpacity(cin ? 1 : 0); S.earth.rotation.y = t * 0.4;
    const vlos = -Math.sin(f);          // positive = toward Earth (left)
    const sv = Math.sin(f);
    if (cin) S.wVel.set(sp.clone().add(v3(0, 0.1, 1.15)), sp.clone().add(v3(sv * 2.6, 0.1, 1.15)), 0.5); else S.wVel.visible = false;
    S.lTo.opacity = clamp((-sv - 0.15) * 4); S.lAway.opacity = clamp((sv - 0.15) * 4);
  }
  // ---- spectrum
  const dOn = inWin(t, w3.start, wb.end);
  G.s.visible = dOn;
  if (dOn) {
    const sh = 0.95 * Math.sin(S.wph(t));
    S.sLines.forEach((m, i) => { m.position.x = S.SPX + S.sRest[i] + sh; });
    const p = clamp((t - S.vT0) / S.vDur);
    S.vCurve.draw(easeIn01(p) * 0 + p);
    const idx = Math.min(S.vPts.length - 1, Math.round(p * (S.vPts.length - 1)));
    S.vDot.position.copy(S.vPts[idx]); S.vDot.visible = p > 0.002;
    S.strip.material.opacity = 1;
  }

  // ---- why
  G.y.visible = inWin(t, yb.start, y0.start + 3.95);
  if (G.y.visible) {
    S.yPl.rotation.y = t * 0.6;
    S.yA1.visible = S.yA2.visible = true;
  }
  const y2on = inWin(t, y0.start + 4.0, y2.start - 0.1);
  G.y2.visible = y2on;
  if (y2on) {
    const ph = TAU * t / 3.0;
    S.sys.forEach(o => {
      const c = Math.cos(ph), s = Math.sin(ph);
      o.pl.position.set(o.cx + o.ap * c, 0, o.ap * s); o.pl.rotation.y = t * 0.6;
      o.star.position.set(o.cx - o.as * c, 0, -o.as * s); o.gl.position.copy(o.star.position);
    });
  }
  const bOn = inWin(t, y2.start - 0.1, yb.end);
  G.b.visible = bOn;
  if (bOn) {
    S.bJ.rotation.y = t * 0.5; S.bE.rotation.y = t * 0.9;
    S.barJ.draw(easeOut(prog(t, y2.start + 0.6, y2.start + 2.0)));
    S.barE.draw(easeOut(prog(t, y3.start + 0.3, y3.start + 0.9)));
  }

  // ---- transit
  const xOn = inWin(t, xb.start, x2.start - 0.1);
  G.x.visible = xOn;
  if (xOn) {
    const pp = S.xPos(t); S.xPl.position.copy(pp);
    S.xRingP.position.copy(pp); S.xRingP.position.z += 0.05;
    const ring = fade(t, x1.start + 0.3, x1.end + 0.5, 0.4);
    S.xRingS.setOpacity(ring); S.xRingP.setOpacity(ring);
    S.xOrb.setOpacity(fade(t, xb.start, x1.start, 0.5));
    const p = clamp((t - (S.xTc - S.xW)) / (2 * S.xW));
    S.xCurve.draw(p); S.xCurve.visible = p > 0.002 && t > xb.start;
    S.xAxis.setOpacity(1);
    const i = Math.min(S.xPts.length - 1, Math.round(p * (S.xPts.length - 1)));
    S.xDot.position.copy(S.xPts[i]);
  }
  const cOn = inWin(t, x2.start - 0.1, xb.end);
  G.c.visible = cOn;
  if (cOn) {
    const isE = t >= x3.start;
    const t0 = isE ? S.cT0E : S.cT0J;
    const px = S.cPx(t, t0);
    S.cJ.visible = !isE; S.cE.visible = isE; S.cEring.visible = isE;
    S.cJ.position.set(px, S.cSy, 0.1); S.cE.position.set(px, S.cSy, 0.1); S.cEring.position.set(px, S.cSy, 0.12);
    const pj = prog(t, S.cT0J, S.cT0J + S.cDur), pe = prog(t, S.cT0E, S.cT0E + S.cDur);
    S.cCJ.visible = !isE; S.cCE.visible = isE;
    if (!isE) S.cCJ.draw(pj); else S.cCE.draw(pe);
  }

  // ---- together
  const gOn = inWin(t, gb.start, gb.end);
  G.t.visible = gOn;
  if (gOn) {
    const g0 = gb.sentences[0], g1 = gb.sentences[1];
    S.tWob.draw(easeOut(prog(t, gb.start + 0.5, g0.start + 1.6)));
    const a = fade(t, g0.start + 2.2, Infinity, 0.4);
    S.tStar.visible = S.tPl.visible = a > 0.01; S.tDip.draw(easeOut(prog(t, g0.start + 2.4, g0.start + 3.6)));
    S.tA1.visible = t > g0.start + 0.8; S.tA2.visible = t > g0.start + 2.8;
    const b = fade(t, g1.start + 0.9, Infinity, 0.5);
    S.tRock.visible = S.tGas.visible = b > 0.01;
    S.tRock.scale.setScalar(0.4 + 0.6 * easeOut(prog(t, g1.start + 0.9, g1.start + 1.7)));
    S.tGas.scale.setScalar(0.4 + 0.6 * easeOut(prog(t, g1.start + 0.9, g1.start + 1.7)));
    S.tRock.rotation.y = t * 0.6; S.tGas.rotation.y = t * 0.3;
    S.tPl.position.set(S.TX + 3.3 + 0.9 * Math.sin(t * 1.2) * 0.4, 3.0, 0.1);
  }

  // ---- trap
  const kOn = inWin(t, tb.start, tb.end);
  G.k.visible = kOn;
  if (kOn) {
    const th = 0.8 + 0.6 * (t - tb.start);       // slow orbit angle
    const pp = S.kPos(th); S.kPl.position.copy(pp); S.kPl.rotation.y = t;
    // velocity of the planet at angle th; the star moves opposite
    const vdir = S.kE1.clone().multiplyScalar(-Math.sin(th)).add(S.kE2.clone().multiplyScalar(Math.cos(th)));
    const vs = vdir.clone().multiplyScalar(-1.5), c = v3(S.KX, S.kY, 0);
    const a0 = c.clone().add(v3(0, 0, 0.25));
    const full = a0.clone().add(vs);
    const los = a0.clone().add(v3(vs.x, 0, 0));
    const hid = a0.clone().add(v3(0, vs.y, vs.z));
    const lines = t > tb.start + 3.2;
    S.kVfull.set(a0, full, 0.4); S.kVlos.set(a0.clone().add(v3(0, 0, 0.1)), los.clone().add(v3(0, 0, 0.1)), 0.4); S.kVhid.set(a0, hid, 0.4);
    S.kVfull.visible = S.kVfull.visible && lines; S.kVlos.visible = S.kVlos.visible && lines; S.kVhid.visible = S.kVhid.visible && lines;
    S.kLosTip = los.clone().add(v3(0, 0, 0.3)); S.kHidTip = hid.clone();
  }

  // ---- summary
  const eOn = t >= sb.start - 0.01;
  G.e.visible = eOn;
  if (eOn) {
    const f = S.ePh(t), u = S.eC;
    const sx = u.x - S.eWob * Math.cos(f * 2.2), sy = u.y - S.eWob * Math.sin(f * 2.2);
    S.eStar.position.set(sx, sy, 0); S.eGl.position.set(sx, sy, -0.4);
    const px = sx + 3.2 * Math.sin(f), py = sy - 0.35 * Math.cos(f), pz = Math.cos(f);
    S.ePl.position.set(px, py, pz > 0 ? 0.5 : -0.5);
    const win = 1.0; // trace
    const pts = [], N = 200, W = 9.1, v = 2.6;
    for (let i = 0; i <= N; i++) {
      const uu = i / N, tau = t - (1 - uu) * W / v;
      const ff = S.ePh(tau);
      const d = Math.cos(ff) > 0 ? dip(Math.hypot(3.2 * Math.sin(ff), 0.35 * Math.cos(ff)), S.eR, S.er) : 0;
      pts.push(v3(S.SX + 2.3 + uu * W * 0.82, -2.5 - 9 * d, 0));
    }
    S.eTr.setPoints(pts); S.eTr.setOpacity(fade(t, sb.start + 0.4, Infinity, 0.6) * win);
    S.eOrb.position.set(0, 0, 0);
  }
}
function easeIn01(p) { return p; }
