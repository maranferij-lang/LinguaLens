export const DAY = 24 * 60 * 60 * 1000;

// Local date in the format 2026-07-21 (streak, chart, quotas, word of the day)
export function localDayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Days on which something was learned: reviews, quizzes, saved words
export function activeDaysOf(activity, words) {
  const set = new Set(Object.keys(activity));
  for (const w of words) if (w.addedAt) set.add(localDayKey(new Date(w.addedAt)));
  return set;
}

// Days in a row. Today does not break the streak until it is over.
export function streakOf(days, now = new Date()) {
  const d = new Date(now);
  if (!days.has(localDayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(localDayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
