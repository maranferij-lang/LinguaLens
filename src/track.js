// First-party metrics: which screens work and which do not. Goes to our own server only,
// tied to a random installation id, never contains words, photos, names or emails.
// Can be turned off in settings. Definitions are in KPI.md.
import { apiEvents } from './api';
import { APP_VERSION } from './config';
import { localDayKey } from './dates.js';
import { KEYS, load, save } from './storage';

const MAX_QUEUE = 300;
let queue = [];
let enabled = false; // until the settings are read
let timer = null;
let sending = false;
let lang = '';

export async function startTracking({ allowed, uiLang }) {
  const before = queue;
  queue = [...(await load(KEYS.events, [])), ...before];
  setTracking(allowed, uiLang);
}

export function setTracking(allowed, uiLang) {
  enabled = allowed;
  if (uiLang) lang = uiLang;
  if (!enabled) queue = [];
  save(KEYS.events, queue.length ? queue : null);
  if (enabled) schedule();
}

export function track(name, extra) {
  queue.push({ name, day: localDayKey(), ...extra });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (!enabled) return;
  save(KEYS.events, queue);
  schedule();
}

function schedule() {
  if (!timer && queue.length) timer = setTimeout(flush, 4000);
}

export async function flush() {
  clearTimeout(timer);
  timer = null;
  if (!enabled || sending || !queue.length) return;
  sending = true;
  const batch = queue.slice(0, 200);
  try {
    await apiEvents({ events: batch, version: APP_VERSION, lang });
    queue = queue.filter((e) => !batch.includes(e));
    await save(KEYS.events, queue.length ? queue : null);
  } catch (_) {
    // stays in the queue until the next event or launch
  }
  sending = false;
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
