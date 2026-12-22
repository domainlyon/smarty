import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
export const hashPass = p => { const s = randomBytes(16); return s.toString('hex') + ':' + scryptSync(p, s, 32).toString('hex'); };
export const checkPass = (p, h) => { const [s, k] = h.split(':'); return timingSafeEqual(scryptSync(p, Buffer.from(s, 'hex'), 32), Buffer.from(k, 'hex')); };
export const newToken = () => randomBytes(32).toString('hex');
export const hashToken = t => createHash('sha256').update(t).digest('hex');
// Locks a login name after 5 failures for 15 minutes.
const fails = new Map();
export const limiter = {
  blocked: k => { const f = fails.get(k); if (f && f.until < Date.now()) fails.delete(k); return (fails.get(k)?.n ?? 0) >= 5; },
  fail: k => { if (fails.size > 10000) fails.clear(); fails.set(k, { n: (fails.get(k)?.n ?? 0) + 1, until: Date.now() + 9e5 }); },
  ok: k => fails.delete(k),
};
