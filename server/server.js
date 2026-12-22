// LinguaLens server: holds the AI keys (the app never sees them), accounts, dictionary sync,
// quotas, subscription checks and product metrics.
// Start: npm start (reads settings from .env). No external dependencies, Node 20+.
const env = require('./env'); // first: the other modules read the settings when they load
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const store = require('./store');
const auth = require('./auth');
const ai = require('./ai');
const subs = require('./subs');
const quota = require('./quota');
const vault = require('./sync');
const kpi = require('./kpi');
const legal = require('./legal');
const words = require('./words');
const { hit, clientIp } = require('./limits');

const MIN = 60000;
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    // Only for diagnostics from a browser. No cookies are used, so '*' gives nothing away.
    'Access-Control-Allow-Origin': '*',
    ...HEADERS,
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

// Reads a JSON object. Too large: we stop keeping the data but let the request finish,
// because destroying the socket gives the app "no internet" instead of a clear answer.
function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > limit) {
      req.resume();
      return reject(new HttpError(413, 'TOO_LARGE'));
    }
    let size = 0;
    let chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        chunks = [];
        reject(new HttpError(413, 'TOO_LARGE'));
        if (size > limit * 4) req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        const o = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0;
        resolve(o);
      } catch (_) {
        reject(new HttpError(400, 'BAD_JSON'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'BAD_REQUEST')));
  });
}

const sameSecret = (a, b) => {
  const h = (x) => crypto.createHash('sha256').update(String(x)).digest();
  return crypto.timingSafeEqual(h(a), h(b));
};

// A random id created by the app on the first launch. Stored only as a hash.
function deviceOf(req) {
  const id = req.headers['x-device-id'];
  return typeof id === 'string' && /^[\w-]{16,64}$/.test(id)
    ? 'd_' + crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)
    : null;
}

const checkApp = (req) => {
  if (env.APP_TOKEN && !sameSecret(req.headers['x-app-token'] || '', env.APP_TOKEN)) throw new HttpError(401, 'NO_ACCESS');
};

const noSession = (req) => new HttpError(401, req.accountGone ? 'ACCOUNT_GONE' : 'UNAUTHORIZED');

// Who is asking: an account, or an installation without one
async function caller(req) {
  const user = await auth.userFromRequest(req);
  // A session was sent but it is no longer valid: say so instead of quietly treating
  // the person as a guest, otherwise the app never learns that it has to sign in again.
  if (!user && req.headers.authorization) throw noSession(req);
  if (!user) checkApp(req);
  const device = deviceOf(req);
  if (!user && !device) throw new HttpError(401, 'NO_ACCESS');
  return { user, device, principal: user ? 'u_' + user.id : device };
}
async function needUser(req) {
  const user = await auth.userFromRequest(req);
  if (!user) throw noSession(req);
  return user;
}
const limit = (key, max, ms = MIN, code = 'RATE') => {
  if (hit(key, max, ms)) throw new HttpError(429, code);
};

// Sign-in: a wide limit per address (a dormitory shares one IP), a strict one per email.
async function authRoute(req, action) {
  checkApp(req);
  limit('auth:' + clientIp(req), 30, 15 * MIN, 'TOO_MANY_ATTEMPTS');
  const body = await readJson(req, 4096);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 200);
  limit(`auth:${req.url.split('?')[0]}:${email}`, action === auth.forgot ? 3 : 10, 15 * MIN, 'TOO_MANY_ATTEMPTS');
  const r = await action(body);
  return r.error ? [r.status, { error: r.error }] : [200, r];
}

