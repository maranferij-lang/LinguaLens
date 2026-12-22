const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, start, stop } = require('./helpers');
const { compute } = require('../kpi');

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

test('events are stored without identifiers and show up in the report', async () => {
  const day = new Date().toISOString().slice(0, 10);
  const device = 'device-events-0001';
  const events = [{ name: 'open', day }, { name: 'scan_ok', day, ms: 1800 }, { name: 'save', day }, { name: 'hacked', day }, { name: 'open', day: 'x' }];
  assert.equal((await api('POST', '/events', { device, body: { events, version: '1.0.0' } })).status, 200);
  assert.equal((await api('POST', '/events', { device, app: 'wrong', body: { events } })).status, 401);
  const { data } = await api('GET', '/admin/kpi', { token: 'admin-token' });
  assert.equal(data.installs, 1);
  assert.equal(data.activation, 100);
  assert.equal(data.scan_ms.p50, 1800);
  for await (const d of require('../store').list('devices')) assert.ok(!d.id.includes('events'));
});
