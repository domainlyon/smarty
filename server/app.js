import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { hashPass, checkPass, newToken, hashToken, limiter } from './auth.js';
import { SUBJECTS, LESSONS, COUNTRIES } from './content.js';
import { makeQuiz, publicView, grade } from './quiz.js';
import { AIError } from './ai.js';

const PUB = new URL('../public/', import.meta.url).pathname;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const LANGS = ['fr', 'ar', 'en'], MODES = ['explain', 'homework', 'practice', 'exam', 'talk', 'again', 'teach'];
const AVATARS = ['🦊', '🐼', '🦁', '🐰', '🦉', '🐬', '🦄', '🐯'];
// Room decorations unlock by level.
const ROOM = [['🪴', 1], ['🛏️', 1], ['📚', 2], ['🖼️', 2], ['🔭', 3], ['🎸', 4], ['🐠', 5], ['🚀', 6], ['🏰', 8]];
class Http extends Error { constructor(status, code) { super(code); this.status = status; } }
const bad = c => { throw new Http(400, c); };
const text = (v, max, code) => { v = typeof v === 'string' ? v.trim() : ''; if (!v || v.length > max) bad(code); return v; };
const int = (v, lo, hi, code) => Number.isInteger(v) && v >= lo && v <= hi ? v : bad(code);
const one = (v, arr, code) => arr.includes(v) ? v : bad(code);
const day = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const levelOf = xp => Math.floor(xp / 100) + 1;

