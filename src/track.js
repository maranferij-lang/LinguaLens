// First-party metrics: which screens work and which do not. Goes to our own server only,
// tied to a random installation id, never contains words, photos, names or emails.
// Can be turned off in settings. Definitions are in KPI.md.
import { apiEraseStats, apiEvents } from './api';
import { APP_VERSION } from './config';
import { localDayKey } from './dates.js';
import { KEYS, load, save } from './storage';

const MAX_QUEUE = 300;
let queue = [];
let enabled = null; // null until the settings are read: these first events are kept, not sent
let timer = null;
let sending = null;
let mustErase = false;
let lang = '';

export async function startTracking({ allowed, uiLang }) {
  const before = queue;
  const [saved, erase] = await Promise.all([load(KEYS.events, []), load(KEYS.eraseStats, 0)]);
  queue = [...saved, ...before];
  mustErase = !!erase;
  setTracking(allowed, uiLang);
  if (mustErase) erased();
}

export function setTracking(allowed, uiLang) {
  enabled = allowed;
  if (uiLang) lang = uiLang;
  if (!enabled) queue = [];
  save(KEYS.events, queue.length ? queue : null);
  if (enabled) schedule();
}

// Turned off by the person: what the server has already collected goes too
export function eraseTracking() {
  setTracking(false);
  mustErase = true;
  save(KEYS.eraseStats, 1);
  return erased();
}

// Without a connection it is repeated on the next launch, and in any case before anything new is sent
async function erased() {
  await sending; // otherwise a request in flight would create the record again
  try {
    await apiEraseStats();
    mustErase = false;
    await save(KEYS.eraseStats, null);
  } catch (_) {}
  return !mustErase;
}

export function track(name, extra) {
  if (enabled === false) return;
  queue.push({ name, day: localDayKey(), ...extra });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (!enabled) return;
  save(KEYS.events, queue);
  schedule();
}

function schedule() {
  if (!timer && queue.length) timer = setTimeout(flush, 4000);
}

export function flush() {
  clearTimeout(timer);
  timer = null;
  if (!enabled || !queue.length) return sending;
  sending ||= send().finally(() => { sending = null; });
  return sending;
}

async function send() {
  const batch = queue.slice(0, 200);
  try {
    if (mustErase) {
      await apiEraseStats();
      mustErase = false;
      await save(KEYS.eraseStats, null);
    }
    await apiEvents({ events: batch, version: APP_VERSION, lang });
    queue = queue.filter((e) => !batch.includes(e));
    await save(KEYS.events, queue.length ? queue : null);
  } catch (_) {
    // stays in the queue until the next event or launch
  }
}

export function trackCrash(error, where) {
  const info = `${where}: ${error?.message || error}\n${String(error?.stack || '').slice(0, 1200)}`;
  track('crash', { info });
  return flush();
}

// Errors outside of rendering do not reach ErrorBoundary
export function catchGlobalErrors() {
  const prev = global.ErrorUtils?.getGlobalHandler?.();
  global.ErrorUtils?.setGlobalHandler?.((error, fatal) => {
    if (fatal) trackCrash(error, 'fatal');
    prev?.(error, fatal);
  });
}
