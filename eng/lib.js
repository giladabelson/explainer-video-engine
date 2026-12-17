// lib.js - deterministic helpers for explainer scenes. Everything is a pure function of t.
// v2 (10.12.2026): anti-jitter overlay (no pixel snapping, label smoothing), formulaBuild + dock, compare,
// textStyle, safe zones, focus ring, countUp, callout lines, grid plane, light-cone helper.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';

export { THREE };
export const W = 1920, H = 1080;
export const C = {
  orange: '#FB923C', teal: '#2DD4BF', purple: '#C4A8FF', yellow: '#FDE68A', amber: '#FBBF24',
  red: '#F87171', green: '#4ADE80', white: '#E7ECF6', dim: '#94A3B8', ink: '#2B2418', rust: '#B4532A', blue: '#7DB7FF',
};
export const SUB_TOP = H - 170; // nothing but subtitles below this line

// ---------- math / timing ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const easeInOut = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
export const easeOut = p => 1 - Math.pow(1 - p, 3);
export const easeIn = p => p * p * p;
export const smooth = p => p * p * (3 - 2 * p);
export const smoother = p => p * p * p * (p * (p * 6 - 15) + 10);
export const backOut = p => { const c = 1.6; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
export function fade(t, a, b = Infinity, f = 0.35) {
  if (t < a || t > b) return 0;
  return Math.min(smooth(clamp((t - a) / f)), b === Infinity ? 1 : smooth(clamp((b - t) / f)));
}
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const v3 = (x = 0, y = 0, z = 0) => Array.isArray(x) ? new THREE.Vector3(...x) : new THREE.Vector3(x, y, z);
export const bounce = (t, period) => { const u = ((t / period) % 1 + 1) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; };
/** stage helper: progress 0..1 of [a,b] with smoother easing */
export const sm = (t, a, b) => smoother(prog(t, a, b));

// ---------- timing.json access ----------
export class Timing {
  constructor(tj) { this.tj = tj; this.byId = Object.fromEntries(tj.beats.map(b => [b.id, b])); }
  beat(id) { const b = this.byId[id]; if (!b) throw new Error('no beat ' + id); return b; }
  sent(id, i = 0) { const s = this.beat(id).sentences[i]; if (!s) throw new Error(`no sentence ${id}[${i}]`); return s; }
  at(t) { return this.tj.beats.find(b => t >= b.start && t < b.end) || this.tj.beats[this.tj.beats.length - 1]; }
  get duration() { return this.tj.duration; }
}

// ---------- camera ----------
export function camPath(keys) {
  keys = keys.slice().sort((a, b) => a.t - b.t);
  return t => {
    let i = keys.findIndex(k => k.t > t);
    if (i === -1) i = keys.length;
    const k1 = keys[Math.min(i, keys.length - 1)], k0 = keys[Math.max(i - 1, 0)];
    if (i === 0 || i === keys.length || k1.ease === 'cut') {
      const k = i === 0 ? keys[0] : k0;
      return { pos: v3(k.pos), look: v3(k.look), fov: k.fov || 40, roll: k.roll || 0 };
    }
    const raw = (t - k0.t) / (k1.t - k0.t);
    const e = k1.ease === 'out' ? easeOut(raw) : k1.ease === 'linear' ? raw : k1.ease === 'smooth' ? smoother(raw) : easeInOut(raw);
    return {
      pos: v3(k0.pos).lerp(v3(k1.pos), e), look: v3(k0.look).lerp(v3(k1.look), e),
      fov: lerp(k0.fov || 40, k1.fov || 40, e), roll: lerp(k0.roll || 0, k1.roll || 0, e),
    };
  };
}
/** drift: slow, low-frequency wander so the camera never stops. v2: the look point drifts with the
 *  position (no parallax wobble of the subject) and the amplitude is smaller (0.035). */
export function applyCam(camera, st, t, drift = 0.035) {
  const d = drift * st.pos.distanceTo(st.look);
  const off = v3(Math.sin(t * 0.21) * d, Math.sin(t * 0.17 + 1) * d * 0.6, Math.cos(t * 0.13) * d * 0.4);
  camera.position.copy(st.pos).add(off);
  camera.fov = st.fov; camera.updateProjectionMatrix();
  camera.up.set(Math.sin(st.roll), Math.cos(st.roll), 0);
  camera.lookAt(st.look.clone().add(off.multiplyScalar(0.6)));
  camera.updateMatrixWorld();
}

// ---------- textures / glow ----------
const texCache = {};
export function glowTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]) {
  const key = JSON.stringify(stops);
  if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return (texCache[key] = tex);
}
export function glow(color = C.yellow, size = 1, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}
export function fadeGroup(g, o) {
  g.visible = o > 0.001;
  if (!g.visible) return g;
  g.traverse(m => { if (m.material && m.material.opacity !== undefined) {
    m.material.transparent = true; if (m.userData.o0 === undefined) m.userData.o0 = m.material.opacity; m.material.opacity = m.userData.o0 * o; } });
  return g;
}

