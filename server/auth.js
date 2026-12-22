// Accounts: sign-up, sign-in, sessions, password reset, deletion. Only the built-in crypto.
//   password -> scrypt (salt + 64 bytes)
//   session  -> our own signed token: base64url(payload).hmacSHA256
const crypto = require('crypto');
const { promisify } = require('util');
const env = require('./env');
const store = require('./store');
const mail = require('./mail');

const SECRET =
  env.AUTH_SECRET ||
  (() => {
    if (process.env.NODE_ENV !== 'test')
      console.warn('auth: AUTH_SECRET is not set, using a temporary one (sessions end on restart)');
    return crypto.randomBytes(32).toString('hex');
  })();

const TOKEN_DAYS = 180;
const RESET_MINUTES = 15;
const RESET_TRIES = 5;

// ---------- passwords ----------
// Asynchronous: the sync version blocks the whole server for ~50-100 ms per sign-in.
const scrypt = promisify(crypto.scrypt);

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + (await scrypt(password, salt, 64)).toString('hex');
}
// A valid-looking hash for unknown emails, so that the response time does not reveal
// whether an account exists.
const DUMMY = '0'.repeat(32) + ':' + '0'.repeat(128);
async function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || DUMMY).split(':');
  const a = Buffer.from(hash || '', 'hex');
  const b = await scrypt(password, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b) && !!stored;
}
const passwordOk = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 200;

// ---------- tokens ----------
const hmac = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('base64url');

function verify(token) {
  const [body, sig] = String(token).split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(hmac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return p.exp && Date.now() < p.exp ? p : null;
  } catch (_) {
    return null;
  }
}
// tv = token version: raising it on the user instantly ends every session issued before
function makeToken(user) {
  const body = Buffer.from(
    JSON.stringify({ uid: user.id, tv: user.tv || 0, exp: Date.now() + TOKEN_DAYS * 86400000 })
  ).toString('base64url');
  return body + '.' + hmac(body);
}

// ---------- users ----------
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const emailId = (email) => crypto.createHash('sha256').update(email).digest('hex');
const AVATARS = ['wave', 'celebrate', 'think', 'encourage'];

function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name || '', avatar: u.avatar || 'wave', createdAt: u.createdAt };
}
const session = (u) => ({ user: publicUser(u), token: makeToken(u) });

async function register(body) {
  const email = normEmail(body?.email);
  const name = String(body?.name || '').trim().slice(0, 40);
  if (!emailRe.test(email) || email.length > 200) return { error: 'INVALID_EMAIL', status: 400 };
  if (!passwordOk(body?.password)) return { error: 'WEAK_PASSWORD', status: 400 };
  if (await store.findBy('users', 'email', email)) return { error: 'EMAIL_TAKEN', status: 409 };

  const user = {
    id: crypto.randomUUID(),
    email,
    name: name || email.split('@')[0].slice(0, 40),
    avatar: 'wave',
    pass: await hashPassword(body.password),
    seed: crypto.randomBytes(8).toString('hex'), // this user's own word-of-the-day order
    tv: 0,
    createdAt: Date.now(),
  };
  // The search above is not atomic: two simultaneous sign-ups would create two accounts
  // with one email. Creating the email document is atomic, so only one of them wins.
  const claim = { uid: user.id, at: Date.now() };
  if (!(await store.create('emails', emailId(email), claim))) {
    // A claim without an account is left by a failure halfway. A fresh one may be a sign-up in progress.
    const old = await store.get('emails', emailId(email));
    const stale = old && Date.now() - (old.at || 0) > 60000 && !(await store.get('users', old.uid));
    if (!stale) return { error: 'EMAIL_TAKEN', status: 409 };
    await store.put('emails', emailId(email), claim);
  }
  try {
    await store.put('users', user.id, user);
  } catch (e) {
    await store.del('emails', emailId(email)).catch(() => {}); // do not leave the email locked
    throw e;
  }
  return session(user);
}

async function login(body) {
  const user = await store.findBy('users', 'email', normEmail(body?.email));
  const ok = await verifyPassword(String(body?.password || '').slice(0, 200), user?.pass);
  return ok ? session(user) : { error: 'BAD_CREDENTIALS', status: 401 };
}

// Returns the user, or null if the token is missing or invalid. A storage failure THROWS:
// answering 401 to it would log everyone out because of a short outage.
async function userFromRequest(req) {
  const h = String(req.headers.authorization || '');
  const payload = h.startsWith('Bearer ') ? verify(h.slice(7)) : null;
  if (!payload) return null;
  const user = await store.get('users', payload.uid);
  // The app must know the difference: words of a deleted account become a guest's words again
  if (!user) req.accountGone = true;
  return user && (user.tv || 0) === (payload.tv || 0) ? user : null;
}

async function updateProfile(user, patch) {
  const next = await store.mutate('users', user.id, (u) => {
    if (!u) return undefined;
    if (typeof patch?.name === 'string' && patch.name.trim()) u.name = patch.name.trim().slice(0, 40);
    if (AVATARS.includes(patch?.avatar)) u.avatar = patch.avatar;
    return u;
  });
  return publicUser(next || user);
}

// ---------- password reset ----------
const codeHash = (email, code) => hmac('reset:' + email + ':' + code);

async function forgot(body) {
  const email = normEmail(body?.email);
  if (!emailRe.test(email)) return { error: 'INVALID_EMAIL', status: 400 };
  if (!mail.ENABLED) return { error: 'MAIL_OFF', status: 503 };
  const user = await store.findBy('users', 'email', email);
  // The answer is the same whether or not the account exists
  if (user) {
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await store.put('resets', emailId(email), {
      hash: codeHash(email, code),
      exp: Date.now() + RESET_MINUTES * 60000,
      tries: 0,
    });
    await mail.sendResetCode(email, code, body?.lang);
  }
  return { ok: true };
}

async function reset(body) {
  const email = normEmail(body?.email);
  if (!passwordOk(body?.password)) return { error: 'WEAK_PASSWORD', status: 400 };
  let good = false;
  // Count the attempt and check the code in one atomic step, otherwise parallel
  // requests would get more than five tries.
  await store.mutate('resets', emailId(email), (r) => {
    good = false;
    if (!r || r.used || r.tries >= RESET_TRIES || Date.now() > r.exp) return undefined;
    good = r.hash === codeHash(email, String(body?.code || '').trim());
    return { ...r, tries: r.tries + 1, used: good };
  });
  const user = good ? await store.findBy('users', 'email', email) : null;
  if (!user) return { error: 'BAD_CODE', status: 400 };
  const pass = await hashPassword(body.password);
  const next = await store.mutate('users', user.id, (u) => u ? { ...u, pass, tv: (u.tv || 0) + 1 } : undefined);
  await store.del('resets', emailId(email));
  return next ? session(next) : { error: 'BAD_CODE', status: 400 };
}

// The account itself goes last: while it exists, a failed deletion can be repeated
async function remove(user) {
  await store.del('resets', emailId(user.email));
  await store.del('emails', emailId(user.email));
  await store.del('users', user.id);
}

module.exports = { register, login, forgot, reset, remove, userFromRequest, updateProfile, publicUser };
