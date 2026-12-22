import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropSquare, outlinePath } from '../src/crop.js';
import { DAY, activeDaysOf, localDayKey, streakOf } from '../src/dates.js';
import { LANGS, changeLangs, defaultLangs } from '../src/langs.js';
import { FREE, LANG_COUNT, afterScan, canSaveWord, canUseLanguage, isPro, scansLeft } from '../src/limits.js';
import { applyResponse, dedupe, hasWord, makePayload, mergeMax, tombstones, touch } from '../src/merge.js';
import { PLANS, withSavings } from '../src/plans.js';
import { buildQuestions, quizReady } from '../src/quiz.js';
import { applyReview, dueWords, newSrs, nextDueText } from '../src/srs.js';

const NOW = new Date(2026, 5, 15, 12).getTime();

test('review: intervals grow, a mistake returns the word to the start', () => {
  let w = { id: 'a', srs: newSrs(NOW) };
  let now = NOW;
  const days = [];
  for (let i = 0; i < 6; i++) {
    w = applyReview(w, true, now);
    days.push(Math.round((w.srs.due - now) / DAY));
    now = w.srs.due;
  }
  assert.deepEqual(days, [1, 2, 4, 8, 16, 16]);
  w = applyReview(w, false, now);
  assert.equal(w.srs.box, 0);
  assert.equal(w.srs.due, now + 10 * 60000);
  assert.equal(w.srs.reps, 7);
  assert.equal(w.srs.correct, 6);
});

test('review: practising ahead of time does not push the word away', () => {
  const w = applyReview({ id: 'a', srs: newSrs(NOW) }, true, NOW);
  const early = applyReview(w, true, NOW + 60000);
  assert.equal(early.srs.box, w.srs.box);
  assert.equal(early.srs.due, w.srs.due);
  assert.equal(early.srs.reps, 2);
  // but a mistake counts at any time
  assert.equal(applyReview(w, false, NOW + 60000).srs.box, 0);
});

test('review: words without srs are due, the text picks the closest one', () => {
  const t = (k, v) => (v ? `${k}:${v.n}` : k);
  assert.equal(dueWords([{ id: 'old' }, { id: 'new', srs: { due: NOW + 1 } }], NOW).length, 1);
  assert.equal(nextDueText([], t, NOW), '');
  assert.equal(nextDueText([{ srs: { due: NOW + 3 * DAY } }, { srs: { due: NOW + 5 * 3600e3 } }], t, NOW), 'inHours:5');
  assert.equal(nextDueText([{ srs: { due: NOW + 47 * 3600e3 } }], t, NOW), 'inDays:2');
});

test('streak: today does not break it until the day is over', () => {
  const key = (n) => localDayKey(new Date(NOW - n * DAY));
  assert.equal(streakOf(new Set([key(0), key(1), key(2)]), new Date(NOW)), 3);
  assert.equal(streakOf(new Set([key(1), key(2)]), new Date(NOW)), 2);
  assert.equal(streakOf(new Set([key(2)]), new Date(NOW)), 0);
  assert.equal(streakOf(activeDaysOf({}, [{ addedAt: NOW }]), new Date(NOW)), 1);
});

const word = (i, extra) => ({ id: 'w' + i, word: 'word' + i, translation: 'слово' + i, lang: 'en', nativeLang: 'uk', ...extra });

test('quiz: four different options, exactly one is right', () => {
  assert.equal(quizReady([1, 2, 3].map((i) => word(i))), false);
  // the same translation four times is not four options
  assert.equal(quizReady([1, 2, 3, 4].map((i) => word(i, { translation: 'Кіт ' }))), false);
  const words = Array.from({ length: 14 }, (_, i) => word(i));
  const qs = buildQuestions(words);
  assert.equal(qs.length, 10);
  for (const q of qs) {
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options.filter((o) => o === q.answer).length, 1);
    assert.equal(q.answer, q.word.translation);
  }
});

test('quiz: options are in the language of the right answer', () => {
  const words = [...[1, 2, 3, 4].map((i) => word(i)), ...[5, 6].map((i) => word(i, { nativeLang: 'de', translation: 'Wort' + i }))];
  const qs = buildQuestions(words);
  assert.equal(qs.length, 4);
  assert.ok(qs.every((q) => q.options.every((o) => o.startsWith('слово'))));
});