// ---------- background ----------
export function spaceBackground(stops = [[0, '#1c2f5e'], [0.38, '#122245'], [0.7, '#0a142d'], [1, '#050a19']], cx = 0.5, cy = 0.46) {
  const c = document.createElement('canvas'); c.width = 960; c.height = 540;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(cx * 960, cy * 540, 0, cx * 960, cy * 540, 640);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 960, 540);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
export function starfield(n = 2500, radius = 120, seed = 3) {
  const r = rng(seed), pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rr = radius * (0.6 + 0.4 * r());
    const s = Math.sqrt(1 - u * u);
    pos.set([rr * s * Math.cos(th), rr * u, rr * s * Math.sin(th)], i * 3);
    sz[i] = 1.0 + Math.pow(r(), 6) * 3.5; ph[i] = r() * 6.283;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSize; attribute float aPhase; uniform float uTime; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv;
        gl_PointSize = aSize*1.6; vA = 0.6+0.4*sin(uTime*0.8+aPhase); }`,
    fragmentShader: `uniform float uOpacity; varying float vA;
      void main(){ vec2 q = gl_PointCoord-0.5; float d = length(q); float a = smoothstep(0.5,0.0,d);
        gl_FragColor = vec4(vec3(0.85,0.9,1.0), a*vA*uOpacity*0.9); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  pts.update = t => { m.uniforms.uTime.value = t; };
  return pts;
}
export function nebula(seed = 5, n = 6, spread = 40, colors = ['#3B5BDB', '#6D4AFF', '#1E3A8A', '#2563EB']) {
  const r = rng(seed), g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = glow(colors[i % colors.length], 30 + r() * 40, (0.10 + r() * 0.08) * nebula.gain);
    s.position.set((r() - 0.5) * spread * 2, (r() - 0.5) * spread, -40 - r() * 40);
    g.add(s);
  }
  return g;
}
nebula.gain = 0.6;

