// Replaces the server in the single-file version: answers /api calls from localStorage.
// The parent code is a convenience, not real security: anyone using this browser can reach its storage.
import { SUBJECTS, LESSONS, COUNTRIES, AVATARS, ROOM } from '../server/content.js';
import { makeQuiz, publicView, grade } from '../server/quiz.js';
import { demo } from '../server/ai.js';
globalThis.SMARTY_LOCAL = true;
const KEY = 'smarty_v1', DAY = 864e5, I = { fr: 0, ar: 1, en: 2 };
let db = { seq: 1, pin: null, current: null, children: [] }, parent = false;
try { db = JSON.parse(localStorage.getItem(KEY)) ?? db; } catch (e) { console.warn('storage unavailable', e); }
const fail = (status, code) => { throw { status, code }; }, bad = c => fail(400, c);
const text = (v, max, c) => { v = typeof v === 'string' ? v.trim() : ''; return v && v.length <= max ? v : bad(c); };
const one = (v, a, c) => a.includes(v) ? v : bad(c), id = () => db.seq++;
const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ago = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return day(d); };
const levelOf = xp => Math.floor(xp / 100) + 1, used = c => c.usage[day()]?.n ?? 0;
const award = (c, kind, ref, xp) => { c.events.push({ kind, ref, xp, day: day() }); c.xp += xp; return xp; };
const today = (c, kind) => c.events.filter(e => e.kind === kind && e.day === day()).length;
const finished = c => c.quizzes.filter(q => q.correct !== null);
const newChild = b => { const c = { id: id(), name: text(b.name, 30, 'bad_name'), lang: I[b.lang] === undefined ? 'fr' : b.lang, avatar: '🦊', room: [], xp: 0, daily_minutes: 90, allow_ai: 1, allow_games: 1, events: [], quizzes: [], messages: [], tasks: [], items: [], usage: {} }; db.children.push(c); return c; };
const profile = c => { const { events, quizzes, messages, tasks, items, usage, ...p } = c; return { ...p, level: levelOf(c.xp) }; };
function stats(c) {
  const days = new Set(c.events.map(e => e.day)), counts = {}, w = {}, m = {}; let streak = 0, i = days.has(day()) ? 0 : 1; while (days.has(ago(i++))) streak++;
  c.events.forEach(e => { counts[e.kind] = (counts[e.kind] ?? 0) + 1; }); const qs = finished(c);
  qs.slice(-10).forEach(q => q.weak.forEach(x => { w[x] = (w[x] ?? 0) + 1; })); qs.forEach(q => { const s = m[q.subject] ??= { c: 0, t: 0, n: 0 }; s.c += q.correct; s.t += q.total; s.n++; });
  const lessons = [...new Set(c.events.filter(e => e.kind === 'lesson').map(e => e.ref))], n = k => counts[k] ?? 0;
  return { streak, lessons, counts, mastery: Object.entries(m).map(([subject, s]) => ({ subject, pct: Math.round(100 * s.c / s.t), quizzes: s.n })), weak: Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]), used: used(c), week: qs.filter(q => q.at > Date.now() - 7 * DAY).length,
    missions: ['lesson', 'quiz', 'play'].map(k => ({ k, done: today(c, k) > 0 })),
    badges: { first: lessons.length >= 1, scholar: lessons.length >= 8, quiz5: n('quiz') >= 5, perfect: qs.some(q => q.correct === q.total), streak3: streak >= 3, creator: n('create') >= 3, coder: n('code') >= 1, reader: n('read') >= 1, brain: n('play') >= 5 } };
}
const find = (a, i) => a.find(x => x.id === Number(i)) ?? fail(404, 'not_found'), drop = (a, i) => { a.splice(a.indexOf(find(a, i)), 1); return {}; };