test('sticker: the crop stays inside the photo and the outline matches it', () => {
  for (const box of [[0, 0, 1000, 1000], [0, 0, 60, 60], [900, 900, 1000, 1000], [400, 100, 600, 900]]) {
    const c = cropSquare(1536, 2048, box);
    assert.ok(c.left >= 0 && c.top >= 0 && c.left + c.side <= 1536.001 && c.top + c.side <= 2048.001, JSON.stringify([box, c]));
  }
  // The centre of the object must be the centre of the sticker
  const box = [400, 300, 600, 700];
  const corners = [[400, 300], [400, 500], [400, 700], [600, 700], [600, 500], [600, 300]];
  const xy = outlinePath(corners, box, 100, 0.75).match(/-?[\d.]+/g).map(Number);
  const mean = (k) => xy.filter((_, i) => i % 2 === k).reduce((a, b) => a + b, 0) / corners.length;
  assert.ok(Math.abs(mean(0) - 50) < 0.5 && Math.abs(mean(1) - 50) < 0.5, xy.join());
  assert.equal(outlinePath(null, box, 100), null);
  assert.equal(outlinePath([[0, 0], [1, 1]], box, 100), null);
});

test('limits: free and Pro', () => {
  const day = '2026-06-15';
  assert.equal(scansLeft(false, null, day), FREE.scansPerDay);
  let u = null;
  for (let i = 0; i < 6; i++) u = afterScan(u, undefined, day);
  assert.equal(scansLeft(false, u, day), 0);
  assert.equal(scansLeft(false, u, '2026-06-16'), FREE.scansPerDay);
  assert.equal(scansLeft(true, u, day), Infinity);
  assert.equal(scansLeft(false, afterScan(null, 2, day), day), 2); // the server knows better

  assert.equal(isPro({ pro: true, until: NOW + 1 }, NOW), true);
  assert.equal(isPro({ pro: true, until: NOW - 1 }, NOW), false);
  assert.equal(isPro(null, NOW), false);

  const full = Array.from({ length: FREE.maxWords }, (_, i) => word(i));
  assert.equal(canSaveWord(false, full, 'en'), 'words');
  assert.equal(canSaveWord(true, full, 'en'), null);
  assert.equal(canUseLanguage(false, [], 'de'), null);
  assert.equal(canUseLanguage(false, [word(1)], 'de'), 'langs');
  assert.equal(canUseLanguage(false, [word(1)], 'en'), null);
  assert.equal(LANGS.length, LANG_COUNT);
});

test('languages: never the same twice', () => {
  assert.deepEqual(defaultLangs('uk'), { nativeLang: 'uk', targetLang: 'en' });
  assert.deepEqual(defaultLangs('en'), { nativeLang: 'en', targetLang: 'es' });
  assert.equal(defaultLangs('nb').nativeLang, 'no');
  assert.equal(defaultLangs(undefined).nativeLang, 'en');
  const cur = { targetLang: 'en', nativeLang: 'uk' };
  assert.deepEqual(changeLangs(cur, { targetLang: 'uk' }), { targetLang: 'uk', nativeLang: 'en' });
  assert.deepEqual(changeLangs(cur, { nativeLang: 'en' }), { targetLang: 'uk', nativeLang: 'en' });
  assert.deepEqual(changeLangs(cur, { targetLang: 'de' }), { targetLang: 'de', nativeLang: 'uk' });
});

test('sync: only changes leave the phone, without photos', () => {
  const list = [touch(word(1, { photo: 'a.jpg', ratio: 0.75 }), 5), word(2, { updatedAt: 1 })];
  const p = makePayload(list, { since: 7, deleted: { x: 3 } }, { reviews: 1 }, {});
  assert.equal(p.words.length, 1);
  assert.equal(p.words[0].photo, undefined);
  assert.equal(p.words[0].dirty, undefined);
  assert.equal(p.since, 7);
});

test('sync: an edit made during the request is not lost', () => {
  const before = [touch(word(1), 5)];
  const sync = { uid: 'u', since: 0, deleted: {} };
  const sent = makePayload(before, sync, {}, {});
  const edited = [touch({ ...before[0], word: 'newer' }, 6)];
  const r = applyResponse(edited, sync, sent, { now: 100, words: [{ ...word(1), updatedAt: 5 }], deleted: [] });
  assert.equal(r.words[0].word, 'newer');
  assert.equal(r.words[0].dirty, true);
  assert.equal(r.sync.since, 100);
});

