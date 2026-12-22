// The production storage backend against a small in-memory imitation of the Firestore REST API.
// It checks our requests and conversions, not Google.
const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.NODE_ENV = 'test';
process.env.FIRESTORE_PROJECT = 'p';

const docs = new Map();
let version = 0;
const reply = (status, body) => new Response(JSON.stringify(body), { status });
global.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.hostname === 'metadata.google.internal') return reply(200, { access_token: 't', expires_in: 3600 });
  const name = decodeURIComponent(u.pathname.replace('/v1/', ''));
  const body = o.body && JSON.parse(o.body);
  if (name.endsWith(':commit')) {
    const w = body.writes[0];
    const d = docs.get(w.update.name) || { fields: {} };
    const transformResults = w.updateTransforms.map((t) => {
      const v = { integerValue: String(Number(d.fields[t.fieldPath]?.integerValue || 0) + Number(t.increment.integerValue)) };
      d.fields[t.fieldPath] = v;
      return v;
    });
    docs.set(w.update.name, { ...d, updateTime: 'v' + ++version });
    return reply(200, { writeResults: [{ transformResults }] });
  }
  if (name.endsWith(':runQuery')) {
    const f = body.structuredQuery.where.fieldFilter;
    const hit = [...docs].find(([n, d]) => n.includes(`/${body.structuredQuery.from[0].collectionId}/`) && JSON.stringify(d.fields[f.field.fieldPath]) === JSON.stringify(f.value));
    return reply(200, hit ? [{ document: { name: hit[0], ...hit[1] } }] : [{ readTime: 'x' }]);
  }
  const cur = docs.get(name);
  if (o.method === 'PATCH') {
    const exists = u.searchParams.get('currentDocument.exists');
    const time = u.searchParams.get('currentDocument.updateTime');
    if (exists === 'false' && cur) return reply(409, { error: { status: 'ALREADY_EXISTS' } });
    if (time && cur?.updateTime !== time) return reply(400, { error: { status: 'FAILED_PRECONDITION' } });
    docs.set(name, { fields: body.fields, updateTime: 'v' + ++version });
    return reply(200, {});
  }
  if (o.method === 'DELETE') return docs.delete(name), reply(200, {});
  return cur ? reply(200, { name, ...cur }) : reply(404, {});
};
const store = require('../store');

test('values survive the round trip', async () => {
  const v = { a: 'x', n: 5, f: 1.5, b: false, z: null, l: [1, 'q', [2]], o: { k: { m: 1 } } };
  await store.put('c', 'id 1/ї', v);
  assert.deepEqual(await store.get('c', 'id 1/ї'), v);
  assert.equal(await store.get('c', 'none'), null);
  assert.equal((await store.findBy('c', 'a', 'x')).n, 5);
  assert.equal(await store.findBy('c', 'a', 'y'), null);
});
test('create is exclusive, mutate loses no parallel writes, incr counts', async () => {
  assert.equal(await store.create('e', '1', { a: 1 }), true);
  assert.equal(await store.create('e', '1', { a: 2 }), false);
  await Promise.all([1, 2, 3].map(() => store.mutate('m', '1', (d) => ({ n: (d?.n || 0) + 1 }))));
  assert.equal((await store.get('m', '1')).n, 3);
  assert.deepEqual(await store.incr('q', '1', { n: 1 }), { n: 1 });
  assert.deepEqual(await store.incr('q', '1', { n: 1 }), { n: 2 });
});
