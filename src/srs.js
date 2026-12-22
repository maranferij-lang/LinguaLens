// Simple spaced repetition
// box 0..5 → interval until the next review
import { DAY } from './dates.js';

const INTERVALS = [10 * 60 * 1000, 1 * DAY, 2 * DAY, 4 * DAY, 8 * DAY, 16 * DAY];

export function newSrs(now = Date.now()) {
  return { box: 0, due: now, reps: 0, correct: 0 };
}

export function isDue(item, now = Date.now()) {
  return (item.srs?.due ?? 0) <= now;
}

export function dueWords(words, now = Date.now()) {
  return words.filter((w) => isDue(w, now));
}

export function applyReview(item, known, now = Date.now()) {
  const srs = item.srs || newSrs(now);
  // Repeating a card that is not due yet is practice: five taps in one evening
  // must not send the word 16 days away.
  const early = known && !isDue(item, now);
  const box = known ? (early ? srs.box : Math.min(srs.box + 1, INTERVALS.length - 1)) : 0;
  return {
    ...item,
    srs: {
      box,
      due: early ? srs.due : now + INTERVALS[box],
      reps: (srs.reps || 0) + 1,
      correct: (srs.correct || 0) + (known ? 1 : 0),
    },
  };
}

// When the next review is: the string is built via i18n (t)
export function nextDueText(words, t, now = Date.now()) {
  if (!words.length) return '';
  const diff = Math.min(...words.map((w) => w.srs?.due ?? 0)) - now;
  if (diff <= 0) return t('dueNow');
  const h = Math.round(diff / (60 * 60 * 1000));
  if (h < 1) return t('inLessHour');
  if (h < 24) return t('inHours', { n: h });
  return t('inDays', { n: Math.round(h / 24) });
}
