const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, start, stop } = require('./helpers');
const fs = require('node:fs');
const path = require('node:path');
const { compute, EVENTS } = require('../kpi');

before(start);
after(stop);

test('retention counts only installs that are old enough', () => {
  const r = compute(
    [
      { first: '2026-07-01', days: ['2026-07-01', '2026-07-02', '2026-07-08'], n: { open: 3, save: 1 }, on: { save: '2026-07-01' } },
      { first: '2026-07-01', days: ['2026-07-01'], n: { open: 1 }, on: {} },
      { first: '2026-07-10', days: ['2026-07-10'], n: { open: 1 }, on: {} }, // installed today
    ],
    '2026-07-10'
  );
  assert.deepEqual(r.retention.d1, { pct: 50, of: 2 });
  assert.deepEqual(r.retention.d7, { pct: 50, of: 2 });
  assert.deepEqual(r.retention.d30, { pct: null, of: 0 });
  assert.equal(r.activation, 33.3);
  assert.equal(r.dau, 1);
  assert.equal(r.wau, 2);
});

test('waves of installs are compared by their dates', () => {
  const wave = (first, back) => ({ first, days: [first, ...back], n: { open: 1 }, on: {} });
  const all = [wave('2027-01-04', ['2027-01-11']), wave('2027-01-31', []), wave('2027-02-01', []), wave('2027-02-02', [])];
  const d7 = (...dates) => compute(all, '2027-03-01', ...dates).retention.d7;
  assert.deepEqual(d7('2027-01-01', '2027-01-31'), { pct: 50, of: 2 });
  assert.deepEqual(d7('2027-02-01'), { pct: 0, of: 2 });
  assert.deepEqual(d7(), { pct: 25, of: 4 });
});

test('the server knows every event of the app', () => {
  const root = path.join(__dirname, '../..');
  const files = ['App.js', ...fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')).map((f) => 'src/' + f)];
  const sent = new Set(files.flatMap((f) => [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\btrack\('(\w+)'/g)].map((m) => m[1])));
  sent.add('scan_empty').add('scan_fail').add('trial').add('purchase'); // chosen by a condition
  assert.deepEqual([...sent].sort(), [...EVENTS].sort());
});

test('events are stored without identifiers and show up in the report', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const device = 'device-events-0001';
  const events = [{ name: 'open', day }, { name: 'scan_ok', day, ms: 1800 }, { name: 'save', day }, { name: 'save', day }, { name: 'save', day }, { name: 'ai_no', day }, { name: 'hacked', day }, { name: 'open', day: 'x' }];
  assert.equal((await api('POST', '/events', { device, body: { events, version: '1.0.0' } })).status, 200);
  assert.equal((await api('POST', '/events', { device, app: 'wrong', body: { events } })).status, 401);
  const { data } = await api('GET', '/admin/kpi', { token: 'admin-token' });
  assert.equal(data.installs, 1);
  assert.equal(data.activation, 100);
  assert.equal(data.scan_ms.p50, 1800);
  assert.deepEqual([data.saved_3_words, data.ai_refused, data.camera_refused], [100, 100, 0]);
  const old = await api('GET', '/admin/kpi?from=2020-01-01&to=2020-12-31', { token: 'admin-token' });
  assert.equal(old.data.installs, 0);
  for await (const d of require('../store').list('devices')) assert.ok(!d.id.includes('events'));
});
