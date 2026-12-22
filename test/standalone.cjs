// Opens docs/index.html straight from disk: node test/standalone.cjs
const { chromium } = require('playwright'), F = 'file://' + require('path').resolve(__dirname, '../docs/index.html');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 800 } }), errs = [], net = []; p.setDefaultTimeout(5000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('request', r => /^http/.test(r.url()) && net.push(r.url())); p.on('dialog', d => d.accept());
  const go = async h => { await p.evaluate(h => { document.querySelector('main').innerHTML = ''; location.hash = h; }, h); await p.waitForSelector('main h1'); };
  await p.goto(F); await p.fill('[name=name]', 'Lina'); await p.fill('[name=pin]', '1234'); await p.click('#f .go'); await p.waitForSelector('.hero');
  for (const l of ['ar', 'en', 'fr']) { await p.selectOption('#lang', l); await p.waitForFunction(l => document.documentElement.lang === l && document.querySelector('main h1'), l); for (const h of ['tutor', 'learn/fractions', 'quiz', 'photo', 'words', 'read', 'games', 'discover', 'create', 'code', 'grow', 'plan', 'me', 'home']) await go(h); }
  await go('learn/solar'); await p.click('#d'); await p.waitForSelector('#toast.s');
  await go('quiz/fractions'); await p.click('#f .go'); for (let i = 0; i < 5; i++) { await p.waitForSelector(`text=${i + 1} / 5`); await p.fill('[name=a]', '1/2'); await p.click('#f .go'); } await p.waitForSelector('#again');
  await go('tutor/homework'); await p.fill('[name=text]', '47 + 38'); await p.click('#f .go'); await p.waitForSelector('.msg.assistant:nth-child(3)');
  await go('plan'); await p.fill('[name=title]', 'Maths'); await p.selectOption('[name=kind]', 'exam'); await p.fill('[name=due]', '2099-01-10'); await p.click('#f .go'); await p.waitForSelector('[data-t] >> nth=2');
  await go('create'); await p.click('#df .go'); await p.waitForSelector('.grid img');
  await p.goto(F); await p.reload(); await p.waitForSelector('.hero'); const t = await p.textContent('.hero'); if (/ 0 XP/.test(t)) errs.push('progress lost: ' + t);
  if (process.env.SHOT) { await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOT }); }
  await p.click('#out'); await p.waitForSelector('[data-child]'); await p.fill('[name=pin]', '9999'); await p.click('#f button'); await p.waitForSelector('#toast.s'); await p.fill('[name=pin]', '1234'); await p.click('#f button'); await p.waitForSelector('#add');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('a[download]')]); if (d.suggestedFilename() !== 'smarty-export.json') errs.push('export'); await p.click('[data-del]'); await p.waitForSelector('.auth [name=name]'); await p.waitForTimeout(400); /* let late errors surface */
  if (net.length) errs.push('network: ' + net[0]); console.log(errs.length ? 'FAIL\n' + [...new Set(errs)].join('\n') : 'STANDALONE OK'); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.error('FAIL', e.message); process.exit(1); });
