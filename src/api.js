// Network layer. AI keys live ONLY on the server.
//
// Every failure becomes an Error whose `code` is either from the server (SCAN_LIMIT, EMAIL_TAKEN, ...)
// or one of ours: OFFLINE, TIMEOUT, HTTP_<status>.
import { APP_TOKEN, SERVER_URL } from './config';
import { localDayKey } from './dates.js';

let token = '';
let device = '';
let onSessionDead = null;

export const setSessionToken = (t) => { token = t || ''; };
export const setDeviceId = (id) => { device = id; };
export const setSessionDeadHandler = (fn) => { onSessionDead = fn; };

const fail = (code, status) => Object.assign(new Error(code), { code, status });

export async function request(path, { method = 'GET', body, timeout = 20000 } = {}) {
  if (!SERVER_URL) throw fail('OFFLINE');
  const sentToken = token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(SERVER_URL + path, {
      method,
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-device-id': device,
        ...(APP_TOKEN ? { 'x-app-token': APP_TOKEN } : {}),
        ...(sentToken ? { authorization: 'Bearer ' + sentToken } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    // The timer covers the body too: a connection may hang in the middle of an answer
    const data = await res.json().catch(() => null);
    if (controller.signal.aborted) throw fail('TIMEOUT');
    if (res.ok && data) return data;

    const err = fail(data?.error || 'HTTP_' + res.status, res.status);
    // Only for the session that made the request: a late answer must not end a new one
    const dead = err.code === 'UNAUTHORIZED' || err.code === 'ACCOUNT_GONE';
    if (dead && sentToken && sentToken === token) onSessionDead?.(err.code);
    throw err;
  } catch (e) {
    if (e.code) throw e;
    throw fail(controller.signal.aborted ? 'TIMEOUT' : 'OFFLINE');
  } finally {
    clearTimeout(timer);
  }
}

// ---------- RECOGNITION ----------
// Healthy recognition takes 1.5-3 s. The server gives up after 22, we wait a little longer
// so that its answer still arrives.
export async function recognizeImage(image, lang, nativeLang) {
  const d = await request('/scan', {
    method: 'POST',
    body: { image, lang, nativeLang, day: localDayKey() },
    timeout: 28000,
  });
  return {
    left: d.scansLeft,
    card: {
      word: d.word,
      ipa: d.ipa || '',
      translation: d.translation || '',
      example: d.example || '',
      exampleTranslation: d.example_translation || '',
      box: d.box || null,
      outline: d.outline || null,
      lang,
      nativeLang,
    },
  };
}

// ---------- ACCOUNT ----------
const post = (path, body, timeout) => request(path, { method: 'POST', body, timeout });

export const apiRegister = (email, password, name) => post('/auth/register', { email, password, name });
export const apiLogin = (email, password) => post('/auth/login', { email, password });
export const apiForgot = (email, lang) => post('/auth/forgot', { email, lang });
export const apiReset = (email, code, password) => post('/auth/reset', { email, code, password });
export const apiMe = () => request('/me');
export const apiAccountGone = (uid) => request('/account-gone?uid=' + uid);
export const apiUpdateProfile = (patch) => request('/me', { method: 'PATCH', body: patch });
export const apiDeleteAccount = () => request('/me', { method: 'DELETE', timeout: 40000 });

// ---------- DATA ----------
export const apiSync = (payload) => post('/sync', payload, 40000);
export const apiSubscription = () => request('/subscription');
export const apiSubmitPurchases = (transactions) => post('/subscription', { transactions });
export const apiEvents = (body) => post('/events', body);
export const apiEraseStats = () => request('/events', { method: 'DELETE' });
export const apiWordOfDay = (days, lang, native) =>
  request(`/word-of-day?days=${days}&lang=${lang}&native=${native}&from=${localDayKey()}`, { timeout: 45000 });

// ---------- CONNECTION CHECK (development only) ----------
export async function checkServer() {
  try {
    const d = await request('/health', { timeout: 6000 });
    return { ok: !!d.ok, provider: d.provider || '?' };
  } catch (_) {
    return { ok: false };
  }
}
