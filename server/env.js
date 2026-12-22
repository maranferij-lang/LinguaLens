// Loads server/.env (local run). In the cloud the variables come from the environment.
// Must be required BEFORE any module that reads process.env at load time:
// earlier it ran after auth/store were loaded, so AUTH_SECRET from .env was ignored
// and every restart logged everyone out.
const fs = require('fs');
const path = require('path');

if (process.env.NODE_ENV !== 'test') {
  try {
    const text = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (m && m[2] && process.env[m[1]] === undefined) {
        process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
      }
    }
  } catch (_) {}
}

const env = process.env;
const num = (name, dflt) => {
  const n = Number(env[name]);
  return env[name] !== undefined && env[name] !== '' && Number.isFinite(n) ? n : dflt;
};

// Cloud Run always sets K_SERVICE
const IS_CLOUD = !!env.K_SERVICE;

const config = {
  IS_CLOUD,
  PORT: num('PORT', 3000),
  PROVIDER: (env.PROVIDER || 'gemini').toLowerCase(),
  ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY || '',
  GEMINI_API_KEY: env.GEMINI_API_KEY || '',
  ANTHROPIC_MODEL: env.ANTHROPIC_MODEL || 'claude-haiku-4-5',
  GEMINI_MODEL: env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  APP_TOKEN: env.APP_TOKEN || '',
  AUTH_SECRET: env.AUTH_SECRET || '',
  ADMIN_TOKEN: env.ADMIN_TOKEN || '',
  FIRESTORE_PROJECT: env.FIRESTORE_PROJECT || '',
  RATE_PER_MIN: num('RATE_PER_MIN', 20),
  FREE_SCANS_PER_DAY: num('FREE_SCANS_PER_DAY', 5),
  PRO_SCANS_PER_DAY: num('PRO_SCANS_PER_DAY', 300), // fair use, stops a leaked token from draining the budget
  MAX_SCANS_PER_DAY: num('MAX_SCANS_PER_DAY', 5000), // the whole service: a hard ceiling on the bill for scans
  MAX_WORDS_PER_DAY: num('MAX_WORDS_PER_DAY', 2000), // new translations for the word of the day, short and cheap
  APPLE_BUNDLE_ID: env.APPLE_BUNDLE_ID || 'com.marik.lingualens',
  SUPPORT_EMAIL: env.SUPPORT_EMAIL || '',
  LEGAL_NAME: env.LEGAL_NAME || 'LinguaLens',
  RESEND_API_KEY: env.RESEND_API_KEY || '',
  MAIL_FROM: env.MAIL_FROM || '',
};

// What must be set before real users arrive. Starting without these in the cloud
// loses accounts (no Firestore) or sessions (random secret), so we refuse to start.
function productionProblems(c = config) {
  const bad = [];
  if (!c.AUTH_SECRET || c.AUTH_SECRET.length < 32) bad.push('AUTH_SECRET (32+ characters)');
  if (!c.FIRESTORE_PROJECT) bad.push('FIRESTORE_PROJECT');
  if (!c.APP_TOKEN) bad.push('APP_TOKEN');
  if (!c.SUPPORT_EMAIL) bad.push('SUPPORT_EMAIL (shown on /privacy and /support)');
  if (c.PROVIDER === 'anthropic' ? !c.ANTHROPIC_API_KEY : !c.GEMINI_API_KEY) bad.push('AI key for PROVIDER=' + c.PROVIDER);
  return bad;
}

module.exports = { ...config, productionProblems };
