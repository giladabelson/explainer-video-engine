// Snow line (Unit 3, ch. 8, part a): cloud -> spinning disk -> dust to planets -> temperature -> rock inside, giants outside -> migration.
import * as L from '/eng/lib.js';
const { THREE, v3, C, camPath, applyCam, fade, prog, easeInOut, easeOut, easeIn, lerp, clamp, smooth, backOut } = L;

const TAU = Math.PI * 2;
const X = { hook: -80, spin: 0, skater: -30, grow: 40, disk: 80, hot: 120 };
const AU = 1.3, SNOW = 3.0, DMAX = 9.5;
const HOT = '#FF7A5C', AMBER = '#FFC27A', ICE = '#9FDCFF', COLD = '#5C7CFF', DUST = '#9AA6D8';
let S = {};

// ---------- helpers ----------
const hex = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const mix = (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];
function discTex(stops, bands) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  if (bands) {
    g.save(); g.beginPath(); g.arc(128, 128, 124, 0, TAU); g.clip();
    bands.forEach(([y0, y1, col]) => { g.fillStyle = col; g.fillRect(0, y0 * 256, 256, (y1 - y0) * 256 + 1); });
    const sh = g.createRadialGradient(92, 88, 10, 128, 128, 130);
    sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.5)');
    g.fillStyle = sh; g.fillRect(0, 0, 256, 256); g.restore();
  } else {
    const gr = g.createRadialGradient(100, 96, 8, 128, 128, 126);
    stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const rockTex = (a, b, c) => discTex([[0, a], [0.55, b], [0.93, c], [1, 'rgba(0,0,0,0)']]);
const T_ROCK = () => rockTex('#E8C9A4', '#B88458', '#5B3E27');
const T_EARTH = () => rockTex('#BFE3FF', '#4F9BD6', '#1E4F7E');
const T_RED = () => rockTex('#F2B093', '#C4623E', '#6B2A18');
const T_PEB = () => rockTex('#E3DCCF', '#A59A8B', '#5B5348');
const T_ICECORE = () => rockTex('#FFFFFF', '#CFEAFF', '#6FA2D4');
const T_GIANT = () => discTex(null, [[0, 0.16, '#E8C79A'], [0.16, 0.3, '#C98B55'], [0.3, 0.44, '#F0D9B5'], [0.44, 0.58, '#B97847'],
  [0.58, 0.72, '#EBD1A8'], [0.72, 0.86, '#C48A58'], [0.86, 1, '#E3C195']]);
const T_GIANT2 = () => discTex(null, [[0, 0.2, '#BFD8E8'], [0.2, 0.38, '#8DB7D4'], [0.38, 0.6, '#CFE4F0'], [0.6, 0.8, '#7FA9C9'], [0.8, 1, '#B5D0E2']]);
const T_STAR = () => discTex([[0, '#FFFFFF'], [0.5, '#FFE9B8'], [0.9, '#FFB866'], [1, 'rgba(255,160,80,0)']]);
function ball(tex, d = 1, order = 6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(d); s.renderOrder = order; return s;
}
function dotTex() { return L.glowTexture([[0, 'rgba(255,255,255,1)'], [0.42, 'rgba(255,255,255,0.95)'], [0.6, 'rgba(255,255,255,0.3)'], [1, 'rgba(255,255,255,0)']]); }
/** point cloud with per-vertex colors */
function cloud(N, size, op = 1, add = true) {
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ map: dotTex(), vertexColors: true, size, transparent: true, opacity: op, depthWrite: false,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; p.pos = pos; p.col = col; p.N = N; p.op = op;
  p.put = (i, x, y, z) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; };
  p.tint = (i, c, k = 1) => { col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k; };
  p.commit = () => { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; };
  p.setO = k => { p.visible = k > 0.002; mat.opacity = op * k; };
  return p;
}
function starObj(d = 1) {
  const g = new THREE.Group();
  const h1 = L.glow('#FB923C', d * 5, 0.4), h2 = L.glow('#FFE2B0', d * 2.2, 0.5), b = ball(T_STAR(), d, 7);
  h1.renderOrder = 2; h2.renderOrder = 8; g.add(h1, b, h2); g.b = b; g.h1 = h1; g.h2 = h2;
  g.setD = x => { b.scale.setScalar(x); h1.scale.setScalar(x * 5); h2.scale.setScalar(x * 2.2); };
  return g;
}
const tempCol = d => d < SNOW ? mix(hex(HOT), hex(AMBER), clamp((d - 0.3) / (SNOW - 0.3))) : mix(hex(ICE), hex(COLD), clamp((d - SNOW) / (DMAX - SNOW)));
const wOmega = d => 0.9 / Math.pow(d + 0.5, 1.5);
const fadeSprite = (s, o, base = 1) => { s.visible = o > 0.003; s.material.opacity = base * o; };