const routes = {
  'GET /health': async () => [200, { ok: true, provider: env.PROVIDER, store: store.MODE }],

  'POST /auth/register': (req) => authRoute(req, auth.register),
  'POST /auth/login': (req) => authRoute(req, auth.login),
  'POST /auth/forgot': (req) => authRoute(req, auth.forgot),
  'POST /auth/reset': (req) => authRoute(req, auth.reset),

  'GET /me': async (req) => [200, { user: auth.publicUser(await needUser(req)) }],
  // Whose words lie on a signed-out phone: does that account still exist?
  'GET /account-gone': async (req, q) => {
    await needUser(req);
    const uid = q.get('uid') || '';
    if (!/^[\w-]{1,64}$/.test(uid)) throw new HttpError(400, 'BAD_REQUEST');
    return [200, { gone: !(await store.get('users', uid)) }];
  },
  'PATCH /me': async (req) => {
    const user = await needUser(req);
    return [200, { user: await auth.updateProfile(user, await readJson(req, 4096)) }];
  },
  // App Store Guideline 5.1.1(v): an account created in the app is deleted in the app.
  // The data goes first: if it fails midway, the person can still sign in and repeat.
  'DELETE /me': async (req) => {
    const user = await needUser(req);
    await vault.wipe(user.id);
    await store.del('subs', 'u_' + user.id);
    await auth.remove(user);
    // A sync that was running at this moment could have written the words again
    await vault.wipe(user.id).catch((e) => console.error('wipe:', e.message));
    return [200, { ok: true }];
  },

  'POST /sync': async (req) => {
    const user = await needUser(req);
    limit('sync:' + user.id, 30);
    const out = await vault.sync(user.id, await readJson(req, 3 * 1024 * 1024));
    if (!(await store.get('users', user.id))) {
      await vault.wipe(user.id); // deleted while we were writing
      throw new HttpError(401, 'ACCOUNT_GONE');
    }
    return [200, out];
  },

  // ?days=7&lang=en&native=uk&from=2026-07-21 (from = the user's local date)
  'GET /word-of-day': async (req, q) => {
    const who = await caller(req);
    limit('wod:' + who.principal, 20);
    limit('wod:' + clientIp(req), 60);
    const days = Math.min(Math.max(Math.trunc(Number(q.get('days'))) || 7, 1), 14);
    const lang = ai.isLang(q.get('lang')) ? q.get('lang') : 'en';
    const native = ai.isLang(q.get('native')) ? q.get('native') : 'uk';
    const from = Date.parse(quota.localDay(q.get('from')));
    const seed = who.user?.seed || who.principal;
    const list = await Promise.all(
      Array.from({ length: days }, async (_, i) => {
        const date = quota.utcDay(from + i * 86400000);
        try {
          return { date, ...(await ai.translateWord(words.wordForDay(seed, date), lang, native)) };
        } catch (e) {
          console.error('word-of-day:', e.message);
          return null; // a card without a translation is worse than no card: the app asks again later
        }
      })
    );
    const ready = list.filter(Boolean);
    return ready.length ? [200, { words: ready }] : [503, { error: 'BUSY' }];
  },

  'POST /scan': async (req) => {
    const t0 = Date.now();
    const who = await caller(req);
    limit('scan:' + who.principal, env.RATE_PER_MIN);
    limit('scan:' + clientIp(req), env.RATE_PER_MIN * 6); // a school or a mobile operator shares one address
    // The app sends a 1024 px JPEG, 150-400 KB in base64
    const body = await readJson(req, 4 * 1024 * 1024);
    if (typeof body.image !== 'string' || !body.image.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.image)) {
      return [400, { error: 'BAD_IMAGE' }];
    }
    const lang = ai.isLang(body.lang) ? body.lang : 'en';
    const native = ai.isLang(body.nativeLang) ? body.nativeLang : 'uk';

    const sub = await subs.status([who.principal, who.device]);
    // Empty scans are free for the person, not for us
    limit('tries:' + who.principal, sub.pro ? 600 : 60, 24 * 60 * MIN);
    // Many "devices" or accounts behind one address
    if (!sub.pro) limit('scanday:' + clientIp(req), 300, 24 * 60 * MIN, 'BUSY');
    const ticket = await quota.take(who.principal, quota.localDay(body.day), sub.pro);
    if (ticket.denied === 'SCAN_LIMIT') return [402, { error: 'SCAN_LIMIT' }];
    if (ticket.denied) return [ticket.denied === 'RATE' ? 429 : 503, { error: ticket.denied }];

    let result = null;
    try {
      result = await ai.recognize(body.image, lang, native);
    } finally {
      // The person pays with a scan only for a recognized word
      if (!result) await ticket.refund().catch((e) => console.error('refund:', e.message));
    }
    console.log(`scan ${lang}->${native} ${Date.now() - t0}ms ${result ? 'ok' : 'empty'}`);
    return result ? [200, { ...result, scansLeft: ticket.left }] : [422, { error: 'NO_OBJECT' }];
  },

  'GET /subscription': async (req) => {
    const who = await caller(req);
    return [200, await subs.status([who.principal, who.device])];
  },
  'POST /subscription': async (req) => {
    const who = await caller(req);
    limit('sub:' + who.principal, 20);
    const { transactions } = await readJson(req, 256 * 1024);
    const r = await subs.submit(who.principal, transactions);
    // also on the installation: Pro must not vanish when the person signs out
    if (who.user && who.device && r.verified) await subs.submit(who.device, transactions);
    return [200, r];
  },
  // The URL for App Store Connect -> App Store Server Notifications (version 2)
  'POST /appstore/notifications': async (req) => {
    const { signedPayload } = await readJson(req, 256 * 1024);
    let ok = false;
    try {
      ok = await subs.notification(signedPayload);
    } catch (e) {
      // our own failure: Apple retries on 5xx. A bad signature: there is nothing to retry.
      if (/firestore|metadata|fetch|abort/i.test(e.message)) throw e;
      console.warn('app store notification rejected:', e.message);
      return [400, { error: 'BAD_SIGNATURE' }];
    }
    return [200, { ok }];
  },

  'POST /events': async (req) => {
    checkApp(req);
    const device = deviceOf(req);
    if (!device) throw new HttpError(401, 'NO_ACCESS');
    limit('ev:' + device, 20);
    limit('ev:' + clientIp(req), 120);
    await kpi.track(device, await readJson(req, 64 * 1024));
    return [200, { ok: true }];
  },
  // Statistics are turned off in Settings: what has been collected goes too.
  // Nobody else can find this record, it is not connected to an account.
  'DELETE /events': async (req) => {
    checkApp(req);
    const device = deviceOf(req);
    if (!device) throw new HttpError(401, 'NO_ACCESS');
    limit('ev:' + device, 20);
    await store.del('devices', device);
    return [200, { ok: true }];
  },
  // curl -H "authorization: Bearer $ADMIN_TOKEN" "https://.../admin/kpi?from=2027-01-01&to=2027-01-31"
  'GET /admin/kpi': async (req, q) => {
    limit('admin:' + clientIp(req), 10);
    if (!env.ADMIN_TOKEN || !sameSecret(req.headers.authorization || '', 'Bearer ' + env.ADMIN_TOKEN)) throw new HttpError(401, 'NO_ACCESS');
    return [200, await kpi.report(q.get('from') || '', q.get('to') || '')];
  },
};