// ---------- fat glowing lines ----------
const lineMats = [];
export function setResolution(w, h) { lineMats.forEach(m => m.resolution.set(w, h)); }
function lineMat(color, width, opacity, additive) {
  const m = new LineMaterial({ color: new THREE.Color(color), linewidth: width, transparent: true, opacity, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, worldUnits: false });
  m.resolution.set(W, H); lineMats.push(m);
  // v2: halos use MAX blending with premultiplied colour, drawn into their own glow layer on black. With normal/additive blending the round caps of neighbouring
  // segments overlap and double the alpha, which shows as beads along every curved glow line. Max blending
  // cannot double, so curves are smooth; opacity still works because the colour is multiplied by it.
  if (additive && lineMat.maxBlend) {
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.MaxEquation; m.blendEquationAlpha = THREE.MaxEquation;
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( diffuseColor.rgb, alpha );', 'float hA = vUv.x; float hB = ( vUv.y > 0.0 ) ? max( vUv.y - 1.0, 0.0 ) : min( vUv.y + 1.0, 0.0 ); float hR = clamp( hA * hA + hB * hB, 0.0, 1.0 ); float hF = ( 1.0 - hR ) * 2.6; gl_FragColor = vec4( diffuseColor.rgb * alpha * hF, alpha * hF );'); };
    m.customProgramCacheKey = () => 'maxblend3';
  }
  return m;
}
lineMat.maxBlend = true;
function flat(pts) { const a = []; pts.forEach(p => a.push(p.x, p.y, p.z)); return a; }
export function glowLine(pts, { color = C.yellow, width = 5, halo = 4, haloOpacity = 0.22, opacity = 1, dashed = false, dash = 0.15, gap = 0.1 } = {}) {
  const grp = new THREE.Group();
  const core = new Line2(new LineGeometry(), lineMat(color, width, opacity, false));
  const hal = new Line2(new LineGeometry(), lineMat(color, width * halo, haloOpacity, true));
  hal.renderOrder = 1; core.renderOrder = 2;
  if (lineMat.maxBlend) hal.layers.set(1);   // halos go to the glow layer (page.html composites it additively)
  core.frustumCulled = hal.frustumCulled = false;
  if (dashed) { core.material.dashed = true; core.material.dashSize = dash; core.material.gapSize = gap; }
  grp.add(hal, core);
  let full = pts.map(p => p.clone()), cum = [];
  const recum = () => { cum = [0]; for (let i = 1; i < full.length; i++) cum.push(cum[i - 1] + full[i].distanceTo(full[i - 1])); };
  const apply = list => {
    if (list.length < 2) { grp.visible = false; return; }
    grp.visible = true;
    const f = flat(list);
    core.geometry.dispose(); hal.geometry.dispose();
    core.geometry = new LineGeometry(); core.geometry.setPositions(f);
    hal.geometry = new LineGeometry(); hal.geometry.setPositions(f);
    if (dashed) core.computeLineDistances();
  };
  grp.setPoints = p => { full = p.map(q => q.clone()); recum(); apply(full); return grp; };
  grp.draw = (p, p0 = 0) => {
    p = clamp(p); p0 = clamp(p0); const L = cum[cum.length - 1] * p, L0 = cum[cum.length - 1] * p0;
    if (p <= 0.0001 || p0 >= p) { grp.visible = false; return grp; }
    const pt = Lx => { for (let i = 1; i < full.length; i++) if (cum[i] >= Lx) { const a = (Lx - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return full[i - 1].clone().lerp(full[i], a); } return full[full.length - 1].clone(); };
    const out = [pt(L0)];
    for (let i = 1; i < full.length; i++) if (cum[i] > L0 && cum[i] < L) out.push(full[i]);
    out.push(pt(L));
    apply(out); return grp;
  };
  /** current tip of a drawn line (for a glowing head) */
  grp.tip = p => { p = clamp(p); const L = cum[cum.length - 1] * p; for (let i = 1; i < full.length; i++) if (cum[i] >= L) { const a = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return full[i - 1].clone().lerp(full[i], a); } return full[full.length - 1].clone(); };
  grp.setOpacity = o => { core.material.opacity = opacity * o; hal.material.opacity = haloOpacity * o; core.visible = hal.visible = o > 0.001; return grp; };
  grp.setColor = c => { core.material.color.set(c); hal.material.color.set(c); return grp; };
  grp.setPoints(pts);
  return grp;
}
export function arcPoints(center, r, a0, a1, n = 64, plane = 'xy') {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n);
    out.push(plane === 'xz' ? v3(center.x + r * Math.cos(a), center.y, center.z + r * Math.sin(a)) : v3(center.x + r * Math.cos(a), center.y + r * Math.sin(a), center.z));
  }
  return out;
}
export function ribbon(ptsA, ptsB, { color = C.purple, opacity = 0.35 } = {}) {
  const g = new THREE.BufferGeometry();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  mesh.setPoints = (A, B) => {
    const pos = [], idx = [];
    for (let i = 0; i < A.length; i++) { pos.push(A[i].x, A[i].y, A[i].z, B[i].x, B[i].y, B[i].z); }
    for (let i = 0; i < A.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeBoundingSphere();
  };
  mesh.setPoints(ptsA, ptsB); return mesh;
}
/** filled polygon in a plane (z = const), e.g. a shaded region or a light-cone wedge */
export function fillPoly(pts, { color = C.purple, opacity = 0.18, additive = false } = {}) {
  const shape = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, p.y)));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  mesh.position.z = pts[0].z || 0;
  mesh.setPts = p2 => { mesh.geometry.dispose(); mesh.geometry = new THREE.ShapeGeometry(new THREE.Shape(p2.map(p => new THREE.Vector2(p.x, p.y)))); };
  return mesh;
}
/** arrow from a to b (in the z=const plane of a/b) */
export function arrow(a, b, color = C.orange, width = 6, head = 0.45) {
  const g = new THREE.Group();
  const d = b.clone().sub(a); const len = d.length(); d.normalize();
  const n = v3(-d.y, d.x, 0).multiplyScalar(head * 0.6);
  const back = b.clone().sub(d.clone().multiplyScalar(Math.min(head, len * 0.5)));
  const shaft = glowLine([a, b], { color, width, halo: 3, haloOpacity: 0.25 });
  const tip = glowLine([back.clone().add(n), b, back.clone().sub(n)], { color, width, halo: 3, haloOpacity: 0.25 });
  g.add(shaft, tip);
  g.set = (a2, b2) => { const d2 = b2.clone().sub(a2); const l2 = d2.length() || 1e-6; d2.normalize();
    const n2 = v3(-d2.y, d2.x, 0).multiplyScalar(head * 0.6); const bk = b2.clone().sub(d2.clone().multiplyScalar(Math.min(head, l2 * 0.5)));
    shaft.setPoints([a2, b2]); tip.setPoints([bk.clone().add(n2), b2, bk.clone().sub(n2)]); };
  g.setOpacity = o => { shaft.setOpacity(o); tip.setOpacity(o); };
  g.setColor = c => { shaft.setColor(c); tip.setColor(c); };
  return g;
}
/** a flat 2D grid in the xy plane (for spacetime diagrams), lines every `step` */
export function grid({ x0 = -5, x1 = 5, y0 = -5, y1 = 5, step = 1, color = '#5B6B95', opacity = 0.35, width = 1.5 } = {}) {
  const g = new THREE.Group();
  for (let x = Math.ceil(x0 / step) * step; x <= x1 + 1e-9; x += step) g.add(glowLine([v3(x, y0, 0), v3(x, y1, 0)], { color, width, halo: 1, haloOpacity: 0, opacity }));
  for (let y = Math.ceil(y0 / step) * step; y <= y1 + 1e-9; y += step) g.add(glowLine([v3(x0, y, 0), v3(x1, y, 0)], { color, width, halo: 1, haloOpacity: 0, opacity }));
  return g;
}
/** a little light cone in a 2D spacetime diagram: two 45-degree (or given) edges from p, plus a soft fill.
 *  dirs: [angle of left edge, angle of right edge] in radians from +x axis (default 135deg and 45deg). */
