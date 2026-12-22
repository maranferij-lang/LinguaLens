// Daily scan quotas. They live on the server: the counter in the app resets with a reinstall
// and is trivially editable, while every scan costs us money.
const env = require('./env');
const store = require('./store');

const DAY = 86400000;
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
  const { n } = await store.incr('quota', mine, { n: 1 });
  // Only the person's scan is returned. The service-wide counter is about money,
  // and an AI call that recognized nothing has been paid for all the same.
  const refund = () => store.incr('quota', mine, { n: -1 });
  if (n > limit) {
    await store.incr('quota', mine, { n: -1 });
    return { denied: pro ? 'RATE' : 'SCAN_LIMIT' };
  }
  const total = await store.incr('quota', all, { n: 1 });
  if (total.n > env.MAX_SCANS_PER_DAY) {
    await refund();
    console.error('BUDGET: MAX_SCANS_PER_DAY reached');
    return { denied: 'BUSY' };
  }
  return { left: pro ? null : limit - n, refund };
}

module.exports = { take, localDay, utcDay };
