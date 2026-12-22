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
setInterval(() => limits.reset(), 50).unref(); // all phones share one address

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

test('the same is found out at launch, with a slow keychain', async () => {
  for (const keychainMs of [0, 5, 10, 25]) {
    const [a, b, me] = [await makePhone(), await makePhone(), email()];
    await a.signUp(me);
    await a.addWithPhoto('cup');
    await a.synced();
    await b.signIn(me);
    await a.app.deleteAccount();
    const c = await b.reopen({ keychainMs });
    await c.until((x) => !x.user);
    await sleep(100);
    await c.signUp(email());
    await c.synced();
    assert.equal(c.words(), 'cup', `keychain ${keychainMs} ms`);
  }
});

test('words saved while signed out join whoever signs in next', async () => {
  const [p, anna, boris] = [await makePhone(), email(), email()];
  await p.signUp(anna);
  await p.addWithPhoto('cup');
  await p.synced();
  await p.app.leaveAccount();
  await p.addWithPhoto('pen');
  assert.equal(p.words(), 'cup+ pen+');
  await p.signUp(boris);
  await p.synced();
  assert.equal(p.words(), 'pen+', 'the words of Anna are not his');
  await p.app.leaveAccount();
  await p.signIn(anna);
  await p.synced();
  assert.equal(p.words(), 'cup+');
  await p.app.leaveAccount();
  await p.add('box');
  await p.signIn(anna);
  await p.synced();
  const other = await makePhone();
  await other.signIn(anna);
  await other.synced();
  assert.equal(other.words(), 'box cup');
});

test('the account was deleted while this phone was signed out: its words join the new account', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.signUp(me);
  await a.addWithPhoto('cup');
  await a.synced();
  await a.app.leaveAccount();
  await b.signIn(me);
  await b.app.deleteAccount();
  await a.add('pen');
  await a.signUp(me);
  await a.synced();
  assert.equal(a.words(), 'cup+ pen');
});

test('signing in does not wait for the question about the previous person', async () => {
  for (const answer of ['lost', 'slow']) {
    const [p, anna, boris] = [await makePhone(), email(), email()];
    await p.signUp(anna);
    await p.addWithPhoto('cup');
    await p.synced();
    await p.app.leaveAccount();
    const asks = (url) => url.includes('/account-gone');
    let release;
    if (answer === 'lost') p.loseAnswer = asks;
    else p.hold = (url) => asks(url) && new Promise((r) => { release = r; });
    p.signUp(boris);
    await p.until((a) => a.user && p.words() === ''); // the words of Anna are not shown to him
    await p.add('cup');
    await p.add('boat');
    p.app.clearAll();
    await p.add('pen');
    if (answer === 'slow') await p.until(() => release);
    p.loseAnswer = p.hold = null;
    release?.();
    await p.synced();
    assert.equal(p.words(), 'pen');
    await p.app.leaveAccount();
    await p.signIn(anna);
    await p.synced();
    assert.equal(p.words(), 'cup+', `the answer is ${answer}`);
  }
});

test('the answer about the deleted account comes later: the words still join the new one', async () => {
  const [a, b, me] = [await makePhone(), await makePhone(), email()];
  await a.signUp(me);
  await a.addWithPhoto('cup');
  await a.add('box');
  await a.synced();
  await a.app.leaveAccount();
  await b.signIn(me);
  await b.app.deleteAccount();
  a.loseAnswer = (url) => url.includes('/account-gone');
  await a.signUp(me);
  await a.until((x) => x.syncState === 'failed');
  await a.add('box'); // the person gives up and starts again
  const c = await a.reopen();
  await c.synced();
  assert.equal(c.words(), 'box cup+');
  const other = await makePhone();
  await other.signIn(me);
  await other.synced();
  assert.equal(other.words(), 'box cup');
});

test('the words of a deleted account do not get lost with the account that was to take them', async () => {
  for (const end of ['deletes it', 'signs out', 'is deleted elsewhere']) {
    const [p, other, first, second] = [await makePhone(), await makePhone(), email(), email()];
    await p.signUp(first);
    await p.addWithPhoto('cup');
    await p.synced();
    await p.app.leaveAccount();
    await other.signIn(first);
    await other.app.deleteAccount();
    p.loseAnswer = (url) => url.includes('/account-gone');
    await p.signUp(second);
    await p.until((a) => a.syncState === 'failed');
    if (end === 'deletes it') await p.app.deleteAccount();
    else await p.app.leaveAccount();
    if (end === 'is deleted elsewhere') {
      await other.signIn(second);
      await other.app.deleteAccount();
    }
    p.loseAnswer = null;
    await p.signUp(email());
    await p.synced();
    assert.equal(p.words(), 'cup+', `the second account: ${end}`);
  }
});