export function lightCone(p, { len = 1.2, left = Math.PI * 3 / 4, right = Math.PI / 4, color = C.yellow, opacity = 0.16 } = {}) {
  const g = new THREE.Group();
  const mk = a => v3(p.x + len * Math.cos(a), p.y + len * Math.sin(a), p.z);
  const eL = glowLine([p, mk(left)], { color, width: 4, halo: 3, haloOpacity: 0.25 });
  const eR = glowLine([p, mk(right)], { color, width: 4, halo: 3, haloOpacity: 0.25 });
  const fillPts = [p.clone()]; for (let i = 0; i <= 16; i++) fillPts.push(mk(lerp(right, left, i / 16)));
  const fill = fillPoly(fillPts, { color, opacity });
  g.add(fill, eL, eR);
  g.set = (p2, l2 = left, r2 = right, len2 = len) => {
    const m2 = a => v3(p2.x + len2 * Math.cos(a), p2.y + len2 * Math.sin(a), p2.z);
    eL.setPoints([p2, m2(l2)]); eR.setPoints([p2, m2(r2)]);
    const fp = [p2.clone()]; for (let i = 0; i <= 16; i++) fp.push(m2(lerp(r2, l2, i / 16)).sub(v3(0, 0, p2.z)));
    fill.setPts(fp.map(q => v3(q.x, q.y, 0))); fill.position.z = p2.z;
  };
  return g;
}

// ---------- objects ----------
export function clock({ r = 1.2, rim = C.teal, hand = C.orange, face = '#0E1A3A' } = {}) {
  const g = new THREE.Group();
  const faceM = new THREE.Mesh(new THREE.CircleGeometry(r, 96), new THREE.MeshBasicMaterial({ color: face, transparent: true, opacity: 0.92 }));
  g.add(faceM);
  const back = glow(rim, r * 4.2, 0.22); back.position.z = -0.05; g.add(back);
  const ring = glowLine(arcPoints(v3(), r, 0, Math.PI * 2, 128), { color: rim, width: 6, halo: 4, haloOpacity: 0.25 }); g.add(ring);
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, big = i % 5 === 0, l = big ? 0.16 * r : 0.06 * r;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(big ? 0.035 * r : 0.015 * r, l), new THREE.MeshBasicMaterial({ color: big ? '#E7ECF6' : '#7C8BB0' }));
    m.position.set(Math.sin(a) * (r * 0.9 - l / 2), Math.cos(a) * (r * 0.9 - l / 2), 0.01); m.rotation.z = -a; g.add(m);
  }
  const handG = new THREE.Group(); handG.position.z = 0.02;
  const hm = new THREE.Mesh(new THREE.PlaneGeometry(0.035 * r, r * 0.95), new THREE.MeshBasicMaterial({ color: hand }));
  hm.position.y = r * 0.3; handG.add(hm);
  const hglow = glow(hand, r * 0.5, 0.5); hglow.position.y = r * 0.72; handG.add(hglow);
  g.add(handG);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(0.06 * r, 32), new THREE.MeshBasicMaterial({ color: hand })); cap.position.z = 0.03; g.add(cap);
  g.update = sec => {
    const whole = Math.floor(sec), fr = sec - whole;
    const snap = fr < 0.14 ? backOut(fr / 0.14) : 1;
    handG.rotation.z = -((whole - 1 + snap) / 60) * Math.PI * 2;
  };
  g.update(0);
  return g;
}
export function lightPulse({ color = C.yellow, size = 0.55, trail = true } = {}) {
  const g = new THREE.Group();
  const core = glow('#FFFFFF', size * 0.45, 1), halo = glow(color, size * 2.2, 0.75);
  g.add(halo, core);
  const tr = trail ? glowLine([v3(), v3(0.001)], { color, width: 4, halo: 5, haloOpacity: 0.25, opacity: 0.85 }) : null;
  if (tr) g.add(tr);
  g.set = (pos, hist = []) => {
    core.position.copy(pos); halo.position.copy(pos);
    if (tr) { if (hist.length >= 2) { tr.setPoints(hist.concat([pos])); tr.visible = true; } else tr.visible = false; }
  };
  return g;
}
/** a glowing dot (event marker) with an optional expanding ring "ping" at time `pingAt` */
export function eventDot(color = C.yellow, size = 0.5) {
  const g = new THREE.Group();
  const halo = glow(color, size * 2.4, 0.7), core = glow('#FFFFFF', size * 0.5, 1);
  const ring = glowLine(arcPoints(v3(), 1, 0, Math.PI * 2, 64), { color, width: 3, halo: 3, haloOpacity: 0.2 });
  g.add(halo, core, ring); ring.visible = false;
  g.ping = (t, at, dur = 0.9) => { const p = prog(t, at, at + dur); ring.visible = p > 0 && p < 1; ring.scale.setScalar(size * (0.4 + 2.2 * easeOut(p))); ring.setOpacity(1 - p); };
  return g;
}

