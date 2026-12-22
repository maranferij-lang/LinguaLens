// Whole stories: two phones, two people, a lost connection. They run the real app state against
// the real server, because every bug that lost words lived between the two.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, beforeEach, test } from 'node:test';
import { makePhone, sleep } from './phone.mjs';

const require = createRequire(import.meta.url);
const { start, stop, limits } = require('../server/test/helpers.js');
const store = require('../server/store.js');
// Apple's signature has its own tests. Here a "signed transaction" is plain JSON.
require('../server/apple.js').verifyTransaction = (jws) => JSON.parse(jws);

before(async () => {
  process.env.EXPO_PUBLIC_API_URL = await start();
  process.env.EXPO_PUBLIC_APP_TOKEN = 'app-token';
});
after(async () => {
  await stop();
  setTimeout(() => process.exit(), 100).unref(); // timers of the phones
});
beforeEach(() => limits.reset());

let n = 0;
const email = () => `app${++n}@example.com`;
const devices = async () => {
  let k = 0;
  for await (const d of store.list('devices')) k += d ? 1 : 0;
  return k;
};

test('words travel between two phones of one person', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.addWithPhoto('cup'); // still a guest
  await a.signUp(me);
  await a.add('pen');
  await a.synced();
  await b.signIn(me);
  assert.equal(b.words(), 'cup pen', 'the photo stays on its phone');
  b.app.reviewWord(b.id('cup'), true);
  b.app.deleteWord(b.id('pen'));
  await b.synced();
  await a.add('box');
  await a.synced();
  assert.equal(a.words(), 'box cup+');
  assert.equal(a.app.words.find((w) => w.word === 'cup').srs.reps, 1);
});

test('the account was deleted on another phone: the words stay and join a new account', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.signUp(me);
  await a.add('cup');
  await a.synced();
  await b.signIn(me);
  await a.app.deleteAccount();
  assert.equal(a.words(), 'cup');
  await b.add('lamp');
  await b.until((x) => !x.user);
  assert.match(b.alerts.at(-1), /акаунт видалено/);
  await b.signUp(me);
  await b.synced();
  assert.equal(b.words(), 'cup lamp');
});

test('the answer to a deletion was lost: the second try finishes it, the words stay', async () => {
  const [a, me] = [await makePhone(), email()];
  await a.signUp(me);
  await a.add('cup');
  await a.synced();
  a.loseAnswer = (_, o) => o.method === 'DELETE';
  await assert.rejects(a.app.deleteAccount(), { code: 'OFFLINE' });
  a.loseAnswer = null;
  await a.app.deleteAccount();
  await sleep(20);
  assert.deepEqual([a.app.user, a.alerts.length, a.words()], [null, 0, 'cup']);
  await a.signUp(me);
  assert.equal(a.words(), 'cup');
});

test('two people, one phone: everybody gets back their own words, stickers and achievements', async () => {
  const [p, anna, boris] = [await makePhone(), email(), email()];
  await p.signUp(anna);
  await p.addWithPhoto('cup');
  await p.synced();
  p.app.quizDone(true);
  p.offline = true;
  await p.addWithPhoto('unsent');
  await p.until((a) => a.syncState === 'failed');
  p.offline = false;
  await p.app.leaveAccount();
  await p.signUp(boris);
  assert.equal(p.words(), '');
  for (let i = 0; i < 10; i++) await p.add('b' + i);
  await p.synced();
  await sleep(20);
  assert.equal(p.app.achievements.find((a) => a.id === 'quiz_perfect').unlocked, false);
  await p.app.leaveAccount();
  await p.signIn(anna);
  await p.synced();
  assert.equal(p.words(), 'cup+ unsent+');
  assert.equal(p.files.size, 2);
  assert.equal(p.app.achievements.find((a) => a.id === 'words_10').unlocked, false);
  assert.equal(p.app.achievements.find((a) => a.id === 'quiz_perfect').unlocked, true);
});

test('the other person deleted their account: the first one still gets everything back', async () => {
  const [p, anna] = [await makePhone(), email()];
  await p.signUp(anna);
  await p.addWithPhoto('cup');
  await p.synced();
  await p.app.leaveAccount();
  await p.signUp(email());
  await p.add('cup');
  await p.add('left');
  await p.app.deleteAccount();
  await p.signIn(anna);
  await p.synced();
  assert.equal(p.words(), 'cup+ left');
  assert.deepEqual(Object.keys(p.disk).filter((k) => k.includes('vault')), []);
});

test('erasing the phone while signed out does not touch the account', async () => {
  const [p, own, anna, boris] = [await makePhone(), await makePhone(), email(), email()];
  await p.signUp(anna);
  await p.add('cup');
  await p.synced();
  await p.app.leaveAccount();
  p.app.clearAll();
  assert.equal((await sleep(20), p.words()), '');
  await p.signUp(boris); // somebody else in between
  await p.app.leaveAccount();
  await p.signIn(anna);
  await own.signIn(anna);
  assert.deepEqual([p.words(), own.words()], ['cup', 'cup']);
  // signed in, it does
  p.app.clearAll();
  await p.synced();
  await own.add('pen');
  await own.synced();
  assert.equal(own.words(), 'pen');
});

