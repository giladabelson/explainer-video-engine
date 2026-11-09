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
  ['file', 'sop_ule_cavity_temperature_v1.md'], ['mail', '2026-10-25_toptica_399_mode_hops.eml'], ['log', 'Lab journal · 04.11'],
  ['file', 'report_ule_zero_crossing_2026.md'], ['file', 'sop_399_laser_lock.md'], ['mail', '2026-10-23_menlo_fceo_reply.eml'],
  ['file', 'sop_yb_oven_refill.md'], ['log', 'Shift summary · 27.10'], ['file', 'meeting_notes_2026-11-03.md'],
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
// place rows r0..r1 / cols c0..c1 of a card's screenshot so the band is centred at (cx, cy) and W px wide
function strip(c, r0, r1, c0, c1, cx, cy, W, pad = 12) {
  const bx0 = c0 * c.w, bx1 = c1 * c.w, by0 = r0 * c.h, by1 = r1 * c.h;
  const s = W / (bx1 - bx0 + 2 * pad), bx = (bx0 + bx1) / 2, by = (by0 + by1) / 2;
  c.el.style.clipPath = `inset(${(by0 - pad).toFixed(1)}px ${(c.w - bx1 - pad).toFixed(1)}px ${(c.h - by1 - pad).toFixed(1)}px ${(bx0 - pad).toFixed(1)}px round 14px)`;
  return { s, x: cx - 960 - s * (bx - c.w / 2), y: cy - 540 - s * (by - c.h / 2), map: (fx, fy) => [cx + s * (fx * c.w - bx), cy + s * (fy * c.h - by)] };
}
// clean cut-in / cut-out: short slide + fade, no blur (blurred whips smeared on review)
function show(c, g, t, a, b, dir = 1) {
  if (t < a - 0.01 || t > b + 0.01) { op(c.el, 0); return; }
  const pin = eIn(P(t, a, 0.45)), pout = eOut(P(t, b - 0.28, 0.28));
  pose(c, { x: g.x + dir * (1 - pin) * 60, y: g.y + (1 - pin) * 30 - pout * 24, s: g.s * lerp(0.965, 1, pin), o: clamp(P(t, a, 0.22)) * (1 - pout) });
}
function mark(c, x0, y0, x1, y1, a = 0.40) {
  const d = hiBox(c, x0, y0, x1, y1);
  Object.assign(d.style, { border: 'none', borderRadius: '5px', background: `rgba(46,169,176,${a})`, mixBlendMode: 'screen' }); return d;
}

