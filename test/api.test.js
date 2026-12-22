import test from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.js'; import { createApp } from '../server/app.js'; import { createAI } from '../server/ai.js'; import { makeQuiz, grade } from '../server/quiz.js';
import { SUBJECTS } from '../server/content.js';
delete process.env.ANTHROPIC_API_KEY;
const db = openDb(':memory:'), app = createApp({ db, ai: await createAI() }); await new Promise(r => app.listen(0, r)); const base = `http://localhost:${app.address().port}`; test.after(() => app.close());
const client = () => { let ck = ''; return async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', cookie: ck }, body: m === 'GET' ? undefined : JSON.stringify(b ?? {}) }); const c = r.headers.get('set-cookie'); if (c) ck = c.split(';')[0]; return { s: r.status, ...(await r.json()) }; }; };
const parent = client(), kid = client(), other = client();
const sign = (c, e, u) => c('POST', '/api/signup', { email: e, password: 'long-password', consent: true, child: { name: 'Test', username: u, password: 'secret1' } });
const solve = id => JSON.parse(db.prepare('SELECT questions FROM quizzes WHERE id=?').get(id).questions).map(q => q.type === 'match' ? q.o.map(p => p[1]) : q.a);

test('signup validates, login works, wrong password refused', async () => {
  assert.equal((await parent('POST', '/api/signup', { email: 'x' })).s, 400);
  assert.equal((await sign(parent, 'a@b.co', 'kid1')).s, 200); assert.equal((await sign(other, 'c@d.co', 'kid2')).s, 200);
  assert.equal((await kid('POST', '/api/login', { id: 'kid1', password: 'nope' })).s, 401);
  assert.equal((await kid('POST', '/api/login', { id: 'kid1', password: 'secret1' })).role, 'child');
});
test('child cannot reach parent API; parents are isolated from each other', async () => {
  assert.equal((await kid('GET', '/api/parent')).s, 403); assert.equal((await client()('GET', '/api/tasks')).s, 401);
  assert.equal((await other('DELETE', '/api/parent/children/1')).s, 404);
});
test('quiz hides answers, grades on the server, counts once', async () => {
  for (const { id: subject } of SUBJECTS) {
    const q = await kid('POST', '/api/quiz', { subject, level: 2, count: 5 }); assert.equal(q.s, 200); assert.ok(q.questions.length >= 4, subject);
    assert.ok(q.questions.every(x => !('a' in x) && !('why' in x)));
    const r = await kid('POST', `/api/quiz/${q.id}`, { answers: solve(q.id) }); assert.equal(r.correct, r.total, subject);
    assert.equal((await kid('POST', `/api/quiz/${q.id}`, { answers: [] })).s, 409);
  }
  const me = await kid('GET', '/api/me'); assert.ok(me.child.xp > 0); assert.equal(me.stats.streak, 1); assert.ok(me.stats.badges.perfect);
});
test('generated maths is self-consistent and equivalent fractions pass', () => {
  for (let i = 0; i < 200; i++) for (const level of [1, 2, 3]) for (const q of makeQuiz({ subject: 'math', level, count: 10, lang: 'fr' })) { assert.doesNotMatch(q.a, /NaN|undefined|-/); assert.ok(grade([q], [q.a])[0].ok); }
  assert.ok(grade([{ type: 'fill', frac: true, a: '1/2' }], ['2/4'])[0].ok); assert.ok(!grade([{ type: 'fill', frac: true, a: '1/2' }], ['0/0'])[0].ok);
});
test('demo tutor never pretends to be live AI and gives no homework answer', async () => {
  const r = await kid('POST', '/api/tutor', { mode: 'homework', text: '47 + 38' }); assert.equal(r.live, false); assert.ok(!r.reply.includes('85'));
  assert.equal((await kid('POST', '/api/photo', { image: 'data:image/png;base64,AAAA' })).error, 'needs_ai');
});
test('exam creates revision tasks; bad input refused', async () => {
  const d = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10); await kid('POST', '/api/tasks', { title: 'Maths', kind: 'exam', due: d });
  assert.equal((await kid('GET', '/api/tasks')).tasks.length, 3); assert.equal((await kid('POST', '/api/tasks', { title: '', kind: 'exam', due: d })).s, 400);
});
test('parent controls are enforced on the server', async () => {
  await parent('PATCH', '/api/parent/children/1', { daily_minutes: 5, allow_ai: false, allow_games: false });
  assert.equal((await kid('POST', '/api/tutor', { mode: 'explain', text: 'fractions' })).error, 'ai_off'); assert.equal((await kid('POST', '/api/activity', { kind: 'play', ref: 'memory' })).error, 'games_off');
  db.prepare("UPDATE usage SET minutes=99").run(); await kid('POST', '/api/ping'); db.prepare("UPDATE usage SET minutes=99").run();
  assert.equal((await kid('GET', '/api/tasks')).s, 423);
});
test('login locks after repeated failures; deleting a child erases data', async () => {
  const x = client(); for (let i = 0; i < 5; i++) await x('POST', '/api/login', { id: 'kid2', password: 'bad' }); assert.equal((await x('POST', '/api/login', { id: 'kid2', password: 'secret1' })).s, 429);
  await parent('DELETE', '/api/parent/children/1'); assert.equal(db.prepare('SELECT COUNT(*) n FROM events WHERE child_id=1').get().n, 0); assert.equal((await kid('GET', '/api/tasks')).s, 401);
});