async function handle(method, url, b) {
  const [, , a, x, y] = url.pathname.split('/'), key = `${method} ${a}`, c = parent ? null : db.children.find(k => k.id === db.current);
  if (key === 'GET content') return { subjects: SUBJECTS, lessons: LESSONS, countries: COUNTRIES };
  if (key === 'GET me') return { role: parent ? 'parent' : c ? 'child' : null, ai: false, profiles: db.children.map(k => ({ id: k.id, name: k.name, avatar: k.avatar })), ...(c && { child: profile(c), stats: stats(c), avatars: AVATARS, decor: ROOM, locked: used(c) >= c.daily_minutes }) };
  if (key === 'POST logout') { parent = false; db.current = null; return {}; }
  if (key === 'POST local') {
    if (x === 'start') { if (db.children.length) bad('not_found'); if (!/^\d{4,8}$/.test(b.pin ?? '')) bad('bad_pin'); db.current = newChild(b).id; db.pin = b.pin; }
    else if (x === 'child') db.current = find(db.children, b.id).id;
    else { if (b.pin !== db.pin) fail(401, 'wrong_pin'); parent = true; db.current = null; }
    return {};
  }
  if (a === 'parent') {
    if (!parent) fail(401, 'login');
    if (method === 'GET') return { ai: false, children: db.children.map(k => ({ ...profile(k), stats: stats(k), minutes: [6, 5, 4, 3, 2, 1, 0].map(n => ({ day: ago(n), n: k.usage[ago(n)]?.n ?? 0 })), quizzes: finished(k).slice(-10).reverse() })) };
    if (method === 'POST') return { id: newChild(b).id };
    if (method === 'DELETE') { drop(db.children, y); if (!db.children.length) { parent = false; db.pin = null; dispatchEvent(new Event('smarty-reload')); } return {}; }
    const k = find(db.children, y); if (!Number.isInteger(b.daily_minutes) || b.daily_minutes < 5 || b.daily_minutes > 600) bad('bad_minutes');
    k.daily_minutes = b.daily_minutes; k.allow_ai = b.allow_ai ? 1 : 0; k.allow_games = b.allow_games ? 1 : 0; return {};
  }
  if (!c) fail(401, 'login');
  if (key === 'POST ping') { const u = c.usage[day()] ??= { n: 1, last: Date.now() }; if (Date.now() - u.last > 55e3) { u.n++; u.last = Date.now(); } return { locked: used(c) >= c.daily_minutes }; }
  if (key === 'PATCH profile') { if (b.lang) c.lang = one(b.lang, Object.keys(I), 'bad_lang'); if (b.avatar) c.avatar = one(b.avatar, AVATARS, 'bad_avatar'); if (b.room) { if (!b.room.every(r => ROOM.some(([e, l]) => e === r && l <= levelOf(c.xp)))) bad('locked_item'); c.room = b.room; } return {}; }
  if (used(c) >= c.daily_minutes) fail(423, 'time_up');
  const mode = url.searchParams.get('mode'), kind = url.searchParams.get('kind');
  switch (key) {
    case 'POST lesson': if (!LESSONS.some(l => l.id === x)) fail(404, 'not_found'); return { xp: award(c, 'lesson', x, c.events.some(e => e.kind === 'lesson' && e.ref === x) ? 0 : 20) };
    case 'POST quiz': {
      if (x) { const q = find(c.quizzes, x); if (q.correct !== null) fail(409, 'already_done'); const results = grade(q.questions, b.answers); q.correct = results.filter(r => r.ok).length; q.weak = [...new Set(results.filter(r => !r.ok).map(r => r.l))]; delete q.questions; return { correct: q.correct, total: q.total, results, weak: q.weak, xp: award(c, 'quiz', q.subject, q.correct * (3 + 2 * q.level)) }; }
      let level = b.level; if (!level) { const p = finished(c).filter(q => q.subject === b.subject).slice(-5).map(q => 100 * q.correct / q.total), avg = p.reduce((s, v) => s + v, 0) / p.length; level = !p.length || avg < 50 ? 1 : avg < 80 ? 2 : 3; }
      const questions = makeQuiz({ subject: b.subject, topic: b.topic || null, level, count: b.count, lang: c.lang }); if (!questions.length) bad('bad_topic');
      c.quizzes = finished(c); const q = { id: id(), subject: b.subject, level, questions, total: questions.length, correct: null, weak: [], at: Date.now() }; c.quizzes.push(q); return { id: q.id, level, source: 'library', questions: publicView(questions) };
    }
    case 'GET tutor': return { messages: c.messages.filter(m => m.mode === mode).slice(-40) };
    case 'DELETE tutor': c.messages = c.messages.filter(m => m.mode !== mode); return {};
    case 'POST tutor': { if (!c.allow_ai) fail(403, 'ai_off'); const t = text(b.text, 2000, 'bad_text'), history = c.messages.filter(m => m.mode === b.mode).slice(-20).map(m => ({ role: m.role, content: m.text })); const reply = await demo.chat({ mode: b.mode, text: t, img: b.image, lang: c.lang, history }); c.messages.push({ mode: b.mode, role: 'user', text: t }, { mode: b.mode, role: 'assistant', text: reply }); c.messages = c.messages.slice(-300); return { reply, live: false }; }
    case 'POST photo': return fail(503, 'needs_ai');
    case 'POST activity': if (b.kind === 'play' && !c.allow_games) fail(403, 'games_off'); return { xp: award(c, b.kind, b.ref, today(c, b.kind) < 5 ? 10 : 0) };
    case 'GET tasks': return { tasks: c.tasks.map(t => { const d = Math.round((new Date(t.due) - new Date(day())) / DAY); return { ...t, days: d, score: (t.done ? 1000 : 0) + d - (t.kind === 'exam' ? 3 : 0) }; }).sort((p, q) => p.score - q.score) };
    case 'POST tasks': { const due = /^\d{4}-\d\d-\d\d$/.test(b.due ?? '') ? b.due : bad('bad_date'), title = text(b.title, 120, 'bad_title'), add = (k, d) => c.tasks.push({ id: id(), title, kind: k, due: d, done: 0 }); add(b.kind, due); if (b.kind === 'exam') for (const n of [1, 3]) { const t = new Date(due + 'T12:00'); t.setDate(t.getDate() - n); if (day(t) >= day()) add('revision', day(t)); } return {}; }
    case 'PATCH tasks': { const t = find(c.tasks, x), paid = c.events.some(e => e.kind === 'task' && e.ref === t.id); t.done = 1 - t.done; return { xp: t.done && !paid ? award(c, 'task', t.id, 10) : 0 }; }
    case 'DELETE tasks': return drop(c.tasks, x);
    case 'GET items': return { items: c.items.filter(i => i.kind === kind).reverse() };
    case 'POST items': { const it = { id: id(), kind: b.kind, title: text(b.title, 120, 'bad_title'), body: b.kind === 'goal' ? '' : text(b.body, b.kind === 'drawing' ? 6e5 : 8000, 'bad_text'), at: Date.now() }; c.items.push(it); const ev = ['story', 'drawing'].includes(b.kind) ? 'create' : b.kind; return { xp: award(c, ev, b.kind, today(c, ev) < 3 ? 10 : 0) }; }
    case 'DELETE items': return drop(c.items, x);
  }
  fail(404, 'not_found');
}
globalThis.fetch = async (path, o = {}) => {
  const before = JSON.stringify(db), reply = (status, d) => new Response(JSON.stringify(d), { status });
  try {
    const r = await handle(o.method ?? 'GET', new URL(path, 'http://smarty.local'), o.body ? JSON.parse(o.body) : {}), out = reply(200, r), after = JSON.stringify(db);
    if (after !== before) try { localStorage.setItem(KEY, after); } catch { db = JSON.parse(before); return reply(507, { error: 'storage_full' }); }
    return out;
  } catch (e) { if (e.status) return reply(e.status, { error: e.code }); console.error(e); return reply(500, { error: 'server' }); }
};
// The export link points to the server; here it is built in the page.
document.addEventListener('click', e => { const l = e.target.closest?.('a[download]'); if (!l || !l.pathname.endsWith('/export')) return; e.preventDefault(); if (!parent) return; const k = db.children.find(q => q.id === Number(l.pathname.split('/').at(-2))), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(k, null, 2)], { type: 'application/json' })); a.download = 'smarty-export.json'; a.click(); });
