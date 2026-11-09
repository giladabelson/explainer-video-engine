// Labot explainer for professors (silent v1). Everything is HTML/SVG on the overlay; render(t) is a pure
// function of t. Times come from ctx.timing (beat starts), so the same scene works if a voiceover is added later.
import * as L from '/eng/lib.js';
const { fade, prog, clamp, lerp, smooth, easeOut, easeIn, easeInOut, rng } = L;
const A = '/videos/labot-explainer/assets/';
const W = 1920, H = 1080;

// Lucide icons (stroke 1.75 via CSS)
const ICON = {
  crosshair: '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  notebook: '<path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><rect width="16" height="20" x="4" y="2" rx="2"/><path d="M16 2v20"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
};
const icon = k => `<svg viewBox="0 0 24 24">${ICON[k]}</svg>`;

function div(cls, html = '', parent) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d; }
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs, parent) { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; }
const op = (el, o) => { el.style.opacity = o.toFixed(3); el.style.display = o > 0.001 ? '' : 'none'; };

/** enter (ease-out 500 ms, 20 px rise) and exit (ease-in 350 ms) window */
function win(t, a, b, rise = 20) {
  const i = smooth(prog(t, a, a + 0.5)), o = 1 - easeIn(prog(t, b - 0.35, b));
  return { o: t < a || t > b ? 0 : Math.min(i, o), y: (1 - easeOut(prog(t, a, a + 0.55))) * rise };
}

