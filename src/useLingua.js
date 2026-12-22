// All data of the app and everything that can be done with it: the dictionary, settings, account,
// sync, word of the day, limits and the subscription. The screens only show it.
import { getLocales } from 'expo-localization';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Linking } from 'react-native';
import { computeMetrics, evaluate, newlyUnlocked } from './achievements';
import { apiAccountGone, apiSync, setDeviceId, setSessionDeadHandler } from './api';
import * as auth from './auth';
import { activeDaysOf, localDayKey, streakOf } from './dates.js';
import { makeT, uiLang } from './i18n';
import { changeLangs, defaultLangs } from './langs.js';
import { FREE, afterScan, canSaveWord, canUseLanguage, isPro, scansLeft } from './limits.js';
import { applyResponse, dedupe, hasWord, makePayload, mergeMax, tombstones, touch } from './merge.js';
import { dropPhoto, keepPhoto, migratePhotos } from './photos';
import * as store from './purchases';
import { recognizeShot } from './recognize';
import { getDeviceId } from './secure';
import { initAudio } from './speech';
import { applyReview, dueWords, newSrs } from './srs.js';
import { KEYS, dropAside, load, loadAside, putAside, putSwitch, save } from './storage';
import { eraseTracking, flush, setTracking, startTracking, track } from './track';
import {
  DEFAULT_HOUR, cancelTrialReminder, onNotificationTap, permissionState, requestPermission,
  scheduleTrialReminder, syncWordOfDay, todayFrom,
} from './wordOfDay';

const HOUR = 3600000;
const NO_SYNC = { uid: null, since: 0, deleted: {} };