test('sync: changes from another device arrive, the local photo stays', () => {
  const mine = [word(1, { updatedAt: 5, photo: 'a.jpg' }), word(2, { updatedAt: 5 })];
  const sync = { uid: 'u', since: 0, deleted: { w9: 1 } };
  const sent = makePayload(mine, sync, {}, {});
  sync.deleted = { ...sync.deleted, w8: 7 }; // deleted while the request was in flight
  const r = applyResponse(mine, sync, sent, {
    now: 9,
    words: [word(1, { updatedAt: 8, translation: 'нове' }), word(3, { updatedAt: 8 }), word(8, { updatedAt: 6 }), word(9, { updatedAt: 8 })],
    deleted: ['w2'],
  });
  // w9 was deleted here, but the server has answered with a later version from another phone
  assert.deepEqual(r.words.map((w) => w.id), ['w1', 'w3', 'w9']);
  assert.equal(r.words[0].translation, 'нове');
  assert.equal(r.words[0].photo, 'a.jpg');
  assert.deepEqual(r.sync.deleted, { w8: 7 });
});

test('sync: a wrong clock on the phone changes nothing', () => {
  // behind: an edit is still newer than what it edits, so is a deletion
  assert.equal(touch(word(1, { updatedAt: 500 }), 100).updatedAt, 501);
  assert.deepEqual(tombstones([word(1, { updatedAt: 500 }), word(2)], 100), { w1: 501, w2: 100 });
  // ahead: after delivery the word gets the time of the server, otherwise it would ignore other phones
  const mine = [touch(word(1, { photo: 'a.jpg' }), 9000)];
  const sync = { uid: 'u', since: 0, deleted: {} };
  const r = applyResponse(mine, sync, makePayload(mine, sync, {}, {}), { now: 50, words: [word(1, { updatedAt: 50 })], deleted: [] });
  assert.deepEqual([r.words[0].updatedAt, r.words[0].dirty, r.words[0].photo], [50, undefined, 'a.jpg']);
});

test('two copies of one word: every phone keeps the same one, nothing of value is lost', () => {
  const srs = (reps) => ({ box: 0, due: 0, reps, correct: 0 });
  const a = word(1, { word: 'Cup', addedAt: 10, srs: srs(1) });
  const b = word(2, { word: 'cup', addedAt: 20, srs: srs(5), photo: 'b.jpg', outline: [[1, 1]], updatedAt: 90 });
  for (const list of [[a, b], [b, a]]) {
    const r = dedupe(list, 50);
    assert.equal(r.words.length, 1);
    const [w] = r.words;
    assert.deepEqual([w.id, w.srs.reps, w.photo, w.outline, w.dirty], ['w1', 5, 'b.jpg', [[1, 1]], true]);
    assert.deepEqual(r.deleted, { w2: 91 });
  }
  const same = [a, word(3), word(4, { word: 'cup', lang: 'de' })];
  assert.equal(dedupe(same).words, same);
  // another phone was first to merge them: the copy with the photo is gone, the other one is new here
  const sync = { uid: 'u', since: 5, deleted: {} };
  const r = applyResponse([b], sync, makePayload([b], sync, {}, {}), { now: 99, words: [{ ...a, updatedAt: 95 }], deleted: ['w2'] });
  assert.deepEqual(r.words.map((w) => [w.id, w.photo]), [['w1', 'b.jpg']]);
});

test('counters and duplicates', () => {
  const a = { x: 3 };
  assert.equal(mergeMax(a, { x: 2 }), a);
  assert.deepEqual(mergeMax(a, { x: 5, y: 1, z: 'no' }), { x: 5, y: 1 });
  assert.equal(hasWord([word(1)], ' WORD1 ', 'en'), true);
  assert.equal(hasWord([word(1)], 'word1', 'de'), false);
});

test('plans: the discount is counted from real prices', () => {
  const price = { 1: 4, 3: 9, 12: 24 };
  const r = withSavings(PLANS.map((p) => ({ ...p, value: price[p.months] || 1.5 })));
  assert.deepEqual(r.map((p) => p.save), [50, 25, 0, 0]);
  // without the monthly plan there is nothing to compare with
  assert.ok(withSavings([{ months: 12, value: 24 }]).every((p) => p.save === 0));
});
