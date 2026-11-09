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
  if (cls === 'left' && words.length > 6) d.style.fontSize = '76px';   // long lines: keep to 3 rows in the left column
  return { d, words, a: s.start - lead, b: s.end };
}
function drawLine(k, t, extra = '') {
  const out = eOut(P(t, k.b - 0.4, 0.4));
  const vis = t >= k.a - 0.01 && t <= k.b;
  op(k.d, vis ? 1 - out : 0); if (!vis) return;
  k.d.style.transform = `translateY(calc(-50% + ${Math.round(-24 * out)}px)) ${extra}`;
  k.words.forEach((w, i) => {
    const p = eIn(P(t, k.a + i * 0.06, 0.55));
    w.style.opacity = clamp(p * 1.4).toFixed(3);
    const rest = p > 0.995;
    w.style.transform = rest ? 'none' : `translateY(${((1 - p) * 40).toFixed(1)}px)`;
    w.style.filter = rest ? 'none' : `blur(${((1 - p) * 12).toFixed(1)}px)`;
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
// a horizontal band of a card: zoom k about (fx, fy), keep only rows f0..f1 (fractions of the screenshot),
// optionally only columns up to c1; returns the clip + offsets that centre the band on the card
function band(c, k, fx, fy, f0, f1, c0 = 0, c1 = 1, pad = 14) {
  setCam(c, k, fx, fy);
  const yAt = f => c.h * (k * f - (k - 1) * fy), xAt = f => c.w * (k * f - (k - 1) * fx);
  const top = yAt(f0) - pad, bot = yAt(f1) + pad, left = Math.max(0, xAt(c0) - pad), right = Math.min(c.w, xAt(c1) + pad);
  return { top, bot, left, right, dy: c.h / 2 - (top + bot) / 2, dx: c.w / 2 - (left + right) / 2, xAt, yAt };
}
function clipTo(c, b, z = 1) {
  c.el.style.clipPath = `inset(${(b.top * z).toFixed(1)}px ${((c.w - b.right) * z).toFixed(1)}px ${((c.h - b.bot) * z).toFixed(1)}px ${(b.left * z).toFixed(1)}px round 16px)`;
}

export async function setup(ctx) {
  const root = div('layer', '', document.getElementById('cards'));
  S.T = ctx.timing; const tj = ctx.tj;

  S.blobs = [['#2EA9B0', 0.20, 900], ['#5B9ED6', 0.14, 820], ['#8EE3D6', 0.22, 700]].map(([c, a, s]) => {
    const b = div('blob', '', root); Object.assign(b.style, { width: s + 'px', height: s + 'px', background: c, opacity: a, left: -s / 2 + 'px', top: -s / 2 + 'px' }); return b;
  });
  S.grid = div('grid', '', root);

  // hook chips: two bands, laid out on a grid so they never overlap each other or the headline
  const r = rng(11);
  S.chips = FILES.map(([k, name], i) => {
    const c = div('chip', icon(k) + `<span>${name}</span>`, root);
    const top = i % 2 === 0, col = Math.floor(i / 2);
    return { c, x: (top ? 90 : 300) + col * 470 + r() * 30, y: (top ? 120 : 850) + (col % 2) * 70 + r() * 20, rot: (r() - 0.5) * 8, ph: r() * 6, sp: 0.6 + r() * 0.6 };
  });

  const persp = div('persp', '', root);
  S.typed = card(persp, 'chat-typed.jpg');
  S.mask = div('typemask', '', S.typed.cam); S.caret = div('caret', '', S.typed.cam);
  S.top = card(persp, 'chat-top.jpg');
  S.reveal = div('revealmask', '', S.top.cam);
  S.topHi = hiBox(S.top, 0.276, 0.382, 0.726, 0.438);
  S.mhzHi = hiBox(S.top, 0.6015, 0.6935, 0.6505, 0.7165);
  Object.assign(S.mhzHi.style, { border: 'none', borderRadius: '6px', background: 'rgba(46,169,176,0.38)', mixBlendMode: 'screen' });
  S.flash = div('flash', '', S.top.el);
  S.qstrip = div('qstrip', '', S.top.el);
  S.qpin = div('qpin', '<b>Q</b><span>What did Noa leave unfinished before she left?</span>', S.top.el);
  // source 2 of the real answer: passage strip + its file tab, two crops of the same real screen
  S.src = card(persp, 'chat-source2.jpg');
  S.passHi = hiBox(S.src, 0.433, 0.587, 0.4625, 0.606);
  Object.assign(S.passHi.style, { border: 'none', borderRadius: '6px', background: 'rgba(46,169,176,0.38)', mixBlendMode: 'screen' });
  S.srcTab = card(persp, 'chat-source2.jpg');
  S.tabHi = hiBox(S.srcTab, 0.424, 0.703, 0.566, 0.735);
  S.lib = card(persp, 'library.jpg');
  S.libHi = hiBox(S.lib, 0.17, 0.49, 0.988, 0.99);
  S.logs = card(persp, 'logs.jpg');
  S.logsHi = hiBox(S.logs, 0.4118, 0.8135, 0.5872, 0.8345);
  Object.assign(S.logsHi.style, { border: 'none', borderRadius: '6px', background: 'rgba(46,169,176,0.38)', mixBlendMode: 'screen' });

  S.eq = card(persp, 'equipment.jpg');
  S.eqHi = hiBox(S.eq, 0.19, 0.335, 0.628, 0.405);
  S.locHi = hiBox(S.eq, 0.193, 0.361, 0.226, 0.382);
  Object.assign(S.locHi.style, { border: 'none', borderRadius: '5px', background: 'rgba(46,169,176,0.45)', mixBlendMode: 'screen' });
  S.graph = card(persp, 'graph.jpg', 'graphcard');
  S.ring = div('hi', '', S.graph.cam); Object.assign(S.ring.style, { borderRadius: '50%' });
  S.fly = FILES.slice(0, 6).map(([k, name]) => div('chip', icon(k) + `<span>${name}</span>`, root));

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

  S.logo = document.createElement('img'); S.logo.className = 'logo'; S.logo.src = A + 'labot-logo-dark.png'; root.appendChild(S.logo);
  const cs = tj.sentences.filter(s => s.beat === 'cta');
  S.tag = div('tag', cs[0].show, root); S.btn = div('btn', cs[1].show, root); S.sep = div('sepline', cs[2].show, root); S.contact = div('contact', cs[3].show.replace(' · ', '<br>'), root); S.cs = cs;

  S.ripple = div('ripple', '', root);
  S.cursor = div('cursor', '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M4 2l15 10-6.5 1.5L16 21l-3 1.3-3.4-7.6L4 19z" fill="#0F1117" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>', root);

  const place = { hook: 'center', ask: 'top', files: 'left', logs: 'top', equip: 'top', graph: 'top', trust: 'top' };
  S.lines = tj.sentences.filter(s => s.beat !== 'cta').map((s, i) => kline(root, s, place[s.beat], i === 0 ? 0.75 : 0));

  await Promise.all([...root.querySelectorAll('img')].map(i => i.decode()));
  S.mask.style.background = sample(S.typed.cam.querySelector('img'), 0.6, 0.892);
  S.reveal.style.background = sample(S.top.cam.querySelector('img'), 0.255, 0.6); S.qstrip.style.background = S.reveal.style.background;
}

export function render(t, ctx) {
  const T = S.T, st = id => T.beat(id).start;
  const A0 = st('ask'), F0 = st('files'), L0 = st('logs'), E0 = st('equip'), G0 = st('graph'), C0 = st('cta'), R0 = C0, END = T.duration;
  const drift = 0;   // no idle rotation: it resamples UI text every frame (shimmer)

  // background
  const bp = [[0.22, 0.30, 0.11, 0.07], [0.78, 0.72, 0.09, 0.13], [0.62, 0.18, 0.07, 0.10]];
  S.blobs.forEach((b, i) => {
    const [cx, cy, fx, fy] = bp[i];
    // static: a moving background behind sharp text makes the encoder redraw letter edges every frame (shimmer)
    b.style.transform = `translate(${Math.round(1920 * cx + Math.sin(fx + i) * 260)}px,${Math.round(1080 * cy + Math.cos(fy + i * 2) * 160)}px)`;
  });
  S.grid.style.transform = 'none';
  document.getElementById('stage').style.opacity = (1 - eOut(P(t, END - 0.5, 0.5))).toFixed(3);

  // ---- hook chips: drift, then rush into the prompt (match cut) ----
  const rush = eMove(P(t, A0 - 0.55, 0.6));
  S.chips.forEach((c, i) => {
    const appear = eIn(P(t, -0.6 + i * 0.1, 0.9));
    const x = lerp(c.x, 860, rush), y = lerp(c.y, 700, rush) + Math.round((1 - appear) * 24);
    op(c.c, t < A0 + 0.1 ? appear * (1 - clamp(rush * 1.3)) * 0.92 : 0);
    c.c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(c.rot * (1 - rush)).toFixed(2)}deg) scale(${(0.9 + 0.1 * appear - 0.4 * rush).toFixed(3)})`;
  });

  // ---- ask: centred card under a top caption ----
  const settle = eIn(P(t, A0 - 0.05, 0.9));
  const askPose = { x: 0, y: lerp(200, 90, settle), rx: lerp(14, 0, settle), ry: lerp(-12, 0, settle), s: lerp(0.9, 1, settle) };
  if (t < A0 + 2.5) {
    pose(S.typed, { ...askPose, o: clamp(P(t, A0 - 0.05, 0.2)) });
    setCam(S.typed, 2.1, 0.33, 0.89);
    const x0 = 0.247, x1 = 0.445, y0 = 0.874, y1 = 0.908, p = P(t, A0 + 0.2, 1.1);
    const xm = lerp(x0, x1 + 0.006, p);
    Object.assign(S.mask.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', width: ((x1 + 0.012 - xm) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.mask, p < 1 ? 1 : 0);
    Object.assign(S.caret.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.caret, (p > 0 && p < 1) || Math.floor(t * 2.4) % 2 === 0 ? 1 : 0);
  } else op(S.typed.el, 0);
  // answer: hit on 3.0, five task lines stream in fast, then hold to read
  if (t >= A0 + 2.5 && t < A0 + 6.6) {
    const pop = eLand(P(t, A0 + 2.5, 0.45));
    pose(S.top, { ...askPose, s: askPose.s * lerp(0.95, 1, pop) });
    op(S.flash, 0);
    setCam(S.top, 2.2, 0.5, 0.575);
    const step = Math.max(0, Math.floor((t - A0 - 2.6) / 0.11));
    const rtop = step < 7 ? 0.375 + 0.0262 * step : 0.86;
    Object.assign(S.reveal.style, { left: '25.8%', width: '49%', top: (rtop * 100) + '%', height: ((0.86 - rtop) * 100 + 0.1) + '%' });
    op(S.reveal, 0);   // whole answer lands on the hit; the rings do the pointing
    const qp = eLand(P(t, A0 + 2.65, 0.45)); op(S.qpin, clamp(P(t, A0 + 2.65, 0.15))); op(S.qstrip, 1);
    S.qpin.style.transform = `translateY(${((1 - qp) * -16).toFixed(1)}px) scale(${lerp(0.9, 1, qp).toFixed(3)})`;
    drawHi(S.topHi, t, A0 + 3.3, A0 + 6.6, 0.35); drawHi(S.mhzHi, t, A0 + 4.3, A0 + 6.6, 0);
  } else op(S.top.el, 0);
  // source: a clean band (passage + file tab), the cursor clicks the tab
  if (t >= A0 + 6.55 && t < F0 + 0.5) {
    const z = eIn(P(t, A0 + 6.55, 0.45));
    const k = 2.4;
    const SB = 1.4;
    const b = band(S.src, k, 0.52, 0.62, 0.5872, 0.6548, 0.4325, 0.6105, 8);
    clipTo(S.src, b);
    const bt = band(S.srcTab, k, 0.52, 0.62, 0.7005, 0.7365, 0.4245, 0.5665, 6);
    clipTo(S.srcTab, bt);
    const hA = (b.bot - b.top) * SB, hB = (bt.bot - bt.top) * SB, wA = (b.right - b.left) * SB, wB = (bt.right - bt.left) * SB;
    const cyA = 560 - (hA + 22 + hB) / 2 + hA / 2, cyB = cyA + hA / 2 + 22 + hB / 2;
    const baseA = { x: b.dx * SB, y: cyA - 540 + b.dy * SB, rx: 0, ry: 0, s: SB * lerp(1.1, 1, z), o: clamp(P(t, A0 + 6.55, 0.08)) };
    const baseB = { x: bt.dx * SB - (wA - wB) / 2, y: cyB - 540 + bt.dy * SB, rx: 0, ry: 0, s: SB * lerp(1.1, 1, z), o: clamp(P(t, A0 + 7.3, 0.15)) };
    pose(S.src, t >= F0 - 0.05 ? whip(t, F0 - 0.05, -1, false, baseA) : baseA);
    pose(S.srcTab, t >= F0 - 0.05 ? whip(t, F0 - 0.05, -1, false, baseB) : baseB);
    drawHi(S.passHi, t, A0 + 7.0, F0 + 0.5); drawHi(S.tabHi, t, A0 + 7.8, F0 + 0.5);
  } else { op(S.src.el, 0); op(S.srcTab.el, 0); }

  // ---- files: card on the right, chips fly in ----
  if (t >= F0 - 0.1 && t < L0 + 0.5) {
    const base = { x: 330, y: 10, rx: 6 + drift * 0.3, ry: -9 + drift, s: 0.70 };
    let p = whip(t, F0 - 0.1, 1, true, base);
    if (t >= L0 - 0.05) p = whip(t, L0 - 0.05, -1, false, base);
    pose(S.lib, p);
    setCam(S.lib, 1 + 0.25 * eMove(P(t, F0 + 0.3, 1.2)), 0.87, 0.75);
    drawHi(S.libHi, t, F0 + 1.4, L0, 0.3);
  } else op(S.lib.el, 0);
  S.fly.forEach((c, i) => {
    const a = F0 + 0.1 + i * 0.08, p = eMove(P(t, a, 0.55));
    const x0 = 120 + i * 70, y0 = 1180, x1 = 1110 + (i % 2) * 120, y1 = 600 + (i % 3) * 40;
    op(c, t >= a - 0.01 && p < 1 ? Math.min(1, 1.4 * (1 - p)) * (1 - clamp((p - 0.55) / 0.3)) : 0);
    c.style.transform = `translate(${lerp(x0, x1, p).toFixed(1)}px,${(lerp(y0, y1, p) - Math.sin(Math.PI * p) * 60).toFixed(1)}px) scale(${lerp(1, 0.35, p).toFixed(3)}) rotate(${(lerp(-6, 4, p)).toFixed(1)}deg)`;
  });

  // ---- logs: full journal, then zoom into the matching line ----
  if (t >= L0 - 0.1 && t < E0 + 0.4) {
    const z = eMove(P(t, L0 + 0.9, 0.8));
    const k = lerp(1, 1.55, z);
    const b = band(S.logs, k, 0.495, 0.9, 0.784, 0.957, 0.183, 0.808, 8);
    clipTo(S.logs, b, z);
    const SL = lerp(0.9, 1.2, z), base = { x: b.dx * z * SL, y: lerp(70, (b.dy + 20) * SL, z), rx: 0, ry: 0, s: SL };
    let p = whip(t, L0 - 0.1, 1, true, base);
    if (t >= E0 - 0.05) p = whip(t, E0 - 0.05, -1, false, base);
    pose(S.logs, p);
    drawHi(S.logsHi, t, L0 + 2.0, E0 + 0.2, 0);
  } else op(S.logs.el, 0);

  // ---- equipment: the shared inventory, who holds what ----
  if (t >= E0 - 0.1 && t < G0 + 0.5) {
    const z = eMove(P(t, E0 + 0.5, 0.9));
    const b = band(S.eq, lerp(1, 1.45, z), 0.45, 0.42, 0.325, 0.66, 0.185, 0.632, 12);
    clipTo(S.eq, b, z);
    const SE = lerp(0.9, 1.25, z), base = { x: b.dx * z * SE, y: lerp(70, (b.dy + 40) * SE, z), rx: 0, ry: 0, s: SE };
    let p = whip(t, E0 - 0.1, 1, true, base);
    if (t >= G0 - 0.05) p = whip(t, G0 - 0.05, -1, false, base);
    pose(S.eq, p);
    drawHi(S.eqHi, t, E0 + 1.4, G0 + 0.3, 0.35); drawHi(S.locHi, t, E0 + 2.4, G0 + 0.3, 0);
  } else op(S.eq.el, 0);
  // ---- knowledge graph (real production screenshot of the demo lab) ----
  if (t >= G0 - 0.1 && t < C0 + 0.4) {
    const z = eIn(P(t, G0 - 0.1, 0.9));
    let p = { x: 0, y: 70, rx: lerp(10, 0, z), ry: 0, s: lerp(0.7, 0.92, z), o: clamp(P(t, G0 - 0.1, 0.15)) };
    if (t >= C0 - 0.05) p = { ...p, o: 1 - clamp(P(t, C0 - 0.05, 0.25)) };
    pose(S.graph, p);
    setCam(S.graph, 1 + 0.6 * eMove(P(t, G0 + 0.6, 0.9)), 0.735, 0.43);
    const ph = ((t - G0 - 1.5) / 1.0) % 1, rs = 40 + 160 * eIn(Math.max(0, ph));
    Object.assign(S.ring.style, { left: `calc(73.5% - ${rs / 2}px)`, top: `calc(43% - ${rs / 2}px)`, width: rs + 'px', height: rs + 'px', borderWidth: '4px' });
    op(S.ring, t > G0 + 1.5 && t < C0 - 0.3 ? (1 - ph) : 0);
  } else op(S.graph.el, 0);

  // ---- trust ----
  const trIn = false;   // trust diagram removed: the line is on the end card
  S.labs.forEach((d, k) => {
    const p = eLand(P(t, R0 + 0.05 + k * 0.1, 0.6)), out = eOut(P(t, C0 - 0.3, 0.35));
    op(d, trIn ? clamp(P(t, R0 + 0.05 + k * 0.1, 0.15)) * (1 - out) : 0);
    d.style.transform = `translate(${((k ? 1 : -1) * ((1 - p) * 260 - 30 * P(t, R0, 3))).toFixed(1)}px,${(Math.sin(t * 1.2 + k * 2) * 5 + out * 40).toFixed(1)}px) scale(${(1 + 0.04 * P(t, R0 + 0.6, 2.4)).toFixed(4)})`;
  });
  const wp = eIn(P(t, R0 + 0.3, 0.4)), sp = eLand(P(t, R0 + 0.6, 0.5)), tout = 1 - eOut(P(t, C0 - 0.3, 0.35));
  op(S.wall, trIn ? wp * tout : 0); S.wall.style.transform = `scaleY(${wp.toFixed(3)}) scaleX(${(1 + 1.6 * Math.sin(Math.PI * P(t, R0 + 1.2, 0.5))).toFixed(3)})`;
  op(S.shield, trIn ? clamp(P(t, R0 + 0.6, 0.15)) * tout : 0); S.shield.style.transform = `scale(${(0.6 + 0.4 * sp).toFixed(3)})`;

  // ---- CTA: logo alone for 0.6 s, then tagline, button, contact ----
  const lp = eIn(P(t, C0, 0.8));
  op(S.logo, t >= C0 ? clamp(P(t, C0, 0.12)) : 0);
  S.logo.style.transform = lp >= 0.999 ? 'none' : `scale(${lerp(1.3, 1, lp).toFixed(4)})`;
  S.logo.style.filter = lp > 0.995 ? 'none' : `blur(${((1 - lp) * 16).toFixed(1)}px)`;
  const [c0, c1, c3, c2] = S.cs;
  const sl = eIn(P(t, c3.start, 0.7)); op(S.sep, t >= c3.start ? sl : 0); S.sep.style.transform = `translateY(${Math.round((1 - sl) * 20)}px)`;
  const tg = eIn(P(t, c0.start, 0.7)); op(S.tag, t >= c0.start ? tg : 0); S.tag.style.transform = `translateY(${((1 - tg) * 30).toFixed(1)}px)`; S.tag.style.filter = tg > 0.995 ? 'none' : `blur(${((1 - tg) * 10).toFixed(1)}px)`;
  const bt = eLand(P(t, c1.start, 0.55)); op(S.btn, t >= c1.start ? clamp(P(t, c1.start, 0.15)) : 0);
  S.btn.style.transform = `translateX(-50%) scale(${lerp(0.75, 1, bt).toFixed(4)})`;
  const ct = eIn(P(t, c2.start, 0.7)); op(S.contact, t >= c2.start ? ct : 0); S.contact.style.transform = `translateY(${((1 - ct) * 20).toFixed(1)}px)`;

  // ---- cursor: only on the source tab click, always inside the band ----
  let cur = null; const clickT = A0 + 7.3;
  if (false) {
    const p = eMove(P(t, A0 + 6.05, 0.7));
    const from = [S.tab[0] + 330, S.tab[1] - 20];
    cur = [lerp(lerp(from[0], S.tab[0] + 120, p), lerp(S.tab[0] + 120, S.tab[0], p), p), lerp(lerp(from[1], S.tab[1] + 30, p), lerp(S.tab[1] + 30, S.tab[1], p), p)];
  }
  op(S.cursor, cur ? clamp(P(t, A0 + 6.0, 0.15)) * (1 - clamp(P(t, F0 - 0.25, 0.15))) : 0);
  if (cur) {
    const press = Math.sin(Math.PI * P(t, clickT, 0.08));
    S.cursor.style.transform = `translate(${cur[0].toFixed(1)}px,${cur[1].toFixed(1)}px) scale(${(1 - 0.1 * press).toFixed(3)})`;
    const rp = P(t, clickT, 0.4); op(S.ripple, t >= clickT && rp < 1 ? 0.6 * (1 - rp) : 0);
    S.ripple.style.left = (cur[0] + 4) + 'px'; S.ripple.style.top = (cur[1] + 4) + 'px'; S.ripple.style.transform = `scale(${(0.1 + 0.9 * eIn(rp)).toFixed(3)})`;
  } else op(S.ripple, 0);

  for (const k of S.lines) drawLine(k, t);
}
