// Product metrics. First-party only: no advertising ids, no third-party SDK, no email or words.
// One document per installation (a random id, hashed), from which activation, retention and
// conversion are computed. Definitions and targets are in KPI.md.
const store = require('./store');

const EVENTS = new Set([
  'open', 'langs_ok', 'onboarded', 'camera_no', 'ai_no', 'scan_ok', 'scan_empty', 'scan_fail', 'save', 'review', 'quiz', 'wod_save',
  'push_on', 'push_open', 'signup', 'limit_hit', 'paywall', 'buy_tap', 'buy_fail', 'trial', 'purchase',
  'restore', 'crash',
]);
const DAY = 86400000;
const okDay = (d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && Math.abs(Date.parse(d) - Date.now()) < 30 * DAY;

async function track(device, body) {
  const list = (Array.isArray(body?.events) ? body.events : [])
    .filter((e) => EVENTS.has(e?.name) && okDay(e.day))
    .slice(0, 200);
  if (!list.length) return;
  await store.mutate('devices', device, (d) => {
    const doc = d || { first: list.map((e) => e.day).sort()[0], days: [], n: {}, on: {} };
    for (const e of list) {
      if (!doc.days.includes(e.day)) doc.days.push(e.day);
      doc.n[e.name] = (doc.n[e.name] || 0) + 1;
      doc.on[e.name] = doc.on[e.name] || e.day; // the first time
      if (e.name === 'save' && e.day === doc.first) doc.s1 = (doc.s1 || 0) + 1; // words on the first day
      if (e.name === 'scan_ok' && Number.isFinite(e.ms)) {
        doc.ms = [...(doc.ms || []), Math.round(Math.min(e.ms, 60000))].slice(-20);
      }
    }
    doc.days = doc.days.sort().slice(-400);
    if (typeof body.version === 'string') doc.v = body.version.slice(0, 12);
    if (typeof body.lang === 'string') doc.lang = body.lang.slice(0, 5);
    return doc;
  });
  for (const e of list) {
    if (e.name === 'crash') console.error('APP CRASH', String(body.version), String(e.info || '').slice(0, 1500));
  }
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
const quantile = (arr, q) => (arr.length ? [...arr].sort((a, b) => a - b)[Math.min(arr.length - 1, Math.floor(arr.length * q))] : null);
const addDays = (day, k) => new Date(Date.parse(day) + k * DAY).toISOString().slice(0, 10);

// devices: [{ first, days, n, on, ms, s1 }], today: 'YYYY-MM-DD', from and to: only installs of these days
function compute(devices, today, from = '', to = '') {
  const c = devices.filter((d) => d.first >= from && (!to || d.first <= to));
  const did = (name) => c.filter((d) => d.n[name]).length;
  // Retention "on day k": only installs that are already older than k days count
  const retention = (k) => {
    const old = c.filter((d) => addDays(d.first, k) < today);
    return { pct: pct(old.filter((d) => d.days.includes(addDays(d.first, k))).length, old.length), of: old.length };
  };
  const ms = c.flatMap((d) => d.ms || []);
  const sum = (name) => c.reduce((s, d) => s + (d.n[name] || 0), 0);
  const scans = sum('scan_ok') + sum('scan_empty') + sum('scan_fail');
  const activeIn = (days) => devices.filter((d) => d.days.some((x) => x > addDays(today, -days) && x <= today)).length;
  // trials older than 8 days had time to turn into a payment
  const oldTrials = c.filter((d) => d.on.trial && addDays(d.on.trial, 8) < today);
  return {
    today,
    from: from || null,
    to: to || null,
    installs: c.length,
    dau: activeIn(1),
    wau: activeIn(7),
    mau: activeIn(30),
    onboarding: pct(did('onboarded'), c.length),
    langs_chosen: pct(did('langs_ok'), c.length),
    // activation = saved the first word on the day of the install
    activation: pct(c.filter((d) => d.on.save === d.first).length, c.length),
    saved_3_words: pct(c.filter((d) => d.s1 >= 3).length, c.length), // on the first day
    camera_refused: pct(did('camera_no'), c.length),
    ai_refused: pct(did('ai_no'), c.length),
    retention: { d1: retention(1), d7: retention(7), d30: retention(30) },
    push_opt_in: pct(did('push_on'), c.length),
    push_open: pct(did('push_open'), did('push_on')), // of those who allowed notifications
    signup: pct(did('signup'), c.length),
    scan_success: pct(sum('scan_ok'), scans),
    scan_ms: { p50: quantile(ms, 0.5), p95: quantile(ms, 0.95) },
    paywall_view: pct(did('paywall'), c.length),
    install_to_trial: pct(did('trial'), c.length),
    trial_to_paid: { pct: pct(oldTrials.filter((d) => d.n.purchase).length, oldTrials.length), of: oldTrials.length },
    install_to_paid: pct(did('purchase'), c.length),
    crash_free: c.length ? pct(c.length - did('crash'), c.length) : null,
  };
}

async function report(from, to) {
  const devices = [];
  for await (const { data } of store.list('devices')) devices.push(data);
  return compute(devices, new Date().toISOString().slice(0, 10), from, to);
}

module.exports = { track, report, compute, EVENTS };
