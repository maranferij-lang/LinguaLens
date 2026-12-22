// Shared test setup: a temporary database, fixed settings, a fake AI.
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingualens-'));
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATA_FILE: path.join(dir, 'data.json'),
  AUTH_SECRET: 'x'.repeat(64),
  APP_TOKEN: 'app-token',
  ADMIN_TOKEN: 'admin-token',
  GEMINI_API_KEY: 'k',
  PROVIDER: 'gemini',
  FREE_SCANS_PER_DAY: '5',
  RATE_PER_MIN: '1000',
  RESEND_API_KEY: 'r',
  MAIL_FROM: 'a@b.co',
  SUPPORT_EMAIL: 'help@example.com',
});
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

const { server } = require('../server');
const limits = require('../limits');

const realFetch = global.fetch;
const CARD = {
  word: 'mug', ipa: '/mʌɡ/', translation: 'кухоль', example: 'A mug.', example_translation: 'Кухоль.',
  box: [100, 100, 600, 600], outline: Array.from({ length: 12 }, (_, i) => [100 + i * 10, 200]),
};
const fake = { answer: () => CARD, status: 200, mails: [], aiCalls: 0 };
global.fetch = async (url, opts) => {
  if (String(url).includes('generativelanguage')) {
    fake.aiCalls++;
    const text = JSON.stringify(fake.answer(JSON.parse(opts.body)));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: fake.status });
  }
  if (String(url).includes('resend')) {
    fake.mails.push(JSON.parse(opts.body));
    return new Response('{}');
  }
  return realFetch(url, opts);
};

let base;
async function start() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port;
  return base;
}
const stop = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });

async function api(method, url, { body, token, device, app = 'app-token', headers = {} } = {}) {
  const res = await realFetch(base + url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(app ? { 'x-app-token': app } : {}),
      ...(device ? { 'x-device-id': device } : {}),
      ...(token ? { authorization: 'Bearer ' + token } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch (_) {}
  return { status: res.status, data };
}
let k = 0;
const signUp = async (email = `u${++k}@example.com`) => {
  const r = await api('POST', '/auth/register', { body: { email, password: 'password1', name: 'U' } });
  return { ...r.data, email, status: r.status };
};
const JPEG = '/9j/' + 'A'.repeat(100);
module.exports = { api, start, stop, signUp, fake, CARD, JPEG, limits };