export function setup(ctx) {
  const { scene, timing: T } = ctx;
  const b = id => T.beat(id);
  S.T = T;
  S.bgA = L.spaceBackground([[0, '#243e78'], [0.38, '#182c5a'], [0.7, '#0e1e46'], [1, '#07112b']]);
  S.bgB = L.spaceBackground([[0, '#284287'], [0.38, '#1b3062'], [0.7, '#10224f'], [1, '#091331']]);
  scene.background = S.bgA;
  L.nebula.gain = 1.0;
  S.sky = new THREE.Group(); scene.add(S.sky);
  S.stars = L.starfield(2600, 140, 7); scene.add(S.stars);
  S.neb = L.nebula(9, 7, 50); S.sky.add(S.neb);
  const hb = b('hook'), sp = b('spin'), gb = b('grow'), wb = b('why'), rb = b('result'), ob = b('hot'), sb = b('end');
  L.titleBlock(ctx.tj.kicker, ctx.tj.title, { from: 0.2, to: hb.sentences[2].start - 0.4 });

  // ================= HOOK: the solar system (X=-80)
  { const H = new THREE.Group(); H.position.set(X.hook, 0, 0); scene.add(H); S.H = H;
    S.hSun = starObj(0.9); H.add(S.hSun);
    const rd = d => 1.5 * Math.sqrt(d);
    const pl = [[0.39, 0.2, T_RED, 0.5], [0.72, 0.28, T_ROCK, 1.7], [1.0, 0.3, T_EARTH, 3.1], [1.52, 0.24, T_RED, 4.4],
      [5.2, 0.95, T_GIANT, -2.0], [9.6, 0.82, T_GIANT, 2.4], [19.2, 0.52, T_GIANT2, 4.0], [30, 0.5, T_GIANT2, 5.6]];
    S.hPl = pl.map(([d, dia, tx, a0], i) => {
      const s = ball(tx(), dia, 6); H.add(s);
      const ring = L.glowLine(L.arcPoints(v3(), rd(d), 0, TAU, 160, 'xz'), { color: i < 4 ? '#FFB48F' : '#8FB4FF', width: 2, halo: 2, haloOpacity: 0.08, opacity: 0.55 });
      H.add(ring);
      return { s, d, r: rd(d), a0, w: 0.5 / Math.pow(d, 0.75) * 0.75 };
    });
    S.hPos = (i, t) => { const p = S.hPl[i]; const a = p.a0 + p.w * t; return v3(X.hook + p.r * Math.cos(a), 0, p.r * Math.sin(a)); };
    const h0 = hb.sentences[0], h1 = hb.sentences[1], h2 = hb.sentences[2];
    L.label('small rocky planets', v3(X.hook + 0.3, 0, 3.0), { from: h0.start + 1.2, to: h1.start - 0.2, color: '#FFB48F', size: 40, anchor: 'below', dy: 10 });
    L.label('giants', () => S.hPos(4, S.lastT), { from: h1.start - 0.5, to: h2.start - 0.1, color: '#9FC4FF', size: 40, anchor: 'above', dy: -50 });
    L.label('far from the Sun', () => S.hPos(5, S.lastT), { from: h1.start + 1.0, to: h2.start - 0.1, color: C.purple, size: 32, anchor: 'below', dy: 46 });
    L.label('coincidence?', v3(X.hook + 0.5, 0.5, 0), { from: h2.start - 0.3, to: hb.end, color: C.yellow, size: 76, anchor: 'above', dy: -250, weight: 700 });
  }

  // ================= SPIN: cloud -> disk (X=0) + skater (X=-30)
  { const N = 3200, R = 4.4, r = L.rng(11); S.cN = N; S.cR = R;
    S.cl = cloud(N, 0.1, 0.85); S.cl.position.set(X.spin, 0, 0); scene.add(S.cl);
    S.cData = [];
    const cc = [hex('#B7C4FF'), hex('#C9B8FF'), hex('#9EC0FF'), hex('#FFD9C0')];
    for (let i = 0; i < N; i++) {
      const u = r() * 2 - 1, th = r() * TAU, s = Math.sqrt(1 - u * u), rr = Math.pow(r(), 0.62) * R;
      const rho0 = rr * s, y0 = rr * u * 0.8;
      S.cData.push({ rho0, y0, a0: th, th: (r() - 0.5) * 2 });
      S.cl.tint(i, cc[i % 4], 0.5 + 0.5 * r());
    }
    S.puffs = []; const rp = L.rng(5);
    for (let i = 0; i < 46; i++) {
      const u = rp() * 2 - 1, th = rp() * TAU, s = Math.sqrt(1 - u * u), rr = Math.cbrt(rp()) * R * 0.9;
      const sp2 = L.glow(['#6D7FD6', '#8F7BFF', '#5B8CFF'][i % 3], 2.6 + rp() * 2.4, 0.07);
      sp2.position.set(X.spin, 0, 0); scene.add(sp2);
      S.puffs.push({ s: sp2, rho0: rr * s, y0: rr * u * 0.8, a0: th, th: (rp() - 0.5) * 2, o: 0.07 + rp() * 0.04 });
    }
    S.star0 = starObj(0.3); S.star0.position.set(X.spin, 0, 0); scene.add(S.star0);
    S.sp = { a: sp.sentences[1].start, b: sp.sentences[3].end - 0.3, w0: 0.1, w1: 2.4 };
    S.phi = t => {
      const { a, b, w0, w1 } = S.sp, q = prog(t, a, b);
      return w0 * (t - sp.start) + w1 * (b - a) * q * q * q / 3 + w1 * Math.max(0, t - b);
    };
    S.cP = t => smooth(prog(t, S.sp.a + 0.5, S.sp.b));
    const s0 = sp.sentences[0], s1 = sp.sentences[1], s2 = sp.sentences[2], s3 = sp.sentences[3];
    L.label('cloud of gas and dust', v3(X.spin, 3.4, 0), { from: s0.start + 0.3, to: s1.start, color: C.white, size: 36, anchor: 'above' });
    L.label('<span class="c-te">spins faster</span> as it shrinks', v3(X.spin + 3.6, 3.1, 0), { from: s1.start + 1.6, to: s2.start - 0.1, color: C.white, size: 34, anchor: 'above' });
    L.label('newborn star', v3(X.spin, 0.1, 0), { from: s3.start + 1.4, to: sp.end, color: C.orange, size: 38, anchor: 'right', dx: -52, dy: 110 });
    L.label('flat disk', v3(X.spin + 4.4, 0, 0), { from: s3.start + 2.6, to: sp.end, color: C.white, size: 38, anchor: 'above', dy: -8 });
  }
  { const Z = new THREE.Group(); Z.position.set(X.skater, 0, 0); scene.add(Z); S.Z = Z;
    const lw = { color: C.white, width: 6, halo: 3, haloOpacity: 0.22 };
    Z.add(L.glowLine(L.arcPoints(v3(0, 2.55, 0), 0.34, 0, TAU, 40), lw));
    Z.add(L.glowLine([v3(0, 2.2, 0), v3(0, 0.55, 0)], lw));
    Z.add(L.glowLine([v3(0, 0.55, 0), v3(-0.35, -1.0, 0)], lw)); Z.add(L.glowLine([v3(0, 0.55, 0), v3(0.35, -1.0, 0)], lw));
    Z.add(L.glowLine([v3(-1.5, -1.12, 0), v3(1.5, -1.12, 0)], { color: ICE, width: 5, halo: 4, haloOpacity: 0.3 }));
    S.armL = L.glowLine([v3(0, 1.85, 0), v3(-1.4, 1.85, 0)], { color: C.purple, width: 7, halo: 3, haloOpacity: 0.25 });
    S.armR = L.glowLine([v3(0, 1.85, 0), v3(1.4, 1.85, 0)], { color: C.purple, width: 7, halo: 3, haloOpacity: 0.25 });
    Z.add(S.armL, S.armR);
    S.hL = L.glow(C.yellow, 0.5, 0.9); S.hR = L.glow(C.yellow, 0.5, 0.9); Z.add(S.hL, S.hR);
    S.zOrb = [0, 1, 2, 3, 4].map(() => { const g = L.glow(C.teal, 0.42, 0.9); Z.add(g); return g; });
    const s2 = sp.sentences[2];
    S.arm = t => lerp(1.4, 0.38, easeInOut(prog(t, s2.start + 0.9, s2.start + 2.4)));
    S.zPhi = t => { // spin angle grows faster as arms come in (w ~ 1/L^2)
      let ph = 0; const t0 = s2.start - 0.5, n = Math.max(0, Math.floor((t - t0) / 0.05));
      for (let k = 0; k < n; k++) { const a = S.arm(t0 + k * 0.05); ph += 0.05 * 3.2 / (a * a); }
      return ph;
    };
    L.label('arms out: slow', v3(X.skater + 1.6, 1.85, 0), { from: s2.start + 0.1, to: s2.start + 1.5, color: C.purple, size: 34 });
    L.label('arms in: <span class="c-te">fast!</span>', v3(X.skater + 1.1, 1.85, 0), { from: s2.start + 2.1, to: s2.end + 0.6, color: C.purple, size: 36 });
    L.label('spin is conserved', v3(X.skater, -1.45, 0), { from: s2.start + 1.2, to: s2.end + 0.6, color: C.white, size: 32, anchor: 'below' });
  }

  // ================= GROW: dust -> pebbles -> lumps -> planets (X=40)
  { const r = L.rng(21); const GX = X.grow;
    const P = [v3(GX - 2.4, 0.2, 0), v3(GX + 2.7, -0.4, 0)];
    S.gL = []; S.gP = []; S.gG = [];
    for (let k = 0; k < 6; k++) { const pl = k < 3 ? 0 : 1, a = (k % 3) * 2.1 + (pl ? 1.2 : 0.5);
      S.gL.push({ pl, c: P[pl].clone().add(v3(1.5 * Math.cos(a), 1.5 * Math.sin(a), (r() - 0.5) * 1.2)) }); }
    for (let j = 0; j < 24; j++) { const l = S.gL[j >> 2], a = r() * TAU;
      S.gP.push({ l: j >> 2, c: l.c.clone().add(v3(0.6 * Math.cos(a), 0.6 * Math.sin(a), (r() - 0.5) * 0.6)) }); }
    for (let i = 0; i < 240; i++) { const pb = S.gP[(i / 10) | 0], a = r() * TAU, rr = 0.9 + 2.5 * Math.sqrt(r());
      S.gG.push({ p: (i / 10) | 0, s: pb.c.clone().add(v3(rr * Math.cos(a) * 1.5, rr * Math.sin(a) * 0.9, (r() - 0.5) * 3)) }); }
    S.gGr = cloud(240, 0.24, 1, false); scene.add(S.gGr); S.gGr.col.fill(0.8);
    for (let i = 0; i < 240; i++) S.gGr.tint(i, hex(i % 3 ? '#E0BE94' : '#C9A887'), 0.9);
    S.gPe = S.gP.map(() => { const s = ball(T_PEB(), 0.3, 6); scene.add(s); return s; });
    S.gLu = S.gL.map(() => { const s = ball(T_ROCK(), 0.8, 6); scene.add(s); return s; });
    S.gPl = P.map((p, i) => { const s = ball(i ? T_RED() : T_EARTH(), 1.9, 6); s.position.copy(p); scene.add(s); return s; });
    const g = { m1: [31.7, 34.0], m2: [35.8, 37.8], m3: [38.0, 40.2] };
    S.gT = g;
    S.gGp = (i, t) => { const gg = S.gG[i], pb = S.gP[gg.p]; return gg.s.clone().lerp(pb.c, easeInOut(prog(t, ...g.m1))); };
    S.gPp = (j, t) => { const pb = S.gP[j], l = S.gL[pb.l]; return pb.c.clone().lerp(l.c, easeInOut(prog(t, ...g.m2))); };
    S.gLp = (k, t) => { const l = S.gL[k]; return l.c.clone().lerp(P[l.pl], easeInOut(prog(t, ...g.m3))); };
    const g0 = gb.sentences[0], g1 = gb.sentences[1];
    L.label('dust grains', () => S.gGp(7, S.lastT), { from: gb.start + 0.5, to: 34.2, color: C.white, size: 36, anchor: 'above' });
    L.label('pebbles', () => S.gPp(13, S.lastT), { from: 33.6, to: 36.4, color: C.white, size: 36, anchor: 'above' });
    L.label('lumps <span class="c-pu">kilometers</span> wide', () => S.gLp(4, S.lastT), { from: 36.8, to: 38.6, color: C.white, size: 34, anchor: 'above', dy: -10 });
    L.label('planets', () => P[1].clone().add(v3(0, 1.1, 0)), { from: 39.6, to: gb.end, color: C.white, size: 44, anchor: 'above' });
    L.label('planets', () => P[0].clone().add(v3(0, 1.1, 0)), { from: 39.6, to: gb.end, color: C.white, size: 44, anchor: 'above' });
  }

  // ================= DISK (X=80): why / result / hot / summary
  { const D = new THREE.Group(); D.position.set(X.disk, 0, 0); scene.add(D); S.D = D;
    const r = L.rng(41), N = 4200; S.dN = N;
    S.dd = [];
    for (let i = 0; i < N; i++) {
      const d = 0.15 + (DMAX - 0.15) * Math.pow(r(), 1.7);
      S.dd.push({ d, a0: r() * TAU, y: (r() - 0.5) * 0.05 * (0.4 + d) * 1.6, br: 0.5 + 0.5 * r() });
    }
    S.dIn = cloud(N, 0.16, 0.9); S.dOut = cloud(N, 0.14, 0.9);
    S.dIn.position.set(X.disk, 0, 0); S.dOut.position.set(X.disk, 0, 0);
    scene.add(S.dIn, S.dOut);
    S.ice = cloud(1800, 0.2, 0.9); S.ice.position.set(X.disk, 0, 0); scene.add(S.ice);
    S.iceD = [];
    const ri = L.rng(43);
    for (let i = 0; i < 1800; i++) S.iceD.push({ d: SNOW + (DMAX - SNOW) * Math.pow(ri(), 0.9), a0: ri() * TAU, y: (ri() - 0.5) * 0.12, br: 0.55 + 0.45 * ri() });
    S.dStar = starObj(0.34); S.dStar.position.set(X.disk, 0, 0); scene.add(S.dStar);
    const ringO = { color: '#E8F6FF', width: 3, halo: 3, haloOpacity: 0.25 };
    S.snow = L.glowLine(L.arcPoints(v3(X.disk, 0, 0), SNOW * AU, 0, TAU, 200, 'xz'), ringO);
    S.earthR = L.glowLine(L.arcPoints(v3(X.disk, 0, 0), 1 * AU, 0, TAU, 120, 'xz'), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.2, dashed: true });
    scene.add(S.snow, S.earthR);
    const aD = 0.5;  // direction of the measuring lines (angle from +x toward the camera)
    S.dir = v3(Math.cos(aD), 0, Math.sin(aD));
    S.rad3 = L.glowLine([v3(X.disk, 0, 0), v3(X.disk, 0, 0).add(S.dir.clone().multiplyScalar(SNOW * AU))], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.22 });
    S.rad1 = L.glowLine([v3(X.disk, 0, 0), v3(X.disk, 0, 0).add(S.dir.clone().multiplyScalar(1.0 * AU))], { color: C.purple, width: 5, halo: 3, haloOpacity: 0.22 });
    scene.add(S.rad3, S.rad1);
    S.ang = (d, a) => v3(X.disk + d * AU * Math.cos(a), 0, d * AU * Math.sin(a));
    S.dpt = d => v3(X.disk, 0, 0).add(S.dir.clone().multiplyScalar(d * AU));

    // planets
    const rk = [[0.55, 0.26, T_RED, 0.3], [0.85, 0.34, T_ROCK, 1.9], [1.2, 0.36, T_EARTH, 3.4], [1.75, 0.3, T_RED, 4.9]];
    S.rk = rk.map(([d, dia, tx, a0]) => { const s = ball(tx(), dia, 6); scene.add(s); return { s, d, dia, a0 }; });
    S.G = [{ d: 4.6, dia: 1.5, a0: 0.15, tx: T_GIANT }, { d: 8.0, dia: 1.2, a0: 3.7, tx: T_GIANT2 }].map(g => {
      const core = ball(T_ICECORE(), 0.22, 6), body = ball(g.tx(), 0.3, 6), halo = L.glow('#FFD9A8', 1, 0.0); halo.renderOrder = 3;
      scene.add(core, body, halo); return { ...g, core, body, halo };
    });
    S.pos = (d, a0, t, w = 0.03) => v3(X.disk + d * AU * Math.cos(a0 + w * t), 0, d * AU * Math.sin(a0 + w * t));
    S.rkp = (i, t) => { const p = S.rk[i]; return S.pos(p.d, p.a0, t, 0.06 / Math.pow(p.d, 1.5)); };
    S.gpos = (g, t) => S.pos(g.d, g.a0, t - 70, 0.002);
    // gas inflow particles around giant 0
    S.gas = cloud(120, 0.1, 0.9); scene.add(S.gas); S.gasD = []; const rg = L.rng(61);
    for (let i = 0; i < 120; i++) { S.gas.tint(i, hex('#FFE3C2'), 0.9); S.gasD.push({ ph: rg(), a: rg() * TAU }); }
    // migrating giant
    S.mig = ball(T_GIANT(), 0.62, 6); scene.add(S.mig);
    S.migHalo = L.glow('#FFB070', 1.8, 0.0); scene.add(S.migHalo);
    S.trail = L.glowLine([v3(X.disk, 0, 0), v3(X.disk + 1, 0, 0)], { color: '#FFC890', width: 5, halo: 4, haloOpacity: 0.25 });
    scene.add(S.trail);
    S.start5 = L.glowLine(L.arcPoints(v3(X.disk, 0, 0), 5.0 * AU, 0, TAU, 160, 'xz'), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.18, dashed: true });
    scene.add(S.start5);
    S.mq = t => easeInOut(prog(t, 85.7, 90.0));
    S.mr = t => lerp(5.0, 0.5, S.mq(t));
    S.mp = t => { const q = S.mq(t), a = 0.5 + 9 * Math.pow(q, 0.85); const rr = S.mr(t) * AU; return v3(X.disk + rr * Math.cos(a), 0, rr * Math.sin(a)); };
    S.migPts = t => { const out = [], n = 140, qEnd = S.mq(t); for (let i = 0; i <= n; i++) { const q = qEnd * i / n, a = 0.5 + 9 * Math.pow(q, 0.85), rr = lerp(5.0, 0.5, q) * AU; out.push(v3(X.disk + rr * Math.cos(a), 0, rr * Math.sin(a))); } return out; };

    // ---- labels: why
    const w0 = wb.sentences[0], w1 = wb.sentences[1], w2 = wb.sentences[2], w3 = wb.sentences[3];
    L.label('<span style="color:' + HOT + '">hot</span>', () => S.dpt(0.6).add(v3(0, 0, 0)), { from: w1.start + 0.9, to: w2.start, color: HOT, size: 44, anchor: 'below', dy: 20, weight: 700 });
    L.label('<span style="color:' + COLD + '">cold</span>', () => S.ang(5.2, 0.35), { from: w1.start + 2.8, to: w2.start, color: '#8FA8FF', size: 44, anchor: 'center', weight: 700 });
    L.label('distance <span class="c-pu">$d$</span> from the star', () => S.ang(3.0, 2.0), { from: w1.start + 0.2, to: w2.start, color: C.white, size: 32, anchor: 'center' });
    L.label('ice!', () => S.dpt(5.6), { from: w2.start + 1.5, to: w3.start - 0.3, color: '#E8F6FF', size: 48, anchor: 'above', dy: -12, weight: 700 });
    L.label('snow line', () => S.ang(SNOW, 3.0), { from: w3.start - 0.1, to: wb.end, color: '#E8F6FF', size: 42, anchor: 'right', dx: -4, weight: 700 });
    L.label('<span class="c-pu">$\\approx$ 3 AU</span>', () => S.dpt(1.5), { from: w3.start + 1.6, to: wb.end, color: C.purple, size: 38, anchor: 'below', dy: 8 });
    L.label('Earth: 1 AU', () => S.ang(1.0, 2.3), { from: w3.start + 0.7, to: wb.end, color: C.purple, size: 32, anchor: 'right', dx: -2, dy: 10 });
    L.formulaCard('\\textcolor{#2DD4BF}{T(\\textcolor{#C4A8FF}{d})} \\approx \\textcolor{#FB923C}{T_\\ast}\\sqrt{\\frac{\\textcolor{#FB923C}{r_\\ast}}{2\\,\\textcolor{#C4A8FF}{d}}}',
      { from: w1.start + 1.2, to: w2.start - 0.5, pos: 'top', size: 84,
        notes: ['<span class="c-or">$T_\\ast$, $r_\\ast$</span>: the star', '<span class="c-pu">$d$</span>: distance from it'] });

    // ---- labels: result
    const r0 = rb.sentences[0], r1 = rb.sentences[1], r2 = rb.sentences[2], r3 = rb.sentences[3];
    L.label('only <b>rock and metal</b> can be solid', () => S.ang(1.2, 4.4), { from: r0.start + 0.2, to: r0.start + 3.4, color: C.white, size: 34, anchor: 'center', dy: -190 });
    L.label('small rocky planets', () => S.rkp(2, S.lastT), { from: r0.start + 3.5, to: r1.start - 0.1, color: '#FFB48F', size: 42, anchor: 'below', dy: 64, weight: 700 });
    L.label('+ <b>ice</b>: much more solid material', () => S.dpt(6.2), { from: r1.start + 0.2, to: r2.start - 0.1, color: '#CFEBFF', size: 36, anchor: 'above', dy: -40 });
    L.label('big core', () => S.gpos(S.G[0], S.lastT), { from: r2.start + 0.2, to: r2.start + 2.4, color: '#CFEBFF', size: 36, anchor: 'right', dx: -60, dy: -60 });
    L.label('grabs <b>hydrogen gas</b>', () => S.gpos(S.G[0], S.lastT), { from: r2.start + 1.9, to: r3.start, color: '#FFE3C2', size: 36, anchor: 'right', dx: -150, dy: -110 });
    L.label('gas giant', () => S.gpos(S.G[0], S.lastT), { from: r3.start, to: rb.end, color: '#FFD9A8', size: 52, anchor: 'above', dy: -50, weight: 700 });

    // ---- labels: migration
    const o0 = ob.sentences[0], o1 = ob.sentences[1];
    L.label('formed far out', () => S.pos(5.0, 0.5, 0, 0).add(v3(0, 0, 0)), { from: 85.5, to: 87.6, color: C.purple, size: 40, anchor: 'right', dx: 0, dy: -64 });
    L.label('migrates inward', () => S.mp(S.lastT), { from: 87.4, to: 89.4, color: '#FFC890', size: 40, anchor: 'right', dx: -4, dy: -70 });
    L.label('hot Jupiter', () => S.mp(S.lastT), { from: 89.4, to: ob.end, color: C.orange, size: 42, anchor: 'right', dx: -10, dy: -78, weight: 700 });
  }

  // ================= HOT JUPITER close-up (X=120)
  { const HX = X.hot; S.hStar = starObj(1.1); S.hStar.position.set(HX, 0, 0); scene.add(S.hStar);
    S.hJ = ball(T_GIANT(), 0.8, 6); scene.add(S.hJ); S.hJh = L.glow('#FF8A50', 2.4, 0.45); scene.add(S.hJh);
    S.hOrb = L.glowLine(L.arcPoints(v3(HX, 0, 0), 2.3, 0, TAU, 120, 'xz'), { color: C.purple, width: 3, halo: 3, haloOpacity: 0.2, dashed: true }); scene.add(S.hOrb);
    S.hjp = t => { const a = 0.6 + 1.5 * (t - 80.5); return v3(HX + 2.3 * Math.cos(a), 0, 2.3 * Math.sin(a)); };
    const o0 = ob.sentences[0];
    L.label('gas giant', () => S.hjp(S.lastT), { from: o0.start + 0.6, to: o0.end + 0.1, color: '#FFD9A8', size: 44, anchor: 'above', dy: -50, weight: 700 });
    L.label('very <span class="c-pu">close</span> to its star', v3(HX, -0.9, 0), { from: o0.start + 1.8, to: o0.end + 0.1, color: C.white, size: 38, anchor: 'below', dy: 150 });
  }

  // ================= SUMMARY labels (disk X=80, final arrangement)
  { const s0 = sb.sentences[0];
    L.bigText([{ html: 'Temperature <span class="c-te">sorts</span> the disk.', at: sb.start + 0.5 },
      { html: '<span style="color:' + HOT + '">Hot</span>: rock.', at: s0.start + 2.3 },
      { html: '<span style="color:' + COLD + '">Cold</span>: ice and giants.', at: s0.start + 4.0 },
      { html: 'Migration can shuffle the order.', at: s0.start + 6.0 }],
      { from: sb.start + 0.2, css: { left: '90px', top: '110px' }, size: 70 });
  }

  // ---------- camera
  const sk = sp.sentences[2];
  const dsk = (x, y, z, lx = 0, ly = 0, lz = 0) => ({ pos: [X.disk + x, y, z], look: [X.disk + lx, ly, lz] });
  const gp = S0 => { const p = S.pos(S.G[0].d, S.G[0].a0, 0); return p; };
  const G0 = S.pos(4.6, 0.15, 0), G1 = S.pos(8.0, 3.7, 0);
  S.cam = camPath([
    // hook
    { t: 0, pos: [X.hook - 1.2, 2.8, 9.5], look: [X.hook + 0.6, 0, 0.2], fov: 40 },
    { t: hb.sentences[1].start - 0.3, pos: [X.hook + 0.6, 2.4, 7.0], look: [X.hook + 0.6, 0, 0.3], fov: 40 },
    { t: hb.sentences[1].start - 0.3 + 0.001, pos: [X.hook + 2, 4.5, 15], look: [X.hook + 1, 0, 0], fov: 40, ease: 'cut' },
    { t: hb.sentences[2].start - 0.3, pos: [X.hook + 0.5, 4.0, 14], look: [X.hook + 1.0, 0, 0], fov: 40 },
    { t: hb.sentences[2].start - 0.3 + 0.001, pos: [X.hook, 11, 17], look: [X.hook + 1.5, 0, 0], fov: 40, ease: 'cut' },
    { t: hb.end, pos: [X.hook, 9, 20], look: [X.hook + 1.5, 0, 0], fov: 40 },
    // spin
    { t: sp.start, pos: [X.spin, 2.0, 14], look: [X.spin, 0, 0], fov: 40, ease: 'cut' },
    { t: sk.start - 0.3, pos: [X.spin + 0.5, 3.2, 12], look: [X.spin, 0, 0], fov: 40 },
    { t: sk.start - 0.3 + 0.001, pos: [X.skater, 0.8, 8.4], look: [X.skater, 0.5, 0], fov: 40, ease: 'cut' },
    { t: sk.end + 0.6, pos: [X.skater - 0.2, 0.6, 7.6], look: [X.skater, 0.6, 0], fov: 40 },
    { t: sk.end + 0.6 + 0.001, pos: [X.spin, 4.2, 12.5], look: [X.spin, 0, 0], fov: 40, ease: 'cut' },
    { t: sp.end, pos: [X.spin + 0.8, 1.6, 11.5], look: [X.spin, 0, 0], fov: 40 },
    // grow
    { t: gb.start, pos: [X.grow - 0.4, 0.5, 8.0], look: [X.grow - 0.4, 0, 0], fov: 40, ease: 'cut' },
    { t: 35.3, pos: [X.grow + 0.4, 0.4, 9.2], look: [X.grow, 0, 0], fov: 40 },
    { t: 35.3 + 0.001, pos: [X.grow + 3, 1.5, 9], look: [X.grow - 0.4, 0, 0], fov: 40, ease: 'cut' },
    { t: gb.end, pos: [X.grow + 0.6, 0.6, 10.2], look: [X.grow, 0, 0], fov: 40 },
    // why
    { t: wb.start, ...dsk(0, 7.5, 13.5, 0, 0, -3), fov: 40, ease: 'cut' },
    { t: wb.sentences[2].start - 0.2, ...dsk(1, 6.5, 11.5, 0, 0, -2.5), fov: 40 },
    { t: wb.sentences[2].start - 0.2 + 0.001, ...dsk(5.5, 5.5, 11, 4, 0, 1), fov: 40, ease: 'cut' },
    { t: wb.sentences[3].start - 0.2, ...dsk(3.5, 6.2, 11.5, 3.2, 0, 1), fov: 40 },
    { t: wb.sentences[3].start - 0.2 + 0.001, ...dsk(0.6, 7.5, 10.5, 0.8, 0, 0.9), fov: 40, ease: 'cut' },
    { t: wb.end, ...dsk(0.4, 8.5, 12, 0.6, 0, 1.0), fov: 40 },
    // result
    { t: rb.start, ...dsk(1.2, 3.4, 6.2, 0.9, 0, 0.8), fov: 40, ease: 'cut' },
    { t: rb.sentences[1].start - 0.3, ...dsk(2.0, 2.6, 5.6, 1.4, 0, 0.8), fov: 40 },
    { t: rb.sentences[1].start - 0.3 + 0.001, ...dsk(6.5, 6.0, 12, 5.8, 0, 2.5), fov: 40, ease: 'cut' },
    { t: rb.sentences[2].start - 0.3, ...dsk(7.5, 5.0, 11, 6.2, 0, 2.6), fov: 40 },
    { t: rb.sentences[2].start - 0.3 + 0.001, pos: [G0.x + 0.4, 2.2, G0.z + 8.0], look: [G0.x - 0.5, 0, G0.z], fov: 40, ease: 'cut' },
    { t: rb.sentences[3].start - 0.2, pos: [G0.x + 0.2, 2.4, G0.z + 9.2], look: [G0.x - 0.3, 0, G0.z], fov: 40 },
    { t: rb.sentences[3].start - 0.2 + 0.001, ...dsk(5, 9.0, 17, 4.5, 0, 3), fov: 40, ease: 'cut' },
    { t: rb.end, ...dsk(4.2, 10, 20, 4, 0, 3), fov: 40 },
    // hot jupiter
    { t: ob.start, pos: [X.hot - 1.5, 1.6, 8.0], look: [X.hot + 0.2, 0, 0.5], fov: 40, ease: 'cut' },
    { t: 85.3, pos: [X.hot + 1.5, 2.0, 7.0], look: [X.hot, 0, 0.5], fov: 40 },
    { t: 85.3 + 0.001, ...dsk(1.5, 11, 14, 1.0, 0, 2.2), fov: 40, ease: 'cut' },
    { t: 88.5, ...dsk(0.6, 9.5, 11.5, 0.6, 0, 1.4), fov: 40 },
    { t: ob.end, ...dsk(-0.4, 6.5, 8.5, 0.2, 0, 0.2), fov: 40 },
    // summary
    { t: sb.start, ...dsk(0, 4.4, 13.5, 0, 2.0, 0), fov: 40, ease: 'cut' },
    { t: sb.end, ...dsk(0.4, 4.0, 12.5, 0.2, 1.8, 0), fov: 40 },
  ]);
  S.lastT = 0;
}

