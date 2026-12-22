// Pro subscription through StoreKit 2 (expo-iap).
//
// The app never decides by itself that Pro is paid. It hands Apple's signed transactions
// to the server, the server checks the signature and answers until when Pro is active.
// Prices, currency, periods and the trial come from the App Store: they differ by country.
import { Platform } from 'react-native';
import { apiSubmitPurchases, apiSubscription } from './api';
import { PLANS, withSavings } from './plans.js';

let iap = null;
if (Platform.OS === 'ios') {
  try {
    iap = require('expo-iap');
  } catch (_) {
    // Expo Go does not contain this module: the paywall says that purchases are unavailable
  }
}

let connection = null;
let waiting = null; // the purchase in progress: { resolve, reject }
let onChange = () => {};

const settle = (how, value) => {
  waiting?.[how](value);
  waiting = null;
};

// This plan is already active: the money was taken earlier, for example when our server did not answer
const isOwned = (e) => e?.code === 'already-owned';

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  iap.purchaseUpdatedListener((p) => arrived([p]));
  iap.purchaseErrorListener((e) => isOwned(e) || settle('reject', e)); // buyPlan handles this one
}

async function arrived(purchases) {
  try {
    const sub = await deliver(purchases);
    if (waiting) settle('resolve', sub);
    else onChange(sub);
  } catch (e) {
    if (waiting) settle('reject', e);
    else onChange(null);
  }
}

// onChange(sub): the state changed by itself (a renewal, Ask to Buy approved by a parent).
// onChange(null): it did, but our server could not be reached.
export function connectStore(callback) {
  onChange = callback;
  if (!iap) return Promise.resolve(false);
  connection ||= (async () => {
    listen(); // first: unfinished transactions arrive right after connecting
    await iap.initConnection();
    return true;
  })().catch(() => {
    connection = null;
    return false;
  });
  return connection;
}

// To the server first, "finished" only after it: if the connection breaks in between,
// StoreKit will offer the transaction again on the next launch and nothing is lost.
async function deliver(purchases) {
  const jws = purchases.map((p) => p.purchaseToken).filter(Boolean);
  const sub = await apiSubmitPurchases(jws.slice(0, 10));
  if (sub.verified) {
    for (const p of purchases) await iap.finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
  }
  return sub;
}

const active = async () => (await iap.getAvailablePurchases()).filter((p) => PLANS.some((x) => x.id === p.productId));

// The current state: what this Apple ID has, otherwise what the server knows about the account
export async function refreshSubscription() {
  if (await connectStore(onChange)) {
    const list = await active().catch(() => []);
    if (list.length) return deliver(list);
  }
  return apiSubscription();
}

function money(value, currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
  } catch (_) {
    return `${value.toFixed(2)} ${currency}`;
  }
}

const DAYS = { day: 1, week: 7, month: 30, year: 365 };

// Plans as the App Store sells them to this person. Empty: the store is unavailable.
export async function loadPlans() {
  if (!(await connectStore(onChange))) return [];
  const products = await iap.fetchProducts({ skus: PLANS.map((p) => p.id), type: 'subs' });
  const byId = new Map((products || []).map((p) => [p.id, p]));
  const group = products?.find((p) => p.subscriptionInfoIOS)?.subscriptionInfoIOS.subscriptionGroupId;
  // The trial is given once per Apple ID. Promising it to those who used it is a lie.
  const eligible = group ? await iap.isEligibleForIntroOfferIOS(group).catch(() => false) : false;

  const plans = PLANS.filter((p) => byId.has(p.id)).map((p) => {
    const it = byId.get(p.id);
    const offer = it.subscriptionInfoIOS?.introductoryOffer;
    const free = eligible && offer?.paymentMode === 'free-trial';
    return {
      ...p,
      price: it.displayPrice,
      value: it.price || 0,
      perMonth: it.price && p.months > 1 ? money(it.price / p.months, it.currency) : '',
      trialDays: free ? (DAYS[offer.period.unit] || 0) * offer.period.value * (offer.periodCount || 1) : 0,
    };
  });
  return withSavings(plans);
}

export const isCancelled = (e) => /cancel/i.test(e?.code || '');

// Resolves with the subscription confirmed by the server
export async function buyPlan(id) {
  if (!(await connectStore(onChange))) throw Object.assign(new Error('NO_STORE'), { code: 'NO_STORE' });
  settle('reject', Object.assign(new Error('replaced'), { code: 'user-cancelled' }));
  return new Promise((resolve, reject) => {
    waiting = { resolve, reject };
    iap.requestPurchase({ request: { apple: { sku: id } }, type: 'subs' }).then(
      // Usually the listener is faster. If this plan is already active, there may be no event at all.
      (r) => {
        const list = [r].flat().filter((p) => p?.purchaseToken);
        if (list.length) arrived(list);
      },
      (e) => {
        if (!isOwned(e)) return settle('reject', e);
        active().then(arrived, () => settle('reject', Object.assign(new Error('owned'), { code: 'UNCONFIRMED' })));
      }
    );
  });
}

export async function restore() {
  if (!(await connectStore(onChange))) throw Object.assign(new Error('NO_STORE'), { code: 'NO_STORE' });
  // Fails also when the person closes the Apple ID window. What the phone already knows is still there.
  await iap.syncIOS().catch(() => {});
  const list = await active();
  return list.length ? deliver(list) : apiSubscription();
}

export async function manageSubscription(openUrl) {
  if (iap && (await connectStore(onChange))) {
    try {
      await iap.showManageSubscriptionsIOS();
      return;
    } catch (_) {}
  }
  await openUrl('https://apps.apple.com/account/subscriptions');
}
