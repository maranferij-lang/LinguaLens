// A home-made certificate authority with the same structure as Apple's.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { api, start, stop } = require('./helpers');
const apple = require('../apple');
const subs = require('../subs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-ca-'));
const f = (n) => path.join(dir, n);
const ssl = (...a) => execFileSync('openssl', a, { stdio: 'pipe' });

function cert(name, issuer, ext) {
  ssl('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', f(name + '.key'));
  fs.writeFileSync(f(name + '.ext'), ext);
  ssl('req', '-new', '-key', f(name + '.key'), '-subj', '/CN=' + name, '-out', f(name + '.csr'));
  ssl('x509', '-req', '-in', f(name + '.csr'), '-days', '30', '-extfile', f(name + '.ext'), '-out', f(name + '.pem'),
    ...(issuer ? ['-CA', f(issuer + '.pem'), '-CAkey', f(issuer + '.key'), '-CAcreateserial'] : ['-signkey', f(name + '.key')]));
}
const CA = 'basicConstraints=critical,CA:TRUE\n';
const LEAF_OID = '1.2.840.113635.100.6.11.1=ASN1:NULL\n';
let ROOT;

before(async () => {
  cert('root', null, CA);
  cert('mid', 'root', CA + '1.2.840.113635.100.6.2.1=ASN1:NULL\n');
  cert('leaf', 'mid', LEAF_OID);
  cert('plain', 'mid', 'basicConstraints=CA:FALSE\n'); // issued by Apple, but not for receipts
  ROOT = new crypto.X509Certificate(fs.readFileSync(f('root.pem'))).fingerprint256;
  await start();
});
after(async () => {
  fs.rmSync(dir, { recursive: true, force: true });
  await stop();
});

function jws(payload, signer = 'leaf') {
  const x5c = [signer, 'mid', 'root'].map((n) => new crypto.X509Certificate(fs.readFileSync(f(n + '.pem'))).raw.toString('base64'));
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = b({ alg: 'ES256', x5c }) + '.' + b(payload);
  const sig = crypto.sign('sha256', Buffer.from(head), { key: fs.readFileSync(f(signer + '.key')), dsaEncoding: 'ieee-p1363' });
  return head + '.' + sig.toString('base64url');
}
const T = (o = {}) => ({
  bundleId: 'com.marik.lingualens', originalTransactionId: '100', productId: 'com.marik.lingualens.pro.year',
  expiresDate: Date.now() + 86400000, signedDate: Date.now(), environment: 'Sandbox', ...o,
});

test('a genuine transaction gives Pro', async () => {
  const r = await subs.submit('d_1', [jws(T({ offerDiscountType: 'FREE_TRIAL' }))], ROOT);
  assert.equal(r.pro, true);
  assert.equal(r.trial, true);
  assert.equal((await subs.status(['d_other'])).pro, false);
});

test('forgeries are rejected', () => {
  const good = jws(T());
  const [h, p, s] = good.split('.');
  const longer = Buffer.from(JSON.stringify(T({ expiresDate: Date.now() * 2 }))).toString('base64url');
  assert.throws(() => apple.verifyTransaction([h, longer, s].join('.'), ROOT), /bad signature/);
  assert.throws(() => apple.verifyTransaction(good), /untrusted root/, 'only the real Apple root by default');
  assert.throws(() => apple.verifyTransaction(jws(T(), 'plain'), ROOT), /wrong certificate purpose/);
  assert.throws(() => apple.verifyTransaction(jws(T({ bundleId: 'com.other' })), ROOT), /foreign bundle/);
  const none = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
  assert.throws(() => apple.verifyTransaction([none, p, ''].join('.'), ROOT));
});