test('one word saved twice becomes one card on every phone, with its photo and progress', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.signUp(me);
  await b.signIn(me);
  a.offline = b.offline = true;
  await a.addWithPhoto('cup');
  await b.addWithPhoto('Cup');
  b.app.reviewWord(b.id('Cup'), true);
  a.offline = b.offline = false;
  for (const p of [a, b, a, b, a]) {
    await p.add('w' + ++n); // any change starts a sync
    await p.synced();
  }
  const card = (p) => p.app.words.filter((w) => w.word.toLowerCase() === 'cup');
  assert.deepEqual([card(a).length, card(b).length], [1, 1]);
  assert.equal(card(a)[0].id, card(b)[0].id);
  assert.deepEqual([card(a)[0].srs.reps, card(b)[0].srs.reps], [1, 1]);
  for (const p of [a, b]) assert.ok(p.files.has(card(p)[0].photo));
});

test('a word deleted on one phone and reviewed later on another survives on both', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.signUp(me);
  await a.add('cup');
  await a.synced();
  await b.signIn(me);
  b.offline = true;
  b.app.deleteWord(b.id('cup'));
  await sleep(10);
  a.app.reviewWord(a.id('cup'), true);
  await a.synced();
  b.offline = false;
  await b.add('pen');
  await b.synced();
  assert.equal(b.words(), 'cup pen');
});

test('statistics turned off: nothing more is sent and the server forgets the rest', async () => {
  const p = await makePhone();
  const before = await devices();
  await p.add('cup');
  await sleep(80);
  assert.equal(await devices(), before + 1);
  p.offline = true;
  p.app.setAnalytics(false);
  await p.add('pen');
  await sleep(80);
  p.offline = false;
  p.sent.length = 0;
  p.app.setAnalytics(true); // the erasing did not get through: it goes first now
  await sleep(20);
  p.app.quizDone(false);
  await sleep(120);
  const events = p.sent.filter((r) => r.url.endsWith('/events'));
  assert.deepEqual(events.map((r) => [r.method, r.body?.events.map((e) => e.name)]), [['DELETE', undefined], ['POST', ['quiz']]]);
  p.app.setAnalytics(false);
  await sleep(30);
  assert.equal(await devices(), before);
});

const plan = (more) => {
  const now = Date.now();
  const t = { id: 't' + ++n, productId: 'com.marik.lingualens.pro.year', boughtAt: now, signedAt: now, until: now + 7 * 86400000, trial: true, ...more };
  return { productId: t.productId, purchaseToken: JSON.stringify(t) };
};

test('paid while our server was down: never "not charged", and Pro turns on by itself', async () => {
  const p = await makePhone();
  p.store.next = plan();
  p.app.openPaywall('info');
  p.offline = true;
  assert.equal(await p.app.buy('com.marik.lingualens.pro.year'), 'buyUnconfirmed');
  assert.equal(await p.app.buy('com.marik.lingualens.pro.year'), 'buyUnconfirmed', 'the second tap');
  p.offline = false;
  p.minute();
  await p.until((a) => a.pro);
  assert.equal(p.app.paywall, null);
  assert.equal(await p.app.buy('com.marik.lingualens.pro.year'), 'ok');
  assert.equal(p.sent.flatMap((r) => r.body?.events || []).filter((e) => e.name === 'trial').length <= 1, true);
});

test('restoring works after the Apple ID window was closed', async () => {
  const p = await makePhone();
  p.store.syncFails = true;
  assert.equal(await p.app.restore(), 'restoredNone');
  p.store.owned.push(plan({ trial: false }));
  assert.equal(await p.app.restore(), 'restored');
  await p.until((a) => a.pro);
  p.offline = true;
  assert.equal(await p.app.restore(), 'errOffline');
});

test('the end of the trial is announced even if notifications were allowed after the purchase', async () => {
  const p = await makePhone();
  p.allowed = 'ask';
  p.store.next = plan();
  assert.equal(await p.app.buy('com.marik.lingualens.pro.year'), 'ok');
  await sleep(20);
  assert.equal(p.notifications.has('trial-end'), false);
  await p.app.setPush(true);
  await p.until(() => p.notifications.has('trial-end'));
});

test('data of version 1.0 opens', async () => {
  const old = { id: 'abc', word: 'cup', translation: 'x', lang: 'en', photo: 'file:///old/ImageManipulator/A.jpg', addedAt: 1e12, srs: { box: 1, due: 1, reps: 2, correct: 2 } };
  const p = await makePhone({
    disk: {
      ll_onboarded_v1: '1', ll_words_v1: JSON.stringify([old]), ll_activity_v1: '{"2026-01-01":3}', ll_stats_v1: '{"quizzes":2}',
      ll_settings_v1: JSON.stringify({ targetLang: 'en', nativeLang: 'uk', theme: 'graphite', wodEnabled: true, wodHour: 10 }),
      ll_sub_v1: '{"planId":"year","until":99999999999999}',
    },
  });
  assert.equal(p.words(), 'cup+');
  assert.equal(p.app.pro, false, 'the old local "subscription" is worth nothing');
  await p.signUp(email());
  await p.synced();
  assert.equal(p.words(), 'cup+');
});
