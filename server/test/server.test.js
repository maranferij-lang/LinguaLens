const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { api, start, stop, signUp, fake, CARD, JPEG, limits } = require('./helpers');
const env = require('../env');
const quota = require('../quota');
const store = require('../store');

const DEV = (n) => 'device-' + String(n).padStart(12, '0');
const scan = (o, body = {}) => api('POST', '/scan', { ...o, body: { image: JPEG, lang: 'en', nativeLang: 'uk', ...body } });

before(start);
after(stop);
beforeEach(() => {
  limits.reset();
  fake.answer = () => CARD;
  fake.status = 200;
});

test('sign-up, sign-in and wrong passwords', async () => {
  const u = await signUp('Anna@Example.com ');
  assert.equal(u.status, 200);
  assert.equal(u.user.email, 'anna@example.com');
  assert.equal(u.user.pass, undefined);
  assert.equal((await signUp('anna@example.com')).status, 409);
  const login = (password) => api('POST', '/auth/login', { body: { email: 'anna@example.com', password } });
  assert.equal((await login('password1')).status, 200);
  assert.equal((await login('nope')).status, 401);
  assert.equal((await api('POST', '/auth/login', { body: 'null' })).status, 400);
  assert.equal((await api('POST', '/auth/register', { body: { email: 'z@z.co', password: 'short' } })).data.error, 'WEAK_PASSWORD');
});

test('simultaneous sign-ups with one email create one account', async () => {
  const rs = await Promise.all(Array.from({ length: 5 }, () => signUp('race@example.com')));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409, 409, 409]);
});

test('password guessing is stopped per email', async () => {
  await signUp('victim@example.com');
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await api('POST', '/auth/login', { body: { email: 'victim@example.com', password: 'bad' + i } })).status);
  assert.deepEqual(codes.slice(9), [401, 429, 429]);
});

test('password reset ends old sessions and the code works once', async () => {
  const u = await signUp('forgot@example.com');
  assert.equal((await api('POST', '/auth/forgot', { body: { email: 'nobody@example.com' } })).status, 200);
  const before = fake.mails.length;
  await api('POST', '/auth/forgot', { body: { email: u.email } });
  assert.equal(fake.mails.length, before + 1);
  const code = fake.mails.at(-1).text.match(/\d{6}/)[0];
  const reset = (c) => api('POST', '/auth/reset', { body: { email: u.email, code: c, password: 'newpassword' } });
  assert.equal((await reset(code === '000000' ? '000001' : '000000')).data.error, 'BAD_CODE');
  const ok = await reset(code);
  assert.equal(ok.status, 200);
  assert.equal((await reset(code)).data.error, 'BAD_CODE');
  assert.equal((await api('GET', '/me', { token: u.token })).status, 401);
  assert.equal((await api('GET', '/me', { token: ok.data.token })).status, 200);
});

test('a reset code dies after five wrong tries', async () => {
  const u = await signUp();
  await api('POST', '/auth/forgot', { body: { email: u.email } });
  const code = fake.mails.at(-1).text.match(/\d{6}/)[0];
  const wrong = code === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) await api('POST', '/auth/reset', { body: { email: u.email, code: wrong, password: 'newpassword' } });
  assert.equal((await api('POST', '/auth/reset', { body: { email: u.email, code, password: 'newpassword' } })).status, 400);
});

test('scan returns a card and counts the free quota', async () => {
  const day = new Date().toISOString().slice(0, 10);
  for (const left of [4, 3, 2, 1, 0]) {
    const r = await scan({ device: DEV(1) }, { day });
    assert.equal(r.status, 200);
    assert.equal(r.data.scansLeft, left);
    assert.equal(r.data.word, 'mug');
  }
  const calls = fake.aiCalls;
  const denied = await scan({ device: DEV(1) }, { day });
  assert.deepEqual([denied.status, denied.data.error], [402, 'SCAN_LIMIT']);
  assert.equal(fake.aiCalls, calls, 'a refused scan must not cost an AI call');
  assert.equal((await scan({ device: DEV(2) })).status, 200);
});

test('parallel scans cannot slip past the quota', async () => {
  const rs = await Promise.all(Array.from({ length: 12 }, () => scan({ device: DEV(3) })));
  assert.equal(rs.filter((r) => r.status === 200).length, 5);
});

test('an invented date does not give a fresh quota', async () => {
  for (let i = 0; i < 5; i++) await scan({ device: DEV(4) });
  assert.equal((await scan({ device: DEV(4) }, { day: '2031-01-01' })).status, 402);
});

