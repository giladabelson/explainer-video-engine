// Capture real Labot screens from a LOCAL frontend + fake_backend.py (no production).
// usage (from kfir-frontend, so `jose` resolves): node capture.js <outdir> [shot...]
const path = require('path');
const { chromium } = require('playwright');
const { SignJWT } = require(path.join(process.cwd(), 'node_modules/jose'));
const fs = require('fs');
const OUT = process.argv[2]; const ONLY = process.argv.slice(3);
const BASE = 'http://localhost:3000';
const secret = fs.readFileSync('.env.development', 'utf8').match(/^COOKIE_PASSWORD=(.*)$/m)[1].trim();

(async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ sub: 'u-daniel', email: 'daniel.mizrahi@university-example.ac.il', lab_id: 'example-lab',
    role: 'admin', allowed_labs: ['example-lab'], project_ids: [], iat: now, exp: now + 86400 })
    .setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(secret));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await ctx.addCookies([{ name: 'labot_session', value: token, url: BASE }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('labot.chat.guideSeen', '1'); localStorage.setItem('labot_guide_done', '1'); } catch {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message.slice(0, 200)));
  const shot = async (name, fn) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    await fn(); await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name);
  };
  await shot('logs', async () => { await page.goto(BASE + '/logs', { waitUntil: 'networkidle' }); });
  await shot('chat-empty', async () => { await page.goto(BASE + '/chat', { waitUntil: 'networkidle' }); });
  await shot('logs-feed', async () => {
    await page.goto(BASE + '/logs', { waitUntil: 'networkidle' });
    await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find(e => e.childElementCount === 0 && /^(Yesterday|YESTERDAY)$/.test(e.textContent.trim()));
      if (el) el.scrollIntoView({ block: 'start' }); });
  });
  const Q = 'What did Noa leave unfinished before she left?';
  const ask = async () => {
    await page.goto(BASE + '/chat', { waitUntil: 'networkidle' });
    const box = page.locator('textarea').first(); await box.click(); await box.fill(Q);
  };
  await shot('chat-typed', ask);
  await shot('chat-answer', async () => { await ask(); await page.keyboard.press('Enter'); await page.waitForTimeout(4000); });
  await shot('chat-top', async () => { await ask(); await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
    await page.evaluate(() => document.querySelectorAll('*').forEach(e => { if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY.match(/auto|scroll/)) e.scrollTop = 0; })); });
  await shot('chat-source', async () => {
    await ask(); await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
    const chip = page.locator('[class*="citation"] button, [class*="chip"]').first();
    await chip.scrollIntoViewIfNeeded(); await chip.hover();
  });
  await shot('chat-source3', async () => {
    await ask(); await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
    const chip = page.locator('[class*="citation"] button, [class*="chip"]').nth(2);
    await chip.scrollIntoViewIfNeeded(); await chip.hover();
  });
  await shot('equipment', async () => { await page.goto(BASE + '/equipment', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); });
  await shot('home', async () => { await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(2500); });
  await shot('chat-source2', async () => {
    await ask(); await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
    const chip = page.locator('[class*="citation"] button, [class*="chip"]').nth(1);
    await chip.scrollIntoViewIfNeeded(); await chip.hover();
  });
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
