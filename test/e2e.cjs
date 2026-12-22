// Browser smoke test: node test/e2e.cjs (server on BASE, needs Playwright)
const { chromium } = require('playwright'), B = process.env.BASE || 'http://localhost:3000', out = process.env.SHOTS;
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 800 } }), errs = [], u = 'k' + Date.now().toString(36);
  p.setDefaultTimeout(5000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('dialog', d => d.accept());
  await p.goto(B); await p.click('#sw'); await p.fill('[name=email]', u + '@example.com'); await p.fill('[name=password]', 'long-password'); await p.fill('[name=name]', 'Lina'); await p.fill('[name=username]', u); await p.fill('[name=cp]', 'secret1'); await p.check('[name=consent]'); await p.click('.go'); await p.waitForSelector('#add');
  if (out) await p.screenshot({ path: out + '/parent.png' });
  await p.click('#out'); await p.fill('[name=id]', u); await p.fill('[name=password]', 'secret1'); await p.click('.go'); await p.waitForSelector('.hero');
  for (const lang of ['ar', 'en', 'fr']) { await p.selectOption('#lang', lang); await p.waitForFunction(l => document.documentElement.lang === l && document.querySelector('main h1'), lang);
    for (const k of ['tutor', 'learn/fractions', 'quiz', 'photo', 'words', 'read', 'games', 'discover', 'create', 'code', 'grow', 'plan', 'me', 'home']) { await p.evaluate(h => { document.querySelector('main').innerHTML = ''; location.hash = h; }, k); await p.waitForSelector('main h1'); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) errs.push(`${lang}/${k} overflow ${w}`); if (out && lang === 'ar' && k === 'home') await p.screenshot({ path: out + '/ar.png' }); } }
  await p.goto(B + '/#quiz/fractions'); await p.waitForSelector('#f'); await p.click('.go'); for (let i = 0; i < 5; i++) { await p.waitForSelector(`text=${i + 1} / 5`); await p.fill('[name=a]', '1/2'); await p.click('#f .go'); } await p.waitForSelector('#again');
  await p.goto(B + '/#code'); await p.waitForSelector('[data-b=f]'); for (const x of 'frR') await p.click(`[data-b=${x}]`); await p.click('#run'); await p.waitForSelector('#toast.s:has-text("XP")');
  await p.goto(B + '/#tutor/homework'); await p.waitForSelector('#f'); await p.fill('[name=text]', '47 + 38'); await p.click('#f .go'); await p.waitForSelector('.msg.assistant:nth-child(3)');
  await p.goto(B + '/#games'); await p.click('[data-g=sud]'); await p.waitForSelector('.sud'); await p.click('[data-g=mem]'); await p.waitForSelector('.mem');
  await p.goto(B + '/#create'); await p.waitForSelector('#df'); await p.click('#df .go'); await p.waitForSelector('.grid img');
  await p.setViewportSize({ width: 390, height: 800 }); for (const k of ['create', 'tutor', 'plan', 'games', 'home']) { await p.goto(B + '/#' + k); await p.waitForTimeout(250); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) errs.push(`mobile/${k} overflow ${w}`); }
  if (out) await p.screenshot({ path: out + '/mobile.png' });
  console.log(errs.length ? 'FAIL\n' + [...new Set(errs)].join('\n') : 'E2E OK'); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.error(e.message); process.exit(1); });