test('failed and empty scans are not charged', async () => {
  fake.answer = () => ({ word: 'Unknown' });
  for (let i = 0; i < 7; i++) assert.equal((await scan({ device: DEV(5) })).status, 422);
  fake.status = 400;
  assert.equal((await scan({ device: DEV(5) })).status, 502);
  fake.status = 200;
  fake.answer = () => CARD;
  assert.equal((await scan({ device: DEV(5) })).data.scansLeft, 4);
});

test('scan access and input checks', async () => {
  assert.equal((await scan({ device: DEV(6), app: '' })).status, 401);
  assert.equal((await scan({})).status, 401);
  assert.equal((await scan({ device: DEV(6), token: 'broken.token' })).data.error, 'UNAUTHORIZED');
  assert.equal((await scan({ device: DEV(6) }, { image: 'hello' })).data.error, 'BAD_IMAGE');
  const big = await scan({ device: DEV(6) }, { image: '/9j/' + 'A'.repeat(5 * 1024 * 1024) });
  assert.deepEqual([big.status, big.data.error], [413, 'TOO_LARGE']);
});

test('strange model answers never reach the app', async () => {
  fake.answer = () => ({ ...CARD, ipa: { a: 1 }, example: ['x'], box: [1, 2], outline: 'zzz' });
  const r = await scan({ device: DEV(7) });
  assert.deepEqual([r.data.ipa, r.data.example, r.data.box, r.data.outline], ['', '', null, null]);
  fake.answer = () => ({ word: { x: 1 } });
  assert.equal((await scan({ device: DEV(7) })).status, 502);
});

test('word of the day follows the local date, for guests too', async () => {
  const from = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const r = await api('GET', `/word-of-day?days=3&lang=de&native=uk&from=${from}`, { device: DEV(8) });
  assert.equal(r.status, 200);
  assert.equal(r.data.words.length, 3);
  assert.equal(r.data.words[0].date, from);
  assert.equal(new Set(r.data.words.map((w) => w.source)).size, 3);
  const calls = fake.aiCalls;
  await api('GET', `/word-of-day?days=3&lang=de&native=uk&from=${from}`, { device: DEV(8) });
  assert.equal(fake.aiCalls, calls, 'translations are cached');
  fake.status = 400;
  assert.equal((await api('GET', '/word-of-day?days=2&lang=fr&native=pl', { device: DEV(9) })).status, 503);
});

test('profile and complete account deletion', async () => {
  const u = await signUp();
  const p = await api('PATCH', '/me', { token: u.token, body: { name: 'New', avatar: 'think' } });
  assert.deepEqual([p.data.user.name, p.data.user.avatar], ['New', 'think']);
  await api('POST', '/sync', { token: u.token, body: { words: [{ id: 'a1', word: 'mug', updatedAt: 5 }] } });
  assert.equal((await api('DELETE', '/me', { token: u.token })).status, 200);
  assert.equal((await api('GET', '/me', { token: u.token })).status, 401);
  const db = JSON.stringify(await collect());
  assert.ok(!db.includes(u.user.id) && !db.includes(u.email));
  assert.equal((await signUp(u.email)).status, 200, 'the email is free again');
});
async function collect() {
  const out = [];
  for (const c of ['users', 'emails', 'vault', 'subs', 'resets']) for await (const d of store.list(c)) out.push(d);
  return out;
}

test('a deleted account is not confused with an ended session', async () => {
  const u = await signUp();
  await api('DELETE', '/me', { token: u.token });
  assert.equal((await api('GET', '/me', { token: u.token })).data.error, 'ACCOUNT_GONE');
  assert.equal((await scan({ token: u.token, device: DEV(10) })).data.error, 'ACCOUNT_GONE');
});

test('a deletion that failed halfway can be repeated and does not lock the email', async () => {
  const u = await signUp();
  const { del } = store;
  store.del = (c, id) => (c === 'emails' ? Promise.reject(new Error('storage')) : del(c, id));
  assert.equal((await api('DELETE', '/me', { token: u.token })).status, 500);
  store.del = del;
  assert.equal((await api('DELETE', '/me', { token: u.token })).status, 200);
  assert.equal((await signUp(u.email)).status, 200);
});

test('an email claimed by a failed sign-up is free again after a minute', async () => {
  const u = await signUp();
  await store.del('users', u.user.id);
  assert.equal((await signUp(u.email)).status, 409, 'it may be a sign-up in progress');
  await store.mutate('emails', (await emailDoc(u.user.id)).id, (d) => ({ ...d, at: 1 }));
  assert.equal((await signUp(u.email)).status, 200);
});
async function emailDoc(uid) {
  for await (const d of store.list('emails')) if (d.data.uid === uid) return d;
}

