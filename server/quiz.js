import { BANK, COUNTRIES, LESSONS } from './content.js';
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = R(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gcd = (a, b) => b ? gcd(b, a % b) : a;
const fill = (l, q, a, why) => ({ l, type: 'fill', q, a: String(a), why });

const GEN = {
  calc: d => { const op = '+−×÷'[R(0, d === 1 ? 1 : 3)], m = [0, 30, 90, 400][d]; let a = R(5, m), b = R(3, m);
    if (op === '−' && b > a) [a, b] = [b, a];
    if (op === '×') { a = R(3, d * 8); b = R(3, 12); }
    if (op === '÷') { b = R(3, 12); a = b * R(3, d * 6); }
    const r = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b }[op]; return fill('calc', `${a} ${op} ${b} = ?`, r, `${a} ${op} ${b} = ${r}`); },
  fractions: d => { const n = R(4, 5 + d * 3), a = R(1, n - 2), b = d === 1 ? 1 : R(1, n - 1 - a), k = d === 3 ? 2 : 1, s = a * k + b, den = n * k, g = gcd(s, den);
    return { ...fill('fractions', `${a}/${n} + ${b}/${den} = ?`, `${s / g}/${den / g}`, `${k > 1 ? `${a * k}/${den} + ${b}/${den} = ` : ''}${s}/${den}${g > 1 ? ` = ${s / g}/${den / g}` : ''}`), frac: true }; },
  percent: d => { const p = [[10, 50], [20, 25, 75], [5, 15, 35]][d - 1], x = p[R(0, p.length - 1)], n = 20 * R(1, 5 * d); return fill('percent', `${x}% × ${n} = ?`, x * n / 100, `${n} × ${x} ÷ 100 = ${x * n / 100}`); },
  geometry: d => { const a = R(3, 6 * d), b = R(2, 5 * d), area = Math.random() < .5, r = area ? a * b : 2 * (a + b);
    return fill('geometry', area ? [`Aire d'un rectangle de ${a} cm sur ${b} cm (en cm²) ?`, `مساحة مستطيل طوله ${a} سم وعرضه ${b} سم (سم²)؟`, `Area of a ${a} cm by ${b} cm rectangle (cm²)?`] : [`Périmètre d'un rectangle de ${a} cm sur ${b} cm (en cm) ?`, `محيط مستطيل طوله ${a} سم وعرضه ${b} سم (سم)؟`, `Perimeter of a ${a} cm by ${b} cm rectangle (cm)?`], r, area ? `${a} × ${b} = ${r}` : `2 × (${a} + ${b}) = ${r}`); },
  algebra: d => { const x = R(2, 6 * d), k = d === 1 ? 1 : R(2, 5), b = R(1, 9 * d); return fill('algebra', `${k > 1 ? k : ''}x + ${b} = ${k * x + b} → x = ?`, x, `x = (${k * x + b} − ${b})${k > 1 ? ` ÷ ${k}` : ''} = ${x}`); },
  capitals: () => { const [c, ...o] = shuffle(COUNTRIES).slice(0, 4), opts = shuffle([c, ...o]);
    return { l: 'capitals', type: 'mcq', q: [`Capitale : ${c[0]} ${c[1][0]} ?`, `عاصمة ${c[0]} ${c[1][1]}؟`, `Capital of ${c[0]} ${c[1][2]}?`], o: opts.map(x => x[2]), a: opts.indexOf(c), why: [0, 1, 2].map(i => `${c[1][i]} → ${c[2][i]}`) }; },
};

export function makeQuiz({ subject, topic, level, count, lang }) {
  const topics = LESSONS.filter(l => l.s === subject && (!topic || l.id === topic)).map(l => l.id);
  if (!topics.length) return [];
  const bank = BANK.filter(q => topics.includes(q.l)), gens = topics.filter(t => GEN[t]);
  // Prefer questions at or below the requested level, then top up with the others.
  const out = [...shuffle(bank.filter(q => q.d <= level)), ...shuffle(bank.filter(q => q.d > level))].slice(0, gens.length ? Math.ceil(count / 2) : count);
  const seen = new Set();
  for (let i = 0; gens.length && out.length < count && i < 200; i++) {
    const q = GEN[gens[i % gens.length]](level), k = JSON.stringify([q.q].flat()[0]);
    if (!seen.has(k)) { seen.add(k); out.push(q); }
  }
  const i = { fr: 0, ar: 1, en: 2 }[lang], loc = v => Array.isArray(v) ? v[i] : v;
  return shuffle(out).map(q => ({ ...q, q: loc(q.q), why: loc(q.why), o: q.type === 'match' ? q.o.map(p => p.map(loc)) : q.o?.map(loc) ?? null }));
}
// What the browser may see: no answers, no explanations.
export const publicView = qs => qs.map(q => ({ type: q.type, q: q.q, ...(q.type === 'match' ? { left: q.o.map(p => p[0]), right: shuffle(q.o.map(p => p[1])) } : { o: q.o }) }));

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(',', '.').replace(/[\u064B-\u0652]/g, '').replace(/\s+/g, ' ').normalize('NFC');
function right(q, a) {
  if (a === null || a === undefined || a === '') return false;
  if (q.type === 'mcq') return Number(a) === q.a;
  if (q.type === 'tf') return a === q.a;
  if (q.type === 'match') return Array.isArray(a) && q.o.every((p, i) => p[1] === a[i]);
  if (q.frac) { const v = s => { const m = norm(s).match(/^(\d+)\s*(?:\/\s*(\d+))?$/); return m && m[2] !== '0' ? [+m[1], +(m[2] ?? 1)] : null; }, x = v(a), y = v(q.a); return !!x && x[0] * y[1] === y[0] * x[1]; }
  return norm(a) === norm(q.a);
}
export const grade = (qs, answers) => qs.map((q, i) => ({ q: q.q, l: q.l, ok: right(q, answers[i]), given: answers[i] ?? null, why: q.why,
  answer: q.type === 'mcq' ? q.o[q.a] : q.type === 'match' ? q.o.map(p => p.join(' → ')).join(', ') : q.a }));
