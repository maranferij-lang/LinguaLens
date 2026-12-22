// Keychain storage: the session token and the random id of this installation.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const DEVICE_KEY = 'll_device';

// Readable after the first unlock: notifications and background work must not log the person out
const OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export async function secureGet(key) {
  try {
    return (await SecureStore.getItemAsync(key, OPTS)) || '';
  } catch (_) {
    return '';
  }
}

export async function secureSet(key, value) {
  try {
    if (value) await SecureStore.setItemAsync(key, value, OPTS);
    else await SecureStore.deleteItemAsync(key, OPTS);
  } catch (_) {}
}

// A random number, not a hardware or advertising id. The server counts free scans by it
// and stores only its hash. Survives a reinstall on iOS, so the free limit does too.
export async function getDeviceId() {
  let id = (await secureGet(DEVICE_KEY)) || (await AsyncStorage.getItem(DEVICE_KEY).catch(() => ''));
  if (!id || !/^[\w-]{16,64}$/.test(id)) {
    id = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')).join('');
    await secureSet(DEVICE_KEY, id);
    if ((await secureGet(DEVICE_KEY)) !== id) await AsyncStorage.setItem(DEVICE_KEY, id).catch(() => {});
  }
  return id;
}