export function createApp({ db, ai }) {
  const get = (s, ...a) => db.prepare(s).get(...a), all = (s, ...a) => db.prepare(s).all(...a), run = (s, ...a) => db.prepare(s).run(...a);
  const award = (c, kind, ref, xp) => { run('INSERT INTO events(child_id,kind,ref,xp,day,at) VALUES(?,?,?,?,?,?)', c, kind, ref, xp, day(), Date.now()); if (xp) run('UPDATE children SET xp=xp+? WHERE id=?', xp, c); return xp; };
  const today = (c, kind) => get('SELECT COUNT(*) n FROM events WHERE child_id=? AND kind=? AND day=?', c, kind, day()).n;
  const weakOf = c => { const n = {}; for (const r of all('SELECT weak FROM quizzes WHERE child_id=? AND correct IS NOT NULL ORDER BY id DESC LIMIT 10', c)) for (const w of JSON.parse(r.weak)) n[w] = (n[w] ?? 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); };
  const mastery = c => all('SELECT subject, SUM(correct) c, SUM(total) t, COUNT(*) n FROM quizzes WHERE child_id=? AND correct IS NOT NULL GROUP BY subject', c).map(r => ({ subject: r.subject, pct: Math.round(100 * r.c / r.t), quizzes: r.n }));
  const usedToday = c => get('SELECT minutes FROM usage WHERE child_id=? AND day=?', c, day())?.minutes ?? 0;
  const session = (res, parent, child) => { const t = newToken(); run('DELETE FROM sessions WHERE expires<?', Date.now()); run('INSERT INTO sessions VALUES(?,?,?,?)', hashToken(t), parent, child, Date.now() + 7 * 864e5);
    res.setHeader('Set-Cookie', `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.COOKIE_SECURE === '1' ? '; Secure' : ''}`); };

  function stats(c) {
    const days = new Set(all('SELECT DISTINCT day FROM events WHERE child_id=?', c).map(r => r.day));
    let streak = 0, d = new Date(); d.setHours(12); if (!days.has(day(d))) d.setDate(d.getDate() - 1);
    while (days.has(day(d))) { streak++; d.setDate(d.getDate() - 1); }
    const n = Object.fromEntries(all('SELECT kind, COUNT(*) n FROM events WHERE child_id=? GROUP BY kind', c).map(r => [r.kind, r.n]));
    const lessons = all("SELECT DISTINCT ref FROM events WHERE child_id=? AND kind='lesson'", c).map(r => r.ref);
    const perfect = get('SELECT COUNT(*) n FROM quizzes WHERE child_id=? AND correct=total', c).n;
    const week = get('SELECT COUNT(*) n FROM quizzes WHERE child_id=? AND correct IS NOT NULL AND at>?', c, Date.now() - 7 * 864e5).n;
    return { streak, lessons, counts: n, mastery: mastery(c), weak: weakOf(c), used: usedToday(c), week,
      missions: ['lesson', 'quiz', 'play'].map(k => ({ k, done: today(c, k) > 0 })),
      badges: { first: lessons.length >= 1, scholar: lessons.length >= 8, quiz5: (n.quiz ?? 0) >= 5, perfect: perfect >= 1, streak3: streak >= 3, creator: (n.create ?? 0) >= 3, coder: (n.code ?? 0) >= 1, reader: (n.read ?? 0) >= 1, brain: (n.play ?? 0) >= 5 } };
  }
  const profile = c => { const { pass, parent_id, ...k } = c; return { ...k, room: JSON.parse(k.room), level: levelOf(k.xp) }; };
  const image = b => { const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b ?? ''); return m ? { type: m[1], data: m[2] } : bad('bad_image'); };
  const aiGate = c => { if (!c.allow_ai) throw new Http(403, 'ai_off'); if (ai.live && today(c.id, 'ai') >= 60) throw new Http(429, 'ai_limit'); };
  const own = (table, id, c) => get(`SELECT * FROM ${table} WHERE id=? AND child_id=?`, Number(id), c) ?? (() => { throw new Http(404, 'not_found'); })();
  const mine = (id, p) => get('SELECT * FROM children WHERE id=? AND parent_id=?', Number(id), p) ?? (() => { throw new Http(404, 'not_found'); })();
  const addChild = (p, b) => {
    const name = text(b.name, 30, 'bad_name'), u = text(b.username, 20, 'bad_username').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) bad('bad_username');
    if (typeof b.password !== 'string' || b.password.length < 6 || b.password.length > 100) bad('bad_child_password');
    if (get('SELECT 1 FROM children WHERE username=?', u)) throw new Http(409, 'username_taken');
    return run('INSERT INTO children(parent_id,username,pass,name,lang) VALUES(?,?,?,?,?)', p, u, hashPass(b.password), name, LANGS.includes(b.lang) ? b.lang : 'fr').lastInsertRowid;
  };

  // [method, pattern, role, handler]. Roles: any, parent, child. Child routes obey the daily limit unless marked free.
  const routes = [
    ['GET', /^\/api\/me$/, 'any', ({ s, child }) => ({ role: child ? 'child' : s ? 'parent' : null, ai: ai.live, ...(child && { child: profile(child), stats: stats(child.id), avatars: AVATARS, decor: ROOM, locked: usedToday(child.id) >= child.daily_minutes }) })],
    ['GET', /^\/api\/content$/, 'any', () => ({ subjects: SUBJECTS, lessons: LESSONS, countries: COUNTRIES })],
    ['POST', /^\/api\/signup$/, 'any', ({ b, res }) => {
      const email = text(b.email, 200, 'bad_email').toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('bad_email');
      if (typeof b.password !== 'string' || b.password.length < 10 || b.password.length > 100) bad('bad_password');
      if (b.consent !== true) bad('need_consent');
      if (get('SELECT 1 FROM parents WHERE email=?', email)) throw new Http(409, 'email_taken');
      db.exec('BEGIN'); let p; try { p = run('INSERT INTO parents(email,pass,created) VALUES(?,?,?)', email, hashPass(b.password), Date.now()).lastInsertRowid; addChild(p, b.child ?? {}); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
      session(res, p, null); return { role: 'parent' }; }],
    ['POST', /^\/api\/login$/, 'any', ({ b, res }) => {
      const id = text(b.id, 200, 'bad_login').toLowerCase(), pw = typeof b.password === 'string' ? b.password.slice(0, 100) : '';
      if (limiter.blocked(id)) throw new Http(429, 'too_many');
      const parent = id.includes('@'), u = get(parent ? 'SELECT * FROM parents WHERE email=?' : 'SELECT * FROM children WHERE username=?', id);
      if (!u || !checkPass(pw, u.pass)) { limiter.fail(id); throw new Http(401, 'bad_login'); }
      limiter.ok(id); session(res, parent ? u.id : u.parent_id, parent ? null : u.id); return { role: parent ? 'parent' : 'child' }; }],
    ['POST', /^\/api\/logout$/, 'any', ({ s, res }) => { if (s) run('DELETE FROM sessions WHERE token=?', s.token); res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'); return {}; }],

    ['POST', /^\/api\/ping$/, 'child', ({ child: c }) => { const now = Date.now(), u = get('SELECT * FROM usage WHERE child_id=? AND day=?', c.id, day());
      if (!u) run('INSERT INTO usage VALUES(?,?,1,?)', c.id, day(), now); else if (now - u.last > 55e3) run('UPDATE usage SET minutes=minutes+1,last=? WHERE child_id=? AND day=?', now, c.id, day());
      return { locked: usedToday(c.id) >= c.daily_minutes }; }, 'free'],
    ['PATCH', /^\/api\/profile$/, 'child', ({ child: c, b }) => {
      if (b.lang) run('UPDATE children SET lang=? WHERE id=?', one(b.lang, LANGS, 'bad_lang'), c.id);
      if (b.avatar) run('UPDATE children SET avatar=? WHERE id=?', one(b.avatar, AVATARS, 'bad_avatar'), c.id);
      if (b.room) { if (!Array.isArray(b.room) || !b.room.every(r => ROOM.some(([e, l]) => e === r && l <= levelOf(c.xp)))) bad('locked_item'); run('UPDATE children SET room=? WHERE id=?', JSON.stringify([...new Set(b.room)]), c.id); }
      return {}; }, 'free'],
    ['POST', /^\/api\/lesson\/(\w+)$/, 'child', ({ child: c, m }) => { if (!LESSONS.some(l => l.id === m[1])) throw new Http(404, 'not_found');
      const seen = get("SELECT 1 FROM events WHERE child_id=? AND kind='lesson' AND ref=?", c.id, m[1]); return { xp: award(c.id, 'lesson', m[1], seen ? 0 : 20) }; }],
    ['POST', /^\/api\/quiz$/, 'child', async ({ child: c, b }) => {
      const subject = one(b.subject, SUBJECTS.map(s => s.id), 'bad_subject'), count = int(b.count, 3, 15, 'bad_count');
      let level = int(b.level, 0, 3, 'bad_level');
      if (!level) { const r = get('SELECT AVG(100.0*correct/total) p FROM (SELECT correct,total FROM quizzes WHERE child_id=? AND subject=? AND correct IS NOT NULL ORDER BY id DESC LIMIT 5)', c.id, subject).p; level = r === null || r < 50 ? 1 : r < 80 ? 2 : 3; }
      let qs, source = 'library';
      if (b.custom) { aiGate(c); if (!ai.live) throw new Http(503, 'needs_ai'); award(c.id, 'ai', 'quiz', 0); qs = await ai.quiz({ topic: text(b.custom, 100, 'bad_topic'), subject, level, count, lang: c.lang }); source = 'ai'; }
      else qs = makeQuiz({ subject, topic: b.topic || null, level, count, lang: c.lang });
      if (!qs.length) bad('bad_topic');
      const id = run('INSERT INTO quizzes(child_id,subject,level,source,questions,total,at) VALUES(?,?,?,?,?,?,?)', c.id, subject, level, source, JSON.stringify(qs), qs.length, Date.now()).lastInsertRowid;
      return { id, level, source, questions: publicView(qs) }; }],
    ['POST', /^\/api\/quiz\/(\d+)$/, 'child', ({ child: c, b, m }) => { const q = own('quizzes', m[1], c.id); if (q.correct !== null) throw new Http(409, 'already_done');
      if (!Array.isArray(b.answers) || b.answers.length > q.total) bad('bad_answers');
      const results = grade(JSON.parse(q.questions), b.answers), correct = results.filter(r => r.ok).length, weak = [...new Set(results.filter(r => !r.ok).map(r => r.l))];
      run('UPDATE quizzes SET correct=?,weak=? WHERE id=?', correct, JSON.stringify(weak), q.id);
      return { correct, total: q.total, results, weak, xp: award(c.id, 'quiz', q.subject, correct * (3 + 2 * q.level)) }; }],
    ['GET', /^\/api\/tutor$/, 'child', ({ child: c, url }) => ({ messages: all('SELECT role,text FROM (SELECT * FROM messages WHERE child_id=? AND mode=? ORDER BY id DESC LIMIT 40) ORDER BY id', c.id, one(url.searchParams.get('mode'), MODES, 'bad_mode')) })],
    ['POST', /^\/api\/tutor$/, 'child', async ({ child: c, b }) => { aiGate(c); const mode = one(b.mode, MODES, 'bad_mode'), msg = text(b.text, 2000, 'bad_text'), img = b.image ? image(b.image) : null;
      const history = all('SELECT role,text FROM (SELECT * FROM messages WHERE child_id=? AND mode=? ORDER BY id DESC LIMIT 20) ORDER BY id', c.id, mode).map(r => ({ role: r.role, content: r.text }));
      award(c.id, 'ai', mode, 0); const reply = await ai.chat({ mode, history, text: msg, img, lang: c.lang, weak: weakOf(c.id) });
      const ins = db.prepare('INSERT INTO messages(child_id,mode,role,text,at) VALUES(?,?,?,?,?)'); ins.run(c.id, mode, 'user', (img ? '📷 ' : '') + msg, Date.now()); ins.run(c.id, mode, 'assistant', reply, Date.now());
      return { reply, live: ai.live }; }],
    ['DELETE', /^\/api\/tutor$/, 'child', ({ child: c, url }) => { run('DELETE FROM messages WHERE child_id=? AND mode=?', c.id, one(url.searchParams.get('mode'), MODES, 'bad_mode')); return {}; }],
    ['POST', /^\/api\/photo$/, 'child', async ({ child: c, b }) => { aiGate(c); const img = image(b.image); if (!ai.live) throw new Http(503, 'needs_ai'); award(c.id, 'ai', 'photo', 0); return ai.lesson({ img, lang: c.lang }); }],
    ['POST', /^\/api\/activity$/, 'child', ({ child: c, b }) => { const kind = one(b.kind, ['play', 'read', 'code', 'grow', 'discover', 'vocab', 'focus'], 'bad_kind'); if (kind === 'play' && !c.allow_games) throw new Http(403, 'games_off');
      return { xp: award(c.id, kind, text(b.ref, 40, 'bad_ref'), today(c.id, kind) < 5 ? 10 : 0) }; }],
    ['GET', /^\/api\/tasks$/, 'child', ({ child: c }) => { const now = new Date(day()).getTime();
      return { tasks: all('SELECT * FROM tasks WHERE child_id=?', c.id).map(t => { const d = Math.round((new Date(t.due) - now) / 864e5); return { ...t, days: d, score: (t.done ? 1000 : 0) + d - (t.kind === 'exam' ? 3 : 0) }; }).sort((a, b) => a.score - b.score) }; }],
    ['POST', /^\/api\/tasks$/, 'child', ({ child: c, b }) => { const due = /^\d{4}-\d\d-\d\d$/.test(b.due ?? '') && !isNaN(new Date(b.due)) ? b.due : bad('bad_date'), title = text(b.title, 120, 'bad_title'), kind = one(b.kind, ['homework', 'exam', 'revision'], 'bad_kind');
      run('INSERT INTO tasks(child_id,title,kind,due) VALUES(?,?,?,?)', c.id, title, kind, due);
      if (kind === 'exam') for (const n of [1, 3]) { const t = new Date(due + 'T12:00'); t.setDate(t.getDate() - n); if (day(t) >= day()) run("INSERT INTO tasks(child_id,title,kind,due) VALUES(?,?,'revision',?)", c.id, title, day(t)); }
      return {}; }],
    ['PATCH', /^\/api\/tasks\/(\d+)$/, 'child', ({ child: c, m }) => { const t = own('tasks', m[1], c.id); run('UPDATE tasks SET done=1-done WHERE id=?', t.id); const paid = get("SELECT 1 FROM events WHERE child_id=? AND kind='task' AND ref=?", c.id, String(t.id)); return { xp: !t.done && !paid ? award(c.id, 'task', String(t.id), 10) : 0 }; }],
    ['DELETE', /^\/api\/tasks\/(\d+)$/, 'child', ({ child: c, m }) => { run('DELETE FROM tasks WHERE id=?', own('tasks', m[1], c.id).id); return {}; }],
    ['GET', /^\/api\/items$/, 'child', ({ child: c, url }) => ({ items: all('SELECT * FROM items WHERE child_id=? AND kind=? ORDER BY id DESC LIMIT 60', c.id, url.searchParams.get('kind')) })],
    ['POST', /^\/api\/items$/, 'child', ({ child: c, b }) => { const kind = one(b.kind, ['journal', 'goal', 'book', 'story', 'drawing', 'word', 'grow'], 'bad_kind');
      if (get('SELECT COUNT(*) n FROM items WHERE child_id=?', c.id).n >= 500) bad('too_many_items');
      const body = kind === 'goal' ? '' : text(b.body, kind === 'drawing' ? 6e5 : 8000, 'bad_text'); if (kind === 'drawing') image(body);
      run('INSERT INTO items(child_id,kind,title,body,at) VALUES(?,?,?,?,?)', c.id, kind, text(b.title, 120, 'bad_title'), body, Date.now());
      const ev = ['story', 'drawing'].includes(kind) ? 'create' : kind; return { xp: award(c.id, ev, kind, today(c.id, ev) < 3 ? 10 : 0) }; }],
    ['DELETE', /^\/api\/items\/(\d+)$/, 'child', ({ child: c, m }) => { run('DELETE FROM items WHERE id=?', own('items', m[1], c.id).id); return {}; }],

    ['GET', /^\/api\/parent$/, 'parent', ({ s }) => ({ ai: ai.live, children: all('SELECT * FROM children WHERE parent_id=?', s.parent_id).map(c => ({ ...profile(c), stats: stats(c.id),
      minutes: Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - 6 + i); return { day: day(d), n: get('SELECT minutes FROM usage WHERE child_id=? AND day=?', c.id, day(d))?.minutes ?? 0 }; }),
      quizzes: all('SELECT subject,level,correct,total,at FROM quizzes WHERE child_id=? AND correct IS NOT NULL ORDER BY id DESC LIMIT 10', c.id) })) })],
    ['POST', /^\/api\/parent\/children$/, 'parent', ({ s, b }) => ({ id: addChild(s.parent_id, b) })],
    ['PATCH', /^\/api\/parent\/children\/(\d+)$/, 'parent', ({ s, b, m }) => { const c = mine(m[1], s.parent_id);
      run('UPDATE children SET daily_minutes=?,allow_ai=?,allow_games=? WHERE id=?', int(b.daily_minutes, 5, 600, 'bad_minutes'), b.allow_ai ? 1 : 0, b.allow_games ? 1 : 0, c.id);
      if (b.password) { if (String(b.password).length < 6) bad('bad_child_password'); run('UPDATE children SET pass=? WHERE id=?', hashPass(String(b.password)), c.id); run('DELETE FROM sessions WHERE child_id=?', c.id); } return {}; }],
    ['GET', /^\/api\/parent\/children\/(\d+)\/export$/, 'parent', ({ s, m, res }) => { const c = mine(m[1], s.parent_id); res.setHeader('Content-Disposition', 'attachment; filename="smarty-export.json"');
      return { profile: profile(c), ...Object.fromEntries(['events', 'quizzes', 'messages', 'tasks', 'items', 'usage'].map(t => [t, all(`SELECT * FROM ${t} WHERE child_id=?`, c.id)])) }; }],
    ['DELETE', /^\/api\/parent\/children\/(\d+)$/, 'parent', ({ s, m }) => { run('DELETE FROM children WHERE id=?', mine(m[1], s.parent_id).id); return {}; }],
  ];

  async function body(req) {
    if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new Http(415, 'json_only');
    const parts = []; let n = 0; for await (const p of req) { if ((n += p.length) > 7e6) throw new Http(413, 'too_large'); parts.push(p); }
    try { const v = JSON.parse(Buffer.concat(parts).toString() || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {} bad('bad_json');
  }
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), send = (st, o) => { res.writeHead(st, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      if (!url.pathname.startsWith('/api/')) {
        const p = normalize(decodeURIComponent(url.pathname)), f = join(PUB, p === '/' ? 'index.html' : p); if (!f.startsWith(PUB)) throw new Http(404, 'not_found');
        const data = await readFile(f).catch(() => { throw new Http(404, 'not_found'); }); res.writeHead(200, { 'Content-Type': MIME[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }); return res.end(data);
      }
      const hit = routes.find(r => r[0] === req.method && r[1].test(url.pathname)); if (!hit) throw new Http(404, 'not_found');
      const tok = /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1], s = tok && get('SELECT * FROM sessions WHERE token=? AND expires>?', hashToken(tok), Date.now());
      const child = s?.child_id ? get('SELECT * FROM children WHERE id=?', s.child_id) : null, [, re, role, fn, free] = hit;
      if (role === 'child' && !child) throw new Http(401, 'login'); if (role === 'parent' && (!s || child)) throw new Http(s ? 403 : 401, 'login');
      if (role === 'child' && !free && usedToday(child.id) >= child.daily_minutes) throw new Http(423, 'time_up');
      send(200, await fn({ s, child, res, url, m: re.exec(url.pathname), b: req.method === 'GET' ? {} : await body(req) }));
    } catch (e) {
      if (e instanceof Http) return send(e.status, { error: e.message });
      if (e instanceof AIError) return send(503, { error: e.message });
      if (e instanceof URIError) return send(400, { error: 'bad_url' });
      console.error('[error]', req.method, url.pathname, e); send(500, { error: 'server' });
    }
  });
}
