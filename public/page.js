// Turns the text of a school page into study material with fixed rules (no AI, works offline).
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').normalize('NFC');
const wordsOf = s => norm(s).split(/[^\p{L}]+/u).filter(Boolean).map(w => w.replace(/^(?:[وبف]?ال|لل)(?=..)/, ''));
// Word beginnings that point to each lesson (accents removed, Arabic without its article).
const KEYS = {
  calc: 'addition soustraction multipli division retenue calcul somme subtract divide جمع طرح ضرب قسمة حساب', fractions: 'fraction numerateur denominateur numerator denominator كسر كسور بسط مقام',
  percent: 'pourcent percent remise reduction discount مئوية نسبة تخفيض', geometry: 'perimetre perimeter aire area rectangle carre triangle longueur largeur geometr محيط مساحة مستطيل مربع مثلث',
  algebra: 'equation inconnue algebr unknown solve معادلة مجهول جبر', passe: 'participe auxiliaire conjugu', accord: 'adjectif feminin masculin pluriel adjective',
  past: 'yesterday preterit irregular went ago', present: 'habit everyday usually always', jumla: 'جملة مبتدأ خبر فاعل فعلية اسمية nominale', jam: 'مفرد مثنى duel',
  body: 'coeur poumon sang organe cerveau estomac digest respir squelette muscle heart lung blood organ brain stomach skeleton breath قلب رئة رئتان دم دماغ معدة عظام هضم تنفس', solar: 'planete soleil solaire etoile orbite jupiter saturne galax planet solar star orbit كوكب كواكب شمس شمسي نجم مدار مشتري',
  matter: 'solide liquide gaz evaporation ebullition vapeur solid liquid evaporat boil steam صلب سائل غاز تبخر غليان بخار', morocco: 'maroc idris almoravide almohade marrakech independance morocc almoravid marrakesh مغرب إدريس ادريس مرابطون موحدون استقلال مراكش', capitals: 'capitale pays continent population capital countr عاصمة عواصم بلد بلدان قارة',
};
const gcd = (a, b) => b ? gcd(b, a % b) : a;
export function findSums(text) {
  let t = ' ' + text.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[−–]/g, '-').replace(/(\d),(\d)/g, '$1.$2') + ' '; const out = [];
  const take = (re, f) => { t = t.replace(re, (m, ...g) => { const r = f(...g); if (r && Number.isFinite(r.a) && r.a >= 0) out.push(r); return ' ; '; }); };
  take(/(?<![\d.])(\d*)\s?x\s*([+-])\s*(\d+)\s*=\s*(\d+)/gi, (k, o, b, c) => ({ q: `${k}x ${o} ${b} = ${c} → x = ?`, a: (+c - (o === '+' ? +b : -b)) / (+k || 1), kind: 'eq' }));
  take(/(\d+)\s*\/\s*(\d+)\s*([+-])\s*(\d+)\s*\/\s*(\d+)/g, (a, b, o, c, d) => { const n = a * d + (o === '+' ? 1 : -1) * c * b, m = b * d, g = gcd(Math.abs(n), m) || 1; return { q: `${a}/${b} ${o} ${c}/${d} = ?`, a: n / m, show: m / g === 1 ? String(n / g) : `${n / g}/${m / g}`, kind: 'frac' }; });
  take(/(\d+)\s*[%٪]\s*(?:de|of|من|x|×)\s*(\d+(?:\.\d+)?)/gi, (p, n) => ({ q: `${p}% × ${n} = ?`, a: p * n / 100, kind: 'pct' }));
  // "-" and ":" also appear in dates and times, so they need spaces around them or an "=" after.
  take(/(?<![\d./])(\d+(?:\.\d+)?)(\s*)([+x×*÷:-])(\s*)(\d+(?:\.\d+)?)(?![\d./]|\s*[+x×*÷-]\s*\d)(\s*=)?/gi, (a, s1, o, s2, b, eq) => { if (/[-:]/.test(o) && !eq && !(s1 && s2)) return null; a = +a; b = +b; const k = o === '+' ? '+' : o === '-' ? '-' : /[x×*]/i.test(o) ? '×' : '÷', r = { '+': a + b, '-': a - b, '×': a * b, '÷': a / b }[k]; return Math.abs(r * 100 - Math.round(r * 100)) > 1e-6 ? null : { q: `${a} ${k} ${b} = ?`, a: +r.toFixed(2), kind: k }; });
  return out.slice(0, 10);
}
export function checkSum(s, v) { const m = v.trim().replace(',', '.').match(/^(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?$/); return !!m && m[2] !== '0' && Math.abs(m[1] / (m[2] ?? 1) - s.a) < 1e-6; }
export function analyse(text) {
  const words = wordsOf(text), sums = findSums(text), score = {};
  for (const [id, ks] of Object.entries(KEYS)) { const stems = ks.split(' ').map(norm); score[id] = words.filter(w => stems.some(k => k.length < 4 ? w === k : w.startsWith(k))).length; }
  for (const s of sums) score[{ eq: 'algebra', frac: 'fractions', pct: 'percent' }[s.kind] ?? 'calc'] += 1.5;
  const topics = Object.entries(score).filter(x => x[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  const blocks = text.replace(/-\n(?=\p{Ll})/gu, '').split(/\n\s*\n/).map(b => b.replace(/\s+/g, ' ').trim()), freq = {}, content = w => w.length > 4 && /^\p{L}+$/u.test(w);
  words.filter(content).forEach(w => { freq[w] = (freq[w] ?? 0) + 1; });
  const sentences = [...new Set(blocks.flatMap(b => b.split(/(?<=[.!?؟])\s+/)))].filter(s => { const n = s.split(' ').length; return n >= 5 && n <= 45 && /[.!?؟]$/.test(s); });
  const ranked = sentences.map((s, i) => ({ s, i, v: wordsOf(s).reduce((n, w) => n + (freq[w] ?? 0), 0) / Math.sqrt(s.split(' ').length) })).sort((a, b) => b.v - a.v);
  const key = ranked.slice(0, 4).sort((a, b) => a.i - b.i).map(x => x.s);
  const pool = [...new Set(sentences.flatMap(s => s.split(/[^\p{L}]+/u)).filter(content))], used = new Set(), blanks = [];
  for (const s of sentences.filter(s => !s.endsWith('?') && !s.endsWith('؟'))) {
    const w = s.split(/[^\p{L}]+/u).slice(1).filter(w => content(w) && !used.has(norm(w))).sort((a, b) => (freq[norm(b)] ?? 0) - (freq[norm(a)] ?? 0) || b.length - a.length)[0];
    const near = w && pool.filter(p => norm(p) !== norm(w) && !norm(s).includes(norm(p))).sort((a, b) => Math.abs(a.length - w.length) - Math.abs(b.length - w.length)).slice(0, 3);
    if (!w || near.length < 2) continue; used.add(norm(w)); blanks.push({ q: s.replace(w, '_____'), a: w, o: [w, ...near] }); if (blanks.length === 5) break;
  }
  return { topics, sums, key, blanks };
}
