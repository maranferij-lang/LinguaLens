// "Word of the Day": a new word every day, unique for each person (the order is set
// by the server), with no repeats. Works without an account too.
//
//   1. The app asks the server for words for 14 days ahead.
//   2. Keeps them locally, so the card is shown offline.
//   3. Schedules one local notification per day at the chosen hour.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { apiWordOfDay } from './api';
import { localDayKey } from './dates.js';
import { KEYS, load, save } from './storage';

export const DEFAULT_HOUR = 10;
const AHEAD = 14;
const REFRESH_BELOW = 11; // almost every visit after a few days extends the row
const CHANNEL = 'word-of-day';

// Show the banner even when the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// 'granted' | 'ask' (can still be asked) | 'denied' (only in system settings)
export async function permissionState() {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'denied';
  } catch (_) {
    return 'denied';
  }
}

export async function requestPermission() {
  const state = await permissionState();
  if (state !== 'ask') return state;
  try {
    await Notifications.requestPermissionsAsync();
  } catch (_) {}
  return permissionState();
}

// Today's word, only if it is in the language that is being learned now
export function todayFrom(cache, lang, native, today = localDayKey()) {
  if (!cache || cache.lang !== lang || cache.native !== native) return null;
  const w = cache.words?.find((x) => x.date === today && x.translation);
  return w ? { ...w, lang: cache.lang, nativeLang: cache.native } : null;
}

function fits(cache, { lang, native, who }) {
  return !!cache && cache.lang === lang && cache.native === native && cache.who === who && Array.isArray(cache.words);
}

function needsRefresh(cache, opts) {
  if (!fits(cache, opts)) return true;
  const today = localDayKey();
  const future = cache.words.filter((w) => w.date >= today);
  return future.length < REFRESH_BELOW || future[0]?.date !== today;
}

// One at a time. Two parallel passes used to leave duplicates, or notifications
// that had just been turned off.
let chain = Promise.resolve();
const inTurn = (job) => {
  const run = chain.then(job, job);
  chain = run.catch(() => {});
  return run;
};

// Refresh the words if needed and reschedule. opts: { lang, native, who, enabled, hour, t }
// Returns { cache, failed }.
export function syncWordOfDay(opts) {
  return inTurn(async () => {
    let cache = await load(KEYS.wod, null);
    let failed = false;
    if (needsRefresh(cache, opts)) {
      try {
        const d = await apiWordOfDay(AHEAD, opts.lang, opts.native);
        cache = { lang: opts.lang, native: opts.native, who: opts.who, words: d.words };
        await save(KEYS.wod, cache);
      } catch (_) {
        failed = true;
        if (!fits(cache, opts)) cache = null; // someone else's word or another language
      }
    }
    await schedule(cache, opts);
    return { cache, failed };
  });
}

// Only our own: the reminder about the end of the trial must survive a change of the hour
async function cancelWhere(prefix) {
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(prefix) || (prefix === 'wod-' && n.content?.data?.type === 'word-of-day'))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
    );
  } catch (_) {}
}

export const cancelWordNotifications = () => inTurn(() => cancelWhere('wod-'));

async function schedule(cache, { enabled, hour = DEFAULT_HOUR, t }) {
  await cancelWhere('wod-');
  if (!enabled || (await permissionState()) !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t('dailyPush'),
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => {});
  }

  const at = (key, plus = 0) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d + plus, hour);
  };
  const put = (id, title, body, date) =>
    date.getTime() < Date.now() + 60000
      ? null
      : Notifications.scheduleNotificationAsync({
          identifier: id,
          content: { title, body, data: { type: 'word-of-day' } },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
        }).catch(() => {});

  const words = (cache?.words || []).filter((w) => w.translation && w.date >= localDayKey());
  for (const w of words) {
    await put('wod-' + w.date, `📖 ${w.word}`, w.translation + (w.example ? ' · ' + w.example : ''), at(w.date));
  }
  // Whoever has not opened the app for two weeks gets two more reminders, and then silence
  const last = words.at(-1)?.date || localDayKey();
  for (const plus of [3, 10]) await put('wod-back-' + plus, t('backTitle'), t('backText'), at(last, plus));
}

// Two days before the first charge. Apple writes too, but a person should learn it from us.
export function scheduleTrialReminder(until, t) {
  return inTurn(async () => {
    await cancelWhere('trial-');
    const date = new Date(until - 2 * 86400000);
    if (date.getTime() < Date.now() + 60000 || (await permissionState()) !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      identifier: 'trial-end',
      content: { title: t('trialEndTitle'), body: t('trialEndBody'), data: { type: 'trial-end' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    }).catch(() => {});
  });
}
export const cancelTrialReminder = () => inTurn(() => cancelWhere('trial-'));

// Calls fn(type) for a tap on a notification: both when the app is running and when the tap launched it
export function onNotificationTap(fn) {
  const handle = (r) => {
    const type = r?.notification?.request?.content?.data?.type;
    if (!type) return;
    try {
      Notifications.clearLastNotificationResponse();
    } catch (_) {}
    fn(type);
  };
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  try {
    handle(Notifications.getLastNotificationResponse());
  } catch (_) {}
  return () => sub.remove();
}
