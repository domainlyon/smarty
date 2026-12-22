import test from 'node:test'; import assert from 'node:assert/strict'; import { analyse, findSums, checkSum } from '../public/page.js';
test('finds sums, ignores dates and times', () => {
  const f = t => findSums(t).map(s => s.a); assert.deepEqual(f('47 + 38 = \n12 x 5 = \n56 : 7 = \n90 - 45 ='), [85, 60, 8, 45]);
  assert.deepEqual(f('La guerre de 1914-1918 commence à 10:30.'), []); assert.deepEqual(f('3x + 5 = 20'), [5]); assert.deepEqual(f('20% de 60'), [12]); assert.deepEqual(f('2,5 + 1,5 ='), [4]);
  const s = findSums('1/4 + 1/4 =')[0]; assert.ok(checkSum(s, '1/2') && checkSum(s, '0,5') && !checkSum(s, '1/0'));
});
test('recognises topics and builds revision from the text', () => {
  const r = analyse('Le cœur est un organe qui pompe le sang. Les poumons apportent de l\'oxygène au sang. Le cerveau commande tout le corps humain. Le squelette soutient les muscles du corps.');
  assert.equal(r.topics[0], 'body'); assert.ok(r.key.length >= 3 && r.blanks.length >= 2); for (const b of r.blanks) { assert.ok(b.o.includes(b.a)); assert.ok(b.q.includes('_____')); }
  assert.equal(analyse('تدور الكواكب حول الشمس. المشتري أكبر كوكب في النظام الشمسي.').topics[0], 'solar'); assert.deepEqual(analyse('Bonjour tout le monde').topics, []);
  assert.equal(analyse('Le corps humain\n\nLe cœur est un organe qui pompe.').key[0], 'Le cœur est un organe qui pompe.');
});
