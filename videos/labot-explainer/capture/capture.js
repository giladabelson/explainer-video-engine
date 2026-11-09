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
  // NONAME=1: neutral role account, so no person name shows in the nav rail (owner: no names in the video).
  const NONAME = process.env.NONAME === '1';
  const token = await new SignJWT({ sub: NONAME ? 'u-admin' : 'u-daniel', email: NONAME ? 'lab.admin@university-example.ac.il' : 'daniel.mizrahi@university-example.ac.il', lab_id: 'example-lab',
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

  // ---- added 2026-11-09: more questions + DOM coordinates for zoom/highlight ----
  // locate(): normalized (0-1, viewport) rects of exact text substrings via DOM Range.
  const COORDS = {};
  const locate = async (name, needles) => {
    const r = await page.evaluate((needles) => {
      const W = innerWidth, H = innerHeight, out = {};
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const nodes = []; let n; while ((n = walker.nextNode())) nodes.push(n);
      for (const nd of needles) {
        const [label, text, scope] = nd; let hit = null;
        for (const t of nodes) {
          if (scope && !t.parentElement.closest(scope)) continue;
          const i = t.textContent.indexOf(text); if (i < 0) continue;
          const rg = document.createRange(); rg.setStart(t, i); rg.setEnd(t, i + text.length);
          const rs = [...rg.getClientRects()].filter(x => x.width > 0 && x.height > 0);
          if (!rs.length) continue;
          const vis = rs.filter(x => x.bottom > 0 && x.top < H && x.right > 0 && x.left < W);
          if (!vis.length) { hit = hit || { offscreen: true }; continue; }
          if (!scope && vis[0].left > 0.78 * W && W > 1000 && document.querySelector('textarea')) continue;
          const x0 = Math.min(...vis.map(x => x.left)), y0 = Math.min(...vis.map(x => x.top)),
                x1 = Math.max(...vis.map(x => x.right)), y1 = Math.max(...vis.map(x => x.bottom));
          const f = v => Math.round(v * 1000) / 1000;
          hit = { x: f(x0 / W), y: f(y0 / H), w: f((x1 - x0) / W), h: f((y1 - y0) / H), lines: vis.length }; break;
        }
        out[label] = hit;
      }
      return out;
    }, needles);
    COORDS[name] = { ...(COORDS[name] || {}), ...r };
    console.log('coords', name, JSON.stringify(r));
  };
  const rectOf = async (name, label, loc) => {
    const b = await loc.boundingBox(); if (!b) return;
    const f = v => Math.round(v * 1000) / 1000;
    COORDS[name] = { ...(COORDS[name] || {}), [label]: { x: f(b.x / 1600), y: f(b.y / 1000), w: f(b.width / 1600), h: f(b.height / 1000) } };
    console.log('coords', name, label, JSON.stringify(COORDS[name][label]));
  };
  const scrollChat = async (text, block = 'start', offset = 0) => page.evaluate(([text, block, offset]) => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) if (n.textContent.includes(text)) {
      n.parentElement.scrollIntoView({ block });
      if (offset) { let e = n.parentElement; while (e && !(e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY))) e = e.parentElement; if (e) e.scrollTop += offset; }
      return true; }
    return false;
  }, [text, block, offset]);
  const toTop = () => page.evaluate(() => document.querySelectorAll('*').forEach(e => {
    if (e.scrollHeight > e.clientHeight + 50 && getComputedStyle(e).overflowY.match(/auto|scroll/)) e.scrollTop = 0; }));
  const askQ = async (q, send) => {
    await page.goto(BASE + '/chat', { waitUntil: 'networkidle' });
    const box = page.locator('textarea').first(); await box.click(); await box.fill(q);
    if (send) { await page.keyboard.press('Enter'); await page.waitForTimeout(4500); }
  };
  const CHIP = '[class*="citation"] button, [class*="chip"]';
  const qset = (prefix, q, needles, chipNeedles, extra = []) => {
    const list = [
      [`${prefix}-typed`, async () => { await askQ(q, false); }, async n => { await rectOf(n, 'question_box', page.locator('textarea').first()); }],
      [`${prefix}-top`, async () => { await askQ(q, true); await toTop(); }, async n => { await locate(n, needles); }],
      ...extra.map(([suffix, fn, nd]) => [`${prefix}-${suffix}`, async () => { await askQ(q, true); await fn(); }, async n => { await locate(n, nd); }]),
    ];
    for (let i = 0; i < chipNeedles.length; i++) list.push([`${prefix}-source${i ? i + 1 : ''}`, async () => {
      await askQ(q, true);
      const chip = page.locator(CHIP).nth(i); await chip.scrollIntoViewIfNeeded(); await chip.hover();
      await chip.evaluate(el => el.setAttribute('data-cap-hover', '1'));
    }, async n => {
      const chip = page.locator(CHIP).nth(i);
      await rectOf(n, 'chip', chip); await rectOf(n, 'card', chip.locator('[role="tooltip"]'));
      await rectOf(n, 'chip_row', chip.locator('xpath=..'));
      await locate(n, chipNeedles[i]);
    }]);
    return list;
  };
  const shotC = async (name, fn, after) => {
    if (!ONLY.length || ONLY.includes(name)) { try { await fn(); await page.waitForTimeout(1200); await after(name);
      await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name); } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
      const f = `${OUT}/coords.json`; let old = {}; try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
      if (COORDS[name]) fs.writeFileSync(f, JSON.stringify({ ...old, [name]: COORDS[name] }, null, 1)); }
  };
  const TIP = '[data-cap-hover] [role="tooltip"]';
  const ULE = 'What temperature should the ULE cavity be at?';
  const WEEK = 'סכם לי את השבוע האחרון במעבדה';
  const shots = [
    ...qset('ule', ULE, [['question', ULE], ['value_31_2', '31.2 °C'],
        ['outdated_sop_sentence', 'It is critical to use this new value and not the one listed in the original Standard Operating Procedure (SOP), which is now outdated'],
        ['setpoint_updated_line', 'The controller setpoint was updated to this new value on 31.10.2026']],
      [[['card_filename', 'report_ule_zero_crossing_2026.md', TIP], ['card_snippet', 'Report: ULE zero-crossing re-measurement 2026', TIP], ['card_hint', 'Click to open the source', TIP]],
       [['card_filename', 'report_ule_zero_crossing_2026.md', TIP], ['card_snippet_28_5_row', '| 28.5 | 28.501 | 0.0 (reference) | 41 |', TIP], ['card_hint', 'Click to open the source', TIP]],
       [['card_filename', 'sop_ule_cavity_temperature_v1.md', TIP], ['card_snippet', 'SOP: ULE reference cavity temperature stabilization', TIP], ['card_snippet_date', 'Date: 14.05.2025', TIP], ['card_hint', 'Click to open the source', TIP]]],
      [['evolution', async () => { await scrollChat('Evolution of the Setpoint'); },
        [['heading', 'Evolution of the Setpoint'], ['march_2025_28_5', 'The initial'], ['value_28_5', '28.5 °C'], ['drift_41', '41 mHz/s'], ['new_31_2', '31.2 °C'], ['set_31_10', 'The cavity temperature controller was set to 31.2 °C on 31.10.2026'], ['sop_outdated_line', 'is outdated and must be updated']]]]),
    ...qset('week-he', WEEK, [['question', WEEK], ['noa_departure', 'נועה פרץ'], ['ule_31_2', '31.2'], ['open_tasks_heading', 'משימות פתוחות']], []),
  ];
  for (const [name, fn, after] of shots) await shotC(name, fn, after);
  // Click a source chip -> the real product opens the original file in a NEW TAB (openSignedDoc,
  // window.open of the signed URL). Hover first (card), then click and screenshot the new tab.
  const openSource = async (name, q, chipIdx, findText, needles) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    try {
      await askQ(q, true);
      const chip = page.locator(CHIP).nth(chipIdx); await chip.scrollIntoViewIfNeeded(); await chip.hover(); await page.waitForTimeout(500);
      const [tab] = await Promise.all([ctx.waitForEvent('page'), chip.click()]);
      await tab.waitForLoadState('load'); await tab.waitForTimeout(800);
      await tab.evaluate(t => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const i = n.textContent.indexOf(t); if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + t.length);
          const b = r.getBoundingClientRect(); scrollTo(0, Math.max(0, scrollY + b.top - innerHeight * 0.06)); return; } } }, findText);
      await tab.waitForTimeout(500);
      const r = await tab.evaluate(needles => { const W = innerWidth, H = innerHeight, out = {}; const f = v => Math.round(v * 1000) / 1000;
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const ns = []; let n; while ((n = w.nextNode())) ns.push(n);
        for (const [label, t] of needles) { out[label] = null; for (const nd of ns) { const i = nd.textContent.indexOf(t); if (i < 0) continue;
          const rg = document.createRange(); rg.setStart(nd, i); rg.setEnd(nd, i + t.length); const rs = [...rg.getClientRects()].filter(x => x.width > 0);
          const x0 = Math.min(...rs.map(x => x.left)), y0 = Math.min(...rs.map(x => x.top)), x1 = Math.max(...rs.map(x => x.right)), y1 = Math.max(...rs.map(x => x.bottom));
          out[label] = { x: f(x0 / W), y: f(y0 / H), w: f((x1 - x0) / W), h: f((y1 - y0) / H), lines: rs.length }; break; } }
        out.tab_url = location.href; return out; }, needles);
      COORDS[name] = r; console.log('coords', name, JSON.stringify(r));
      await tab.screenshot({ path: `${OUT}/${name}.png` }); console.log('saved', name); await tab.close();
      const f = `${OUT}/coords.json`; let old = {}; try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
      fs.writeFileSync(f, JSON.stringify({ ...old, [name]: COORDS[name] }, null, 1));
    } catch (e) { console.log('FAILED', name, e.message.split('\n')[0]); }
  };
  await openSource('ule-open-sop', ULE, 2, 'Zero-crossing temperature setpoint: 28.5 C.', [['setpoint_28_5', 'Zero-crossing temperature setpoint: 28.5 C.'], ['doc_title', '# SOP: ULE reference cavity temperature stabilization'], ['sop_date', 'Date: 14.05.2025'], ['version_v1', 'Version: v1']]);
  await openSource('ule-open-report', ULE, 0, 'The new zero-crossing is **31.2 C**', [['new_31_2_sentence', 'The new zero-crossing is **31.2 C**'], ['above_sop_28_5', 'which gives 28.5 C'], ['use_31_2_not_sop', 'Until the SOP is updated, use 31.2 C, not the SOP value.'], ['doc_title', '# Report: ULE zero-crossing re-measurement 2026']]);
  await shotC('contradictions', async () => { await page.goto(BASE + '/librarian/contradictions', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); },
    async n => { await locate(n, [['title', 'סתירות בין מקורות'], ['topic', 'ULE reference cavity · Zero-crossing temperature setpoint'],
      ['quote_sop_28_5', 'Zero-crossing temperature setpoint: 28.5 C.'], ['quote_report_31_2', 'The new zero-crossing is 31.2 C'],
      ['value_28_5', '28.5 C'], ['card_a_title', 'sop_ule_cavity_temperature_v1.md'], ['card_b_title', 'report_ule_zero_crossing_2026.md'], ['rule_button_b', 'מקור ב צודק']]); });
  // Equipment list (run with NONAME=1 on both sides: no holders, no "added by"); coords of the ULE row.
  await shotC('equipment-noname', async () => { await page.goto(BASE + '/equipment', { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); },
    async n => { await locate(n, [['ule_row_name', 'ULE reference cavity'], ['toptica_399_name', 'Toptica DL pro HP 399'], ['comb_name', 'Menlo FC1500 frequency comb'], ['location_lab_016', 'Lab 016'], ['location_lab_014', 'Lab 014']]);
      const row = page.locator('text=ULE reference cavity').first().locator('xpath=ancestor::tr[1]');
      if (await row.count()) await rectOf(n, 'ule_row', row); });
  // ---- round 3: name finder (every visible person-name occurrence, normalized rects) ----
  const NAMES = ['Daniel', 'Mizrahi', 'Yael', 'Ben-Ami', 'Omer', 'Katz', 'Noa', 'Peretz', 'Itai', 'Levy', 'Ronen', 'Sasson',
    'Markus', 'Weber', 'Julia', 'Hartmann', 'daniel.mizrahi', 'yael', 'noa.', 'omer', 'itai', 'ronen',
    'דניאל', 'מזרחי', 'יעל', 'בן-עמי', 'בן עמי', 'עומר', 'כץ', 'נועה', 'פרץ', 'איתי', 'לוי', 'רונן', 'ששון', 'מרקוס'];
  const findNames = async (target, name) => {
    const r = await target.evaluate((NAMES) => {
      const W = innerWidth, H = innerHeight, f = v => Math.round(v * 1000) / 1000, out = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) {
        const t = n.textContent; const el = n.parentElement;
        if (!el || el.closest('script,style,title')) continue;
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
        for (const nm of NAMES) {
          let i = -1;
          while ((i = t.indexOf(nm, i + 1)) >= 0) {
            // whole-word-ish for short Latin/Hebrew tokens
            const pre = t[i - 1] || ' ', post = t[i + nm.length] || ' ';
            if (/[A-Za-z֐-׿]/.test(pre) && !/^[ובלהמשכ]$/.test(pre)) continue;
            if (/[A-Za-z֐-׿]/.test(post) && !nm.endsWith('.')) continue;
            const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + nm.length);
            const rs = [...rg.getClientRects()].filter(x => x.width > 0 && x.bottom > 0 && x.top < H && x.right > 0 && x.left < W);
            let hidden = false; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.opacity === '0' || c.visibility === 'hidden' || c.display === 'none') { hidden = true; break; } }
            if (hidden) continue;
            for (const x of rs) out.push({ name: nm, x: f(x.left / W), y: f(x.top / H), w: f(x.width / W), h: f(x.height / H), context: t.slice(Math.max(0, i - 25), i + nm.length + 25).replace(/\s+/g, ' ') });
          }
        }
      }
      // merge overlapping tokens (e.g. "Ben-Ami" inside a longer match) by rect
      const seen = new Set(); return out.filter(o => { const k = `${o.x},${o.y},${o.w}`; if (seen.has(k)) return false; seen.add(k); return true; });
    }, NAMES);
    COORDS[name] = { ...(COORDS[name] || {}), person_names: r };
    console.log('names', name, r.length, JSON.stringify(r.map(o => `${o.name}@${o.x},${o.y}`)));
  };
  const shotN = async (name, fn, after) => shotC(name, fn, async n => { if (after) await after(n); await findNames(page, n); });
  const Q399 = 'מה עשינו בפעם הקודמת שהנעילה של ה-399 קפצה?';
  await shotN('lock399-he-typed', async () => { await askQ(Q399, false); }, async n => { await rectOf(n, 'question_box', page.locator('textarea').first()); });
  await shotN('lock399-he-top', async () => { await askQ(Q399, true); await toTop(); },
    async n => { await locate(n, [['question_bubble', Q399, '[class*="user"], [class*="User"], [class*="bubble"], [class*="msg"]'], ['current_138', '138'], ['current_132', '132'], ['fix_date_27oct', '27 באוקטובר']]); });
  const eqTab = async (label) => { await page.goto(BASE + '/equipment', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    await page.getByRole('button', { name: label }).first().click(); await page.waitForTimeout(1500); };
  await shotN('equipment-take', async () => { await eqTab('Take / Borrow'); }, async n => { await locate(n, [['tab_take', 'Take / Borrow']]); });
  await shotN('equipment-history', async () => { await eqTab('History'); }, async n => { await locate(n, [['tab_history', 'History'], ['row_toptica', 'Toptica DL pro HP 399'], ['row_comb', 'Menlo FC1500 frequency comb'], ['row_ipa', 'IPA, HPLC grade (1 L)']]); });
  await shotN('logs-shift-summary', async () => { await page.goto(BASE + '/logs', { waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
    await page.getByRole('button', { name: /Shift summary/ }).first().click(); await page.waitForTimeout(2000); },
    async n => { const D = '[role="dialog"]'; await locate(n, [['modal_title', 'Shift summary', D], ['coverage_head', 'Coverage · last 30 days', D], ['need_summary_line', 'days with entries still need a summary', D], ['generate_button', 'Generate draft', D], ['approve_button', 'Approve and save', D]]);
      await rectOf(n, 'dialog', page.locator(D).first()); await rectOf(n, 'coverage_grid', page.locator('[class*="coverageGrid"]').first()); });
  await shotN('home-dashboard', async () => { await page.goto(BASE + '/', { waitUntil: 'networkidle' }); await page.waitForTimeout(3000); }, null);
  await shotN('protocols', async () => { await page.goto(BASE + '/protocols', { waitUntil: 'networkidle' }); await page.waitForTimeout(2500); }, null);
  await shotN('email-import', async () => { await page.goto(BASE + '/email', { waitUntil: 'networkidle' }); await page.waitForTimeout(2500); }, null);
  // other real pages
  for (const [name, url] of [['page-library', '/library'], ['page-lab-health', '/lab-health'], ['page-contradictions', '/librarian/contradictions'], ['page-email', '/email']])
    await shotC(name, async () => { await page.goto(BASE + url, { waitUntil: 'networkidle' }); await page.waitForTimeout(2500); },
      async n => { await locate(n, [['sop_28_5', '28.5'], ['report_31_2', '31.2'], ['ule', 'ULE']]); });
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
