// What the free tier gives. The scan limit is enforced by the server (FREE_SCANS_PER_DAY),
// here is its reflection, so that "no" is said before the shot and not after it.
//
// We limit what costs money (AI calls) and what shows the value of accumulation.
// The word of the day, reviews and pronunciation are free: they bring people back every day.
import { localDayKey } from './dates.js';

export const FREE = { scansPerDay: 5, maxWords: 100, languages: 1 };
export const LANG_COUNT = 29;

// Until when Pro is paid is known offline too, so an expired one stops working by itself
export const isPro = (sub, now = Date.now()) => !!sub?.pro && now < sub.until;

export function scansLeft(pro, usage, day = localDayKey()) {
  if (pro) return Infinity;
  return Math.max(0, FREE.scansPerDay - (usage?.day === day ? usage.scans || 0 : 0));
}

// The server returned how many scans are left; if it did not, we count ourselves
export function afterScan(usage, left, day = localDayKey()) {
  if (Number.isFinite(left)) return { day, scans: Math.max(0, FREE.scansPerDay - left) };
  return { day, scans: (usage?.day === day ? usage.scans || 0 : 0) + 1 };
}

// Reasons for a refusal: null | 'words' | 'langs'. The paywall picks its argument by them.
export function canUseLanguage(pro, words, lang) {
  if (pro) return null;
  const used = new Set(words.map((w) => w.lang || 'en'));
  return used.has(lang) || used.size < FREE.languages ? null : 'langs';
}

export function canSaveWord(pro, words, lang) {
  if (pro) return null;
  if (words.length >= FREE.maxWords) return 'words';
  return canUseLanguage(pro, words, lang);
}