test('a sync during the deletion leaves nothing behind', async () => {
  const { get, mutate } = store;
  const slow = (f) => async (...a) => (await new Promise((r) => setTimeout(r, Math.random() * 8)), f(...a));
  store.get = slow(get);
  store.mutate = slow(mutate);
  const ids = [];
  await Promise.all(Array.from({ length: 12 }, async (_, i) => {
    const u = await signUp();
    ids.push(u.user.id);
    const sync = api('POST', '/sync', { token: u.token, body: { words: [{ id: 'a1', word: 'mug', updatedAt: 5 }], stats: { scans: 1 } } });
    await new Promise((r) => setTimeout(r, i * 3));
    await api('DELETE', '/me', { token: u.token });
    await sync;
  }));
  Object.assign(store, { get, mutate });
  const db = JSON.stringify(await collect());
  assert.deepEqual(ids.filter((id) => db.includes(id)), []);
});

test('free scans leave a part of the daily budget to subscribers', async () => {
  const all = 'all_' + new Date().toISOString().slice(0, 10);
  const { n: before } = (await store.get('quota', all)) || { n: 0 };
  const max = env.MAX_SCANS_PER_DAY;
  env.MAX_SCANS_PER_DAY = 100;
  await store.put('quota', all, { n: 70 });
  assert.deepEqual((await scan({ device: DEV(11) })).data.error, 'BUSY');
  assert.equal((await store.get('quota', all)).n, 70, 'refused scans do not eat the reserve');
  assert.equal((await quota.take('u_pro', quota.utcDay(), true)).denied, undefined);
  await store.put('quota', all, { n: 100 });
  assert.equal((await quota.take('u_pro', quota.utcDay(), true)).denied, 'BUSY');
  env.MAX_SCANS_PER_DAY = max;
  await store.put('quota', all, { n: before });
  assert.equal((await scan({ device: DEV(11) })).data.scansLeft, 4, 'and are not charged');
});

test('a storage failure while counting does not cost a scan', async () => {
  const { incr } = store;
  store.incr = (c, id, f) => (id.startsWith('all_') ? Promise.reject(new Error('storage')) : incr(c, id, f));
  assert.equal((await scan({ device: DEV(12) })).status, 500);
  store.incr = incr;
  assert.equal((await scan({ device: DEV(12) })).data.scansLeft, 4);
});

test('new word translations have a daily ceiling too', async () => {
  const max = env.MAX_WORDS_PER_DAY;
  env.MAX_WORDS_PER_DAY = 0;
  const calls = fake.aiCalls;
  assert.equal((await api('GET', '/word-of-day?days=2&lang=it&native=pl', { device: DEV(13) })).status, 503);
  assert.equal(fake.aiCalls, calls);
  // an outage does not use the day up
  await store.put('quota', 'wod_' + quota.utcDay(), { n: 0 });
  env.MAX_WORDS_PER_DAY = 2;
  fake.status = 503;
  for (let i = 0; i < 3; i++) assert.equal((await api('GET', '/word-of-day?days=2&lang=it&native=pl', { device: DEV(13) })).status, 503);
  fake.status = 200;
  assert.equal((await api('GET', '/word-of-day?days=2&lang=it&native=pl', { device: DEV(13) })).data.words.length, 2);
  env.MAX_WORDS_PER_DAY = max;
});

test('turning statistics off erases them', async () => {
  const send = () => api('POST', '/events', { device: DEV(14), body: { events: [{ name: 'open', day: quota.utcDay() }] } });
  const count = async () => { let n = 0; for await (const d of store.list('devices')) n += d ? 1 : 0; return n; };
  const before = await count();
  assert.equal((await send()).status, 200);
  assert.equal(await count(), before + 1);
  assert.equal((await api('DELETE', '/events', { device: DEV(14) })).status, 200);
  assert.equal(await count(), before);
  assert.equal((await api('DELETE', '/events', {})).status, 401);
});

test('legal pages, admin access, unknown routes', async () => {
  const p = await api('GET', '/privacy?lang=uk');
  assert.match(p.data, /Політика приватності/);
  assert.match((await api('GET', '/support')).data, /help@example\.com/);
  assert.match((await api('GET', '/terms')).data, /auto-renewing/);
  assert.equal((await api('GET', '/admin/kpi')).status, 401);
  for (const u of ['/constructor', '/__proto__', '/nope', '//']) assert.equal((await api('GET', u)).status, 404);
  assert.equal((await api('GET', '/health?x=1')).status, 200);
});
