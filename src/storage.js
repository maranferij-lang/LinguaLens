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
  former: 'll_former_v1', // [uid]: previous owners of the words on this phone, see inherit()
  switching: 'll_switch_v1', // the next state while accounts are being switched, see switchOwner()
  usage: 'll_usage_v2',
  sub: 'll_sub_v2',
  subTracked: 'll_sub_tracked_v1',
  events: 'll_events_v1',
  eraseStats: 'll_erase_stats_v1', // statistics were turned off, the server has not confirmed erasing yet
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
const vaultKey = (uid) => 'll_vault_' + uid;

// Unlike save(), a failure is an error: the caller is about to replace what is on the screen
export const putAside = (uid, data) => AsyncStorage.setItem(vaultKey(uid), JSON.stringify(data));
export const putSwitch = (data) => AsyncStorage.setItem(KEYS.switching, JSON.stringify(data));
export const loadAside = (uid) => load(vaultKey(uid), null);
export const dropAside = (uid) => save(vaultKey(uid), null);
