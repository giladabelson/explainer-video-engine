#!/usr/bin/env node
// render.js - deterministic frame renderer (Playwright + Chromium + CDP JPEG capture).
//   node eng/render.js <name>                      all frames -> videos/<name>/build/frames/f_%05d.jpg
//   node eng/render.js <name> --stills 1,6.5,12    PNG stills -> videos/<name>/build/stills/s_<t>.png
//   node eng/render.js <name> --stills auto       stills at the times the scene lint suggests
//   node eng/render.js <name> --lint              contract lint of scene.js (no frames), exit 1 on errors
//   options: --aa 1 (MSAA on, slow; default 0) --neb 0 (full-res nebula, slow; default 1) --workers 2  --fps 30  --from s --to s  --quality 92  --keep (stills: keep older stills)
//   resume: a full render keeps the frames already in build/frames when build/frames.hash matches (timing.json hash +
//     scene.js + engine files + render options), else wipes them; only missing frames are rendered (tmp file + rename).
//   --budget <s>: stop cleanly after s seconds; exit code 3 = INCOMPLETE, rerun the same command to continue.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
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
      const rep = await w.page.evaluate(() => window.__lint(true));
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
      const n0 = Math.round(from * FPS), n1 = Math.ceil(to * FPS), total = n1 - n0;
      const dir = path.join(BUILD, 'frames'), hf = path.join(BUILD, 'frames.hash');
      // resume key: narration timing + everything that changes the pixels
      const hs = crypto.createHash('sha1');
      for (const f of [path.join(VD, 'scene.js'), ...['lib.js', 'page.html', 'stage.css'].map(x => path.join(ROOT, 'eng', x))]) hs.update(fs.readFileSync(f));
      hs.update(JSON.stringify({ n0, n1, FPS, Q, aa: opt('aa') || 0, neb: opt('neb') || 1 }));
      const key = `${timing.hash}:${hs.digest('hex').slice(0, 16)}`;
      const same = fs.existsSync(hf) && fs.readFileSync(hf, 'utf8').trim() === key && fs.existsSync(dir);
      if (!same) { fs.rmSync(dir, { recursive: true, force: true }); }
      fs.mkdirSync(dir, { recursive: true });
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.tmp')) fs.unlinkSync(path.join(dir, f));   // half-written frames of a killed run
      fs.writeFileSync(hf, key + '\n');
      const fname = n => path.join(dir, `f_${String(n - n0).padStart(5, '0')}.jpg`);
      const todo = [];
      for (let n = n0; n < n1; n++) { let ok = false; try { ok = fs.statSync(fname(n)).size > 0; } catch (e) {} if (!ok) todo.push(n); }
      if (same) console.log(`render: resume, ${total - todo.length}/${total} frames already done, ${todo.length} to render`);
      const BUDGET = opt('budget') !== undefined ? +opt('budget') : Infinity;
      let done = 0, next = 0;
      if (todo.length) {
        const ws = await Promise.all(Array.from({ length: Math.min(WORKERS, todo.length) }, () => openPage(browser, port)));
        // shared queue: each worker takes the next missing frame (balances heavy scenes)
        await Promise.all(ws.map(async w => {
          while (next < todo.length) {
            if ((Date.now() - t0) / 1000 > BUDGET) break;
            const n = todo[next++], buf = await frame(w, n / FPS, 'jpeg', Q), f = fname(n);
            const tmpf = path.join(dir, `.${path.basename(f)}.tmp`);
            fs.writeFileSync(tmpf, buf); fs.renameSync(tmpf, f);
            if (++done % 60 === 0) {
              const el = (Date.now() - t0) / 1000;
              process.stdout.write(`\rrender ${done}/${todo.length}  ${el.toFixed(0)}s  eta ${(el / done * (todo.length - done)).toFixed(0)}s   `);
            }
          }
        }));
        const logs = [...new Set(ws.flatMap(w => w.logs))]; if (logs.length) console.log('\nconsole:\n' + logs.join('\n'));
      }
      const el = (Date.now() - t0) / 1000, left = todo.length - done;
      if (done) console.log(`\nrender: ${done} frames in ${el.toFixed(1)}s = ${(el / (done / FPS)).toFixed(2)} s per video second`);
      if (left > 0) {
        console.log(`render: INCOMPLETE, ${total - left}/${total} frames after the ${BUDGET}s budget, rerun to continue`);
        process.exitCode = 3;
      } else {
        if (!done) console.log(`render: all ${total} frames already rendered`);
        fs.writeFileSync(path.join(BUILD, 'render_stats.json'), JSON.stringify({ frames: done, total, seconds: el, per_video_second: done ? el / (done / FPS) : 0, workers: WORKERS }));
      }
    }
  } finally { await browser.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