// ---------- HTML overlay ----------
// Anti-jitter (v2, measured 10.12.2026): when a text element sits at a fractional pixel position,
// Chromium snaps each glyph to the pixel grid on its own, so a slowly moving label "vibrates"
// (letters shift against each other by up to half a pixel, and the whole label moves in uneven steps).
// Fix: labels are laid out at 2x font size and drawn with scale(0.5). Measured on a label moving
// 0.13 px per frame: path error 0.23 -> 0.012 px rms, glyph wobble 0.19 -> 0.09 px rms. Static cards
// and subtitles sit on whole pixels (no transform), so they never move at all.
const NOSNAP = '';
const LBL_K = 2;
let layer = {};
export function initOverlay(root) {
  layer.labels = root.querySelector('#labels'); layer.cards = root.querySelector('#cards'); layer.sub = root.querySelector('#sub');
  layer.paper = root.querySelector('#paper');
}
const items = [];
export function tex(s, display = true) { return window.katex.renderToString(s, { displayMode: display, throwOnError: true, strict: false, trust: false, output: 'html' }); }
export function rich(s) { return String(s).replace(/\$([^$]+)\$/g, (_, m) => tex(m, false)); }
function el(cls, html, parent) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; (parent || layer.cards).appendChild(d); return d; }
/** phone-friendly text sizes (labels >= 32 px, subtitles 44 px). Call first in setup. */
export function textStyle() { document.body.classList.add('big'); }

