// Labot product video v2: light, fast, cut to a 120 BPM grid (beat 0.5 s, bar 2 s).
// Real Labot screens float as 3D cards; kinetic type word by word; everything is a pure function of t.
import * as L from '/eng/lib.js';
const { clamp, lerp, prog, rng } = L;
const A = '/videos/labot-explainer/assets/';

// ---------- easing (cubic-bezier, solved deterministically) ----------
function bez(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = s => ((ax * s + bx) * s + cx) * s, Y = s => ((ay * s + by) * s + cy) * s, dX = s => (3 * ax * s + 2 * bx) * s + cx;
  return p => { p = clamp(p); let s = p; for (let i = 0; i < 8; i++) { const d = dX(s); if (Math.abs(d) < 1e-6) break; s -= (X(s) - p) / d; } return Y(clamp(s)); };
}
const eIn = bez(0.16, 1, 0.3, 1);        // entrances
const eOut = bez(0.6, 0, 0.9, 0.35);     // exits
const eMove = bez(0.65, 0, 0.35, 1);     // state to state
const eLand = bez(0.55, 0, 0.2, 1.12);   // slight overshoot
const P = (t, a, d) => prog(t, a, a + d);

const ICON = {
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  log: '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M16 2v20"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
};
const icon = k => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;
// real file names from the fictional Yb demo lab (kfirkatt/labot scripts/demo_seed/yb_example_lab)
const FILES = [
  ['file', 'sop_399_laser_lock.md'], ['mail', '2026-10-25_toptica_399_mode_hops.eml'], ['log', 'Lab journal · Itai Levy'],
  ['file', 'handover_noa_to_itai.md'], ['file', 'report_ule_zero_crossing_2026.md'], ['mail', '2026-10-23_menlo_fceo_reply.eml'],
  ['file', 'onboarding_guide_new_students.md'], ['log', 'Shift summary · 27.10'], ['file', 'wavemeter_calibration_procedure.md'],
];

function div(cls, html = '', parent) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; }
const op = (el, o) => { el.style.opacity = Math.max(0, Math.min(1, o)).toFixed(3); el.style.display = o > 0.002 ? '' : 'none'; };
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; }

// ---------- kinetic line: words blur in one by one, the line exits together ----------
function kline(root, s, cls, lead = 0) {
  const d = div('kt ' + cls, '', root);
  const parts = s.show.split(/(\*[^*]+\*)/).filter(Boolean);
  const words = [];
  for (const p of parts) {
    const ac = p.startsWith('*');
    for (const w of p.replace(/\*/g, '').split(' ').filter(Boolean)) {
      const sp = document.createElement('span'); sp.className = 'w' + (ac ? ' ac' : ''); sp.textContent = w + ' '; d.appendChild(sp); words.push(sp);
    }
  }
  return { d, words, a: s.start - lead, b: s.end };
}
function drawLine(k, t, extra = '') {
  const out = eOut(P(t, k.b - 0.4, 0.4));
  const vis = t >= k.a - 0.01 && t <= k.b;
  op(k.d, vis ? 1 - out : 0); if (!vis) return;
  k.d.style.transform = `translateY(calc(-50% + ${(-24 * out).toFixed(1)}px)) ${extra}`;
  k.words.forEach((w, i) => {
    const p = eIn(P(t, k.a + i * 0.09, 0.8));
    w.style.opacity = clamp(p * 1.4).toFixed(3);
    w.style.transform = `translateY(${((1 - p) * 40).toFixed(1)}px)`;
    w.style.filter = `blur(${((1 - p) * 12).toFixed(1)}px)`;
  });
}

