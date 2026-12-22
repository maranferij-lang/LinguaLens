// Where the server is. Production values come from the build environment (see DEPLOY.md):
//   EXPO_PUBLIC_API_URL    https address of the Cloud Run service
//   EXPO_PUBLIC_APP_TOKEN  the same string as APP_TOKEN on the server
// A production build without them does not start at all: see app.config.js.
//
// The names must be written in full: Expo substitutes them as text during the build.
import Constants from 'expo-constants';

const DEV = typeof __DEV__ !== 'undefined' && __DEV__;
const DEV_PORT = 3000;

// In development Metro already knows the computer's address (hostUri is 192.168.x.x:8081),
// so nothing has to be typed by hand when the Wi-Fi changes.
function devServerUrl() {
  const host = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  const ip = String(host).split(':')[0];
  return !ip || ip.includes('exp.direct') ? '' : `http://${ip}:${DEV_PORT}`;
}

export const SERVER_URL = (process.env.EXPO_PUBLIC_API_URL || (DEV ? devServerUrl() : '')).replace(/\/+$/, '');
export const APP_TOKEN = process.env.EXPO_PUBLIC_APP_TOKEN || '';
export const APP_VERSION = Constants.expoConfig?.version || '1.0.0';

export const legalUrl = (page, lang) => `${SERVER_URL}/${page}?lang=${lang}`;

// Named in the consent screen. Must match PROVIDER on the server and the privacy policy.
export const AI_PROVIDER = 'Google Gemini';