export function label(text, at, { from = 0, to = Infinity, color = C.white, size = 30, anchor = 'left', dx = 0, dy = 0, weight = 600, cls = '', chip = false } = {}) {
  const d = el('lbl ' + cls + (chip ? ' chip' : ''), rich(text), layer.labels);
  d.style.color = color; d.style.fontSize = ((document.body.classList.contains('big') ? Math.max(size, 32) : size) * LBL_K) + 'px'; d.style.transformOrigin = '0 0'; d.style.fontWeight = weight;
  const it = { kind: 'label', d, at, from, to, anchor, dx, dy, last: null }; items.push(it); return it;
}
const tmp = new THREE.Vector3();
const ANCH = { left: [0, -0.5, 14, 0], right: [-1, -0.5, -14, 0], center: [-0.5, -0.5, 0, 0], above: [-0.5, -1, 0, -12], below: [-0.5, 0, 0, 12] };
export function updateLabels(t, camera) {
  for (const it of items) {
    if (it.kind !== 'label') continue;
    const o = fade(t, it.from, it.to, 0.35) * (it.opacity ?? 1);
    if (o <= 0) { it.d.style.display = 'none'; continue; }
    const p = typeof it.at === 'function' ? it.at(t) : it.at;
    tmp.copy(p).project(camera);
    if (tmp.z > 1) { it.d.style.display = 'none'; continue; }
    it.d.style.display = 'block'; it.d.style.opacity = o.toFixed(3);
    if (!it.w) { it.w = it.d.offsetWidth / LBL_K; it.h = it.d.offsetHeight / LBL_K; }
    const a = ANCH[it.anchor] || ANCH.left;
    let x = (tmp.x * 0.5 + 0.5) * W + it.dx + a[0] * it.w + a[2], y = (-tmp.y * 0.5 + 0.5) * H + it.dy + a[1] * it.h + a[3];
    y = Math.min(y, SUB_TOP - it.h - 6);            // keep out of the subtitle band
    x = clamp(x, 24, W - 24 - it.w);                 // never clipped at the frame edge
    it.d.style.transform = `translate(${x.toFixed(3)}px,${y.toFixed(3)}px) scale(${1 / LBL_K})`;
  }
}
function card(cls, html, { from, to, css = {} }) {
  const d = el(cls, html); Object.assign(d.style, css);
  const it = { kind: 'card', d, from, to, upd: null }; items.push(it); return it;
}
function showCard(it, t, rise = 18) {
  const o = fade(t, it.from, it.to, 0.4);
  it.d.style.display = o > 0 ? '' : 'none';
  if (o > 0) {
    it.d.style.opacity = o.toFixed(3);
    const r = (1 - easeOut(clamp((t - it.from) / 0.5))) * rise;
    it.d.style.setProperty('--rise', (r < 0.05 ? 0 : r).toFixed(2) + 'px');   // settles to exactly 0
  }
}
export function titleBlock(kicker, title, { from = 0, to = 6 } = {}) {
  const it = card('title-block', `<div class="kicker">${kicker}</div><div class="title">${rich(title)}</div>`, { from, to }); it.upd = showCard; return it;
}
export function formulaCard(texStr, { from, to = Infinity, notes = [], pos = 'top', size = 64 } = {}) {
  const notesHtml = notes.length ? `<div class="fnotes">${notes.map(n => `<span>${rich(n)}</span>`).join('<i>·</i>')}</div>` : '';
  const it = card('fcard pos-' + pos, `<div class="fmath" style="font-size:${size}px">${tex(texStr)}</div>${notesHtml}`, { from, to }); it.upd = showCard; return it;
}
/** formulaBuild: one card whose formula grows step by step. rows [{tex, at, note?}]. The current row is shown
 *  large, the previous row faint above it. dock: {at, corner:'tr'|'tl'|'br'|'bl', scale} moves the card to a corner. */