export async function setup(ctx) {
  const root = div('layer', '', document.getElementById('cards'));
  S.T = ctx.timing; const tj = ctx.tj;
  S.blobs = [['#2EA9B0', 0.20, 900], ['#5B9ED6', 0.14, 820], ['#8EE3D6', 0.22, 700]].map(([c, a, s]) => {
    const b = div('blob', '', root); Object.assign(b.style, { width: s + 'px', height: s + 'px', background: c, opacity: a, left: -s / 2 + 'px', top: -s / 2 + 'px' }); return b;
  });
  S.grid = div('grid', '', root);
  const r = rng(11);
  S.chips = FILES.map(([k, name], i) => {
    const c = div('chip', icon(k) + `<span>${name}</span>`, root);
    const top = i % 2 === 0, col = Math.floor(i / 2);
    return { c, x: (top ? 50 : 280) + col * 350 + r() * 30, y: (top ? 120 : 850) + (col % 2) * 70 + r() * 20, rot: (r() - 0.5) * 8 };
  });
  const persp = div('persp', '', root);
  // ask: typed question (real input box), then the real answer
  S.typed = card(persp, 'ule-typed.jpg');
  S.mask = div('typemask', '', S.typed.cam); S.caret = div('caret', '', S.typed.cam);
  S.ans = card(persp, 'ule-top.jpg');
  S.hiT = mark(S.ans, 0.5705, 0.2005, 0.6055, 0.2275, 0.45);
  S.hiOut = hiBox(S.ans, 0.2795, 0.2955, 0.7175, 0.3525);
  // source: real hover preview of chip 2, then the opened file (two crops of the real tab)
  S.tip = card(persp, 'ule-evolution.jpg');
  S.hiChip = hiBox(S.tip, 0.2835, 0.7365, 0.4235, 0.7665);
  S.rep1 = card(persp, 'ule-open-report.jpg'); S.rep2 = card(persp, 'ule-open-report.jpg'); S.rep3 = card(persp, 'ule-open-report.jpg');
  S.hiRep3 = mark(S.rep3, 0.659, 0.1625, 0.7105, 0.1775, 0.5);
  S.hiRep = mark(S.rep2, 0.004, 0.2225, 0.3135, 0.2375);
  // conflict: the real contradictions page, its two source cards
  S.sop = card(persp, 'contradictions.jpg'); S.rep = card(persp, 'contradictions.jpg');
  S.hi285 = mark(S.sop, 0.9075, 0.3065, 0.9325, 0.3255, 0.5);
  S.hi312 = mark(S.rep, 0.3165, 0.3065, 0.3415, 0.3255, 0.5);
  S.hist = card(persp, 'ule-evolution.jpg');
  S.hi285h = mark(S.hist, 0.5725, 0.2315, 0.6045, 0.2490, 0.5);
  S.hi41 = mark(S.hist, 0.6515, 0.3095, 0.6905, 0.3265, 0.5);
  S.hi312h = mark(S.hist, 0.4985, 0.4665, 0.5305, 0.4835, 0.5);
  S.drop = card(persp, 'library.jpg');
  S.lib = card(persp, 'library.jpg');
  S.shift = card(persp, 'logs-shift-summary.jpg');
  S.heT = card(persp, 'lock399-he-typed.jpg');
  S.heMask = div('typemask', '', S.heT.cam); S.heCaret = div('caret', '', S.heT.cam);
  S.he = card(persp, 'lock399-he-top.jpg');
  S.hiHe = mark(S.he, 0.5285, 0.2035, 0.5625, 0.2245, 0.45);
  S.take = card(persp, 'equipment-take.jpg');
  S.hiTab = hiBox(S.take, 0.2635, 0.0975, 0.3475, 0.1325);
  S.take2 = card(persp, 'equipment-take.jpg');
  S.hiStock = mark(S.take2, 0.777, 0.1615, 0.9605, 0.1785, 0.45);
  S.logs = card(persp, 'logs.jpg');
  S.hiLog = mark(S.logs, 0.2135, 0.4205, 0.6445, 0.4415);
  S.eq = card(persp, 'equipment-noname.jpg');
  S.hiEq = hiBox(S.eq, 0.189, 0.5885, 0.497, 0.6505);
  S.hiLoc = mark(S.eq, 0.1945, 0.6215, 0.2275, 0.6425, 0.55);
  S.fly = FILES.slice(0, 6).map(([k, name]) => div('chip', icon(k) + `<span>${name}</span>`, root));

  S.logo = document.createElement('img'); S.logo.className = 'logo'; S.logo.src = A + 'labot-logo-dark.png'; root.appendChild(S.logo);
  const cs = tj.sentences.filter(s => s.beat === 'cta');
  S.tag = div('tag', cs[0].show, root); S.btn = div('btn', cs[1].show, root); S.sep = div('sepline', cs[2].show, root); S.contact = div('contact', cs[3].show.replace(' · ', '<br>'), root); S.cs = cs;
  S.ripple = div('ripple', '', root);
  S.cursor = div('cursor', '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M4 2l15 10-6.5 1.5L16 21l-3 1.3-3.4-7.6L4 19z" fill="#0F1117" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>', root);
  S.lines = tj.sentences.filter(s => s.beat !== 'cta').map((s, i) => kline(root, s, s.beat === 'hook' || s.beat === 'trust' ? 'center' : 'top', i === 0 ? 0.75 : 0));
  await Promise.all([...root.querySelectorAll('img')].map(i => i.decode()));
  S.mask.style.background = sample(S.typed.cam.querySelector('img'), 0.6, 0.892);
  S.heMask.style.background = sample(S.heT.cam.querySelector('img'), 0.4, 0.892);
}