test('what was put aside is not read again: deleted words do not come back', async () => {
  for (const closeAfter of [2, 4, 6, 8, 10, 12]) {
    const [p, anna, boris] = [await makePhone(), email(), email()];
    await p.signUp(boris);
    await p.add('old');
    await p.add('keep');
    await p.synced();
    await p.app.leaveAccount();
    p.loseAnswer = (url) => url.includes('/account-gone');
    await p.signUp(anna);
    await p.until((a) => a.syncState === 'failed');
    await p.app.leaveAccount();
    await sleep(30);
    p.writes = 0;
    p.closeAfter = closeAfter;
    const done = p.signIn(boris).catch(() => {});
    await Promise.race([p.until(() => p.closed), done.then(() => sleep(60))]);
    const q = await p.reopen();
    if (!q.app.user) await q.signIn(boris);
    await q.synced();
    q.app.deleteWord(q.app.words.find((w) => w.word === 'old').id);
    await sleep(10);
    await q.synced();
    await q.app.leaveAccount();
    const other = await makePhone();
    await other.signIn(boris);
    await other.app.deleteAccount();
    await q.signIn(anna);
    await q.synced();
    assert.equal(q.words(), 'keep', `closed after write ${closeAfter}`);
  }
});

test('no room on the disk at sign-in: the words of the previous person cannot be erased by mistake', async () => {
  const [p, anna] = [await makePhone(), email()];
  await p.signUp(anna);
  await p.add('cup');
  await p.synced();
  await p.app.leaveAccount();
  p.diskFull = true;
  await p.signUp(email());
  assert.equal(p.app.syncState, 'failed');
  p.app.clearAll();
  p.diskFull = false;
  await p.add('pen');
  await p.synced();
  assert.equal(p.words(), 'pen');
  await p.app.leaveAccount();
  await p.signIn(anna);
  await p.synced();
  assert.equal(p.words(), 'cup');
});

// Every write to the disk may be the last one
async function closedAtAnyMoment(prepare, act, check) {
  const total = await (async () => {
    const p = await prepare();
    p.writes = 0;
    await act(p);
    await sleep(60);
    return p.writes;
  })();
  assert.ok(total > 3);
  await Promise.all(Array.from({ length: total }, async (_, i) => {
    const p = await prepare();
    p.writes = 0;
    p.closeAfter = i + 1;
    const done = act(p).catch(() => {});
    await Promise.race([p.until(() => p.closed), done.then(() => sleep(60))]); // the number of writes varies a little
    const q = await p.reopen();
    await sleep(60);
    await check(q, p, `closed after write ${i + 1} of ${total}`);
  }));
}

test('the app is closed while accounts are being switched: nobody loses or gains a word', async () => {
  await closedAtAnyMoment(
    async () => {
      const p = await makePhone();
      p.boris = email();
      p.anna = email();
      const other = await makePhone();
      await other.signUp(p.boris);
      await other.add('his');
      await other.synced();
      await p.signUp(p.anna);
      await p.addWithPhoto('cup');
      await p.synced();
      p.offline = true;
      await p.addWithPhoto('unsent');
      await p.until((a) => a.syncState === 'failed');
      p.offline = false;
      await p.app.leaveAccount();
      await sleep(30);
      return p;
    },
    (p) => p.signIn(p.boris),
    async (q, { anna, boris }, when) => {
      if (!q.app.user) await q.signIn(boris);
      await q.synced();
      assert.equal(q.words(), 'his', when);
      await q.app.leaveAccount();
      await q.signIn(anna);
      await q.synced();
      assert.equal(q.words(), 'cup+ unsent+', when);
    }
  );
});

test('the app is closed during two sign-ins in a row: the profile and the session are of one person', async () => {
  const moments = [1, 2, 3, 4].flatMap((a) => [1, 2, 3, 4].map((b) => [a, b]));
  const slow = { keychainMs: 10 }; // the keychain and the disk do not wait for each other
  await Promise.all(moments.map(async ([first, second]) => {
    const [o, anna, boris] = [await makePhone(), email(), email()];
    await o.signUp(anna);
    await o.app.leaveAccount();
    await o.signUp(boris);
    let p = await makePhone(slow);
    for (const [who, closeAfter] of [[anna, first], [boris, second]]) {
      p.writes = 0;
      p.closeAfter = closeAfter;
      p.signIn(who).catch(() => {});
      await p.until(() => p.closed);
      p = await p.reopen();
      await sleep(60);
      assert.ok(!p.app.user || p.app.user.email === who, `closed after writes ${first} and ${second}`);
      if (p.app.user && who === anna) await p.app.leaveAccount();
    }
    if (!p.app.user) await p.signIn(boris);
    await p.add('cup');
    await p.synced();
    const other = await makePhone();
    await other.signIn(anna);
    await other.synced();
    assert.equal(other.words(), '', `closed after writes ${first} and ${second}`);
  }));
});