export function render(t, ctx) {
  const { camera, timing: T } = ctx;
  S.lastT = t;
  const hb = T.beat('hook'), sp = T.beat('spin'), gb = T.beat('grow'), wb = T.beat('why'), rb = T.beat('result'), ob = T.beat('hot'), sb = T.beat('end');
  const st = S.cam(t);
  applyCam(camera, st, t, 0.025);
  ctx.scene.background = (t >= gb.start && t < rb.start) ? S.bgB : S.bgA;
  S.sky.position.copy(camera.position); S.sky.quaternion.copy(camera.quaternion); S.stars.position.copy(camera.position);
  ctx.scene.children.forEach(o => o.update && o.update(t));
  S.stars.update(t);

  // ---------- hook
  const hOn = t < hb.end + 0.1;
  S.H.visible = hOn;
  if (hOn) {
    S.hPl.forEach((p, i) => { const q = S.hPos(i, t); p.s.position.set(q.x - X.hook, q.y, q.z); });
  }

  // ---------- spin
  const cOn = t >= sp.start - 0.05 && t < sp.end + 0.1;
  S.cl.setO(cOn ? 1 : 0); S.puffs.forEach(p => { p.s.visible = cOn; }); S.star0.visible = cOn;
  if (cOn) {
    const p = S.cP(t), ph = S.phi(t), R = S.cR;
    const place = (d, i, put) => {
      const rho = d.rho0 * (1 - 0.5 * p * (1 - d.rho0 / R)), y = d.y0 * (1 - p) + d.th * 0.05 * p * (0.4 + d.rho0 / R);
      const ang = d.a0 + ph * (0.5 + 1.1 * Math.pow(Math.max(0, 1 - d.rho0 / R), 1.5));
      put(i, rho * Math.cos(ang), y, rho * Math.sin(ang));
    };
    S.cData.forEach((d, i) => place(d, i, (k, x, y, z) => S.cl.put(k, x, y, z)));
    S.cl.commit();
    S.puffs.forEach((q, i) => { place(q, i, (k, x, y, z) => q.s.position.set(X.spin + x, y, z)); q.s.material.opacity = q.o * (1 - 0.35 * p); });
    S.star0.setD(lerp(0.3, 0.7, p)); S.star0.h1.material.opacity = 0.12 + 0.25 * p; S.star0.h2.material.opacity = 0.3 + 0.3 * p;
    S.cl.material.size = lerp(0.1, 0.085, p);
  }
  const zOn = t >= sp.sentences[2].start - 0.35 && t < sp.sentences[2].end + 0.7;
  S.Z.visible = zOn;
  if (zOn) {
    const a = S.arm(t);
    S.armL.setPoints([v3(0, 1.85, 0), v3(-a, 1.85, 0)]); S.armR.setPoints([v3(0, 1.85, 0), v3(a, 1.85, 0)]);
    S.hL.position.set(-a, 1.85, 0.05); S.hR.position.set(a, 1.85, 0.05);
    const ph = S.zPhi(t);
    S.zOrb.forEach((g, i) => { const an = ph + i * TAU / 5; g.position.set(1.0 * Math.cos(an), 0.55 + 0.35 * Math.sin(an * 0.5 + i), 0.9 * Math.sin(an)); });
  }

  // ---------- grow
  const gOn = t >= gb.start - 0.05 && t < gb.end + 0.1, gT = S.gT;
  S.gGr.setO(gOn ? 1 : 0);
  S.gPe.forEach(s => { s.visible = false; }); S.gLu.forEach(s => { s.visible = false; }); S.gPl.forEach(s => { s.visible = false; });
  if (gOn) {
    const grOp = 1 - prog(t, gT.m1[1] - 0.5, gT.m1[1] + 0.2);
    for (let i = 0; i < 240; i++) { const p = S.gGp(i, t); S.gGr.put(i, p.x, p.y + 0.12 * Math.sin(t * 1.6 + i), p.z); }
    S.gGr.setO(grOp * fade(t, gb.start, Infinity, 0.5)); S.gGr.commit();
    S.gPe.forEach((s, j) => {
      const o = prog(t, gT.m1[1] - 0.5, gT.m1[1] + 0.3) * (1 - prog(t, gT.m2[1] - 0.5, gT.m2[1] + 0.2));
      fadeSprite(s, o); s.position.copy(S.gPp(j, t)); s.scale.setScalar(0.26 + 0.05 * Math.sin(j));
    });
    S.gLu.forEach((s, k) => {
      const o = prog(t, gT.m2[1] - 0.5, gT.m2[1] + 0.3) * (1 - prog(t, gT.m3[1] - 0.4, gT.m3[1] + 0.2));
      fadeSprite(s, o); s.position.copy(S.gLp(k, t)); s.scale.setScalar(0.8 + 0.12 * Math.sin(k * 2));
    });
    S.gPl.forEach((s, i) => { const o = prog(t, gT.m3[1] - 0.4, gT.m3[1] + 0.3); fadeSprite(s, o); s.scale.setScalar(1.9 * (0.8 + 0.2 * backOut(prog(t, gT.m3[1] - 0.4, gT.m3[1] + 0.6)))); });
  }

  // ---------- disk (why .. summary)
  const dOn = t >= wb.start - 0.05;
  const w1 = wb.sentences[1], w2 = wb.sentences[2], w3 = wb.sentences[3], r1 = rb.sentences[1], r2 = rb.sentences[2], r3t = rb.sentences[3].start;
  S.dIn.setO(dOn ? 1 : 0); S.dOut.setO(dOn ? 1 : 0); S.ice.setO(0);
  S.dStar.visible = dOn;
  [S.snow, S.earthR, S.rad3, S.rad1, S.start5, S.trail].forEach(o => { if (!dOn) o.setOpacity(0); });
  S.rk.forEach(p => { p.s.visible = false; });
  S.G.forEach(g => { g.core.visible = g.body.visible = g.halo.visible = false; });
  S.gas.setO(0); S.mig.visible = false; S.migHalo.visible = false; S.trail.setOpacity(0); S.start5.setOpacity(0);
  S.hStar.visible = S.hJ.visible = S.hJh.visible = false; S.hOrb.setOpacity(0);
  if (dOn) {
    // temperature coloring: neutral -> temperature map
    const tk = smooth(prog(t, w1.start + 0.6, w1.start + 2.8));
    const sumHold = t >= sb.start;
    const dustO = ((t >= ob.start && t < sb.start) ? 0.7 : t >= sb.start ? 0.8 : 1) * (1 - 0.85 * smooth(prog(t, r2.start - 0.3, r2.start + 0.2)) * (1 - smooth(prog(t, r3t - 0.5, r3t))));
    const iceK = smooth(prog(t, w2.start + 1.0, w2.start + 2.4));
    const rich = smooth(prog(t, r1.start + 0.2, r1.start + 1.2)) * (1 - prog(t, ob.start, ob.start + 0.5));
    const dust = hex(DUST), nIn = [], base = 0.52;
    let iIn = 0, iOut = 0;
    S.dd.forEach((q, i) => {
      const w = wOmega(q.d), a = q.a0 + w * (t - wb.start) * 0.55;
      const x = q.d * AU * Math.cos(a), z = q.d * AU * Math.sin(a);
      const c = mix(dust, tempCol(q.d), tk);
      const inside = q.d < SNOW;
      const P = inside ? S.dIn : S.dOut, k = inside ? iIn++ : iOut++;
      P.put(k, x, q.y, z); P.tint(k, c, base * q.br * (inside ? 0.85 : 0.6));
    });
    S.dIn.geometry.setDrawRange(0, iIn); S.dOut.geometry.setDrawRange(0, iOut);
    S.dIn.commit(); S.dOut.commit();
    S.dIn.setO(dustO); S.dOut.setO(dustO * (1 + 0.0));
    S.dOut.material.size = lerp(0.13, 0.17, rich);
    // ice sparkles outside the snow line
    S.ice.setO(iceK * dustO * (0.55 + 0.45 * rich) * (t < ob.start || t >= sb.start ? 1 : 0.6));
    const ic = hex('#E8F6FF');
    S.iceD.forEach((q, i) => { const a = q.a0 + wOmega(q.d) * (t - wb.start) * 0.55; S.ice.put(i, q.d * AU * Math.cos(a), q.y, q.d * AU * Math.sin(a)); S.ice.tint(i, ic, 0.9 * q.br); });
    S.ice.commit();
    S.dStar.setD(0.34); S.dStar.visible = true;
    // snow line, rulers
    const ringP = easeOut(prog(t, w2.start + 0.3, w2.start + 2.2));
    S.snow.draw(ringP); S.snow.setOpacity(ringP > 0 ? 1 : 0);
    const rulerOn = t >= w3.start - 0.1 && t < ob.start || t >= sb.start;
    const rp = easeOut(prog(t, w3.start + 0.1, w3.start + 1.4));
    S.rad3.setOpacity(t >= w3.start && t < wb.end ? 1 : 0); S.rad3.draw(rp);
    S.rad1.setOpacity(t >= w3.start + 0.5 && t < wb.end ? 1 : 0); S.rad1.draw(easeOut(prog(t, w3.start + 0.5, w3.start + 1.6)));
    S.earthR.setOpacity(t >= w3.start + 0.5 && t < wb.end ? 0.9 : 0);
    if (t < w2.start) S.snow.setOpacity(0);
    if (t >= ob.start && t < sb.start) S.snow.setOpacity(0.3);
    // rocky planets
    const rkOn = t >= rb.start && !(t >= ob.start && t < sb.start);
    S.rk.forEach((p, i) => {
      const pop = backOut(prog(t, rb.start + 0.5 + 0.55 * i, rb.start + 1.3 + 0.55 * i));
      const sum = t >= sb.start ? 1 : 1;
      p.s.visible = rkOn; if (!rkOn) return;
      const q = S.pos(p.d, p.a0, t, 0.06 / Math.pow(p.d, 1.5));
      p.s.position.copy(q); p.s.scale.setScalar(p.dia * pop * (t >= sb.start ? 1.0 : 1.0));
    });
    // giants
    const gKeys = [[r2.start + 0.3, r2.start + 4.4], [r2.start + 2.4, rb.end - 0.5]];
    const gOn = t >= r1.start - 0.3 && !(t >= ob.start && t < sb.start);
    S.G.forEach((g, i) => {
      g.core.visible = g.body.visible = g.halo.visible = gOn; if (!gOn) return;
      const q = S.gpos(g, t), [a, b] = gKeys[i];
      const gr = t >= sb.start ? 1 : easeInOut(prog(t, a, b));
      const coreIn = smooth(prog(t, r1.start + 0.4 + 0.6 * i, r1.start + 1.4 + 0.6 * i));
      g.core.position.copy(q); g.body.position.copy(q); g.halo.position.copy(q);
      g.core.scale.setScalar(0.4 * coreIn * (gr > 0.05 ? 1 - 0.8 * gr : 1)); g.core.visible = coreIn > 0.01 && gr < 0.95;
      g.body.scale.setScalar(lerp(0.0001, g.dia, gr)); g.body.visible = gr > 0.01;
      g.halo.scale.setScalar(g.dia * (1.4 + 1.6 * (1 - gr)) * 1.2); g.halo.material.opacity = 0.5 * Math.sin(Math.PI * clamp(gr * 1.4)) * 0.8 + 0.12 * gr;
    });
    // hydrogen inflow to giant 0
    const gi = t >= r2.start + 0.4 && t < r2.end + 2.0;
    S.gas.setO(gi ? fade(t, r2.start + 0.4, r2.end + 1.9, 0.5) : 0);
    if (gi) {
      const g = S.G[0], q = S.gpos(g, t);
      S.gasD.forEach((p, i) => { const u = (p.ph + (t - r2.start) * 0.35) % 1, rr = lerp(2.6, 0.35, u), a = p.a + 3.2 * u + i;
        S.gas.put(i, q.x + rr * Math.cos(a), q.y + 0.4 * rr * Math.sin(a * 0.7) * 0.4, q.z + rr * Math.sin(a) * 0.8); });
      S.gas.commit();
    }
    // migration
    if (t >= ob.start && t < sb.start) {
      const mOn = t >= 85.3;
      const mp = S.mp(t);
      S.mig.visible = mOn; S.migHalo.visible = mOn; S.mig.position.copy(mp); S.migHalo.position.copy(mp);
      S.migHalo.material.opacity = 0.05 + 0.4 * S.mq(t);
      S.mig.scale.setScalar(0.62 - 0.1 * S.mq(t));
      S.trail.setPoints(S.migPts(t)); S.trail.setOpacity(mOn && S.mq(t) > 0.01 ? 0.9 : 0);
      S.start5.setOpacity(mOn ? 0.8 : 0);
      S.dStar.setD(0.34); S.dStar.h1.material.opacity = 0.5 + 0.3 * S.mq(t);
      S.snow.setOpacity(0.35);
    }
    // hot jupiter close-up
    if (t >= ob.start && t < 85.3) {
      S.hStar.visible = true; S.hJ.visible = true; S.hJh.visible = true; S.hOrb.setOpacity(0.9);
      const p = S.hjp(t); S.hJ.position.copy(p); S.hJh.position.copy(p);
      S.hJh.material.opacity = 0.35 + 0.1 * Math.sin(t * 5);
      S.hStar.setD(1.1);
      S.dStar.visible = false; S.dIn.setO(0); S.dOut.setO(0); S.ice.setO(0); S.snow.setOpacity(0);
    }
  }
}
