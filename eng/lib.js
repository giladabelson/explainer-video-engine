// lib.js - deterministic helpers for explainer scenes. Everything is a pure function of t.
// Scenes call builders in setup(ctx) and update them in render(t, ctx).
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';

export { THREE };
export const W = 1920, H = 1080;
export const C = {
  orange: '#FB923C', teal: '#2DD4BF', purple: '#C4A8FF', yellow: '#FDE68A', amber: '#FBBF24',
  red: '#F87171', green: '#4ADE80', white: '#E7ECF6', dim: '#94A3B8', ink: '#2B2418', rust: '#B4532A',
};

// ---------- math / timing ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const prog = (t, a, b) => clamp((t - a) / (b - a));
export const easeInOut = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
export const easeOut = p => 1 - Math.pow(1 - p, 3);
export const easeIn = p => p * p * p;
export const smooth = p => p * p * (3 - 2 * p);
export const backOut = p => { const c = 1.6; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
/** opacity window: 0 before a, ramps in over f, holds, ramps out over f before b */
export function fade(t, a, b = Infinity, f = 0.35) {
  if (t < a || t > b) return 0;
  return Math.min(smooth(clamp((t - a) / f)), b === Infinity ? 1 : smooth(clamp((b - t) / f)));
}
export function rng(seed = 1) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const v3 = (x = 0, y = 0, z = 0) => Array.isArray(x) ? new THREE.Vector3(...x) : new THREE.Vector3(x, y, z);
/** triangle wave 0..1..0 with given period (light bouncing between two mirrors) */
export const bounce = (t, period) => { const u = ((t / period) % 1 + 1) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; };

// ---------- timing.json access ----------
export class Timing {
  constructor(tj) { this.tj = tj; this.byId = Object.fromEntries(tj.beats.map(b => [b.id, b])); }
  beat(id) { const b = this.byId[id]; if (!b) throw new Error('no beat ' + id); return b; }
  /** sentence i of beat id: {start,end} */
  sent(id, i = 0) { return this.beat(id).sentences[i]; }
  at(t) { return this.tj.beats.find(b => t >= b.start && t < b.end) || this.tj.beats[this.tj.beats.length - 1]; }
  get duration() { return this.tj.duration; }
}

// ---------- camera ----------
/** keys: [{t, pos:[x,y,z], look:[x,y,z], fov?, ease?:'inout'|'out'|'cut'}]. Returns f(t) -> {pos, look, fov}.
 * ease 'cut' on a key = hard cut to it (shot change). */
const camLog = [];   // every camPath() key list, read by lintReport()
export function camPath(keys) {
  keys = keys.slice().sort((a, b) => a.t - b.t);
  camLog.push(keys);
  return t => {
    let i = keys.findIndex(k => k.t > t);
    if (i === -1) i = keys.length;
    const k1 = keys[Math.min(i, keys.length - 1)], k0 = keys[Math.max(i - 1, 0)];
    if (i === 0 || i === keys.length || k1.ease === 'cut') {
      const k = i === 0 ? keys[0] : k0;
      return { pos: v3(k.pos), look: v3(k.look), fov: k.fov || 40, roll: k.roll || 0 };
    }
    const raw = (t - k0.t) / (k1.t - k0.t);
    const e = k1.ease === 'out' ? easeOut(raw) : k1.ease === 'linear' ? raw : easeInOut(raw);
    return {
      pos: v3(k0.pos).lerp(v3(k1.pos), e), look: v3(k0.look).lerp(v3(k1.look), e),
      fov: lerp(k0.fov || 40, k1.fov || 40, e), roll: lerp(k0.roll || 0, k1.roll || 0, e),
    };
  };
}
/** apply a camPath state with a slow drift so the camera is never still */
export function applyCam(camera, st, t, drift = 0.06) {
  const d = drift * st.pos.distanceTo(st.look);
  camera.position.copy(st.pos).add(v3(Math.sin(t * 0.21) * d, Math.sin(t * 0.17 + 1) * d * 0.6, Math.cos(t * 0.13) * d * 0.4));
  camera.fov = st.fov; camera.updateProjectionMatrix();
  camera.up.set(Math.sin(st.roll), Math.cos(st.roll), 0);
  camera.lookAt(st.look);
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
/** additive glow sprite */
export function glow(color = C.yellow, size = 1, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}

/** fade every material in a group (remembers the original opacity); hides it at 0 */
export function fadeGroup(g, o) {
  g.visible = o > 0.001;
  if (!g.visible) return g;
  g.traverse(m => { if (m.material && m.material.opacity !== undefined) {
    m.material.transparent = true; if (m.userData.o0 === undefined) m.userData.o0 = m.material.opacity; m.material.opacity = m.userData.o0 * o; } });
  return g;
}

// ---------- background ----------
/** radial-gradient space background as scene.background (opaque, deterministic) */
export function spaceBackground(stops = [[0, '#1c2f5e'], [0.38, '#122245'], [0.7, '#0a142d'], [1, '#050a19']], cx = 0.5, cy = 0.46) {
  const c = document.createElement('canvas'); c.width = 960; c.height = 540;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(cx * 960, cy * 540, 0, cx * 960, cy * 540, 640);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 960, 540);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
/** starfield: deterministic points with soft twinkle; call .update(t) */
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
        gl_PointSize = aSize*1.6; vA = 0.55+0.45*sin(uTime*1.3+aPhase); }`,
    fragmentShader: `uniform float uOpacity; varying float vA;
      void main(){ vec2 q = gl_PointCoord-0.5; float d = length(q); float a = smoothstep(0.5,0.0,d);
        gl_FragColor = vec4(vec3(0.85,0.9,1.0), a*vA*uOpacity*0.9); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  pts.update = t => { m.uniforms.uTime.value = t; };
  return pts;
}
/** big faint nebula blobs that lift mean brightness into the 35-50 range */
export function nebula(seed = 5, n = 6, spread = 40, colors = ['#3B5BDB', '#6D4AFF', '#1E3A8A', '#2563EB']) {
  const r = rng(seed), g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = glow(colors[i % colors.length], 30 + r() * 40, (0.10 + r() * 0.08) * nebula.gain);
    s.position.set((r() - 0.5) * spread * 2, (r() - 0.5) * spread, -40 - r() * 40);
    s.userData.nebula = true;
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
  m.resolution.set(W, H); lineMats.push(m); return m;
}
function flat(pts) { const a = []; pts.forEach(p => a.push(p.x, p.y, p.z)); return a; }
/** polyline with a soft halo. pts: Vector3[]. width in px. Returns Group with
 *  .setPoints(pts), .draw(p) (0..1 partial reveal along length), .setOpacity(o) */
export function glowLine(pts, { color = C.yellow, width = 5, halo = 4, haloOpacity = 0.22, opacity = 1, dashed = false } = {}) {
  const grp = new THREE.Group();
  const core = new Line2(new LineGeometry(), lineMat(color, width, opacity, false));
  const hal = new Line2(new LineGeometry(), lineMat(color, width * halo, haloOpacity, true));
  hal.renderOrder = 1; core.renderOrder = 2;
  core.frustumCulled = hal.frustumCulled = false;
  if (dashed) { core.material.dashed = true; core.material.dashSize = 0.15; core.material.gapSize = 0.1; }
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
  grp.draw = p => {
    p = clamp(p); const L = cum[cum.length - 1] * p, out = [full[0]];
    for (let i = 1; i < full.length; i++) {
      if (cum[i] <= L) out.push(full[i]);
      else { const a = (L - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); out.push(full[i - 1].clone().lerp(full[i], a)); break; }
    }
    if (p <= 0.0001) { grp.visible = false; return grp; }
    apply(out); return grp;
  };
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
/** arrow a -> b: glowing shaft + V tip (the V lies in the plane perpendicular to z).
 * Returns a Group with .set(a2, b2) (move it), .setOpacity(o), .setColor(c). */
function arrowTip(a, b, head) {
  const d = b.clone().sub(a), len = d.length();
  if (len < 1e-6) return [b.clone(), b.clone().add(v3(1e-4, 0, 0))];
  d.normalize();
  const n = v3(-d.y, d.x, 0); if (n.lengthSq() < 1e-8) n.set(1, 0, 0);
  n.normalize().multiplyScalar(head * 0.62);
  const back = b.clone().sub(d.multiplyScalar(Math.min(head, len * 0.6)));
  return [back.clone().add(n), b.clone(), back.clone().sub(n)];
}
export function arrow(a, b, color = C.orange, width = 6, head = 0.45) {
  const g = new THREE.Group(), o = { color, width, halo: 3, haloOpacity: 0.25 };
  const shaft = glowLine([a.clone(), b.clone()], o), tip = glowLine(arrowTip(a, b, head), o);
  g.add(shaft, tip); g.shaft = shaft; g.tip = tip;
  g.set = (a2, b2) => { shaft.setPoints([a2, b2]); tip.setPoints(arrowTip(a2, b2, head)); return g; };
  g.setOpacity = op => { shaft.setOpacity(op); tip.setOpacity(op); g.visible = op > 0.001; return g; };
  g.setColor = c => { shaft.setColor(c); tip.setColor(c); return g; };
  return g;
}
/** flat ribbon (filled band) between two polylines, e.g. a worldline sheet or a wedge */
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

// ---------- objects ----------
/** analog clock facing +z. update(sec) moves the second hand with a ticking snap each whole second. */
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
/** light pulse: bright core + halo + short fading trail. set(pos, history[]) */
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
/** two horizontal mirrors (glowing bars) separated by height h, centred on the group origin */
export function mirrors({ w = 2.4, h = 2.4, color = '#CBD5E1' } = {}) {
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.5), new THREE.MeshBasicMaterial({ color: '#334155' }));
    bar.position.y = s * (h / 2 + 0.05); g.add(bar);
    const edge = glowLine([v3(-w / 2, s * h / 2, 0.26), v3(w / 2, s * h / 2, 0.26)], { color, width: 5, halo: 4, haloOpacity: 0.3 });
    g.add(edge);
  }
  g.h = h; return g;
}