test('the app is closed while the first person comes back after a deleted account', async () => {
  await closedAtAnyMoment(
    async () => {
      const p = await makePhone();
      p.anna = email();
      await p.signUp(p.anna);
      await p.addWithPhoto('cup');
      await p.synced();
      await p.app.leaveAccount();
      await p.signUp(email());
      await p.add('left');
      await p.app.deleteAccount();
      await sleep(30);
      return p;
    },
    (p) => p.signIn(p.anna),
    async (q, { anna }, when) => {
      if (!q.app.user) await q.signIn(anna);
      await q.synced();
      assert.equal(q.words(), 'cup+ left', when);
      const other = await makePhone();
      await other.signIn(anna);
      await other.synced();
      assert.equal(other.words(), 'cup left', when);
    }
  );
});

test('the app is closed while the words of a deleted account join another one', async () => {
  await closedAtAnyMoment(
    async () => {
      const [p, other] = [await makePhone(), await makePhone()];
      p.anna = email();
      p.boris = email();
      await other.signUp(p.boris);
      await other.add('his');
      await other.add('cup');
      await other.synced();
      await p.signUp(p.anna);
      await p.addWithPhoto('cup');
      await p.addWithPhoto('pen');
      await p.synced();
      await p.app.leaveAccount();
      await other.app.leaveAccount();
      await other.signIn(p.anna);
      await other.app.deleteAccount();
      await sleep(30);
      return p;
    },
    (p) => p.signIn(p.boris),
    async (q, { boris }, when) => {
      if (!q.app.user) await q.signIn(boris);
      await q.synced();
      assert.equal(q.words(), 'cup+ his pen+', when);
      const other = await makePhone();
      await other.signIn(boris);
      await other.synced();
      assert.equal(other.words(), 'cup his pen', when);
    }
  );
});

test('the app is closed while the account is being deleted: the words stay', async () => {
  await closedAtAnyMoment(
    async () => {
      const p = await makePhone();
      await p.signUp(email());
      await p.addWithPhoto('cup');
      await p.synced();
      await sleep(30);
      return p;
    },
    (p) => p.app.deleteAccount(),
    async (q, _, when) => {
      await q.until((a) => !a.user);
      await q.signUp(email());
      await q.synced();
      assert.equal(q.words(), 'cup+', when);
    }
  );
});

test('the answer to an old sync comes after "sign out, erase, sign in": everything comes back', async () => {
  const [p, me] = [await makePhone(), email()];
  await p.signUp(me);
  await p.add('a1');
  await p.synced();
  const now = Date.now;
  Date.now = () => now() + 3600000; // the server repeats what is younger than a minute
  try {
    let release;
    p.hold = (url) => url.endsWith('/sync') && new Promise((r) => { release = r; });
    await p.add('a2');
    await p.until(() => release);
    p.hold = null;
    await p.app.leaveAccount();
    p.app.clearAll();
    await p.signIn(me);
    release();
    await sleep(50);
    await p.add('a3');
    await p.synced();
    assert.equal(p.words(), 'a1 a2 a3');
  } finally {
    Date.now = now;
  }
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

test('a parent approves the purchase while our server is down: Pro turns on a minute later', async () => {
  const p = await makePhone();
  p.app.openPaywall('info');
  p.offline = true;
  p.approve(plan());
  await sleep(20);
  assert.equal(p.app.pro, false);
  p.offline = false;
  p.minute();
  await p.until((a) => a.pro && !a.paywall);
});

test('the paid period ends while the app is open: a renewal is noticed at once', async () => {
  const p = await makePhone();
  const first = plan({ until: Date.now() + 150, trial: false });
  p.store.next = first;
  await p.app.buy(first.productId);
  await p.until((a) => a.pro);
  const t = JSON.parse(first.purchaseToken);
  p.store.owned = [plan({ id: t.id, trial: false })]; // renewed, but the phone has not been told
  await sleep(200);
  p.minute();
  await p.until((a) => a.sub.until > Date.now());
  assert.equal(p.app.pro, true);
});

test('scans made with Pro count on the day it ends: no free scan is promised in vain', async () => {
  const p = await makePhone();
  p.store.next = plan({ until: Date.now() + 700 });
  await p.app.buy('com.marik.lingualens.pro.year');
  await p.until((a) => a.pro);
  for (let i = 0; i < 5; i++) {
    assert.equal(await p.app.recognize({ uri: 'file:///cache/a.jpg', width: 3, height: 4 }), true);
  }
  p.store.owned = [];
  await sleep(700);
  p.minute();
  await p.until((a) => !a.pro);
  assert.equal(p.app.scansLeft, 0);
  assert.equal(p.app.guardScan(), false);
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
  p.offline = false;
  const { mutate } = store;
  store.mutate = () => Promise.reject(new Error('firestore'));
  const answer = await p.app.restore();
  store.mutate = mutate;
  assert.equal(answer, 'errGeneric', 'our failure is not blamed on the App Store');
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
