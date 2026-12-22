// In-memory sliding-window limits. One Cloud Run instance = one counter, which is enough
// against floods; the money-related quotas live in the store (see quota.js).
const { IS_CLOUD } = require('./env');

const windows = new Map();

// Registers a hit and says whether the limit is exceeded.
function hit(key, max, windowMs) {
  const now = Date.now();
  let w = windows.get(key);
  if (!w || now > w.until) w = { times: [], until: 0 };
  w.times = w.times.filter((t) => now - t < windowMs);
  // a rejected request does not extend the block
  const over = w.times.length >= max;
  if (!over) w.times.push(now);
  w.until = now + windowMs;
  windows.set(key, w);
  if (windows.size > 5000) sweep(now);
  return over;
}

let lastSweep = 0;
function sweep(now) {
  if (now - lastSweep < 1000) return; // otherwise a flood of new keys makes every request O(n)
  lastSweep = now;
  for (const [k, w] of windows) if (now > w.until) windows.delete(k);
  // still too many: drop the oldest, memory matters more than precision
  for (const k of windows.keys()) {
    if (windows.size <= 50000) break;
    windows.delete(k);
  }
}

// Cloud Run APPENDS the real client address to X-Forwarded-For, everything before it is
// written by the client. Taking the first entry let anyone bypass every limit with one header.
function clientIp(req) {
  if (IS_CLOUD) {
    const list = String(req.headers['x-forwarded-for'] || '').split(',');
    const ip = list[list.length - 1].trim();
    if (ip) return ip;
  }
  return req.socket.remoteAddress || 'unknown';
}

module.exports = { hit, clientIp, reset: () => windows.clear() };