// ---------- HTML overlay ----------
let layer = {};
export function initOverlay(root) {
  layer.labels = root.querySelector('#labels'); layer.cards = root.querySelector('#cards'); layer.sub = root.querySelector('#sub');
  layer.paper = root.querySelector('#paper');
}
const items = [];
export function tex(s, display = true) { return window.katex.renderToString(s, { displayMode: display, throwOnError: true, strict: false, trust: false, output: 'html' }); }
/** inline $...$ -> KaTeX */
export function rich(s) { return String(s).replace(/\$([^$]+)\$/g, (_, m) => tex(m, false)); }
function el(cls, html, parent) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; (parent || layer.cards).appendChild(d); return d; }

/** label locked to a 3D point (re-projected with the same camera every frame).
 * at: Vector3 | (t)=>Vector3. from/to: seconds. anchor: 'left'|'right'|'center'|'above'|'below'. */
export function label(text, at, { from = 0, to = Infinity, color = C.white, size = 28, anchor = 'left', dx = 0, dy = 0, weight = 600, cls = '' } = {}) {
  if (TS && size < TS.label) size = TS.label;          // textStyle() raises small labels (opt-in)
  const d = el('lbl ' + cls, rich(text), layer.labels);
  d.style.color = color; d.style.fontSize = size + 'px'; d.style.fontWeight = weight;
  const it = { kind: 'label', d, at, from, to, anchor, dx, dy, size, text }; items.push(it); return it;
}
const tmp = new THREE.Vector3();
export function updateLabels(t, camera) {
  for (const it of items) {
    if (it.kind !== 'label') continue;
    const o = fade(t, it.from, it.to, 0.35) * (it.opacity ?? 1);
    if (o <= 0) { it.d.style.display = 'none'; continue; }
    const p = typeof it.at === 'function' ? it.at(t) : it.at;
    tmp.copy(p).project(camera);
    if (tmp.z > 1) { it.d.style.display = 'none'; continue; }
    const x = (tmp.x * 0.5 + 0.5) * W + it.dx, y = (-tmp.y * 0.5 + 0.5) * H + it.dy;
    const tr = { left: 'translate(14px,-50%)', right: 'translate(calc(-100% - 14px),-50%)', center: 'translate(-50%,-50%)', above: 'translate(-50%,calc(-100% - 12px))', below: 'translate(-50%,12px)' }[it.anchor];
    it.d.style.display = 'block'; it.d.style.opacity = o;
    it.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${tr}`;
  }
}
/** generic positioned card with fade + rise. css: object of styles (left/top/...). */
function card(cls, html, { from, to, css = {} }) {
  const d = el(cls, html); Object.assign(d.style, css);
  const it = { kind: 'card', d, from, to, upd: null, cls }; items.push(it); return it;
}
function showCard(it, t, rise = 18) {
  const o = fade(t, it.from, it.to, 0.4);
  it.d.style.display = o > 0 ? '' : 'none';
  if (o > 0) { it.d.style.opacity = o; it.d.style.setProperty('--rise', ((1 - easeOut(clamp((t - it.from) / 0.5))) * rise).toFixed(1) + 'px'); }
}
/** title block top-left (kicker + title) */
export function titleBlock(kicker, title, { from = 0, to = 6 } = {}) {
  const it = card('title-block', `<div class="kicker">${kicker}</div><div class="title">${title}</div>`, { from, to }); it.upd = showCard; return it;
}
/** big KaTeX formula card. tex: LaTeX string. notes: [{html}] small lines under the formula.
 * pos: 'top'|'center'|'left'|'right' */
export function formulaCard(texStr, { from, to = Infinity, notes = [], pos = 'top', size = 64, dock = null } = {}) {
  const notesHtml = notes.length ? `<div class="fnotes">${notes.map(n => `<span>${rich(n)}</span>`).join('<i>·</i>')}</div>` : '';
  const it = card('fcard pos-' + pos, `<div class="fmath" style="font-size:${size}px">${tex(texStr)}</div>${notesHtml}`, { from, to }); it.upd = showCard;
  if (dock) { it.dock = dock; it.upd = (it, t) => { showCard(it, t); dockCard(it, t); }; }
  return it;
}
/** dock (opt-in, formulaCard / formulaBuild option): dock = {at, corner:'tl'|'tr', scale:0.45}.
 * From `at` the card glides (0.6 s easeInOut) to the chosen top corner at reduced scale and stays there
 * until the card's `to`, so the scene is visible again. Uses the CSS `translate`/`scale` properties on top
 * of the card's own transform; the undocked geometry is measured once (deterministic, rise forced to 0). */
const DOCK_M = 44;
function dockCard(it, t) {
  const dk = it.dock, d = it.d;
  if (t < dk.at || d.style.display === 'none') { d.style.translate = ''; d.style.scale = ''; return; }
  if (!it.dockGeo) {
    const s = d.style, keep = [s.translate, s.scale, s.getPropertyValue('--rise')];
    s.translate = 'none'; s.scale = 'none'; s.setProperty('--rise', '0px');
    const r = d.getBoundingClientRect();
    it.dockGeo = { x: r.left, y: r.top, w: r.width, ox: d.offsetLeft, oy: d.offsetTop };
    s.translate = keep[0]; s.scale = keep[1]; s.setProperty('--rise', keep[2]);
  }
  const g = it.dockGeo, sc = dk.scale ?? 0.45, p = easeInOut(clamp((t - dk.at) / 0.6)), k = lerp(1, sc, p);
  const tx = (dk.corner || 'tl') === 'tr' ? W - DOCK_M - g.w * sc : DOCK_M, ty = DOCK_M;
  const vx = lerp(g.x, tx, p), vy = lerp(g.y, ty, p);            // wanted visual top-left
  // with transform-origin at the layout box corner: visual top-left = O + translate + k * (rect0 - O)
  d.style.transformOrigin = '0 0';
  d.style.translate = `${(vx - g.ox - k * (g.x - g.ox)).toFixed(1)}px ${(vy - g.oy - k * (g.y - g.oy)).toFixed(1)}px`;
  d.style.scale = k.toFixed(4);
}
/** formula that builds up term by term (one card, opt-in). steps: [{tex, at, note?}]: each tex is the formula
 * so far (new term usually in \textcolor{...}{...}); step i crossfades into step i+1 at steps[i+1].at (0.5 s).
 * The last step must be the full, exact formula. note: small line under that step. notes: static lines shown
 * from the last step on. dock: as formulaCard. The card is sized to the widest step, so nothing jumps. */
export function formulaBuild(steps, { from, to = Infinity, pos = 'top', size = 64, notes = [], dock = null } = {}) {
  if (from === undefined) from = steps[0].at;
  const sh = steps.map(s => `<div class="fbs"><div class="fmath" style="font-size:${size}px">${tex(s.tex)}</div>${s.note ? `<div class="fnotes">${rich(s.note)}</div>` : ''}</div>`).join('');
  const nh = notes.length ? `<div class="fnotes fstatic">${notes.map(n => `<span>${rich(n)}</span>`).join('<i>·</i>')}</div>` : '';
  const it = card('fcard fbuild pos-' + pos, `<div class="fbstack">${sh}</div>${nh}`, { from, to });
  it.steps = steps; if (dock) it.dock = dock;
  const ls = [...it.d.querySelectorAll('.fbs')], nd = it.d.querySelector('.fstatic'), last = steps[steps.length - 1].at;
  it.upd = (it, t) => {
    showCard(it, t); if (it.d.style.display === 'none') return;
    ls.forEach((d, i) => {
      const a = i ? smooth(clamp((t - steps[i].at) / 0.5)) : 1, b = i < ls.length - 1 ? 1 - smooth(clamp((t - steps[i + 1].at) / 0.5)) : 1;
      d.style.opacity = Math.min(a, b).toFixed(3); d.style.visibility = Math.min(a, b) > 0.001 ? '' : 'hidden';
    });
    if (nd) nd.style.opacity = smooth(clamp((t - last) / 0.5)).toFixed(3);
    if (it.dock) dockCard(it, t);
  };
  return it;
}
/** derivation card at the top (1500 px wide): rows [{tex, why, at, hi}] appear one by one at `at`.
 * Equation left (KaTeX), short plain reason right; hi: true makes the equation yellow. head: small caption. */
export function derivCard(rows, { from, to = Infinity, head = '', css = {} } = {}) {
  if (from === undefined) from = rows[0].at;
  const html = (head ? `<div class="dh">${rich(head)}</div>` : '') + rows.map(r =>
    `<div class="dr${r.hi ? ' hi' : ''}"><div class="dm">${tex(r.tex)}</div><div class="dw">${rich(r.why || '')}</div></div>`).join('');
  const it = card('deriv', html, { from, to, css }); it.rows = rows;
  const rs = [...it.d.querySelectorAll('.dr')];
  it.upd = (it, t) => {
    showCard(it, t); if (it.d.style.display === 'none') return;
    rs.forEach((d, i) => { const p = clamp((t - (rows[i].at ?? from)) / 0.5); d.style.opacity = smooth(p).toFixed(3); d.style.transform = `translateY(${((1 - easeOut(p)) * 14).toFixed(1)}px)`; });
  };
  return it;
}
/** phone-friendly text sizes for THIS video only (opt-in; call first thing in setup). Labels smaller than
 * `label` are raised to it, subtitles and formula/derivation notes use `sub` / `note` px. Not called = old sizes. */
let TS = null;
export function textStyle({ label: lb = 36, sub = 46, note = 34 } = {}) {
  TS = { label: lb, sub, note };
  const r = document.documentElement.style;
  r.setProperty('--sub-size', sub + 'px'); r.setProperty('--note-size', note + 'px');
  for (const it of items) if (it.kind === 'label' && it.size < lb) { it.size = lb; it.d.style.fontSize = lb + 'px'; }
  return TS;
}
/** side-by-side comparison of two THREE groups ("what if I double M"). The groups are put into a new Group
 * at x = -gap/2 and +gap/2 (keep their own local positions), with optional labels under each.
 * Add the returned group to the scene and call .update(t) in render (fade in/out over 0.5 s; it owns the
 * groups' opacity). labels: [leftText, rightText]; colors: [c1, c2]. */
export function compare({ left, right, from, to = Infinity, labels = [], colors = [C.white, C.white], gap = 6, labelY = -2.2, size = 36, center = null }) {
  const g = new THREE.Group(), pl = new THREE.Group(), pr = new THREE.Group();
  pl.position.x = -gap / 2; pr.position.x = gap / 2; pl.add(left); pr.add(right); g.add(pl, pr);
  if (center) g.position.copy(center);
  g.left = pl; g.right = pr;
  const at = x => () => { g.updateMatrixWorld(); return v3(x, labelY, 0).applyMatrix4(g.matrixWorld); };
  g.labels = labels.map((s, i) => s ? label(s, at(i ? gap / 2 : -gap / 2), { from: from + 0.3, to, color: colors[i] || C.white, size, anchor: 'center' }) : null);
  g.update = t => { fadeGroup(g, fade(t, from, to, 0.5)); return g; };
  g.update(from - 1);
  return g;
}
/** big headline text (summary punchline). lines: [{html, at}] revealed one by one. */
export function bigText(lines, { from, to = Infinity, css = { left: '120px', top: '330px' }, size = 60 } = {}) {
  const it = card('bigtext', lines.map(l => `<div class="bl">${rich(l.html)}</div>`).join(''), { from, to, css });
  it.d.style.fontSize = size + 'px';
  const ls = [...it.d.querySelectorAll('.bl')];
  it.upd = (it, t) => { showCard(it, t, 0); ls.forEach((d, i) => { const p = clamp((t - lines[i].at) / 0.45); d.style.opacity = smooth(p); d.style.transform = `translateY(${((1 - easeOut(p)) * 16).toFixed(1)}px)`; }); };
  return it;
}
/** EXAM TRAP: big red card (>= 3 s) that shrinks into a header when the two panels arrive.
 * right/wrong: {label, tex, note}. why: one plain sentence shown under the panels. */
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
/** history scene on paper. Full-screen light card; switches subtitles to dark ink while visible.
 * lines: [{html, at}], svg: inline SVG string for the right-hand sketch (draws in with stroke-dash). */
export function paperCard({ from, to, kicker, title, subtitle = '', lines = [], svg = '' }) {
  const d = el('paper', `<div class="pk">${kicker}</div><div class="pt">${title}</div><div class="ps">${subtitle}</div>
    <div class="pl">${lines.map(l => `<div class="pli">${rich(l.html)}</div>`).join('')}</div><div class="psvg">${svg}</div>`, layer.paper);
  const ls = [...d.querySelectorAll('.pli')], paths = [...d.querySelectorAll('.psvg path, .psvg line, .psvg circle, .psvg polyline')];
  paths.forEach(p => { const L = p.getTotalLength ? p.getTotalLength() : 1000; p.style.strokeDasharray = L; p.dataset.L = L; });
  const it = { kind: 'card', d, from, to, paper: true, cls: 'paper' };
  it.upd = (it, t) => {
    const o = fade(t, from, to, 0.45); d.style.display = o > 0 ? '' : 'none'; if (!o) return;
    d.style.opacity = o;
    ls.forEach((x, i) => { const p = clamp((t - lines[i].at) / 0.45); x.style.opacity = smooth(p); x.style.transform = `translateY(${((1 - easeOut(p)) * 12).toFixed(1)}px)`; });
    const dp = clamp((t - from - 0.3) / 2.2);
    paths.forEach((p, i) => { const L = +p.dataset.L, q = clamp(dp * paths.length - i * 0.6); p.style.strokeDashoffset = (L * (1 - q)).toFixed(1); });
    d.style.setProperty('--zoom', (1 + 0.015 * (t - from)).toFixed(4));
  };
  items.push(it); return it;
}
export function paperActive(t) { return items.some(it => it.paper && fade(t, it.from, it.to, 0.45) > 0.5); }

// ---------- subtitles ----------
let subTiming = null;
export function initSubtitles(tj) { subTiming = tj; }
export function updateSubtitles(t) {
  const s = subTiming.sentences.find(s => t >= s.start - 0.08 && t < s.end + 0.45);
  if (!s) { layer.sub.style.opacity = 0; return; }
  if (layer.sub.dataset.k !== s.beat + s.i) { layer.sub.innerHTML = `<span>${rich(s.sub)}</span>`; layer.sub.dataset.k = s.beat + s.i; }
  layer.sub.style.opacity = Math.min(smooth(clamp((t - s.start + 0.08) / 0.18)), smooth(clamp((s.end + 0.45 - t) / 0.2)));
  layer.sub.classList.toggle('ink', paperActive(t));
}

export function updateOverlay(t, camera) {
  for (const it of items) if (it.kind === 'card' && it.upd) it.upd(it, t);
  updateLabels(t, camera);
  updateSubtitles(t);
}

// ---------- scene lint (run by `node eng/render.js <name> --lint`, no frames rendered) ----------
/** Checks the contract rules that can be read from the registered overlay items and camera keys.
 * Returns {errors, warns, times} where times = suggested still times for a review.
 * sample(t) (given by `render.js --lint`): poses scene + overlay at t, for the label checks every 0.5 s
 * (label in the subtitle zone, label opacity < 0.85; warnings only). */
export function lintReport(tj, sample = null) {
  const D = tj.duration, errors = [], warns = [], tm = new Set();
  const e = x => Math.min(x, D), f1 = x => x.toFixed(1);
  const strip = h => String(h).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const formulas = [];
  for (const it of items) {
    if (it.kind === 'label') {
      const nm = `label "${strip(it.text)}"`, dur = e(it.to) - it.from;
      if (!Number.isFinite(it.from)) { errors.push(`${nm}: 'from' is ${it.from} (bad timing expression)`); continue; }
      if (it.size < 28) errors.push(`${nm}: size ${it.size} < 28 px`);
      if (it.from >= D) errors.push(`${nm}: starts at ${f1(it.from)} s, after the end (${f1(D)} s)`);
      else if (dur < 3 && strip(it.text).length > 2) warns.push(`${nm} at ${f1(it.from)} s: on screen ${f1(dur)} s < 3 s`);
    } else if (it.cls) {
      if (it.cls.startsWith('fcard')) {
        formulas.push({ a: it.from, b: e(it.to), what: it.steps ? 'formula build' : 'formula card' }); tm.add(it.from + 1.0);
        if (e(it.to) - it.from < 3) warns.push(`formula card at ${f1(it.from)} s: on screen ${f1(e(it.to) - it.from)} s < 3 s`);
        if (it.steps) it.steps.forEach((s, i) => { if (i) tm.add(s.at + 0.8); if (i && s.at < it.steps[i - 1].at + 1.5) warns.push(`formula build step ${i} at ${f1(s.at)} s: less than 1.5 s after the previous step`); });
        if (it.dock) { tm.add(it.dock.at + 1.5); if (!(it.dock.at >= it.from && it.dock.at < e(it.to))) warns.push(`formula dock at ${f1(it.dock.at)} s is outside the card's window`); }
      } else if (it.cls === 'deriv') {
        formulas.push({ a: it.from, b: e(it.to), what: 'derivation card' });
        it.rows.forEach(r => tm.add((r.at ?? it.from) + 0.9));
        const lastAt = it.rows[it.rows.length - 1].at ?? it.from;
        if (e(it.to) - lastAt < 3) warns.push(`derivation card: last row at ${f1(lastAt)} s is on screen only ${f1(e(it.to) - lastAt)} s < 3 s`);
      } else if (it.cls === 'trap') {
        formulas.push({ a: it.panelsAt, b: e(it.to), what: 'trap panels' }); tm.add(it.from + 1.0); tm.add(it.panelsAt + 2.5);
        if (it.panelsAt - it.from < 3) warns.push(`trap banner is only ${f1(it.panelsAt - it.from)} s before the panels (need >= 3 s)`);
      } else if (it.cls === 'paper') tm.add(it.from + 3.0);
      else if (it.cls === 'bigtext') { tm.add(it.from + 2.0); tm.add(D - 1.0); }
    }
  }
  formulas.sort((p, q) => p.a - q.a);
  for (let i = 1; i < formulas.length; i++) {
    const p = formulas[i - 1], q = formulas[i];
    if (q.a < p.b - 0.4) errors.push(`two formulas on screen at once: ${p.what} (${f1(p.a)}-${f1(p.b)} s) and ${q.what} (${f1(q.a)}-${f1(q.b)} s)`);
  }
  if (!items.some(i => i.cls === 'bigtext')) errors.push('no bigText: the summary beat needs the punchline on screen');
  else {
    const last = tj.beats[tj.beats.length - 1], bt = items.find(i => i.cls === 'bigtext');
    if (bt.from < last.start - 0.5) warns.push(`bigText starts at ${f1(bt.from)} s, before the last beat (${f1(last.start)} s)`);
  }
  if (!camLog.length) errors.push('no camPath() used: the camera must always move');
  // a shot = time between camera cuts; a full-screen paper card also ends/starts a shot
  const paperEdges = items.filter(i => i.cls === 'paper').flatMap(i => [i.from, e(i.to)]);
  camLog.forEach(keys => {
    const cuts = keys.filter((k, i) => i > 0 && k.ease === 'cut' && k.t < D).map(k => k.t);
    const edges = [0, ...cuts, ...paperEdges, D].sort((a, b) => a - b);
    for (let i = 1; i < edges.length; i++) {
      const len = edges[i] - edges[i - 1], msg = `shot ${f1(edges[i - 1])}-${f1(edges[i])} s is ${f1(len)} s long (max 15): add a camPath cut`;
      if (len > 20) errors.push(msg); else if (len > 15.05) warns.push(msg);
    }
  });
  // sampled checks (only with `render.js --lint`): sample(t) poses the scene + overlay at t without drawing
  if (sample) {
    const SUBZ = H - 170, lbls = items.filter(i => i.kind === 'label' && Number.isFinite(i.from) && i.from < D);
    const inZone = new Map(), faint = new Map();
    const alpha = d => { const m = getComputedStyle(d).color.match(/rgba?\(([^)]+)\)/); const v = m ? m[1].split(/[ ,/]+/).filter(Boolean) : []; return v.length > 3 ? parseFloat(v[3]) : 1; };
    for (let t = 0.25; t < D; t += 0.5) {
      sample(t);
      if (paperActive(t)) continue;
      for (const it of lbls) {
        if (it.d.style.display === 'none' || fade(t, it.from, it.to, 0.35) < 0.99) continue;   // fully faded-in labels only
        const r = it.d.getBoundingClientRect();
        if (!inZone.has(it) && r.bottom > SUBZ && r.top < H && r.right > 210 && r.left < W - 210) inZone.set(it, t);
        const op = (it.opacity ?? 1) * alpha(it.d);
        if (!faint.has(it) && op > 0.02 && op < 0.85) faint.set(it, [t, op]);
      }
    }
    inZone.forEach((t, it) => warns.push(`label "${strip(it.text)}" at ${f1(t)} s: overlaps the subtitle zone (bottom 170 px)`));
    faint.forEach(([t, op], it) => warns.push(`label "${strip(it.text)}" at ${f1(t)} s: opacity ${op.toFixed(2)} < 0.85 (faint)`));
  }
  tj.beats.forEach(b => tm.add(b.start + 1.5));
  const times = [...tm].filter(t => t >= 0.1 && t <= D - 0.1).map(t => Math.round(t * 2) / 2);
  for (let t = 3; t < D; t += 6) times.push(t);
  return { errors, warns, times: [...new Set(times)].sort((a, b) => a - b) };
}
