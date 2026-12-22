// Subscription state. The source of truth is what Apple signed, not what the app says.
//   txns/{originalTransactionId}: { boughtAt, until, grace, productId, trial, signedAt, owners[] }
//   subs/{principal}:             { txn }
// principal = "u_<user id>" for an account, "d_<device hash>" for a guest.
const store = require('./store');
const apple = require('./apple');

// One Apple ID may legitimately be used on several devices and accounts,
// but one transaction must not turn into Pro for the whole internet.
const MAX_OWNERS = 6;

async function saveTxn(t, principal, extraUntil = 0) {
  return store.mutate('txns', t.id, (old) => {
    const owners = old?.owners || [];
    if (principal && !owners.includes(principal)) {
      if (owners.length >= MAX_OWNERS) owners.shift();
      owners.push(principal);
    }
    // Transactions arrive in any order. A later period always wins: a refund or a repeat of
    // an earlier one must not take away what is paid now. Within one period the newer signature wins.
    const was = old?.boughtAt || 0;
    if (old && (t.boughtAt < was || (t.boughtAt === was && old.signedAt > t.signedAt))) return { ...old, owners };
    // Only Apple's notification knows about the grace period, the transaction on the phone does not
    const grace = Math.max(extraUntil, old && t.boughtAt === was ? old.grace || 0 : 0);
    return {
      boughtAt: t.boughtAt,
      until: t.until && Math.max(t.until, grace),
      grace,
      productId: t.productId,
      trial: t.trial,
      signedAt: t.signedAt,
      env: t.env,
      owners,
    };
  });
}

const FREE = { pro: false };

async function status(principals) {
  let best = FREE;
  for (const p of principals.filter(Boolean)) {
    const link = await store.get('subs', p);
    const t = link && (await store.get('txns', link.txn));
    if (!t || !t.owners.includes(p) || t.until <= Date.now()) continue;
    if (!best.pro || t.until > best.until) best = { pro: true, until: t.until, productId: t.productId, trial: !!t.trial };
  }
  return best;
}

// The app sends the signed transactions it has
async function submit(principal, list, root) {
  const good = [];
  for (const jws of (Array.isArray(list) ? list : []).slice(0, 10)) {
    try {
      good.push(apple.verifyTransaction(jws, root));
    } catch (e) {
      console.warn('subscription rejected:', e.message);
    }
  }
  good.sort((a, b) => b.until - a.until);
  if (good[0]) {
    await saveTxn(good[0], principal);
    // An account may have a longer subscription from another phone with another Apple ID
    const link = await store.get('subs', principal);
    const other = link && link.txn !== good[0].id && (await store.get('txns', link.txn));
    if (!other || !other.owners.includes(principal) || other.until <= good[0].until) {
      await store.put('subs', principal, { txn: good[0].id });
    }
  }
  return { ...(await status([principal])), verified: good.length };
}

// App Store Server Notifications V2: renewals, refunds, grace period
async function notification(signedPayload, root) {
  const data = apple.verifyJws(signedPayload, root).data;
  if (!data?.signedTransactionInfo) return false;
  const t = apple.verifyTransaction(data.signedTransactionInfo, root);
  let grace = 0;
  if (data.signedRenewalInfo) grace = Number(apple.verifyJws(data.signedRenewalInfo, root).gracePeriodExpiresDate) || 0;
  await saveTxn(t, null, grace);
  return true;
}

module.exports = { status, submit, notification };