test('expired and refunded subscriptions stop working', async () => {
  assert.equal((await subs.submit('d_2', [jws(T({ originalTransactionId: '200', expiresDate: Date.now() - 1000 }))], ROOT)).pro, false);
  const first = jws(T({ originalTransactionId: '300' }));
  await subs.submit('d_3', [first], ROOT);
  const refund = jws(T({ originalTransactionId: '300', revocationDate: Date.now(), signedDate: Date.now() + 1000 }));
  await subs.notification(jws({ signedDate: Date.now(), data: { signedTransactionInfo: refund } }), ROOT);
  assert.equal((await subs.status(['d_3'])).pro, false);
  assert.equal((await subs.submit('d_3', [first], ROOT)).verified, 1);
  assert.equal((await subs.status(['d_3'])).pro, false, 'an old signature does not undo a refund');
});

test('an earlier period never takes away the one that is paid now', async () => {
  const id = { originalTransactionId: '500' };
  const DAY = 86400000;
  const now = Date.now();
  const period = (from, o) => jws(T({ ...id, purchaseDate: now + from * DAY, expiresDate: now + (from + 30) * DAY, signedDate: now, ...o }));
  const pro = async () => (await subs.status(['d_5'])).pro;
  await subs.submit('d_5', [period(-1)], ROOT);
  await subs.submit('d_5', [period(-31, { signedDate: now + 1000 })], ROOT);
  assert.equal(await pro(), true, 'an expired renewal that was signed later');
  await subs.submit('d_5', [period(-61, { signedDate: now + 2000, revocationDate: now })], ROOT);
  assert.equal(await pro(), true, 'a refund of an earlier month');
  await subs.submit('d_5', [period(-1, { signedDate: now + 3000, revocationDate: now })], ROOT);
  assert.equal(await pro(), false, 'a refund of the current month');
  await subs.submit('d_5', [period(-1)], ROOT);
  assert.equal(await pro(), false, 'the old signature does not undo it');
  await subs.submit('d_5', [period(0, { purchaseDate: now })], ROOT);
  assert.equal(await pro(), true, 'a new purchase works');
});

test('the grace period survives a visit of the app and ends with it', async () => {
  const now = Date.now();
  const tx = (o) => jws(T({ originalTransactionId: '600', purchaseDate: now - 31 * 86400000, expiresDate: now - 1000, ...o }));
  await subs.submit('d_6', [tx()], ROOT);
  assert.equal((await subs.status(['d_6'])).pro, false);
  const renewal = jws({ gracePeriodExpiresDate: Date.now() + 86400000 });
  await subs.notification(jws({ data: { signedTransactionInfo: tx(), signedRenewalInfo: renewal } }), ROOT);
  assert.equal((await subs.status(['d_6'])).pro, true);
  await subs.submit('d_6', [tx({ signedDate: Date.now() + 1000 })], ROOT);
  assert.equal((await subs.status(['d_6'])).pro, true, 'the phone does not know about the grace period');
});

test('a shorter subscription of another Apple ID does not replace the longer one', async () => {
  const until = Date.now() + 300 * 86400000;
  await subs.submit('u_7', [jws(T({ originalTransactionId: '700', expiresDate: until }))], ROOT);
  const r = await subs.submit('u_7', [jws(T({ originalTransactionId: '701' }))], ROOT);
  assert.equal(r.until, until);
  assert.equal((await subs.status(['u_7'])).until, until);
});

test('one purchase cannot be shared without end', async () => {
  const t = jws(T({ originalTransactionId: '400' }));
  for (let i = 0; i < 8; i++) await subs.submit('d_share' + i, [t], ROOT);
  const pro = await Promise.all(Array.from({ length: 8 }, (_, i) => subs.status(['d_share' + i])));
  assert.equal(pro.filter((s) => s.pro).length, 6);
});

test('the HTTP endpoints do not trust the app', async () => {
  const device = 'device-apple-00001';
  const r = await api('POST', '/subscription', { device, body: { transactions: [jws(T()), 'junk', { pro: true }] } });
  assert.deepEqual([r.status, r.data.pro], [200, false]);
  assert.equal((await api('POST', '/appstore/notifications', { body: { signedPayload: jws({ data: {} }) } })).status, 400);
});