// State that is written to storage on every change and whose latest value can be read
// from any async code. With plain useState two quick actions used to overwrite each other.
function useStored(key, initial) {
  const [value, setValue] = useState(initial);
  const ref = useRef(initial);
  const set = useCallback((next, persist = true) => {
    const v = typeof next === 'function' ? next(ref.current) : next;
    if (v === ref.current) return v;
    ref.current = v;
    setValue(v);
    if (persist) save(key, v);
    return v;
  }, [key]);
  return [value, set, ref];
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function useLingua({ openTab }) {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [user, setUserState] = useState(null);
  const userRef = useRef(null);
  const setUser = (u) => {
    userRef.current = u;
    setUserState(u);
  };

  const [words, setWords, wordsRef] = useStored(KEYS.words, []);
  const [activity, setActivity, activityRef] = useStored(KEYS.activity, {});
  const [stats, setStats, statsRef] = useStored(KEYS.stats, {});
  const [seen, setSeen, seenRef] = useStored(KEYS.seen, []);
  const [sync, setSync, syncRef] = useStored(KEYS.sync, NO_SYNC);
  const [, setFormer, formerRef] = useStored(KEYS.former, []);
  const [settings, setSettings, settingsRef] = useStored(KEYS.settings, {
    ...defaultLangs(getLocales()[0]?.languageCode),
    theme: 'system',
    wodEnabled: false,
    wodHour: DEFAULT_HOUR,
    aiConsent: '', // the company the person agreed to send photos to
    analytics: true,
  });
  const [usage, setUsage, usageRef] = useStored(KEYS.usage, null);
  const [sub, setSub, subRef] = useStored(KEYS.sub, { pro: false });

  const [wod, setWod] = useState({ cache: null, loading: false, failed: false });
  const [pushState, setPushState] = useState('ask'); // granted | ask | denied
  const [syncFailed, setSyncFailed] = useState(false);
  const [paywall, setPaywall] = useState(null); // null | 'scans' | 'words' | 'langs' | 'info'
  const [toast, setToast] = useState(null);
  const [scan, setScan] = useState({ busy: false, error: '', result: null, saved: false });

  const t = useMemo(() => makeT(settings.nativeLang), [settings.nativeLang]);
  const tNow = () => makeT(settingsRef.current.nativeLang);
  const pro = isPro(sub, now);
  const proNow = () => isPro(subRef.current);

  const openPaywall = (reason) => {
    if (reason !== 'info') track('limit_hit');
    track('paywall');
    setPaywall(reason);
  };

  // ---------- START ----------
  useEffect(() => {
    initAudio();
    setSessionDeadHandler(sessionDied);
    (async () => {
      setDeviceId(await getDeviceId());
      const [w, st, a, ob, stt, sn, sy, us, sb, cache, knownUser, tracked, fo, journal] = await Promise.all([
        load(KEYS.words, []), load(KEYS.settings, null), load(KEYS.activity, {}), load(KEYS.onboarded, 0),
        load(KEYS.stats, {}), load(KEYS.seen, []), load(KEYS.sync, NO_SYNC), load(KEYS.usage, null),
        load(KEYS.sub, { pro: false }), load(KEYS.wod, null), load(KEYS.user, null), load(KEYS.subTracked, {}),
        load(KEYS.former, []), load(KEYS.switching, null),
      ]);
      subTracked.current = tracked;
      // The app was closed while the accounts were being switched: finish it. The owner is written last,
      // so if it is already the new one, everything else is too.
      const half = journal && journal.sync.uid !== sy.uid ? journal : null;
      const session = await auth.loadSession(!ob && !knownUser);
      const moved = await migratePhotos(half?.words || w);
      setWords(moved, moved !== w);
      if (st) setSettings((d) => ({ ...d, ...st }), false);
      setActivity(half?.activity || a, !!half);
      setStats(half?.stats || stt, !!half);
      setSeen(half?.seen || sn, !!half);
      setSync(half?.sync || sy, !!half);
      setFormer(fo, false);
      if (journal) dropAside(journal.sync.uid).then(() => save(KEYS.switching, null));
      setUsage(us, false);
      setSub(sb, false);
      setWod((x) => ({ ...x, cache }));
      setUser(session.user);
      setOnboarded(!!ob);
      setReady(true);

      const { analytics, nativeLang } = settingsRef.current;
      startTracking({ allowed: analytics, uiLang: uiLang(nativeLang) });
      track('open');
      setPushState(await permissionState());
      if (session.token) {
        const u = await auth.refreshUser();
        if (u && userRef.current?.id === u.id) setUser(u);
        else if (u && !userRef.current) await enterAccount(u);
        if (userRef.current) await adoptData(userRef.current.id);
      }
      if (ob) refreshWod(); // otherwise after the languages are chosen in the intro
      store.connectStore(subArrived);
      refreshSub();
    })();
  }, []);

  // ---------- RETURNING TO THE APP ----------
  // iOS keeps the app in memory for days: without this the counters, the streak
  // and the word of the day stayed at yesterday's values.
  const lastSync = useRef(0);
  const lastSub = useRef(0);
  useEffect(() => {
    if (!ready) return;
    let was = AppState.currentState;
    const onState = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && was !== 'active') {
        setNow(Date.now());
        if (was === 'background') track('open');
        setPushState(await permissionState());
        refreshWod();
        if (Date.now() - lastSync.current > 5 * 60000) syncSoon(0);
        if (Date.now() - lastSub.current > HOUR || (subRef.current.pro && !proNow())) refreshSub();
      }
      if (state === 'background') flush();
      was = state;
    });
    const tick = setInterval(() => {
      setNow(Date.now());
      // A purchase is still waiting for our server, or the paid period has just ended: renewed?
      if (!lastSub.current || (subRef.current.pro && !proNow())) refreshSub();
    }, 60000);
    const offTap = onNotificationTap((type) => {
      track('push_open');
      openTab(type === 'trial-end' ? 'settings' : 'cards');
    });
    return () => {
      onState.remove();
      clearInterval(tick);
      offTap();
    };
  }, [ready]);

  // ---------- SETTINGS ----------
  function saveSettings(patch) {
    return setSettings((s) => ({ ...s, ...patch }));
  }

  function setLanguage(patch) {
    const next = changeLangs(settingsRef.current, patch);
    const deny = next.targetLang !== settingsRef.current.targetLang && canUseLanguage(proNow(), wordsRef.current, next.targetLang);
    if (deny) return openPaywall(deny);
    saveSettings(next);
    setTracking(settingsRef.current.analytics, uiLang(next.nativeLang));
    refreshWod();
  }

  function setAnalytics(analytics) {
    saveSettings({ analytics });
    if (analytics) setTracking(true);
    else eraseTracking();
  }

  // ---------- NOTIFICATIONS AND THE WORD OF THE DAY ----------
  const wodRun = useRef(0);
  async function refreshWod() {
    const run = ++wodRun.current;
    const s = settingsRef.current;
    setWod((x) => ({ ...x, loading: true }));
    const r = await syncWordOfDay({
      lang: s.targetLang,
      native: s.nativeLang,
      who: userRef.current?.id || 'guest',
      enabled: s.wodEnabled,
      hour: s.wodHour,
      t: tNow(),
    });
    if (run === wodRun.current) setWod({ ...r, loading: false });
  }

  async function setPush(on) {
    if (on) {
      const state = await requestPermission();
      setPushState(state);
      if (state !== 'granted') {
        const tt = tNow();
        Alert.alert(tt('dailyPush'), tt('pushDenied'), [
          { text: tt('cancel'), style: 'cancel' },
          { text: tt('openSettings'), onPress: () => Linking.openSettings() },
        ]);
        return;
      }
      track('push_on');
      if (subRef.current.trial) scheduleTrialReminder(subRef.current.until, tNow());
    }
    saveSettings({ wodEnabled: on });
    refreshWod();
  }

  function setPushHour(wodHour) {
    saveSettings({ wodHour });
    refreshWod();
  }

  // ---------- PROGRESS ----------
  const streak = useMemo(() => streakOf(activeDaysOf(activity, words), new Date(now)), [activity, words, now]);
  const achievements = useMemo(
    () => evaluate(computeMetrics({ words, stats, streak }), seen),
    [words, stats, streak, seen]
  );

  useEffect(() => {
    if (!ready) return;
    const fresh = newlyUnlocked(evaluate(computeMetrics({ words, stats, streak })), seen);
    if (!fresh.length) return;
    setSeen([...seenRef.current, ...fresh.map((a) => a.id)]);
    // A whole pack at once means the dictionary has just arrived from the account
    if (fresh.length <= 2) setToast(fresh[0]);
  }, [words, stats, streak, seen, ready]);

  function logActivity() {
    const k = localDayKey();
    setActivity((a) => ({ ...a, [k]: (a[k] || 0) + 1 }));
  }
  const bump = (key) => setStats((s) => ({ ...s, [key]: (s[key] || 0) + 1 }));
  const bumpOnce = (key) => setStats((s) => (s[key] ? s : { ...s, [key]: 1 }));

  // ---------- WORDS ----------
  // Returns true if the word is in the dictionary now
  async function addWord({ photo, ...card }) {
    if (hasWord(wordsRef.current, card.word, card.lang)) return true;
    const deny = canSaveWord(proNow(), wordsRef.current, card.lang);
    if (deny) {
      openPaywall(deny);
      return false;
    }
    const id = newId();
    // Saved while the words on this phone belong to somebody who is not signed in
    const guest = (userRef.current?.id || null) !== syncRef.current.uid ? { guest: true } : null;
    const kept = photo ? await keepPhoto(photo, id) : null;
    const at = Date.now();
    setWords((list) =>
      hasWord(list, card.word, card.lang) ? list : [...list, touch({ id, ...card, photo: kept, addedAt: at, srs: newSrs(at), ...guest }, at)]
    );
    logActivity();
    const h = new Date().getHours();
    if (h >= 23 || h < 5) bumpOnce('nightScan');
    else if (h < 8) bumpOnce('morningScan');
    track('save');
    syncSoon();
    return true;
  }

  function removeWords(wanted) {
    // Signed in, but the words of the previous person are still here (the disk is full, see adoptData):
    // a deletion would reach that person's account
    const { uid } = syncRef.current;
    const foreign = userRef.current && uid && uid !== userRef.current.id;
    const which = foreign ? (w) => w.guest && wanted(w) : wanted;
    const gone = wordsRef.current.filter(which);
    if (!gone.length) return;
    setWords((list) => list.filter((w) => !which(w)));
    if (syncRef.current.uid) setSync((s) => ({ ...s, deleted: { ...s.deleted, ...tombstones(gone) } }));
    gone.forEach((w) => dropPhoto(w.photo));
    syncSoon();
  }

  function clearAll() {
    removeWords(() => true);
    // Signed out, this cleans the phone. The copy in the account is not touched: it comes back after sign-in.
    if (!userRef.current && syncRef.current.uid) setSync((s) => ({ ...s, since: 0, deleted: {} }));
  }

  function reviewWord(id, known) {
    const at = Date.now();
    setWords((list) => list.map((w) => (w.id === id ? touch(applyReview(w, known, at), at) : w)));
    bump('reviews');
    logActivity();
    track('review');
    syncSoon();
  }

  function quizDone(perfect) {
    bump('quizzes');
    if (perfect) bump('perfectQuiz');
    logActivity();
    track('quiz');
    syncSoon();
  }

  const todayWord = todayFrom(wod.cache, settings.targetLang, settings.nativeLang, localDayKey(new Date(now)));
  const wodSaved = !!todayWord && hasWord(words, todayWord.word, todayWord.lang);
  async function saveWordOfDay() {
    const { date, example_translation, ...w } = todayWord;
    if (!(await addWord({ ...w, exampleTranslation: example_translation || '' }))) return false;
    bump('wordOfDaySeen');
    track('wod_save');
    return true;
  }

  // ---------- SCANNING ----------
  // Before the shot: "no" after an AI call would look like a trick
  function guardScan() {
    if (scansLeft(proNow(), usageRef.current) > 0) return true;
    openPaywall('scans');
    return false;
  }

  // The result lives here and not in the scanner: switching tabs while waiting used to
  // spend a scan and lose the word.
  async function recognize(shot) {
    const { targetLang, nativeLang } = settingsRef.current;
    const started = Date.now();
    setScan({ busy: true, error: '', result: null, saved: false });
    try {
      const { card, left } = await recognizeShot(shot, targetLang, nativeLang);
      setUsage((u) => afterScan(u, left)); // with Pro too: it may end today
      track('scan_ok', { ms: Date.now() - started });
      setScan({ busy: false, error: '', result: card, saved: hasWord(wordsRef.current, card.word, card.lang) });
      return true;
    } catch (e) {
      const ERR = {
        NO_OBJECT: 'scanErrEmpty', OFFLINE: 'scanErrOffline', TIMEOUT: 'scanErrSlow', AI_TIMEOUT: 'scanErrSlow',
        RATE: 'scanErrRate', BUSY: 'scanErrBusy',
      };
      const quiet = e.code === 'SCAN_LIMIT' || e.code === 'UNAUTHORIZED' || e.code === 'ACCOUNT_GONE'; // these have their own windows
      setScan({ busy: false, error: quiet ? '' : tNow()(ERR[e.code] || 'scanErrServer'), result: null, saved: false });
      if (e.code === 'SCAN_LIMIT') {
        setUsage({ day: localDayKey(), scans: FREE.scansPerDay });
        openPaywall('scans');
      } else track(e.code === 'NO_OBJECT' ? 'scan_empty' : 'scan_fail');
      return false;
    }
  }

  async function saveScan() {
    const { result } = scan;
    if (!result || scan.saved) return false;
    const ok = await addWord(result);
    if (ok) {
      // the file has moved to the permanent folder
      const kept = wordsRef.current.find((w) => w.lang === result.lang && w.word === result.word)?.photo;
      setScan((s) => ({ ...s, saved: true, result: { ...result, photo: kept || result.photo } }));
    }
    return ok;
  }

  function closeScan() {
    if (scan.result && !scan.saved) dropPhoto(scan.result.photo);
    setScan({ busy: false, error: '', result: null, saved: false });
  }

  // ---------- SYNC ----------
  const syncTimer = useRef(null);
  const syncing = useRef(false);

  function syncSoon(delay = 3000) {
    if (!userRef.current) return;
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(syncNow, delay);
  }

  async function syncNow() {
    const uid = userRef.current?.id;
    if (!uid) return;
    if (syncRef.current.uid !== uid) return adoptData(uid); // it did not work out at sign-in
    if (syncing.current) return syncSoon();
    syncing.current = true;
    try {
      const sent = makePayload(wordsRef.current, syncRef.current, statsRef.current, activityRef.current);
      const res = await apiSync(sent);
      if (userRef.current?.id !== uid || syncRef.current.uid !== uid) return;
      if ((syncRef.current.since || 0) !== sent.since) return syncSoon(); // the phone was erased meanwhile and waits for everything
      const before = wordsRef.current;
      const next = applyResponse(before, syncRef.current, sent, res);
      setWords(next.words);
      setSync(next.sync);
      setStats((s) => mergeMax(s, res.stats));
      setActivity((a) => mergeMax(a, res.activity));
      const left = new Set(next.words.map((w) => w.photo));
      before.filter((w) => !left.has(w.photo)).forEach((w) => dropPhoto(w.photo));
      await inherit(uid);
      if (userRef.current?.id !== uid) return;
      lastSync.current = Date.now();
      setSyncFailed(false);
      if (wordsRef.current.some((w) => w.dirty) || Object.keys(syncRef.current.deleted).length) syncSoon();
    } catch (_) {
      setSyncFailed(true); // stays marked, goes with the next change or return to the app
    } finally {
      syncing.current = false;
    }
  }

  // Whose words are on this phone. A guest's words join the account. Another person's
  // words are put aside and come back when that person signs in again.
  const adopting = useRef(Promise.resolve());
  async function adoptData(uid) {
    const run = adopting.current.then(() => switchOwner(uid)); // never two at once
    adopting.current = run.catch(() => {});
    try {
      await run;
    } catch (_) {
      return setSyncFailed(true); // nothing has been touched yet, repeated with the next sync
    }
    if (syncRef.current.uid === uid) await syncNow();
  }

  async function switchOwner(uid) {
    if (userRef.current?.id !== uid) return;
    const owner = syncRef.current.uid;
    if (owner === uid) return setWords((list) => (list.some((w) => w.guest) ? list.map(({ guest, ...w }) => w) : list));
    const saved = await loadAside(uid);
    const nothing = { words: [], activity: {}, stats: {}, seen: [] };
    const mine = saved || nothing;
    let here, guest, next;
    if (owner) setFormer((list) => [...new Set([...list, owner])]);
    do {
      here = { words: wordsRef.current, activity: activityRef.current, stats: statsRef.current, seen: seenRef.current };
      if (owner) await putAside(owner, { ...here, words: here.words.filter((w) => !w.guest), sync: syncRef.current });
      guest = owner ? { ...nothing, words: here.words.filter((w) => w.guest) } : here;
      const { words: all, deleted } = dedupe([
        ...mine.words,
        ...guest.words.map(({ guest: mark, ...w }) => touch(w, w.updatedAt || w.addedAt)),
      ]);
      next = {
        words: all,
        activity: mergeMax(mine.activity, guest.activity),
        stats: mergeMax(mine.stats, guest.stats),
        seen: [...new Set([...mine.seen, ...guest.seen])],
        sync: { uid, since: saved?.sync?.since || 0, deleted: { ...saved?.sync?.deleted, ...deleted } },
      };
      // The five keys below are not written at once. If the app is closed in between, the next launch finishes it.
      await putSwitch(next);
    } while (here.words !== wordsRef.current); // a word was added while we were writing
    if (userRef.current?.id !== uid || syncRef.current.uid !== owner) return save(KEYS.switching, null); // signed out meanwhile

    // All at once: a render in between would count one person's achievements for another. The owner goes last.
    setWords(next.words);
    setActivity(next.activity);
    setStats(next.stats);
    setSeen(next.seen);
    setSync(next.sync);
    const left = new Set(next.words.map((w) => w.photo));
    guest.words.filter((w) => !left.has(w.photo)).forEach((w) => dropPhoto(w.photo));
    await dropAside(uid);
    await save(KEYS.switching, null);
  }

  // The previous owner of the words on this phone may have deleted the account from another phone.
  // Then nobody will come back for them, and they join the account that is signed in now,
  // usually of the same person. The list belongs to the phone: accounts come and go.
  async function inherit(uid) {
    while (formerRef.current.length) {
      const from = formerRef.current[0];
      const { gone } = from === uid ? {} : await apiAccountGone(from);
      const left = gone && (await loadAside(from));
      if (userRef.current?.id !== uid || syncRef.current.uid !== uid) return;
      if (left) {
        const before = wordsRef.current;
        const merged = dedupe([...before, ...left.words.map((w) => touch(w, w.updatedAt || w.addedAt))]);
        setWords(merged.words);
        setSync((x) => ({ ...x, deleted: { ...x.deleted, ...merged.deleted } }));
        setActivity((a) => mergeMax(a, left.activity));
        setStats((x) => mergeMax(x, left.stats));
        setSeen((x) => [...new Set([...x, ...left.seen])]);
        const photos = new Set(merged.words.map((w) => w.photo));
        [...before, ...left.words].filter((w) => !photos.has(w.photo)).forEach((w) => dropPhoto(w.photo));
      }
      if (left) await dropAside(from);
      setFormer((list) => list.filter((id) => id !== from));
    }
  }

  // ---------- ACCOUNT ----------
  // Signed in, signed up or restored a password
  async function enterAccount(u, isNew) {
    setUser(u);
    if (isNew) track('signup');
    refreshWod();
    refreshSub();
    await adoptData(u.id);
  }

  async function leaveAccount() {
    clearTimeout(syncTimer.current);
    setUser(null); // first: whoever asks while the keychain is busy must not see the old account
    setSyncFailed(false);
    await auth.logout();
    refreshWod();
    refreshSub();
  }

  // The account does not exist any more: its words stay on this phone as a guest's
  function disown() {
    const uid = userRef.current?.id;
    if (!uid || syncRef.current.uid === uid) setSync(NO_SYNC);
  }

  const deleting = useRef(false);
  function sessionDied(code) {
    const gone = code === 'ACCOUNT_GONE';
    if (gone && deleting.current) return; // deleteAccount() finishes it
    if (gone) disown();
    if (!userRef.current) return auth.logout();
    leaveAccount();
    const tt = tNow();
    Alert.alert(tt('account'), tt(gone ? 'accountGone' : 'sessionEnded'));
  }

  async function deleteAccount() {
    clearTimeout(syncTimer.current);
    deleting.current = true;
    try {
      await auth.deleteAccount(() => {
        disown();
        return save(KEYS.sync, syncRef.current); // on disk before the token goes
      });
    } finally {
      deleting.current = false;
    }
    setUser(null);
    refreshWod();
    refreshSub();
  }

  async function updateUser(patch) {
    if (!userRef.current) return;
    const id = userRef.current.id;
    setUser({ ...userRef.current, ...patch });
    const u = await auth.updateProfile(patch, userRef.current);
    if (userRef.current?.id === id) setUser(u);
  }

  // ---------- SUBSCRIPTION ----------
  const subTracked = useRef({});
  async function applySub(next) {
    if (!next) return;
    const s = next.pro ? { pro: true, until: next.until, productId: next.productId, trial: !!next.trial } : { pro: false };
    if (JSON.stringify(s) !== JSON.stringify(subRef.current)) setSub(s);
    setNow(Date.now());

    const event = !s.pro ? null : s.trial ? 'trial' : 'purchase';
    if (event && !subTracked.current[event]) {
      subTracked.current = { ...subTracked.current, [event]: 1 };
      save(KEYS.subTracked, subTracked.current);
      track(event);
    }
    if (s.trial) scheduleTrialReminder(s.until, tNow());
    else cancelTrialReminder();
  }

  // Pro has arrived by itself: the server confirmed it later or a parent approved the purchase.
  // null: a purchase has arrived, but our server could not be reached.
  async function subArrived(next) {
    if (!next) {
      lastSub.current = 0; // the next minute asks again
      return;
    }
    if (next.pro && !proNow()) setPaywall(null);
    await applySub(next);
  }

  async function refreshSub() {
    lastSub.current = Date.now();
    try {
      await subArrived(await store.refreshSubscription());
    } catch (_) {
      lastSub.current = 0; // no connection: the saved state works until its date, ask again next time
    }
  }

  async function buy(id) {
    track('buy_tap');
    try {
      const s = await store.buyPlan(id);
      await applySub(s);
      if (!s.pro) return unconfirmed();
      setPaywall(null);
      return 'ok';
    } catch (e) {
      if (store.isCancelled(e)) return null;
      if (/defer|pending/i.test(e.code)) return 'buyPending';
      // our server's answer, not Apple's: the money is already with Apple
      if (e.status || ['OFFLINE', 'TIMEOUT', 'UNCONFIRMED'].includes(e.code)) return unconfirmed();
      track('buy_fail');
      return e.code === 'NO_STORE' ? 'storeOff' : 'buyFailed';
    }
  }
  // Paid, but our server has not confirmed it. Asked again every minute and on return to the app.
  function unconfirmed() {
    lastSub.current = 0;
    return 'buyUnconfirmed';
  }

  async function restore() {
    try {
      const s = await store.restore();
      await applySub(s);
      if (!s.pro) return 'restoredNone';
      track('restore');
      return 'restored';
    } catch (e) {
      if (e.status) return 'errGeneric'; // our server, not Apple's
      return e.code === 'OFFLINE' || e.code === 'TIMEOUT' ? 'errOffline' : 'storeOff';
    }
  }

  // ---------- ONBOARDING ----------
  // push: true | false | undefined (the question was skipped: the setting stays as it is)
  async function finishOnboarding({ langs, push } = {}) {
    if (langs) saveSettings(langs);
    if (!onboarded && !(await load(KEYS.onboarded, 0))) track('onboarded');
    save(KEYS.onboarded, 1);
    // Ask while the screen that explains it is still visible, and only then open the camera
    if (push) {
      const state = await requestPermission();
      setPushState(state);
      if (state === 'granted') {
        track('push_on');
        saveSettings({ wodEnabled: true });
        if (subRef.current.trial) scheduleTrialReminder(subRef.current.until, tNow());
      }
    }
    setOnboarded(true);
    refreshWod();
  }

  return {
    ready, onboarded, setOnboarded, finishOnboarding, t, now,
    settings, saveSettings, setLanguage, setAnalytics,
    words, addWord, reviewWord, quizDone,
    deleteWord: (id) => removeWords((w) => w.id === id),
    clearAll,
    due: useMemo(() => dueWords(words), [words, now]), // `now` lags by up to a minute, a new word is due at once
    activity, stats, streak, achievements, toast, setToast,
    todayWord, wodSaved, saveWordOfDay, wod, refreshWod,
    pushOn: settings.wodEnabled && pushState === 'granted', setPush, setPushHour,
    scan, setScan, guardScan, recognize, saveScan, closeScan, scansLeft: scansLeft(pro, usage, localDayKey(new Date(now))),
    user, enterAccount, leaveAccount, deleteAccount, updateUser,
    copyInAccount: !user && !!sync.uid, // signed out, and the account has these words
    syncState: !user ? 'off' : syncFailed ? 'failed' : 'ok',
    sub, pro, paywall, openPaywall, closePaywall: () => setPaywall(null), buy, restore,
  };
}