// ---------- screenshot with a camera (push-in about a focal point) and highlights riding on it ----------
function shot(root, src, cls = '') {
  const el = div('shot ' + cls, '', root), cam = div('cam', `<img src="${A}${src}">`, el);
  return { el, cam, hi: [], w: el.offsetWidth || 1340, h: el.offsetHeight || 838 };
}
function setCam(s, k, fx, fy) {
  const tx = -(k - 1) * fx * s.w, ty = -(k - 1) * fy * s.h;
  s.cam.style.transform = `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${k.toFixed(5)})`;
}
function highlight(s, x0, y0, x1, y1) {
  const d = div('hi', '', s.cam);
  Object.assign(d.style, { left: (x0 * 100) + '%', top: (y0 * 100) + '%', width: ((x1 - x0) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
  return d;
}
/** draw the box in (clockwise reveal via clip-path) and dim the rest of the screenshot */
function drawHi(d, t, a, b, dim = 0.45) {
  const o = fade(t, a, b, 0.3); op(d, o);
  const p = easeInOut(prog(t, a, a + 0.6));
  d.style.clipPath = `inset(-12px ${((1 - p) * 100).toFixed(1)}% -12px -12px)`;
  d.style.setProperty('--dim', (dim * smooth(prog(t, a, a + 0.8)) * o).toFixed(3));
}

let S = {};
export async function setup(ctx) {
  const root = div('layer', '', document.getElementById('cards'));
  const T = ctx.timing;

  // ---- line-art lab corner (hook, pain, fresh) ----
  const art = svgEl('svg', { class: 'art', viewBox: '0 0 1920 1080' }, root);
  const paths = [
    // desk
    'M960 700 H1820', 'M1000 700 V930', 'M1780 700 V930', 'M1520 700 V830 H1780', 'M1580 765 H1720',
    // laptop
    'M1180 702 H1470 L1446 684 H1204 Z', 'M1226 684 L1238 520 H1414 L1426 684',
    // mug + steam
    'M1540 636 V700 H1600 V636 Z', 'M1600 650 C1626 650 1626 686 1600 686',
    // lamp
    'M1800 700 V690 M1770 700 H1830 M1800 690 L1748 560 L1690 520', 'M1655 498 L1722 545 L1700 575 L1640 535 Z',
    // wall shelf with binders
    'M1560 300 H1830', 'M1580 300 V214 H1610 V300', 'M1616 300 V224 H1646 V300', 'M1652 300 V206 H1682 V300', 'M1700 300 L1724 226 L1752 234 L1730 300',
    'M1588 240 H1602 M1624 250 H1638 M1660 232 H1674',
    // chair
    'M1290 930 V800 Q1290 760 1330 760 H1390 Q1430 760 1430 800 V930',
  ];
  S.artPaths = paths.map((d, i) => {
    const p = svgEl('path', { d, class: 's' + (i >= 11 && i <= 16 ? ' soft' : '') }, art);
    const len = p.getTotalLength(); p.style.strokeDasharray = len; p.dataset.L = len; return p;
  });
  // name plate (accent): Noa leaves, Itai arrives
  S.plate = svgEl('path', { d: 'M1630 700 L1648 652 H1770 L1788 700 Z', class: 's ac' }, art);
  const pl = S.plate.getTotalLength(); S.plate.style.strokeDasharray = pl; S.plate.dataset.L = pl;
  S.plateA = svgEl('text', { x: 1709, y: 686, 'text-anchor': 'middle', 'font-size': 24 }, art); S.plateA.textContent = 'Noa P.';
  S.plateB = svgEl('text', { x: 1709, y: 686, 'text-anchor': 'middle', 'font-size': 24 }, art); S.plateB.textContent = 'Itai L.';
  // blank notebook for the new student
  S.book = svgEl('path', { d: 'M1250 696 L1262 662 H1352 L1340 696 Z M1340 696 L1352 662 H1442 L1430 696 Z', class: 's ac' }, art);
  const bl = S.book.getTotalLength(); S.book.style.strokeDasharray = bl; S.book.dataset.L = bl;
  S.art = art;

  // ---- pain: icon nodes tethered to the name plate, then drifting away ----
  const hub = [1709, 660];
  S.tether = svgEl('svg', { class: 'graph', viewBox: '0 0 1920 1080' }, root);
  const P = [
    { k: 'crosshair', at: [1120, 330], to: [2080, -60] },
    { k: 'wrench', at: [1380, 250], to: [2120, 120] },
    { k: 'mail', at: [1290, 430], to: [2100, 360] },
    { k: 'notebook', at: [1530, 440], to: [2140, 600] },
  ];
  S.pain = P.map((p, i) => {
    const n = div('node', icon(p.k), root);
    const ln = svgEl('line', { x1: hub[0], y1: hub[1], x2: p.at[0], y2: p.at[1], class: 'ac', pathLength: 1 }, S.tether);
    ln.style.strokeDasharray = 1;
    return { ...p, n, ln, s: T.sent('pain', i) };
  });

  // ---- fresh: the university account closes ----
  S.mail = div('mail', `<div class="to">noa.peretz@university-example.ac.il</div>
    <div class="st">${icon('lock')}<span>Account deactivated</span></div>`, root);
  S.mailSt = S.mail.querySelector('.st');

  // ---- knowledge graph (turn, close): the four pain nodes come back and connect ----
  const r = rng(7);
  const slots = [[760, 560], [1140, 520], [860, 760], [1080, 770]];
  const pts = slots.map(p => p.slice());
  while (pts.length < 20) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r());
    const p = [960 + Math.cos(a) * 470 * rr, 650 + Math.sin(a) * 250 * rr];
    if (pts.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 105)) pts.push(p);
  }
  S.gsvg = svgEl('svg', { class: 'graph', viewBox: '0 0 1920 1080' }, root);
  S.gEdges = [];
  pts.forEach((p, i) => {
    const near = pts.map((q, j) => [Math.hypot(q[0] - p[0], q[1] - p[1]), j]).filter(x => x[1] !== i).sort((a, b) => a[0] - b[0]).slice(0, 2);
    near.forEach(([, j]) => {
      if (S.gEdges.some(e => (e.i === j && e.j === i))) return;
      const ln = svgEl('line', { x1: p[0], y1: p[1], x2: pts[j][0], y2: pts[j][1], pathLength: 1, class: (i < 4 || j < 4) ? 'ac' : '' }, S.gsvg);
      ln.style.strokeDasharray = 1; S.gEdges.push({ i, j, ln, d: r() });
    });
  });
  S.gNodes = pts.slice(4).map(p => ({ c: svgEl('circle', { cx: p[0], cy: p[1], r: 8 + r() * 7 }, S.gsvg), d: r() }));
  S.slots = slots;

  // ---- screenshots ----
  S.lib = shot(root, 'library.jpg');
  S.libIn = highlight(S.lib, 0.17, 0.252, 0.988, 0.343);
  S.libHi = highlight(S.lib, 0.168, 0.478, 0.992, 0.995);
  S.typed = shot(root, 'chat-typed.jpg');
  S.mask = div('typemask', '', S.typed.cam); S.caret = div('caret', '', S.typed.cam);
  S.top = shot(root, 'chat-top.jpg');
  S.topHi = highlight(S.top, 0.276, 0.382, 0.735, 0.438);
  S.src = shot(root, 'chat-source.jpg');
  S.cardHi = highlight(S.src, 0.288, 0.586, 0.471, 0.664);   // the passage in the source card
  S.chipHi = highlight(S.src, 0.283, 0.703, 0.424, 0.733);   // source tab 1: the file name
  S.logs = shot(root, 'logs.jpg');
  S.logsHi = highlight(S.logs, 0.183, 0.573, 0.807, 0.73);
  S.graph = shot(root, 'graph.jpg', 'graphshot');
  S.ring = div('hi', '', S.graph.cam); Object.assign(S.ring.style, { borderRadius: '50%', boxShadow: 'none' });

  // ---- trust: two labs, walled off ----
  S.labs = [0, 1].map(k => {
    const d = div('lab', `<div class="nm ${k ? 'mut' : ''}">${k ? 'Another lab' : 'Your lab'}</div>`, root);
    d.style.left = (k ? 1030 : 330) + 'px';
    const g = svgEl('svg', { viewBox: '0 0 560 420', width: 560, height: 420, style: 'position:absolute;left:0;top:0' }, d);
    const rr = rng(20 + k), q = [];
    while (q.length < 9) { const p = [70 + rr() * 420, 110 + rr() * 260]; if (q.every(z => Math.hypot(z[0] - p[0], z[1] - p[1]) > 80)) q.push(p); }
    q.forEach((p, i) => { const j = (i + 1) % q.length; svgEl('line', { x1: p[0], y1: p[1], x2: q[j][0], y2: q[j][1], stroke: k ? '#3d4a5a' : '#2EA9B0', 'stroke-opacity': k ? 1 : 0.55, 'stroke-width': 1.5 }, g); });
    const cs = q.map(p => svgEl('circle', { cx: p[0], cy: p[1], r: 9, fill: k ? '#1c222c' : '#13262a', stroke: k ? '#5d6b7d' : '#2EA9B0', 'stroke-width': 1.75 }, g));
    return { d, cs };
  });
  S.wall = div('wall', '', root);
  S.shield = div('shield', icon('shield'), root);

  // ---- logo + close ----
  S.logo = document.createElement('img'); S.logo.className = 'logo'; S.logo.src = A + 'labot-logo.png'; root.appendChild(S.logo);
  S.cta = div('cta', '', root); S.contact = div('contact', '', root);

  // ---- on-screen lines (text from timing.json "show") ----
  const place = { hook: 'left', pain: 'left', fresh: 'left', turn: 'center', library: 'top', ask: 'top', builds: 'top', trust: 'top' };
  S.lines = [];
  for (const s of ctx.tj.sentences) {
    if (s.beat === 'close') continue;
    const d = div('hl ' + place[s.beat], s.show, root);
    if (s.beat === 'trust') { d.style.top = s.i ? '292px' : '210px'; if (s.i) d.classList.add('sub'); }
    S.lines.push({ d, s });
  }
  const cs = ctx.tj.sentences.filter(s => s.beat === 'close');
  S.closeLine = div('hl center', cs[0].show, root); Object.assign(S.closeLine.style, { top: '580px', fontSize: '52px' });
  S.cta.textContent = cs[1].show; S.contact.textContent = cs[2].show; S.closeS = cs;

  await Promise.all([...root.querySelectorAll('img')].map(i => i.decode()));
  // mask colour = the chat input background right of the typed question
  const c = document.createElement('canvas'); c.width = c.height = 1; const g2 = c.getContext('2d');
  const im = S.typed.cam.querySelector('img'); g2.drawImage(im, im.naturalWidth * 0.6, im.naturalHeight * 0.892, 1, 1, 0, 0, 1, 1);
  const px = g2.getImageData(0, 0, 1, 1).data; S.mask.style.background = `rgb(${px[0]},${px[1]},${px[2]})`;
  S.T = T;
}

