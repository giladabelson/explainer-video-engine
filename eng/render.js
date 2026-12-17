#!/usr/bin/env node
// render.js - deterministic frame renderer (Playwright + Chromium + CDP capture).
//   node eng/render.js <name>                      all frames -> videos/<name>/build/frames/f_%05d.jpg (resumes: skips existing)
//   node eng/render.js <name> --stills 1,6.5,12    PNG stills -> videos/<name>/build/stills/s_<t>.png
//   options: --workers 2  --fps 30  --quality 92  --aa 1|0 (MSAA, default 1)  --budget seconds
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const name = args[0];
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : undefined; };
if (!name) { console.error('usage: node eng/render.js <name> [--stills t1,t2] [--workers 2]'); process.exit(2); }
const VD = path.join(ROOT, 'videos', name), BUILD = path.join(VD, 'build');
const WORKERS = +(opt('workers') || 2), FPS = +(opt('fps') || 30), Q = +(opt('quality') || 92);
const BUDGET = +(opt('budget') || 1e9), AA = opt('aa') || process.env.AA || '1';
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
  await page.goto(`http://127.0.0.1:${port}/eng/page.html?v=${encodeURIComponent(name)}&aa=${AA}`);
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
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'] });
  const t0 = Date.now();
  let incomplete = false;
  try {
    if (opt('stills') !== undefined) {
      const times = opt('stills').split(',').filter(Boolean).map(Number);
      const out = opt('out') || path.join(BUILD, 'stills'); fs.mkdirSync(out, { recursive: true });
      const fmt = opt('fmt') || 'png';
      const w = await openPage(browser, port);
      for (const t of times) {
        const buf = await frame(w, t, fmt, 95);
        const f = path.join(out, `s_${t.toFixed(2).padStart(6, '0')}.${fmt === 'png' ? 'png' : 'jpg'}`); fs.writeFileSync(f, buf); console.log(f);
      }
      if (w.logs.length) console.log('console:\n' + [...new Set(w.logs)].join('\n'));
    } else {
      const n1 = Math.ceil(timing.duration * FPS);
      const dir = path.join(BUILD, 'frames'); fs.mkdirSync(dir, { recursive: true });
      const stamp = path.join(BUILD, 'frames.hash');
      const sig = timing.hash + ':' + fs.statSync(path.join(VD, 'scene.js')).mtimeMs + ':aa' + AA;
      if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== sig) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(stamp, sig); }
      const todo = []; for (let n = 0; n < n1; n++) if (!fs.existsSync(path.join(dir, `f_${String(n).padStart(5, '0')}.jpg`))) todo.push(n);
      console.log(`render: ${todo.length} of ${n1} frames to do`);
      if (todo.length) {
        const ws = await Promise.all(Array.from({ length: WORKERS }, () => openPage(browser, port)));
        let done = 0;
        await Promise.all(ws.map(async (w, k) => {
          for (let i = k; i < todo.length; i += WORKERS) {
            if ((Date.now() - t0) / 1000 > BUDGET) { incomplete = true; return; }
            const n = todo[i];
            const buf = await frame(w, n / FPS, 'jpeg', Q);
            fs.writeFileSync(path.join(dir, `f_${String(n).padStart(5, '0')}.jpg`), buf);
            if (++done % 300 === 0) { const el = (Date.now() - t0) / 1000; console.log(`render ${done}/${todo.length} ${el.toFixed(0)}s`); }
          }
        }));
        const logs = [...new Set(ws.flatMap(w => w.logs))]; if (logs.length) console.log('console:\n' + logs.slice(0, 20).join('\n'));
      }
      console.log(incomplete ? 'render: INCOMPLETE (budget), rerun to continue' : `render: COMPLETE ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
  } finally { await browser.close(); srv.close(); }
  process.exit(incomplete ? 3 : 0);
})().catch(e => { console.error(e); process.exit(1); });