export function formulaBuild(rows, { from, to = Infinity, pos = 'top', size = 64, dock = null, ghost = true } = {}) {
  const html = `<div class="fb-prev"></div><div class="fb-stack">` + rows.map((r, i) => `<div class="fb-row" data-i="${i}"><div class="fmath" style="font-size:${size}px">${tex(r.tex)}</div>${r.note ? `<div class="fb-note">${rich(r.note)}</div>` : '<div class="fb-note">&nbsp;</div>'}</div>`).join('') + `</div>`;
  const it = card('fcard fbuild pos-' + pos, html, { from, to });
  const rs = [...it.d.querySelectorAll('.fb-row')];
  const prev = it.d.querySelector('.fb-prev');
  if (ghost) rows.forEach((r, i) => { const m = document.createElement('div'); m.className = 'fb-ghost'; m.innerHTML = tex(r.tex); m.style.fontSize = Math.round(size * 0.46) + 'px'; prev.appendChild(m); });
  const ghosts = [...prev.children];
  it.upd = (it, t) => {
    showCard(it, t);
    if (it.d.style.display === 'none') return;
    let cur = 0; rows.forEach((r, i) => { if (t >= r.at) cur = i; });
    rs.forEach((d, i) => {
      // clean hand-over: the old row leaves in 0.25 s, the new one arrives 0.2-0.6 s after its time
      const pin = i === 0 ? 1 : smooth(clamp((t - rows[i].at - 0.2) / 0.4));
      const pout = i < rows.length - 1 ? smooth(clamp((t - rows[i + 1].at) / 0.25)) : 0;
      const o = pin * (1 - pout);
      d.style.visibility = o > 0.002 ? 'visible' : 'hidden'; d.style.opacity = o.toFixed(3);
    });
    ghosts.forEach((g, i) => { const on = i === cur - 1; g.style.display = on ? '' : 'none'; if (on) g.style.opacity = (0.5 * smooth(clamp((t - rows[cur].at - 0.2) / 0.4))).toFixed(3); });
    if (dock) {
      const p = smoother(clamp((t - dock.at) / 0.7)), s = lerp(1, dock.scale || 0.6, p);
      if (p > 0) {
        if (!it.base) it.base = { x: it.d.offsetLeft, y: it.d.offsetTop, w: it.d.offsetWidth, h: it.d.offsetHeight };
        const B = it.base, c = dock.corner || 'tr', sw = B.w * s, sh = B.h * s;
        const tx = c[1] === 'r' ? W - 80 - sw : 80, ty = c[0] === 't' ? 60 : SUB_TOP - 20 - sh;
        it.d.style.transformOrigin = '0 0';
        it.d.style.transform = `translate(${((tx - B.x) * p).toFixed(2)}px,${((ty - B.y) * p).toFixed(2)}px) scale(${s.toFixed(4)})${p < 1 ? NOSNAP : ''}`;
      } else { it.d.style.transform = ''; it.d.style.transformOrigin = ''; }
    }
  };
  return it;
}
/** derivation card: rows [{tex, why, at, hi?}] revealed one by one. Each row: equation left, short reason right. */
export function derivCard(rows, { from, to = Infinity, head = '', css = {} } = {}) {
  const html = (head ? `<div class="dh">${head}</div>` : '') + rows.map(r => `<div class="dr${r.hi ? ' hi' : ''}"><div class="dm">${tex(r.tex)}</div><div class="dw">${rich(r.why || '')}</div></div>`).join('');
  const it = card('deriv', html, { from, to, css });
  const rs = [...it.d.querySelectorAll('.dr')];
  it.upd = (it, t) => { showCard(it, t, 0); rs.forEach((d, i) => { const p = clamp((t - rows[i].at) / 0.5); d.style.opacity = smooth(p).toFixed(3); const y = (1 - easeOut(p)) * 14; d.style.transform = y > 0.05 ? `translateY(${y.toFixed(2)}px)${NOSNAP}` : 'none'; }); };
  return it;
}
export function bigText(lines, { from, to = Infinity, css = { left: '120px', top: '330px' }, size = 60 } = {}) {
  const it = card('bigtext', lines.map(l => `<div class="bl">${rich(l.html)}</div>`).join(''), { from, to, css });
  it.d.style.fontSize = size + 'px';
  const ls = [...it.d.querySelectorAll('.bl')];
  it.upd = (it, t) => { showCard(it, t, 0); ls.forEach((d, i) => { const p = clamp((t - lines[i].at) / 0.45); d.style.opacity = smooth(p).toFixed(3); const y = (1 - easeOut(p)) * 16; d.style.transform = y > 0.05 ? `translateY(${y.toFixed(2)}px)${NOSNAP}` : 'none'; }); };
  return it;
}
/** a number that counts up from a to b between t0 and t1 (HTML, screen position fixed) */
export function countUp({ from, to = Infinity, t0, t1, a = 0, b = 100, fmt = v => v.toFixed(0), pre = '', post = '', css = { left: '50%', top: '40%' }, size = 72, color = C.yellow }) {
  const it = card('countup', '', { from, to, css }); it.d.style.fontSize = size + 'px'; it.d.style.color = color;
  it.upd = (it, t) => { showCard(it, t, 0); it.d.innerHTML = rich(pre + fmt(lerp(a, b, smoother(prog(t, t0, t1)))) + post); };
  return it;
}
export function paperCard({ from, to, kicker, title, subtitle = '', lines = [], svg = '' }) {
  const d = el('paper', `<div class="pk">${kicker}</div><div class="pt">${title}</div><div class="ps">${subtitle}</div>
    <div class="pl">${lines.map(l => `<div class="pli">${rich(l.html)}</div>`).join('')}</div><div class="psvg">${svg}</div>`, layer.paper);
  const ls = [...d.querySelectorAll('.pli')], paths = [...d.querySelectorAll('.psvg path, .psvg line, .psvg circle, .psvg polyline')];
  paths.forEach(p => { const L = p.getTotalLength ? p.getTotalLength() : 1000; p.style.strokeDasharray = L; p.dataset.L = L; });
  const it = { kind: 'card', d, from, to, paper: true };
  it.upd = (it, t) => {
    const o = fade(t, from, to, 0.45); d.style.display = o > 0 ? '' : 'none'; if (!o) return;
    d.style.opacity = o.toFixed(3);
    ls.forEach((x, i) => { const p = clamp((t - lines[i].at) / 0.45); x.style.opacity = smooth(p).toFixed(3); const y = (1 - easeOut(p)) * 12; x.style.transform = y > 0.05 ? `translateY(${y.toFixed(2)}px)` : 'none'; });
    const dp = clamp((t - from - 0.3) / 2.2);
    paths.forEach((p, i) => { const L = +p.dataset.L, q = clamp(dp * paths.length - i * 0.6); p.style.strokeDashoffset = (L * (1 - q)).toFixed(1); });
    d.style.setProperty('--zoom', (1 + 0.015 * (t - from)).toFixed(4));
  };
  items.push(it); return it;
}
export function paperActive(t) { return items.some(it => it.paper && fade(t, it.from, it.to, 0.45) > 0.5); }

