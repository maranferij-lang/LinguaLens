// Module loader for phone.mjs. Every phone gets its own copy of src/*.js (?phone=name),
// and everything native is taken from globalThis.PHONES[name].
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../src/', import.meta.url).href;
const NATIVE = /^(react-native|expo-|@react-native-async-storage)/;

// `import { a, b as c } from 'module'`: an ES module has to list its exports in advance
const EXPORTS = {
  'react-native': ['Alert', 'AppState', 'Linking', 'Platform'],
  'expo-localization': ['getLocales'],
  'expo-secure-store': ['AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY', 'deleteItemAsync', 'getItemAsync', 'setItemAsync'],
  'expo-notifications': [
    'AndroidImportance', 'SchedulableTriggerInputTypes', 'addNotificationResponseReceivedListener',
    'cancelScheduledNotificationAsync', 'clearLastNotificationResponse', 'getAllScheduledNotificationsAsync',
    'getLastNotificationResponse', 'getPermissionsAsync', 'requestPermissionsAsync', 'scheduleNotificationAsync',
    'setNotificationChannelAsync', 'setNotificationHandler',
  ],
  'expo-file-system/legacy': ['cacheDirectory', 'deleteAsync', 'documentDirectory', 'makeDirectoryAsync', 'moveAsync'],
  'expo-image-manipulator': ['SaveFormat', 'manipulateAsync'],
  'expo-audio': ['setAudioModeAsync'],
  'expo-speech': ['speak', 'stop'],
};

export async function resolve(spec, ctx, next) {
  const phone = ctx.parentURL?.startsWith(SRC) ? new URL(ctx.parentURL).search : '';
  if (phone && NATIVE.test(spec)) return { url: `native:${spec}${phone}`, format: 'module', shortCircuit: true };
  if (phone && spec.startsWith('.')) {
    const file = new URL(spec.endsWith('.js') ? spec : spec + '.js', ctx.parentURL).href;
    return { url: file + phone, format: 'module', shortCircuit: true };
  }
  return next(spec, ctx);
}

export async function load(url, ctx, next) {
  const u = new URL(url);
  const phone = `globalThis.PHONES[${JSON.stringify(u.searchParams.get('phone'))}]`;
  if (u.protocol === 'native:') {
    const names = EXPORTS[u.pathname] || [];
    const source = `const m = ${phone}.native[${JSON.stringify(u.pathname)}];\nexport default m;\n` + names.map((n) => `export const ${n} = m.${n};`).join('\n');
    return { format: 'module', source, shortCircuit: true };
  }
  if (url.startsWith(SRC) && u.search) {
    // its own network, clock and native modules
    const source = `const { fetch, require, setTimeout, setInterval } = ${phone};\n` + readFileSync(fileURLToPath(url.split('?')[0]), 'utf8');
    return { format: 'module', source, shortCircuit: true };
  }
  return next(url, ctx);
}