export function render(t, ctx) {
  const T = S.T, st = id => T.beat(id).start;
  const H0 = st('hook'), P0 = st('pain'), F0 = st('fresh'), U0 = st('turn'), L0 = st('library'), A0 = st('ask'),
    B0 = st('builds'), R0 = st('trust'), C0 = st('close'), END = T.duration;

  // global fade from / to black
  document.getElementById('stage').style.opacity = Math.min(smooth(prog(t, 0, 0.8)), 1 - smooth(prog(t, END - 0.6, END))).toFixed(3);

  // ---- line art: draws in, slow push, then gives way to the graph ----
  const artO = 1 - smooth(prog(t, U0, U0 + 0.8)); op(S.art, artO);
  if (artO > 0) {
    const k = 1 + 0.035 * prog(t, H0, U0);
    S.art.style.transform = `scale(${k.toFixed(4)})`; S.art.style.transformOrigin = '1400px 640px';
    S.artPaths.forEach((p, i) => { const q = easeInOut(prog(t, 0.2 + i * 0.09, 1.4 + i * 0.09)); p.style.strokeDashoffset = (p.dataset.L * (1 - q)).toFixed(1); });
    S.plate.style.strokeDashoffset = (S.plate.dataset.L * (1 - easeInOut(prog(t, 1.6, 2.6)))).toFixed(1);
    const swap = prog(t, F0 + 3.0, F0 + 3.6);
    op(S.plateA, smooth(prog(t, 2.2, 2.8)) * (1 - swap)); op(S.plateB, swap);
    S.book.style.strokeDashoffset = (S.book.dataset.L * (1 - easeInOut(prog(t, F0 + 3.6, F0 + 5.0)))).toFixed(1);
  }

  // ---- pain nodes: appear with their line, tether breaks, drift off; return in the turn ----
  const back = easeInOut(prog(t, U0 + 0.3, U0 + 2.3));
  S.pain.forEach((p, i) => {
    const a = p.s.start, b = p.s.end;
    const pop = easeOut(prog(t, a, a + 0.5)), drift = easeIn(prog(t, b - 0.3, b + 2.6));
    let x = lerp(p.at[0], p.to[0], drift), y = lerp(p.at[1], p.to[1], drift) - (1 - pop) * 24, o = pop * (1 - drift);
    if (t >= U0) { x = lerp(p.to[0], S.slots[i][0], back); y = lerp(p.to[1], S.slots[i][1], back); o = smooth(prog(t, U0 + 0.3, U0 + 0.9)) * (1 - 0.85 * smooth(prog(t, U0 + 3.0, U0 + 3.8))); }
    if (t >= L0) o *= 1 - smooth(prog(t, L0, L0 + 0.6));
    if (t >= C0) { x = S.slots[i][0]; y = S.slots[i][1] + 260; o = 0.22 * smooth(prog(t, C0, C0 + 1.0)); }
    op(p.n, o); p.n.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(0.85 + 0.15 * pop).toFixed(3)})`;
    p.n.classList.toggle('dim', t >= b && t < U0);
    const tl = t < b ? easeOut(prog(t, a + 0.2, a + 0.8)) : 1 - smooth(prog(t, b - 0.3, b + 0.2));
    op(p.ln, t < U0 ? tl * 0.9 : 0); p.ln.style.strokeDashoffset = (1 - tl).toFixed(3);
  });

  // ---- fresh: account closes ----
  const mw = win(t, F0 + 0.3, F0 + 3.3); op(S.mail, mw.o);
  S.mail.style.transform = `translateY(${mw.y.toFixed(1)}px)`;
  const closed = smooth(prog(t, F0 + 1.3, F0 + 1.9));
  op(S.mailSt, closed); S.mail.style.filter = `grayscale(${closed}) brightness(${(1 - 0.35 * closed).toFixed(3)})`;

  // ---- graph (turn, dims under the logo; faint again in the close) ----
  const gO = t < L0 ? smooth(prog(t, U0 + 0.4, U0 + 1.4)) * (1 - 0.85 * smooth(prog(t, U0 + 3.0, U0 + 3.8))) * (1 - smooth(prog(t, L0, L0 + 0.6)))
    : 0.22 * smooth(prog(t, C0, C0 + 1.0));
  op(S.gsvg, gO);
  if (gO > 0) {
    const yOff = t >= C0 ? 260 : 0;
    S.gsvg.style.transform = `translateY(${yOff}px) scale(${(1 + 0.02 * Math.sin(t * 0.4)).toFixed(4)})`; S.gsvg.style.transformOrigin = '960px 650px';
    const base = t >= C0 ? C0 : U0 + 1.2;
    S.gEdges.forEach(e => { const q = easeOut(prog(t, base + e.d * 1.4, base + e.d * 1.4 + 0.7)); e.ln.style.strokeDashoffset = (1 - q).toFixed(3); });
    S.gNodes.forEach(n => op(n.c, smooth(prog(t, base - 0.2 + n.d * 1.2, base + 0.3 + n.d * 1.2))));
  }

  // ---- logo: turn reveal, then close ----
  let lo = 0, ly = 0, ls = 1;
  if (t >= U0 + 3.3 && t < L0 + 0.6) { lo = smooth(prog(t, U0 + 3.3, U0 + 3.9)) * (1 - smooth(prog(t, L0, L0 + 0.5))); ls = lerp(0.96, 1, easeOut(prog(t, U0 + 3.6, U0 + 4.4))); ly = 200; }
  if (t >= C0) { lo = smooth(prog(t, C0 + 0.2, C0 + 0.9)); ls = lerp(0.96, 1, easeOut(prog(t, C0 + 0.2, C0 + 1.0))) + 0.012 * prog(t, C0 + 1, C0 + 5); ly = 0; }
  op(S.logo, lo); S.logo.style.transform = `translateY(${ly}px) scale(${ls.toFixed(4)})`;

  // ---- library ----
  const libO = fade(t, L0 + 0.2, A0 + 0.4, 0.5); op(S.lib.el, libO);
  if (libO > 0) {
    S.lib.el.style.transform = `scale(${lerp(0.97, 1, easeOut(prog(t, L0 + 0.2, L0 + 1.0))).toFixed(4)})`;
    setCam(S.lib, 1 + 0.07 * easeInOut(prog(t, L0 + 0.2, A0 + 0.4)), 0.58, 0.74);
    drawHi(S.libIn, t, L0 + 1.6, L0 + 5.6, 0.4); drawHi(S.libHi, t, L0 + 6.0, A0 + 0.2, 0.4);
  }

  // ---- ask: typed question, answer, source ----
  const tyO = fade(t, A0, A0 + 5.9, 0.45); op(S.typed.el, tyO);
  if (tyO > 0) {
    setCam(S.typed, 1 + 0.65 * easeInOut(prog(t, A0, A0 + 4.0)) + 0.03 * prog(t, A0 + 4.0, A0 + 5.9), 0.48, 0.9);
    // question types in: a mask in the input's colour slides right, caret on its edge
    const x0 = 0.247, x1 = 0.445, y0 = 0.874, y1 = 0.908, p = prog(t, A0 + 0.9, A0 + 3.6);
    const xm = lerp(x0, x1 + 0.005, p);
    Object.assign(S.mask.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', width: ((x1 + 0.01 - xm) * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.mask, p < 1 ? 1 : 0);
    Object.assign(S.caret.style, { left: (xm * 100) + '%', top: (y0 * 100) + '%', height: ((y1 - y0) * 100) + '%' });
    op(S.caret, (t > A0 + 0.5 && t < A0 + 4.6 && Math.floor(t * 2.4) % 2 === 0) || (p > 0 && p < 1) ? 1 : 0);
  }
  const tpO = fade(t, A0 + 5.4, A0 + 11.0, 0.45); op(S.top.el, tpO);
  if (tpO > 0) { setCam(S.top, 1 + 0.65 * easeInOut(prog(t, A0 + 5.4, A0 + 8.0)) + 0.04 * prog(t, A0 + 8.0, A0 + 11.0), 0.48, 0.28); drawHi(S.topHi, t, A0 + 7.0, A0 + 11.0, 0.45); }
  const srO = fade(t, A0 + 10.6, B0 + 0.4, 0.45); op(S.src.el, srO);
  if (srO > 0) {
    // push to the source card, a deliberate still hold to read it (stillOk 13.6-17.2), then ease on
    // Framing only (the screen itself is untouched): the frame is cropped to a band from the passage down to
    // the source tabs, so the card's meta row (type, page, relevance score) stays out of shot at every zoom.
    const k = 1.6 + 0.8 * easeInOut(prog(t, A0 + 10.6, A0 + 13.6)) + 0.04 * easeIn(prog(t, A0 + 17.2, B0 + 0.4));
    const fx = 0.294, fy = 0.774, Hh = S.src.h;
    setCam(S.src, k, fx, fy);
    const yAt = f => Hh * (k * f - (k - 1) * fy);
    const top = yAt(0.586) - 12, bot = yAt(0.736) + 14, lift = -80;
    S.src.el.style.clipPath = `inset(${top.toFixed(1)}px 0 ${(Hh - bot).toFixed(1)}px 0 round 16px)`;
    S.src.el.style.transform = `translateY(${(Hh / 2 - (top + bot) / 2 + lift).toFixed(1)}px)`;
    drawHi(S.cardHi, t, A0 + 12.2, B0 + 0.4, 0); drawHi(S.chipHi, t, A0 + 12.8, B0 + 0.4, 0);
  }

  // ---- builds: a log entry, then the graph ----
  const lgO = fade(t, B0, B0 + 5.6, 0.45); op(S.logs.el, lgO);
  if (lgO > 0) { setCam(S.logs, 1 + 0.6 * easeInOut(prog(t, B0 + 0.3, B0 + 3.0)) + 0.04 * prog(t, B0 + 3.0, B0 + 5.6), 0.493, 0.9); drawHi(S.logsHi, t, B0 + 1.4, B0 + 5.6, 0.45); }
  const grO = fade(t, B0 + 5.0, R0 + 0.4, 0.45); op(S.graph.el, grO);
  if (grO > 0) {
    setCam(S.graph, 1 + 0.14 * easeInOut(prog(t, B0 + 5.0, R0 + 0.4)), 0.42, 0.42);
    const ph = ((t - B0 - 5.6) / 1.6) % 1, rs = 40 + 160 * easeOut(Math.max(0, ph));
    Object.assign(S.ring.style, { left: `calc(42% - ${rs / 2}px)`, top: `calc(40% - ${rs / 2}px)`, width: rs + 'px', height: rs + 'px' });
    op(S.ring, t > B0 + 5.6 ? (1 - ph) * 0.8 : 0);
  }

  // ---- trust ----
  const trO = fade(t, R0 + 0.3, C0 + 0.3, 0.45);
  S.labs.forEach((l, k) => {
    const w = win(t, R0 + 0.4 + k * 0.18, C0 + 0.3, 24); op(l.d, Math.min(w.o, trO));
    l.d.style.transform = `translateY(${(w.y + Math.sin(t * 0.9 + k * 2) * 4).toFixed(1)}px)`;
    l.cs.forEach((c, i) => c.setAttribute('r', (9 + 1.6 * Math.sin(t * 1.7 + i * 1.3 + k)).toFixed(2)));
  });
  op(S.wall, trO); S.wall.style.transform = `scaleY(${easeInOut(prog(t, R0 + 1.2, R0 + 2.0)).toFixed(3)})`;
  op(S.shield, trO * smooth(prog(t, R0 + 1.9, R0 + 2.4)));
  S.shield.style.transform = `scale(${lerp(0.85, 1, easeOut(prog(t, R0 + 1.9, R0 + 2.5))).toFixed(3)})`;

  // ---- close ----
  const [c0, c1, c2] = S.closeS;
  const w0 = win(t, c0.start, c0.end + 1), w1 = win(t, c1.start, c1.end + 1), w2 = win(t, c2.start, c2.end + 1);
  op(S.closeLine, w0.o); S.closeLine.style.transform = `translateY(${w0.y.toFixed(1)}px)`;
  op(S.cta, w1.o); S.cta.style.transform = `translate(-50%, ${w1.y.toFixed(1)}px)`;
  op(S.contact, w2.o);

  // ---- on-screen lines ----
  for (const { d, s } of S.lines) { const w = win(t, s.start, s.end); op(d, w.o); d.style.transform = `translateY(${w.y.toFixed(1)}px)`; }
}