/** compare: two objects side by side (left, right), each with a label under it. Returns a Group with .update(t). */
export function compare({ left, right, from, to = Infinity, gap = 8, center = v3(), labelY = -2.5, labels = ['', ''], colors = [C.white, C.white], size = 34 }) {
  const g = new THREE.Group(); g.position.copy(center);
  const L0 = new THREE.Group(), R0 = new THREE.Group(); L0.add(left); R0.add(right);
  L0.position.x = -gap / 2; R0.position.x = gap / 2; g.add(L0, R0);
  g.left = left; g.right = right;
  [0, 1].forEach(i => { if (labels[i]) label(labels[i], () => v3(center.x + (i ? gap / 2 : -gap / 2), center.y + labelY, center.z), { from: from + 0.3 + i * 0.4, to, color: colors[i], anchor: 'center', size }); });
  g.update = t => { const o = fade(t, from, to, 0.5); fadeGroup(g, o); const s = 0.9 + 0.1 * easeOut(clamp((t - from) / 0.6)); g.scale.setScalar(s); };
  return g;
}

// ---------- subtitles ----------
let subTiming = null;
export function initSubtitles(tj) { subTiming = tj; }
export function updateSubtitles(t) {
  const s = subTiming.sentences.find(s => t >= s.start - 0.08 && t < s.end + 0.45);
  if (!s) { layer.sub.style.opacity = 0; return; }
  if (layer.sub.dataset.k !== s.beat + s.i) { layer.sub.innerHTML = `<span>${rich(s.sub)}</span>`; layer.sub.dataset.k = s.beat + s.i; }
  layer.sub.style.opacity = Math.min(smooth(clamp((t - s.start + 0.08) / 0.18)), smooth(clamp((s.end + 0.45 - t) / 0.2))).toFixed(3);
  layer.sub.classList.toggle('ink', paperActive(t));
}
export function updateOverlay(t, camera) {
  for (const it of items) if (it.kind === 'card' && it.upd) it.upd(it, t);
  updateLabels(t, camera);
  updateSubtitles(t);
}

// ---------- legacy (v1) ----------
/** trapCard: kept only so the older example videos in videos/ still render. New videos do not use a trap beat. */
export function trapCard({ from, panelsAt, to, right, wrong, why = '', sub = 'a mistake that gives a wrong answer' }) {
  const d = el('trap', `
    <div class="trap-banner"><div class="tb-t">EXAM TRAP</div><div class="tb-s">${sub}</div></div>
    <div class="trap-panels">
      <div class="tp ok"><div class="tp-h"><span class="ic">✓</span>${right.label}</div><div class="tp-m">${tex(right.tex)}</div><div class="tp-n">${rich(right.note || '')}</div></div>
      <div class="tp bad"><div class="tp-h"><span class="ic">✗</span>${wrong.label}</div><div class="tp-m">${tex(wrong.tex)}</div><div class="tp-n">${rich(wrong.note || '')}</div></div>
    </div>
    <div class="trap-why">${rich(why)}</div>`);
  const ban = d.querySelector('.trap-banner'), pan = d.querySelector('.trap-panels'), whyD = d.querySelector('.trap-why');
  const [pOk, pBad] = d.querySelectorAll('.tp');
  const it = { kind: 'card', d, from, to, cls: 'trap', panelsAt };
  it.upd = (it, t) => {
    const o = fade(t, from, to, 0.35); d.style.display = o > 0 ? '' : 'none'; if (!o) return;
    d.style.opacity = o;
    const pop = backOut(clamp((t - from) / 0.45)), sh = easeInOut(clamp((t - panelsAt) / 0.6));
    // banner: centred big, then shrinks to a header above the panels
    ban.style.transform = `translate(-50%,-50%) translateY(${lerp(0, -300, sh)}px) scale(${(lerp(0.6, 1, pop) * lerp(1, 0.55, sh)).toFixed(3)})`;
    const p1 = clamp((t - panelsAt - 0.15) / 0.5), p2 = clamp((t - panelsAt - 0.75) / 0.5), p3 = clamp((t - panelsAt - 1.4) / 0.5);
    pan.style.opacity = 1;
    pOk.style.opacity = smooth(p1); pOk.style.transform = `translateY(${((1 - easeOut(p1)) * 24).toFixed(1)}px)`;
    pBad.style.opacity = smooth(p2); pBad.style.transform = `translateY(${((1 - easeOut(p2)) * 24).toFixed(1)}px)`;
    whyD.style.opacity = smooth(p3);
  };
  items.push(it); return it;
}
