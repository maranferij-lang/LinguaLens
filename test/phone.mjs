// A phone in memory: the real src/useLingua.js in the real React, talking to the real server.
// Only what is native is replaced: storage, keychain, files, notifications, the App Store.
import { register } from 'node:module';
import React from 'react';
import TestRenderer from 'react-test-renderer';

register('./phone-hooks.mjs', import.meta.url);
globalThis.PHONES = {};
globalThis.__DEV__ = false;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const realFetch = (...a) => globalThis.fetch(...a);

let count = 0;
export async function makePhone({ disk = {}, keychain = {}, locale = 'uk' } = {}) {
  const name = 'p' + ++count;
  // Native calls take time and are executed one after another
  let queue = Promise.resolve();
  const native = (f) => (...a) => (queue = queue.then(() => sleep(1)).then(() => f(...a)));

  const p = {
    disk, keychain,
    alerts: [], files: new Set(), notifications: new Map(), sent: [],
    offline: false, // true: no connection
    loseAnswer: null, // (url, options) => true: the request arrives, the answer does not
    allowed: 'granted', // notifications: granted | ask
    store: { owned: [], next: null, syncFails: false }, // what this Apple ID has; what "Buy" gives
  };
  const minutes = [];
  const appState = new Set();
  const listeners = {};
  const permission = async () => ({ granted: p.allowed === 'granted', canAskAgain: p.allowed === 'ask' });

  const iap = {
    initConnection: async () => true,
    purchaseUpdatedListener: (f) => { listeners.updated = f; },
    purchaseErrorListener: (f) => { listeners.error = f; },
    getAvailablePurchases: async () => [...p.store.owned],
    finishTransaction: async () => {},
    fetchProducts: async () => [],
    syncIOS: async () => { if (p.store.syncFails) throw Object.assign(new Error('x'), { code: 'ERR_UNEXPECTED' }); },
    requestPurchase: async () => {
      // As in StoreKit: a plan that is already active is not sold twice
      if (p.store.owned.includes(p.store.next)) {
        const e = Object.assign(new Error('owned'), { code: 'already-owned' });
        listeners.error(e);
        throw e;
      }
      p.store.owned.push(p.store.next);
      listeners.updated(p.store.next);
      return p.store.next;
    },
  };

  PHONES[name] = {
    setTimeout: (f, ms, ...a) => setTimeout(f, ms >= 1000 && ms <= 5000 ? ms / 100 : ms, ...a), // the pauses before sending
    setInterval: (f) => minutes.push(f),
    require: (m) => ({ 'expo-iap': iap })[m],
    fetch: async (url, o) => {
      if (p.offline) throw new Error('no connection');
      p.sent.push({ url: String(url), method: o.method, body: o.body ? JSON.parse(o.body) : null });
      const res = await realFetch(url, o);
      if (p.loseAnswer?.(String(url), o)) throw new Error('connection lost');
      return res;
    },
    native: {
      'react-native': {
        Alert: { alert: (title, text) => p.alerts.push(text || title) },
        AppState: { currentState: 'active', addEventListener: (_, f) => (appState.add(f), { remove: () => appState.delete(f) }) },
        Linking: {},
        Platform: { OS: 'ios' },
      },
      'expo-constants': { expoConfig: { version: '1.0.0' } },
      'expo-localization': { getLocales: () => [{ languageCode: locale }] },
      'expo-secure-store': {
        getItemAsync: async (k) => keychain[k] ?? null,
        setItemAsync: async (k, v) => { keychain[k] = v; },
        deleteItemAsync: async (k) => { delete keychain[k]; },
        AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
      },
      '@react-native-async-storage/async-storage': {
        getItem: native((k) => disk[k] ?? null),
        setItem: native((k, v) => { disk[k] = v; }),
        removeItem: native((k) => { delete disk[k]; }),
      },
      'expo-file-system/legacy': {
        documentDirectory: 'file:///doc/', cacheDirectory: 'file:///cache/',
        makeDirectoryAsync: async () => {},
        moveAsync: async ({ to }) => { p.files.add(to.split('/').pop()); },
        deleteAsync: async (uri) => { p.files.delete(uri.split('/').pop()); },
      },
      'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' } },
      'expo-audio': { setAudioModeAsync: async () => {} },
      'expo-speech': {},
      'expo-notifications': {
        SchedulableTriggerInputTypes: { DATE: 'date' }, AndroidImportance: {},
        setNotificationHandler() {}, setNotificationChannelAsync: async () => {},
        getPermissionsAsync: permission,
        requestPermissionsAsync: async () => { p.allowed = 'granted'; return permission(); },
        getAllScheduledNotificationsAsync: async () => [...p.notifications.values()],
        scheduleNotificationAsync: async (n) => { p.notifications.set(n.identifier, n); },
        cancelScheduledNotificationAsync: async (id) => { p.notifications.delete(id); },
        addNotificationResponseReceivedListener: () => ({ remove() {} }),
        getLastNotificationResponse: () => null, clearLastNotificationResponse() {},
      },
    },
  };

  const src = (file) => import(new URL(`../src/${file}.js?phone=${name}`, import.meta.url).href);
  const [{ useLingua }, auth] = [await src('useLingua'), await src('auth')];
  function Screen() {
    p.app = useLingua({ openTab() {} });
    return null;
  }
  const { error } = console;
  console.error = (...a) => /react-test-renderer is deprecated/.test(a[0]) || error(...a);
  TestRenderer.create(React.createElement(Screen));
  console.error = error;

  // Waits until the condition holds, or fails with its text
  p.until = async (f, ms = 3000) => {
    for (const end = Date.now() + ms; !(p.app && f(p.app)); await sleep(5)) {
      if (Date.now() > end) throw new Error(`waited too long for ${f}; words: ${p.words()}`);
    }
  };
  p.synced = async () => {
    await sleep(10); // p.app is what was drawn last
    await p.until((a) => a.syncState === 'ok' && !a.words.some((w) => w.dirty) && !Object.keys(JSON.parse(disk.ll_sync_v1).deleted).length);
  };
  p.words = () => p.app.words.map((w) => w.word + (w.photo ? '+' : '')).sort().join(' ');
  p.id = (word) => p.app.words.find((w) => w.word === word)?.id;
  p.add = async (word, more) => {
    await p.app.addWord({ word, translation: 't', lang: 'en', nativeLang: 'uk', example: '', ...more });
    await sleep(10); // until it is drawn
  };
  p.addWithPhoto = (word) => p.add(word, { photo: `file:///cache/${word}.jpg`, ratio: 1 });
  p.minute = () => minutes.forEach((f) => f());
  p.open = async (email, how) => {
    const user = await (how === 'new' ? auth.register(email, 'password1', 'U') : auth.login(email, 'password1'));
    await p.app.enterAccount(user, how === 'new');
    await sleep(20);
  };
  p.signUp = (email) => p.open(email, 'new');
  p.signIn = (email) => p.open(email);

  await p.until((a) => a.ready);
  if (!disk.ll_onboarded_v1) await p.app.finishOnboarding({ langs: { targetLang: 'en', nativeLang: 'uk' } });
  await sleep(20);
  return p;
}