export function render(t, ctx) {
  const T = S.T, st = id => T.beat(id).start;
  const has = id => !!T.byId[id], s1 = id => T.beat(id).sentences[1];
  const A0 = st('ask'), K0 = st('conflict'), F0 = st('files'), L0 = st('logs'), E0 = st('equip'), C0 = st('cta'), END = T.duration;
  const B = T.tj.beats, nx = id => { const i = B.findIndex(b => b.id === id); return B[i + 1].start; };
  const H0 = nx('ask');   // the ask beat hands over to whatever follows it
  const bp = [[0.22, 0.30, 0.11, 0.07], [0.78, 0.72, 0.09, 0.13], [0.62, 0.18, 0.07, 0.10]];
  S.blobs.forEach((b, i) => { const [cx, cy, fx, fy] = bp[i]; b.style.transform = `translate(${Math.round(1920 * cx + Math.sin(fx + i) * 260)}px,${Math.round(1080 * cy + Math.cos(fy + i * 2) * 160)}px)`; });
  S.grid.style.transform = 'none';
  document.getElementById('stage').style.opacity = (1 - eOut(P(t, END - 0.5, 0.5))).toFixed(3);

  // hook chips drift in, then rush into the input box
  const rush = eMove(P(t, A0 - 0.55, 0.6));
  S.chips.forEach((c, i) => {
    const appear = eIn(P(t, -0.6 + i * 0.1, 0.9));
    const x = lerp(c.x, 860, rush), y = lerp(c.y, 640, rush) + Math.round((1 - appear) * 24);
    op(c.c, t < A0 + 0.1 ? appear * (1 - clamp(rush * 1.3)) * 0.92 : 0);
    c.c.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(c.rot * (1 - rush)).toFixed(2)}deg) scale(${(0.9 + 0.1 * appear - 0.4 * rush).toFixed(3)})`;
  });

  // ---- ask: the question is typed into the real input box ----
  const gT = strip(S.typed, 0.838, 0.948, 0.238, 0.742, 960, 600, 1560);
  show(S.typed, gT, t, A0 - 0.05, A0 + 2.45);
  if (t < A0 + 2.5) {
    const x0 = 0.252, x1 = 0.4385, y0 = 0.876, y1 = 0.909, p = P(t, A0 + 0.2, 1.2), xm = lerp(x0, x1 + 0.006, p);
    Object.assign(S.mask.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', width: ((x1 + 0.012 - xm) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.mask, p < 1 ? 1 : 0);
    Object.assign(S.caret.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.caret, (p > 0 && p < 1) || Math.floor(t * 2.4) % 2 === 0 ? 1 : 0);
  }
  // the real answer: question bubble + first three paragraphs
  const gA = strip(S.ans, 0.112, 0.348, 0.278, 0.728, 960, 610, 1600);
  show(S.ans, { ...gA, s: gA.s * lerp(0.97, 1, eLand(P(t, A0 + 2.4, 0.45))) }, t, A0 + 2.4, A0 + 6.55);
  drawHi(S.hiT, t, A0 + 3.2, A0 + 6.6); drawHi(S.hiOut, t, A0 + 4.3, A0 + 6.6, 0.45);
  // the answer's source chips; the cursor clicks the first one
  const gS = strip(S.tip, 0.733, 0.770, 0.280, 0.712, 960, 600, 1760, 8);
  show(S.tip, gS, t, A0 + 6.5, A0 + 9.4);
  drawHi(S.hiChip, t, A0 + 8.9, A0 + 9.4);
  // the opened document: title, the new value, the outdated SOP value (left-aligned crops of the real tab)
  const sR = 1500 / (0.314 * 1340 + 6), XL = 960 - 750;
  const wOf = (c0, c1) => sR * ((c1 - c0) * 1340 + 6);
  const g1 = strip(S.rep1, 0.010, 0.0265, 0.002, 0.245, XL + wOf(0.002, 0.245) / 2, 400, wOf(0.002, 0.245), 3);
  const g3 = strip(S.rep3, 0.1625, 0.1770, 0.536, 0.712, XL + wOf(0.536, 0.712) / 2, 530, wOf(0.536, 0.712), 3);
  const g2 = strip(S.rep2, 0.2215, 0.2385, 0.002, 0.316, XL + wOf(0.002, 0.316) / 2, 660, wOf(0.002, 0.316), 3);
  show(S.rep1, g1, t, A0 + 9.35, H0 + 0.3); show(S.rep3, g3, t, A0 + 9.5, H0 + 0.3); show(S.rep2, g2, t, A0 + 9.65, H0 + 0.3);
  drawHi(S.hiRep3, t, A0 + 10.2, H0 + 0.3); drawHi(S.hiRep, t, A0 + 10.9, H0 + 0.3);
  // ---- history (long cut): the answer's own timeline of the setpoint ----
  if (has('history')) {
    const gH = strip(S.hist, 0.2035, 0.4855, 0.279, 0.726, 960, 640, 1560, 6);
    show(S.hist, gH, t, H0 + 0.05, K0 + 0.2);
    drawHi(S.hi285h, t, H0 + 1.2, K0 + 0.2); drawHi(S.hi41, t, H0 + 2.4, K0 + 0.2); drawHi(S.hi312h, t, H0 + 3.6, K0 + 0.2);
  } else op(S.hist.el, 0);
  // cursor: comes to chip 2 of the preview, clicks it
  let cur = null; const clickT = A0 + 9.0;
  if (t > A0 + 6.7 && t < A0 + 9.45) {
    const [cx, cy] = gS.map(0.355, 0.752), p = eMove(P(t, A0 + 6.8, 0.75));
    cur = [lerp(cx + 260, cx, p), lerp(cy + 160, cy, p)];
  }
  op(S.cursor, cur ? clamp(P(t, A0 + 6.75, 0.15)) * (1 - clamp(P(t, A0 + 9.3, 0.15))) : 0);
  if (cur) {
    const press = Math.sin(Math.PI * P(t, clickT, 0.1));
    S.cursor.style.transform = `translate(${cur[0].toFixed(1)}px,${cur[1].toFixed(1)}px) scale(${(1 - 0.12 * press).toFixed(3)})`;
    const rp = P(t, clickT, 0.4); op(S.ripple, t >= clickT && rp < 1 ? 0.7 * (1 - rp) : 0);
    S.ripple.style.left = (cur[0] + 4) + 'px'; S.ripple.style.top = (cur[1] + 4) + 'px'; S.ripple.style.transform = `scale(${(0.1 + 0.9 * eIn(rp)).toFixed(3)})`;
  } else op(S.ripple, 0);

  // ---- conflict: the two sources Labot found disagreeing ----
  const gK1 = strip(S.sop, 0.262, 0.3265, 0.585, 0.945, 960, 440, 1380, 8);
  const gK2 = strip(S.rep, 0.262, 0.3455, 0.205, 0.565, 960, 740, 1380, 8);
  const KX = nx('conflict');
  show(S.sop, gK1, t, K0 + 0.1, KX + 0.2, -1); show(S.rep, gK2, t, K0 + 0.45, KX + 0.2, 1);
  drawHi(S.hi285, t, K0 + 1.4, KX + 0.2); drawHi(S.hi312, t, K0 + 2.0, KX + 0.2);
  // ---- Hebrew (long cut): the same assistant, asked in Hebrew ----
  if (has('hebrew')) {
    const J0 = st('hebrew');
    show(S.heT, strip(S.heT, 0.838, 0.948, 0.238, 0.742, 960, 600, 1560), t, J0 - 0.05, J0 + 2.45);
    const x0 = 0.528, x1 = 0.7255, y0 = 0.876, y1 = 0.909, p = P(t, J0 + 0.25, 1.2), xm = lerp(x1, x0 - 0.004, p);   // right to left
    Object.assign(S.heMask.style, { left: (x0 * 100 - 0.6) + '%', top: (y0 * 100) + '%', width: ((xm - x0) * 100 + 0.6) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.heMask, p < 1 ? 1 : 0);
    Object.assign(S.heCaret.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.heCaret, (p > 0 && p < 1) || Math.floor(t * 2.4) % 2 === 0 ? 1 : 0);
    show(S.he, strip(S.he, 0.112, 0.2245, 0.279, 0.726, 960, 600, 1800, 6), t, J0 + 2.4, F0 + 0.2);
    drawHi(S.hiHe, t, J0 + 3.4, F0 + 0.2);
  } else { op(S.he.el, 0); op(S.heT.el, 0); }

  // ---- files: the library folders, files fly in ----
  const gL = strip(S.lib, 0.503, 0.812, 0.172, 0.56, 960, 640, 1040, 6);
  const F1 = s1('files') ? s1('files').start : F0 - 0.05;   // long cut: the drop zone first
  if (s1('files')) show(S.drop, strip(S.drop, 0.262, 0.334, 0.172, 0.60, 960, 600, 1300, 6), t, F0 - 0.05, F1 + 0.2); else op(S.drop.el, 0);
  show(S.lib, gL, t, F1, L0 + 0.2);
  S.fly.forEach((c, i) => {
    const a = F0 + 0.1 + i * 0.08, p = eMove(P(t, a, 0.55));
    const x0 = 120 + i * 70, y0 = 1180, x1 = 760 + (i % 2) * 120, y1 = 560 + (i % 3) * 40;
    op(c, t >= a - 0.01 && p < 1 ? Math.min(1, 1.4 * (1 - p)) * (1 - clamp((p - 0.55) / 0.3)) : 0);
    c.style.transform = `translate(${lerp(x0, x1, p).toFixed(1)}px,${(lerp(y0, y1, p) - Math.sin(Math.PI * p) * 60).toFixed(1)}px) scale(${lerp(1, 0.35, p).toFixed(3)}) rotate(${(lerp(-6, 4, p)).toFixed(1)}deg)`;
  });

  // ---- logs: open issues + the newest observation ----
  const gG = strip(S.logs, 0.388, 0.489, 0.186, 0.662, 960, 620, 1560);
  const L1 = s1('logs') ? s1('logs').start : E0;            // long cut: then the shift-summary coverage
  show(S.logs, gG, t, L0 - 0.05, L1 + 0.2);
  drawHi(S.hiLog, t, L0 + 1.5, L1 + 0.2);
  if (s1('logs')) show(S.shift, strip(S.shift, 0.309, 0.545, 0.339, 0.662, 960, 610, 1300, 6), t, L1, E0 + 0.2); else op(S.shift.el, 0);

  // ---- equipment: what the lab has, and where ----
  const gE = strip(S.eq, 0.466, 0.656, 0.185, 0.50, 960, 620, 1240, 6);
  const E1 = s1('equip') ? s1('equip').start : nx('equip') - 0.1;   // long cut: then take / borrow
  show(S.eq, gE, t, E0 - 0.05, E1 + 0.2);
  drawHi(S.hiEq, t, E0 + 1.4, E1 + 0.2, 0.4); drawHi(S.hiLoc, t, E0 + 2.2, E1 + 0.2);
  if (s1('equip')) {
    const EX = nx('equip');
    show(S.take, strip(S.take, 0.090, 0.188, 0.186, 0.50, 960, 490, 1320, 8), t, E1, EX + 0.1);
    show(S.take2, strip(S.take2, 0.157, 0.183, 0.776, 0.962, 960, 730, 1320 * 0.186 / 0.314, 6), t, E1 + 0.5, EX + 0.1);
    drawHi(S.hiTab, t, E1 + 0.9, EX + 0.1); drawHi(S.hiStock, t, E1 + 1.7, EX + 0.1);
  } else { op(S.take.el, 0); op(S.take2.el, 0); }

  // ---- CTA ----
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

  for (const k of S.lines) drawLine(k, t);
}
