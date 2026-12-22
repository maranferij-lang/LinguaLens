// Password reset emails through the Resend HTTP API. Without RESEND_API_KEY and MAIL_FROM
// the feature is off and the app shows the support address instead.
const env = require('./env');

const ENABLED = !!(env.RESEND_API_KEY && env.MAIL_FROM);

async function sendResetCode(to, code, lang) {
  const uk = lang === 'uk';
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to: [to],
      subject: uk ? `${code} — код для LinguaLens` : `${code} is your LinguaLens code`,
      text: uk
        ? `Твій код для нового пароля: ${code}\nВін діє 15 хвилин. Якщо це не ти, просто проігноруй цей лист.`
        : `Your code to set a new password: ${code}\nIt works for 15 minutes. If this was not you, ignore this email.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error('mail ' + res.status);
}

module.exports = { ENABLED, sendResetCode };
