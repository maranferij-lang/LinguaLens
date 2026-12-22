const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, start, stop, signUp } = require('./helpers');

before(start);
after(stop);

const W = (id, over = {}) => ({ id, word: id, translation: 't', lang: 'en', addedAt: 1000, updatedAt: 1000, srs: { box: 0, due: 0, reps: 0, correct: 0 }, ...over });
const sync = (u, body) => api('POST', '/sync', { token: u.token, body }).then((r) => r.data);
const all = async (u) => (await sync(u, {})).words;

test('a second phone gets the whole dictionary', async () => {
  const u = await signUp();
  await sync(u, { words: [W('a'), W('b')], stats: { quizzes: 3 }, activity: { '2026-07-01': 4 } });
  const r = await sync(u, {});
  assert.deepEqual(r.words.map((w) => w.id).sort(), ['a', 'b']);
  assert.equal(r.stats.quizzes, 3);
  assert.equal(r.activity['2026-07-01'], 4);
});

test('the later edit wins, whatever the order of arrival', async () => {
  const u = await signUp();
  await sync(u, { words: [W('a', { updatedAt: 3000, srs: { box: 3, due: 9, reps: 5, correct: 5 } })] });
  await sync(u, { words: [W('a', { updatedAt: 2000 })] });
  assert.equal((await all(u))[0].srs.box, 3);
});

test('a deleted word does not come back from an old phone, a later edit does', async () => {
  const u = await signUp();
  await sync(u, { words: [W('a')] });
  await sync(u, { deleted: { a: 5000 } });
  await sync(u, { words: [W('a', { updatedAt: 4000 })] });
  assert.equal((await all(u)).length, 0);
  assert.deepEqual((await sync(u, { since: 1 })).deleted, ['a']);
  await sync(u, { words: [W('a', { updatedAt: 6000 })] });
  assert.equal((await all(u)).length, 1);
});

test('only changes come back, and users do not see each other', async () => {
  const a = await signUp();
  const b = await signUp();
  const r = await sync(a, { words: [W('a')] });
  const later = await sync(a, { since: r.now + 120000 });
  assert.deepEqual(later.words, []);
  assert.deepEqual(await all(b), []);
});

test('counters never go down, garbage is dropped', async () => {
  const u = await signUp();
  await sync(u, { stats: { quizzes: 5 }, activity: { x: 1 } });
  const r = await sync(u, { stats: { quizzes: 2, __proto__: 9, bad: 'x' }, words: [null, 5, { id: '../x', word: 'a' }, { id: 'ok' }, W('__proto__')] });
  assert.equal(r.stats.quizzes, 5);
  assert.deepEqual(r.activity, {});
  assert.deepEqual(r.words, []);
});

test('a large dictionary survives', async () => {
  const u = await signUp();
  const words = Array.from({ length: 900 }, (_, i) => W('w' + i));
  await sync(u, { words });
  assert.equal((await all(u)).length, 900);
});