async function handle(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, authorization, x-app-token, x-device-id',
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '600',
    });
    return res.end();
  }
  try {
    const [path, query = ''] = req.url.split('?');
    const q = new URLSearchParams(query);
    if (req.method === 'GET') {
      const html = legal.page(path.slice(1), q.get('lang') || String(req.headers['accept-language'] || '').slice(0, 2));
      if (html) return send(res, 200, html, 'text/html; charset=utf-8');
    }
    const key = req.method + ' ' + path;
    if (!Object.hasOwn(routes, key)) return send(res, 404, { error: 'NOT_FOUND' });
    const [status, body] = await routes[key](req, q);
    send(res, status, body);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message });
    // Details go to the log only: provider errors contain project ids and quotas
    console.error(req.method, req.url.split('?')[0], e.message);
    if (e.code === 'AI_TIMEOUT') return send(res, 504, { error: 'AI_TIMEOUT' });
    if (String(e.code).startsWith('AI_')) return send(res, 502, { error: e.code });
    send(res, 500, { error: 'SERVER_ERROR' });
  }
}

const server = http.createServer(handle);
server.requestTimeout = 60000;

if (require.main === module) {
  const problems = env.productionProblems();
  if (env.IS_CLOUD && problems.length) {
    console.error('Refusing to start in the cloud. Missing: ' + problems.join('; '));
    process.exit(1);
  }
  if (env.IS_CLOUD && !env.ADMIN_TOKEN) console.warn('ADMIN_TOKEN is not set: /admin/kpi is closed');
  process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));
  // Cloud Run sends SIGTERM before stopping: finish the scans that are in progress
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 9000).unref();
  });
  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`LinguaLens server: ${env.PROVIDER}, ${store.MODE}, port ${env.PORT}`);
    if (env.IS_CLOUD) return;
    for (const net of Object.values(os.networkInterfaces()).flat()) {
      if (net.family === 'IPv4' && !net.internal) console.log(`  Wi-Fi: http://${net.address}:${env.PORT}`);
    }
    console.log(`  check: http://localhost:${env.PORT}/health`);
  });
}

module.exports = { server };
