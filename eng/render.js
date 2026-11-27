#!/usr/bin/env node
// render.js - deterministic frame renderer (Playwright + Chromium + CDP JPEG capture).
//   node eng/render.js <name>                      all frames -> videos/<name>/build/frames/f_%05d.jpg
//   node eng/render.js <name> --stills 1,6.5,12    PNG stills -> videos/<name>/build/stills/s_<t>.png
//   node eng/render.js <name> --stills auto       stills at the times the scene lint suggests
//   node eng/render.js <name> --lint              contract lint of scene.js (no frames), exit 1 on errors
//   options: --aa 1 (MSAA on, slow; default 0) --neb 0 (full-res nebula, slow; default 1) --workers 2  --fps 30  --from s --to s  --quality 92  --keep (stills: keep older stills)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const name = args[0];
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
if (!name) { console.error('usage: node eng/render.js <name> [--stills t1,t2] [--workers 2]'); process.exit(2); }
const VD = path.join(ROOT, 'videos', name), BUILD = path.join(VD, 'build');
const WORKERS = +(opt('workers') || 2), FPS = +(opt('fps') || 30), Q = +(opt('quality') || 92);
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((q, r) => {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? '/eng/page.html' : u);
      if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
      fs.readFile(f, (e, d) => {
        if (e) { r.writeHead(404); return r.end('nf ' + u); }
        r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d);
      });
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

async function openPage(browser, port) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.goto(`http://127.0.0.1:${port}/eng/page.html?v=${encodeURIComponent(name)}&aa=${opt("aa") || 0}&neb=${opt("neb") || 1}`);
  await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.__err);
  if (err) throw new Error('scene error: ' + err + '\n' + logs.join('\n'));
  const cdp = await ctx.newCDPSession(page);
  return { page, cdp, logs };
}

async function frame(w, t, format, quality) {
  await w.page.evaluate(t => window.renderAt(t), t);
  const r = await w.cdp.send('Page.captureScreenshot', { format, quality: format === 'jpeg' ? quality : undefined, fromSurface: true, captureBeyondViewport: false, optimizeForSpeed: true });
  return Buffer.from(r.data, 'base64');
}

(async () => {
  const timing = JSON.parse(fs.readFileSync(path.join(VD, 'timing.json'), 'utf8'));
  const srv = await serve(), port = srv.address().port;
  const browser = await chromium.launch({ executablePath: CHROME, headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', '--font-render-hinting=none'] });
  const t0 = Date.now();
  try {
    if (args.includes('--lint')) {          // contract lint of the scene: no frames rendered, ~5 s
      const w = await openPage(browser, port);
      const rep = await w.page.evaluate(() => window.__lint());
      fs.mkdirSync(BUILD, { recursive: true }); fs.writeFileSync(path.join(BUILD, 'lint.json'), JSON.stringify(rep, null, 1));
      rep.errors.forEach(m => console.log('scene lint ERROR: ' + m)); rep.warns.forEach(m => console.log('scene lint warn: ' + m));
      console.log(`scene lint: ${rep.errors.length} errors, ${rep.warns.length} warnings`);
      process.exitCode = rep.errors.length ? 1 : 0;
    } else if (opt('stills') !== undefined) {
      const out = opt('out') || path.join(BUILD, 'stills'); fs.mkdirSync(out, { recursive: true });
      if (!args.includes('--keep')) for (const f of fs.readdirSync(out)) if (/^s_.*\.png$/.test(f)) fs.unlinkSync(path.join(out, f));  // no stale stills
      const w = await openPage(browser, port);
      // --stills auto = beat starts + 1.5 s, formula/trap/paper/summary landings and every 6 s (from the scene lint)
      const times = opt('stills') === 'auto' ? (await w.page.evaluate(() => window.__lint())).times : opt('stills').split(',').map(Number);
      if (times.some(t => !Number.isFinite(t) || t < 0 || t > timing.duration)) throw new Error(`bad --stills times (video is ${timing.duration}s): ${times}`);
      for (const t of times) {
        const buf = await frame(w, t, 'png');
        const f = path.join(out, `s_${t.toFixed(2).padStart(6, '0')}.png`); fs.writeFileSync(f, buf); console.log(f);
      }
      if (w.logs.length) console.log('console:\n' + [...new Set(w.logs)].join('\n'));
    } else {
      const from = +(opt('from') || 0), to = Math.min(+(opt('to') || timing.duration), timing.duration);
      const n0 = Math.round(from * FPS), n1 = Math.ceil(to * FPS);
      const dir = path.join(BUILD, 'frames'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const ws = await Promise.all(Array.from({ length: WORKERS }, () => openPage(browser, port)));
      let done = 0; const total = n1 - n0;
      // interleaved split: worker k renders frames n0+k, n0+k+W, ... (balances heavy scenes)
      await Promise.all(ws.map(async (w, k) => {
        for (let n = n0 + k; n < n1; n += WORKERS) {
          const buf = await frame(w, n / FPS, 'jpeg', Q);
          fs.writeFileSync(path.join(dir, `f_${String(n - n0).padStart(5, '0')}.jpg`), buf);
          if (++done % 60 === 0) {
            const el = (Date.now() - t0) / 1000;
            process.stdout.write(`\rrender ${done}/${total}  ${el.toFixed(0)}s  eta ${(el / done * (total - done)).toFixed(0)}s   `);
          }
        }
      }));
      const el = (Date.now() - t0) / 1000;
      console.log(`\nrender: ${total} frames in ${el.toFixed(1)}s = ${(el / (total / FPS)).toFixed(2)} s per video second`);
      fs.writeFileSync(path.join(BUILD, 'render_stats.json'), JSON.stringify({ frames: total, seconds: el, per_video_second: el / (total / FPS), workers: WORKERS }));
      const logs = [...new Set(ws.flatMap(w => w.logs))]; if (logs.length) console.log('console:\n' + logs.join('\n'));
    }
  } finally { await browser.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