// ---------- 3D card holding a real screenshot ----------
function card(root, src, cls = '') {
  const el = div('card ' + cls, '', root), cam = div('cam', `<img src="${A}${src}">`, el);
  return { el, cam, w: cls ? 1130 : 1340, h: cls ? 830 : 838 };
}
function setCam(c, k, fx, fy) {
  c.cam.style.transform = `translate(${(-(k - 1) * fx * c.w).toFixed(2)}px,${(-(k - 1) * fy * c.h).toFixed(2)}px) scale(${k.toFixed(5)})`;
}
function pose(c, { x = 0, y = 0, z = 0, rx = 0, ry = 0, s = 1, o = 1, blur = 0 }) {
  op(c.el, o); if (o <= 0.002) return;
  c.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${s.toFixed(4)})`;
  c.el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : 'none';
}
function hiBox(c, x0, y0, x1, y1) {
  const d = div('hi', '', c.cam);
  Object.assign(d.style, { left: (x0 * 100) + '%', top: (y0 * 100) + '%', width: ((x1 - x0) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
  return d;
}
function drawHi(d, t, a, b, dim = 0) {
  const o = Math.min(eIn(P(t, a, 0.3)), 1 - eOut(P(t, b - 0.3, 0.3))); op(d, t >= a && t <= b ? o : 0);
  const p = eMove(P(t, a, 0.5));
  d.style.clipPath = `inset(-12px ${((1 - p) * 100).toFixed(1)}% -12px -12px)`;
  d.style.setProperty('--dim', (dim * p * o).toFixed(3));
}
function sample(img, fx, fy) {
  const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d');
  g.drawImage(img, img.naturalWidth * fx, img.naturalHeight * fy, 1, 1, 0, 0, 1, 1);
  const p = g.getImageData(0, 0, 1, 1).data; return `rgb(${p[0]},${p[1]},${p[2]})`;
}
/** whip: a card leaves fast to one side with directional blur (or arrives from the other) */
function whip(t, a, dir, inbound, base) {
  const d = 0.4, p = inbound ? eIn(P(t, a, d * 1.6)) : eOut(P(t, a, d));
  const off = inbound ? (1 - p) : p;
  return { ...base, x: (base.x || 0) + dir * 1500 * off, blur: 28 * Math.sin(Math.PI * clamp(P(t, a, d))), o: inbound ? clamp(P(t, a, 0.12)) : 1 - clamp(P(t, a + d - 0.08, 0.08)) };
}

let S = {};
export async function setup(ctx) {
  const root = div('layer', '', document.getElementById('cards'));
  S.T = ctx.timing; const tj = ctx.tj;

  // background
  S.blobs = [['#2EA9B0', 0.22, 900], ['#5B9ED6', 0.16, 820], ['#8EE3D6', 0.22, 700]].map(([c, a, s]) => {
    const b = div('blob', '', root); Object.assign(b.style, { width: s + 'px', height: s + 'px', background: c, opacity: a, left: -s / 2 + 'px', top: -s / 2 + 'px' }); return b;
  });
  S.grid = div('grid', '', root);

  // hook chips (real file names) drifting behind the type
  const r = rng(11);
  S.chips = FILES.map(([k, name], i) => {
    const c = div('chip', icon(k) + `<span>${name}</span>`, root);
    // two bands (top and bottom) so the chips never cross the headline in the middle
    const top = i % 2 === 0, col = Math.floor(i / 2);
    return { c, x: 120 + col * 400 + (top ? 0 : 180) + r() * 60, y: top ? 110 + r() * 150 : 800 + r() * 150, rot: (r() - 0.5) * 10, ph: r() * 6, sp: 0.6 + r() * 0.6 };
  });

  // cards
  const persp = div('persp', '', root);
  S.typed = card(persp, 'chat-typed.jpg');
  S.mask = div('typemask', '', S.typed.cam); S.caret = div('caret', '', S.typed.cam);
  S.top = card(persp, 'chat-top.jpg');
  S.reveal = div('revealmask', '', S.top.cam);
  S.topHi = hiBox(S.top, 0.276, 0.382, 0.735, 0.438);
  S.flash = div('flash', '', S.top.el);
  S.src = card(persp, 'chat-source.jpg');
  S.passHi = hiBox(S.src, 0.288, 0.586, 0.471, 0.664); S.tabHi = hiBox(S.src, 0.283, 0.703, 0.424, 0.733);
  S.lib = card(persp, 'library.jpg');
  S.libHi = hiBox(S.lib, 0.17, 0.49, 0.988, 0.99);
  S.logs = card(persp, 'logs.jpg');
  S.logsHi = hiBox(S.logs, 0.183, 0.573, 0.807, 0.73);
  S.graph = card(persp, 'graph.jpg', 'graphcard');
  S.ring = div('hi', '', S.graph.cam); Object.assign(S.ring.style, { borderRadius: '50%' });
  S.onb = card(persp, 'chat-typed.jpg');
  S.onbHi = hiBox(S.onb, 0.326, 0.49, 0.494, 0.533);

  // files flying into the library
  S.fly = FILES.slice(0, 6).map(([k, name]) => div('chip', icon(k) + `<span>${name}</span>`, root));

  // trust
  S.labs = [0, 1].map(k => {
    const d = div('lab', `<div class="nm ${k ? 'mut' : ''}">${k ? 'Another lab' : 'Your lab'}</div>`, root);
    d.style.left = (k ? 1080 : 320) + 'px';
    const g = svgEl('svg', { viewBox: '0 0 520 380', width: 520, height: 380, style: 'position:absolute;left:0;top:0' }, d);
    const rr = rng(40 + k), q = [];
    while (q.length < 9) { const p = [60 + rr() * 400, 100 + rr() * 240]; if (q.every(z => Math.hypot(z[0] - p[0], z[1] - p[1]) > 75)) q.push(p); }
    q.forEach((p, i) => { const j = (i + 1) % q.length; svgEl('line', { x1: p[0], y1: p[1], x2: q[j][0], y2: q[j][1], stroke: k ? '#9AA7B2' : '#2EA9B0', 'stroke-width': 2, 'stroke-opacity': k ? 0.6 : 0.7 }, g); });
    q.forEach(p => svgEl('circle', { cx: p[0], cy: p[1], r: 10, fill: '#fff', stroke: k ? '#9AA7B2' : '#2EA9B0', 'stroke-width': 2.5 }, g));
    return d;
  });
  S.wall = div('wall', '', root); S.shield = div('shield', icon('shield'), root);

  // CTA
  S.logo = document.createElement('img'); S.logo.className = 'logo'; S.logo.src = A + 'labot-logo-dark.png'; root.appendChild(S.logo);
  const cs = tj.sentences.filter(s => s.beat === 'cta');
  S.tag = div('tag', cs[0].show, root); S.btn = div('btn', cs[1].show, root); S.contact = div('contact', cs[2].show, root); S.cs = cs;

  // cursor (on top of everything)
  S.ripple = div('ripple', '', root);
  S.cursor = div('cursor', '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M4 2l15 10-6.5 1.5L16 21l-3 1.3-3.4-7.6L4 19z" fill="#0F1117" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>', root);

  // kinetic lines
  const place = { hook: 'center', ask: 'left', files: 'left', logs: 'left', onboard: 'left', trust: 'top' };
  S.lines = tj.sentences.filter(s => s.beat !== 'cta').map((s, i) => kline(root, s, place[s.beat], i === 0 ? 0.75 : 0));

  await Promise.all([...root.querySelectorAll('img')].map(i => i.decode()));
  const im = S.typed.cam.querySelector('img'); S.mask.style.background = sample(im, 0.6, 0.892);
  S.reveal.style.background = sample(S.top.cam.querySelector('img'), 0.255, 0.6);
}

export function render(t, ctx) {
  const T = S.T, st = id => T.beat(id).start;
  const A0 = st('ask'), F0 = st('files'), L0 = st('logs'), O0 = st('onboard'), R0 = st('trust'), C0 = st('cta'), END = T.duration;

  // ---- background: slow drifting blobs + grid parallax ----
  const bp = [[0.22, 0.30, 0.11, 0.07], [0.78, 0.72, 0.09, 0.13], [0.62, 0.18, 0.07, 0.10]];
  S.blobs.forEach((b, i) => {
    const [cx, cy, fx, fy] = bp[i];
    const x = 1920 * cx + Math.sin(t * fx + i) * 260, y = 1080 * cy + Math.cos(t * fy + i * 2) * 160;
    b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 + 0.08 * Math.sin(t * 0.3 + i)).toFixed(3)})`;
  });
  S.grid.style.transform = `translate(${((t * 6) % 34).toFixed(2)}px,${((t * 3) % 34).toFixed(2)}px)`;
  document.getElementById('stage').style.opacity = (1 - eOut(P(t, END - 0.5, 0.5))).toFixed(3);

  // ---- hook: chips orbit softly, then rush to the centre (match cut into the prompt) ----
  const rush = eMove(P(t, A0 - 0.6, 0.7));
  S.chips.forEach((c, i) => {
    const appear = eIn(P(t, -0.6 + i * 0.12, 0.9));
    const dx = Math.sin(t * c.sp + c.ph) * 18, dy = Math.cos(t * c.sp * 0.8 + c.ph) * 14 - t * 6;
    const x = lerp(c.x + dx, 860, rush), y = lerp(c.y + dy, 760, rush);
    op(c.c, appear * (1 - clamp(rush * 1.3)) * (t < A0 + 0.3 ? 1 : 0) * 0.92);
    c.c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(c.rot * (1 - rush)).toFixed(2)}deg) scale(${(0.9 + 0.1 * appear - 0.4 * rush).toFixed(3)})`;
  });

  // ---- ask: prompt card arrives, question types, answer drops on the beat, push to the source ----
  const settle = eIn(P(t, A0 - 0.3, 1.3)), drift = Math.sin(t * 0.5) * 1.2;
  const side = eMove(P(t, A0 + 3.7, 0.7));     // slides right to make room for the line
  const askPose = (o) => ({ x: lerp(0, 330, side), y: lerp(160, 0, settle) + 20 * side, rx: lerp(16, 6, settle) + drift * 0.3, ry: lerp(-18, -8, settle) - 4 * side + drift,
    s: lerp(0.86, 1, settle) * lerp(1, 0.70, side), o });
  if (t < A0 + 4.2) {
    pose(S.typed, askPose(clamp(P(t, A0 - 0.3, 0.25)) * (t < A0 + 3.9 ? 1 : 0)));
    setCam(S.typed, 1 + 0.65 * eMove(P(t, A0 + 0.3, 0.9)), 0.48, 0.9);
    const x0 = 0.247, x1 = 0.445, y0 = 0.874, y1 = 0.908, p = P(t, A0 + 0.95, 1.6);
    const xm = lerp(x0, x1 + 0.006, p);
    Object.assign(S.mask.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', width: ((x1 + 0.012 - xm) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.mask, p < 1 ? 1 : 0);
    Object.assign(S.caret.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.caret, (p > 0 && p < 1) || Math.floor(t * 2.4) % 2 === 0 ? 1 : 0);
  } else op(S.typed.el, 0);
  // answer (the music drops here)
  if (t >= A0 + 3.9 && t < A0 + 7.3) {
    const pop = eLand(P(t, A0 + 3.95, 0.5));
    pose(S.top, { ...askPose(1), s: askPose(1).s * lerp(0.94, 1, pop), o: 1 - clamp(P(t, A0 + 7.0, 0.2)) });
    op(S.flash, 0.55 * (1 - P(t, A0 + 3.95, 0.25)));
    setCam(S.top, 1 + 0.55 * eMove(P(t, A0 + 4.0, 1.0)) + 0.05 * P(t, A0 + 5.0, 2.3), 0.48, 0.3);
    const rv = eMove(P(t, A0 + 4.05, 1.4));   // answer streams in top to bottom
    Object.assign(S.reveal.style, { left: '25.8%', width: '49%', top: (lerp(0.19, 0.84, rv) * 100) + '%', height: ((0.84 - lerp(0.19, 0.84, rv)) * 100 + 0.1) + '%' });
    op(S.reveal, rv < 1 ? 1 : 0);
    drawHi(S.topHi, t, A0 + 5.4, A0 + 7.2, 0.35);
  } else op(S.top.el, 0);
  // source: zoom-through into a band with the passage and the file tab (the card's score row stays out of shot)
  if (t >= A0 + 6.9 && t < F0 + 0.5) {
    const z = eIn(P(t, A0 + 6.9, 0.7));
    const k = 2.0 + 0.4 * eMove(P(t, A0 + 6.9, 1.4)) + 0.05 * P(t, A0 + 8.3, 3.7);
    const fx = 0.294, fy = 0.774, Hh = 838; setCam(S.src, k, fx, fy);
    const yAt = f => Hh * (k * f - (k - 1) * fy), top = yAt(0.586) - 14, bot = yAt(0.736) + 16;
    S.src.el.style.clipPath = `inset(${top.toFixed(1)}px 0 ${(Hh - bot).toFixed(1)}px 0 round 20px)`;
    const base = { x: 330, y: (Hh / 2 - (top + bot) / 2) * 0.70, rx: 4 + drift * 0.3, ry: -10 + drift, s: 0.70 * lerp(1.25, 1, z), o: clamp(P(t, A0 + 6.9, 0.2)), blur: 14 * (1 - z) };
    pose(S.src, t >= F0 - 0.05 ? whip(t, F0 - 0.05, -1, false, base) : base);
    drawHi(S.passHi, t, A0 + 7.9, F0 + 0.5); drawHi(S.tabHi, t, A0 + 8.4, F0 + 0.5);
  } else op(S.src.el, 0);

  // ---- files: library whips in, real file chips fly into it ----
  if (t >= F0 - 0.1 && t < L0 + 0.5) {
    const base = { x: 330, y: 10, rx: 6 + drift * 0.3, ry: -9 + drift, s: 0.70 };
    let p = whip(t, F0 - 0.1, 1, true, base);
    if (t >= L0 - 0.05) p = whip(t, L0 - 0.05, -1, false, base);
    pose(S.lib, p);
    setCam(S.lib, 1 + 0.25 * eMove(P(t, F0 + 0.5, 4.5)), 0.6, 0.75);
    drawHi(S.libHi, t, F0 + 2.6, L0, 0.3);
  } else op(S.lib.el, 0);
  S.fly.forEach((c, i) => {
    const a = F0 + 0.7 + i * 0.18, p = eMove(P(t, a, 0.75));
    const x0 = 120 + i * 70, y0 = 1180, x1 = 1110 + (i % 2) * 120, y1 = 600 + (i % 3) * 40;
    op(c, t >= a - 0.01 && p < 1 ? Math.min(1, 1.6 * (1 - p) + 0.2) : 0);
    c.style.transform = `translate(${lerp(x0, x1, p).toFixed(1)}px,${(lerp(y0, y1, p) - Math.sin(Math.PI * p) * 60).toFixed(1)}px) scale(${lerp(1, 0.35, p).toFixed(3)}) rotate(${(lerp(-6, 4, p)).toFixed(1)}deg)`;
  });

  // ---- logs: a log entry, then zoom-through into the knowledge graph ----
  if (t >= L0 - 0.1 && t < O0 + 0.5) {
    const base = { x: 330, y: 10, rx: 6 + drift * 0.3, ry: -9 + drift, s: 0.70 };
    let p = whip(t, L0 - 0.1, 1, true, base);
    const zt = eOut(P(t, L0 + 3.8, 0.45));     // zoom through toward the camera
    p = { ...p, s: p.s * (1 + 1.6 * zt), o: p.o * (1 - zt), blur: (p.blur || 0) + 18 * zt };
    pose(S.logs, p);
    setCam(S.logs, 1 + 0.6 * eMove(P(t, L0 + 0.2, 1.4)) + 0.03 * P(t, L0 + 1.6, 2.2), 0.493, 0.9);
    drawHi(S.logsHi, t, L0 + 1.2, L0 + 4.0, 0.4);
  } else op(S.logs.el, 0);
  if (t >= L0 + 3.9 && t < O0 + 0.5) {
    const z = eIn(P(t, L0 + 3.9, 0.9));
    let p = { x: 0, y: 10, rx: 5 + drift * 0.3, ry: drift, s: lerp(0.55, 0.9, z), o: clamp(P(t, L0 + 3.9, 0.2)), blur: 16 * (1 - z) };
    if (t >= O0 - 0.05) p = whip(t, O0 - 0.05, -1, false, p);
    pose(S.graph, p);
    setCam(S.graph, 1 + 0.12 * P(t, L0 + 3.9, 2.4), 0.42, 0.42);
    const ph = ((t - L0 - 4.1) / 1.0) % 1, rs = 30 + 190 * eIn(Math.max(0, ph));
    Object.assign(S.ring.style, { left: `calc(42% - ${rs / 2}px)`, top: `calc(40% - ${rs / 2}px)`, width: rs + 'px', height: rs + 'px' });
    op(S.ring, t > L0 + 4.1 ? (1 - ph) * 0.9 : 0);
  } else op(S.graph.el, 0);

  // ---- onboard: a new student's first question (cursor picks a suggested question) ----
  if (t >= O0 - 0.1 && t < R0 + 0.5) {
    const base = { x: 330, y: 10, rx: 6 + drift * 0.3, ry: -9 + drift, s: 0.70 };
    let p = whip(t, O0 - 0.1, 1, true, base);
    if (t >= R0 - 0.05) p = whip(t, R0 - 0.05, -1, false, base);
    pose(S.onb, p);
    setCam(S.onb, 1 + 0.5 * eMove(P(t, O0 + 0.3, 1.2)), 0.41, 0.5);
    drawHi(S.onbHi, t, O0 + 2.55, R0, 0);
  } else op(S.onb.el, 0);

  // ---- trust ----
  const trIn = t >= R0 - 0.1 && t < C0 + 0.3;
  S.labs.forEach((d, k) => {
    const p = eLand(P(t, R0 + 0.15 + k * 0.12, 0.7)), out = eOut(P(t, C0 - 0.3, 0.35));
    op(d, trIn ? clamp(P(t, R0 + 0.15 + k * 0.12, 0.2)) * (1 - out) : 0);
    d.style.transform = `translate(${((k ? 1 : -1) * (1 - p) * 260).toFixed(1)}px,${(Math.sin(t * 1.2 + k * 2) * 5 + out * 40).toFixed(1)}px)`;
  });
  const wp = eIn(P(t, R0 + 0.9, 0.5)), sp = eLand(P(t, R0 + 1.4, 0.5)), tout = 1 - eOut(P(t, C0 - 0.3, 0.35));
  op(S.wall, trIn ? wp * tout : 0); S.wall.style.transform = `scaleY(${wp.toFixed(3)})`;
  op(S.shield, trIn ? clamp(P(t, R0 + 1.4, 0.15)) * tout : 0); S.shield.style.transform = `scale(${(0.6 + 0.4 * sp).toFixed(3)})`;

  // ---- CTA: logo hit, tagline, button pressed by the cursor, contact ----
  const lp = eIn(P(t, C0, 0.9));
  op(S.logo, t >= C0 ? clamp(P(t, C0, 0.15)) : 0);
  S.logo.style.transform = `scale(${(lerp(1.35, 1, lp) + 0.015 * P(t, C0 + 1, 5)).toFixed(4)})`;
  S.logo.style.filter = `blur(${((1 - lp) * 18).toFixed(1)}px)`;
  const [c0, c1, c2] = S.cs;
  const tg = eIn(P(t, c0.start, 0.8)); op(S.tag, t >= c0.start ? tg : 0); S.tag.style.transform = `translateY(${((1 - tg) * 30).toFixed(1)}px)`; S.tag.style.filter = `blur(${((1 - tg) * 10).toFixed(1)}px)`;
  const bt = eLand(P(t, c1.start, 0.6)), press = Math.sin(Math.PI * P(t, C0 + 3.4, 0.16));
  op(S.btn, t >= c1.start ? clamp(P(t, c1.start, 0.2)) : 0);
  S.btn.style.transform = `translateX(-50%) scale(${(lerp(0.7, 1, bt) - 0.04 * press).toFixed(4)})`;
  const ct = eIn(P(t, c2.start, 0.8)); op(S.contact, t >= c2.start ? ct : 0); S.contact.style.transform = `translateY(${((1 - ct) * 20).toFixed(1)}px)`;

  // ---- cursor: onboard click (suggested question) and CTA click (button) ----
  let cur = null, clickT = null;
  const curve = (a, b, c, p) => [lerp(lerp(a[0], c[0], p), lerp(c[0], b[0], p), p), lerp(lerp(a[1], c[1], p), lerp(c[1], b[1], p), p)];
  if (t >= O0 + 0.9 && t < R0 - 0.1) { const p = eMove(P(t, O0 + 1.0, 1.4)); cur = curve([1700, 980], [1225, 553], [1600, 640], p); clickT = O0 + 2.5; }
  if (t >= C0 + 1.9 && t < END) { const p = eMove(P(t, C0 + 2.0, 1.3)); cur = curve([1500, 1000], [1010, 650], [1400, 700], p); clickT = C0 + 3.4; }
  op(S.cursor, cur ? 1 : 0);
  if (cur) {
    const press2 = Math.sin(Math.PI * P(t, clickT, 0.08));
    S.cursor.style.transform = `translate(${cur[0].toFixed(1)}px,${cur[1].toFixed(1)}px) scale(${(1 - 0.1 * press2).toFixed(3)})`;
    const rp = P(t, clickT, 0.4); op(S.ripple, t >= clickT && rp < 1 ? 0.6 * (1 - rp) : 0);
    S.ripple.style.left = (cur[0] + 4) + 'px'; S.ripple.style.top = (cur[1] + 4) + 'px'; S.ripple.style.transform = `scale(${(0.1 + 0.9 * eIn(rp)).toFixed(3)})`;
  } else op(S.ripple, 0);

  // ---- type ----
  for (const k of S.lines) drawLine(k, t);
}
