// Local storage (AsyncStorage)
import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  words: 'll_words_v1',
  settings: 'll_settings_v1',
  activity: 'll_activity_v1',
  onboarded: 'll_onboarded_v1',
  stats: 'll_stats_v1',
  seen: 'll_seen_ach_v1',
  wod: 'll_wod_v1',
  user: 'll_user_v1',
  profilePatch: 'll_profile_patch_v1',
  sync: 'll_sync_v1', // { uid, since, deleted: { id: time } }
  usage: 'll_usage_v2',
  sub: 'll_sub_v2',
  subTracked: 'll_sub_tracked_v1',
  events: 'll_events_v1',
};

// Keys that could not be read. Writing over them would destroy data that may still be there.
const unreadable = new Set();

export async function load(key, fallback) {
  let raw;
  try {
    raw = await AsyncStorage.getItem(key);
  } catch (_) {
    try {
      raw = await AsyncStorage.getItem(key);
    } catch (e) {
      console.warn('storage: cannot read', key, e?.message);
      unreadable.add(key);
      return fallback;
    }
  }
  if (raw == null) return fallback;
  try {
    const v = JSON.parse(raw);
    if (v == null) return fallback;
    // the wrong shape is damage as well
    if (fallback != null && Array.isArray(v) !== Array.isArray(fallback)) throw new Error('shape');
    return v;
  } catch (_) {
    // Damaged: keep the original aside, it may be possible to rescue it by hand
    await AsyncStorage.setItem(`${key}_broken`, raw).catch(() => {});
    return fallback;
  }
}

export async function save(key, value) {
  if (unreadable.has(key)) return;
  try {
    if (value == null) await AsyncStorage.removeItem(key);
    else await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('storage: cannot write', key, e?.message);
  }
}

// ---- several accounts on one phone ----
// Another person signs in: the previous dictionary is put aside under its owner's id
// and comes back when they return.
const OWNED = [KEYS.words, KEYS.activity, KEYS.stats, KEYS.seen, KEYS.sync];

export async function swapOwner(from, to) {
  const current = await AsyncStorage.multiGet(OWNED);
  await AsyncStorage.setItem('ll_vault_' + from, JSON.stringify(current));
  const raw = await AsyncStorage.getItem('ll_vault_' + to);
  await AsyncStorage.multiRemove(OWNED);
  if (raw) {
    await AsyncStorage.multiSet(JSON.parse(raw).filter(([, v]) => v != null));
    await AsyncStorage.removeItem('ll_vault_' + to);
  }
}
