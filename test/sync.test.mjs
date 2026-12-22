// Three phones do random things, with and without a connection, some with a wrong clock.
// In the end they must agree, and no word that nobody deleted may be missing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { applyResponse, hasWord, makePayload, tombstones, touch } from '../src/merge.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'll-sync-'));
process.env.NODE_ENV = 'test';
process.env.DATA_FILE = path.join(dir, 'data.json');
const { sync } = createRequire(import.meta.url)('../server/sync.js');

const realNow = Date.now;
let clock = 1.8e12;
Date.now = () => clock;
after(() => {
  Date.now = realNow;
  fs.rmSync(dir, { recursive: true, force: true });
});

const copy = (x) => JSON.parse(JSON.stringify(x));

async function story(seed) {
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = (a) => a[Math.floor(random() * a.length)];
  const account = 'u' + seed;
  const wrongClock = seed % 3 !== 0;
  const phones = [0, 1, 2].map(() => ({
    words: [], sync: { since: 0, deleted: {} }, skew: wrongClock ? Math.round((random() - 0.5) * 4e6) : 0,
  }));
  const added = new Set();
  const deleted = new Set();
  let ids = 0;

  function act(p) {
    clock += Math.floor(random() * 50000);
    const now = clock + p.skew;
    const what = random();
    const w = pick(p.words);
    if (what < 0.45 || !w) {
      const word = 'w' + Math.floor(random() * 12);
      if (hasWord(p.words, word, 'en')) return;
      const id = 'i' + ++ids;
      p.words = [...p.words, touch({ id, word, lang: 'en', addedAt: now, photo: id, srs: { box: 0, due: 0, reps: 0, correct: 0 } }, now)];
      added.add(word);
    } else if (what < 0.8) {
      p.words = p.words.map((x) => (x === w ? touch({ ...x, srs: { ...x.srs, reps: x.srs.reps + 1 } }, now) : x));
    } else {
      p.words = p.words.filter((x) => x !== w);
      p.sync = { ...p.sync, deleted: { ...p.sync.deleted, ...tombstones([w], now) } };
      deleted.add(w.word);
    }
  }
  async function connect(p, meanwhile) {
    const sent = copy(makePayload(p.words, p.sync, {}, {}));
    const answer = copy(await sync(account, sent));
    meanwhile?.();
    Object.assign(p, applyResponse(p.words, p.sync, sent, answer, clock + p.skew));
  }

  for (let i = 0; i < 60; i++) {
    act(pick(phones));
    if (random() > 0.35) continue;
    const p = pick(phones);
    clock += 1000;
    await connect(p, random() < 0.3 ? () => act(p) : null);
  }
  for (let round = 0; round < 6; round++) {
    for (const p of phones) {
      clock += 1000;
      await connect(p);
    }
  }

  const views = phones.map((p) => p.words.map((w) => `${w.word} ${w.id} ${w.srs.reps}`).sort());
  assert.deepEqual(views[1], views[0]);
  assert.deepEqual(views[2], views[0]);
  const words = phones[0].words.map((w) => w.word);
  assert.equal(new Set(words).size, words.length, 'one card for one word');
  assert.deepEqual([...added].filter((w) => !deleted.has(w) && !words.includes(w)), [], 'lost words');
  for (const p of phones) assert.ok(!p.words.some((w) => w.dirty) && !Object.keys(p.sync.deleted).length, 'everything is delivered');
}

test('phones always agree in the end and lose nothing', async () => {
  for (let i = 1; i <= 20; i++) {
    const seed = i * 7919;
    await story(seed).catch((e) => {
      e.message = `seed ${seed}: ${e.message}`;
      throw e;
    });
  }
});
