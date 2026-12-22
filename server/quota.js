// Daily scan quotas. They live on the server: the counter in the app resets with a reinstall
// and is trivially editable, while every scan costs us money.
const env = require('./env');
const store = require('./store');

const DAY = 86400000;
const FREE_SHARE = 0.7;
const utcDay = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);

// The day changes at the user's midnight, so the app sends its local date. We accept only
// dates that really exist somewhere on Earth right now: yesterday, today or tomorrow in UTC.
function localDay(value) {
  const ok = [-1, 0, 1].some((d) => utcDay(Date.now() + d * DAY) === value);
  return ok ? value : utcDay();
}

// Takes one scan. Counting first and refunding on failure (instead of checking first)
// means parallel requests cannot slip past the limit.
async function take(principal, day, pro) {
  const limit = pro ? env.PRO_SCANS_PER_DAY : env.FREE_SCANS_PER_DAY;
  const mine = `${principal}_${day}`;
  const all = 'all_' + utcDay();
  // The last part of the daily budget is for those who pay: free scans must not switch Pro off
  const cap = pro ? env.MAX_SCANS_PER_DAY : Math.floor(env.MAX_SCANS_PER_DAY * FREE_SHARE);
  const { n } = await store.incr('quota', mine, { n: 1 });
  // Only the person's scan is returned. The service-wide counter is about money,
  // and an AI call that recognized nothing has been paid for all the same.
  const refund = () => store.incr('quota', mine, { n: -1 });
  if (n > limit) {
    await refund();
    return { denied: pro ? 'RATE' : 'SCAN_LIMIT' };
  }
  let total;
  try {
    total = await store.incr('quota', all, { n: 1 });
  } catch (e) {
    await refund().catch(() => {});
    throw e;
  }
  if (total.n > cap) {
    // no AI call follows, so the shared counter gets its scan back too
    await Promise.all([refund(), store.incr('quota', all, { n: -1 })]);
    console.error(`BUDGET: MAX_SCANS_PER_DAY reached for ${pro ? 'everyone' : 'free scans'}`);
    return { denied: 'BUSY' };
  }
  return { left: pro ? null : limit - n, refund };
}

// Word of the day: a translation is paid for once and kept forever, but new ones cost money too
async function takeWord() {
  const { n } = await store.incr('quota', 'wod_' + utcDay(), { n: 1 });
  return n <= env.MAX_WORDS_PER_DAY;
}

const returnWord = () => store.incr('quota', 'wod_' + utcDay(), { n: -1 });

module.exports = { take, takeWord, returnWord, localDay, utcDay };
