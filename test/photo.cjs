// Reads simulated page photos with the embedded OCR: node test/photo.cjs
const { chromium } = require('playwright'), F = 'file://' + require('path').resolve(__dirname, '../docs/index.html');
const PAGES = {
  fr: ['Le corps humain', 'Le cœur est un organe qui pompe le sang. Les poumons apportent l’oxygène dans le sang. Le cerveau commande tout le corps humain. Le squelette soutient les muscles et protège les organes.', 'Exercices : 47 + 38 =      12 x 5 =', /corps/i, 'poumons'],
  en: ['The solar system', 'Eight planets travel around the Sun. Jupiter is the largest planet in the solar system. The Earth takes one year to complete its orbit around the Sun.', '', /solar/i, 'planet'],
  ar: ['النظام الشمسي', 'تدور الكواكب حول الشمس. المشتري هو أكبر كوكب في النظام الشمسي. تدور الأرض حول الشمس في سنة واحدة.', '', /الشمسي/, 'الشمس'],
};
const errs0 = [];
(async () => { const b = await chromium.launch(), errs = errs0;
  await Promise.all(Object.entries(PAGES).map(async ([lang, [h, t, x, title, word]]) => {
    const s = await b.newPage({ viewport: { width: 1000, height: 700 } }); await s.setContent(`<body style="margin:0;background:#8d8478"><div dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="margin:40px;padding:40px;background:linear-gradient(100deg,#f3efe4,#c9c3b4);font:30px/1.7 serif;transform:rotate(-1.2deg);filter:blur(.5px)"><h2>${h}</h2><p>${t}</p><p>${x}</p></div>`);
    const buffer = await s.screenshot({ type: 'jpeg', quality: 70 }), c = await b.newContext({ viewport: { width: 1100, height: 900 } }), p = await c.newPage(); p.setDefaultTimeout(9000);
    p.on('pageerror', e => errs.push(lang + ' ' + e.message)); p.on('request', r => /^http/.test(r.url()) && errs.push('network ' + r.url()));
    await p.goto(F); await p.selectOption('#lang', lang); await p.fill('[name=name]', 'Lina'); await p.fill('[name=pin]', '1234'); await p.click('#f .go'); await p.waitForSelector('.hero');
    await p.evaluate(() => { location.hash = 'photo'; }); const t0 = Date.now(); await p.setInputFiles('#file', { name: 'p.jpg', mimeType: 'image/jpeg', buffer }); await p.waitForSelector('#pr .ok, #pr .no');
    const got = await p.inputValue('[name=t]'); console.log(`[${lang}] ${Date.now() - t0} ms\n${got}`); if (!got.includes(word)) errs.push(lang + ': word not read');
    await p.click('#f .go'); await p.waitForSelector('#res h1'); const o = await p.textContent('#res h1'); if (!title.test(o)) errs.push(lang + ' topic ' + o);
    if (lang === 'fr') { if (await p.locator('[id^=s] input').count() < 2) errs.push('sums: ' + await p.textContent('#res .card.k') + JSON.stringify([...got.slice(-24)].map(c => c + c.codePointAt(0)))); await p.fill('#s0 input', '85'); await p.click('#s0 button'); await p.waitForSelector('#s0 .ok'); await p.fill('#s1 input', '61'); await p.click('#s1 button'); await p.waitForSelector('#s1 .no'); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true }); }
  }));
  console.log(errs.length ? 'FAIL\n' + errs.join('\n') : 'PHOTO OK'); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.error('FAIL', e.message, errs0); process.exit(1); });
