// Client-side account: session storage, sign in / up / out, password reset, deletion.
// The token lives in the Keychain, the profile in AsyncStorage.
import {
  apiDeleteAccount, apiLogin, apiMe, apiRegister, apiReset, apiUpdateProfile, setSessionToken,
} from './api';
import { secureGet, secureSet } from './secure';
import { KEYS, load, save } from './storage';

const TOKEN_KEY = 'll_token';

// Grows with every sign-in and sign-out. A request started in one session
// must not write its answer into the next one.
let session = 0;

// firstLaunch: the Keychain survives uninstalling the app on iOS and everything else does not.
// A new installation starts signed out, otherwise a new owner of the phone gets a stranger's account.
export async function loadSession(firstLaunch) {
  if (firstLaunch) await secureSet(TOKEN_KEY, '');
  const token = firstLaunch ? '' : await secureGet(TOKEN_KEY);
  setSessionToken(token);
  // A profile without a token is not an account
  return { token, user: token ? await load(KEYS.user, null) : null };
}

async function setSession(token, user) {
  session++;
  setSessionToken(token);
  // In this order: whenever the app is closed, the saved profile is never another person's than the token
  await Promise.all([save(KEYS.user, null), save(KEYS.profilePatch, null)]);
  await secureSet(TOKEN_KEY, token);
  if (user) await save(KEYS.user, user);
}

const enter = async (d) => {
  await setSession(d.token, d.user);
  return d.user;
};

export const register = async (email, password, name) => enter(await apiRegister(email, password, name));
export const login = async (email, password) => enter(await apiLogin(email, password));
export const resetPassword = async (email, code, password) => enter(await apiReset(email, code, password));
export const logout = () => setSession('', null);

export async function deleteAccount(beforeSignOut) {
  try {
    await apiDeleteAccount();
  } catch (e) {
    if (e.code !== 'ACCOUNT_GONE') throw e; // the previous attempt succeeded, only its answer was lost
  }
  await beforeSignOut();
  await logout();
}

// The change shows up immediately and reaches the server when there is a connection
export async function updateProfile(patch, user) {
  const optimistic = { ...user, ...patch };
  const pending = { ...(await load(KEYS.profilePatch, {})), ...patch };
  await Promise.all([save(KEYS.user, optimistic), save(KEYS.profilePatch, pending)]);
  return (await refreshUser()) || optimistic;
}

// Returns the fresh profile, or undefined if it could not be checked.
// A dead session is reported by api.js (setSessionDeadHandler).
export async function refreshUser() {
  const mine = session;
  try {
    const patch = await load(KEYS.profilePatch, null);
    const { user } = patch ? await apiUpdateProfile(patch) : await apiMe();
    if (mine !== session) return undefined;
    const later = await load(KEYS.profilePatch, null);
    if (JSON.stringify(later) !== JSON.stringify(patch)) return undefined; // changed again meanwhile
    await Promise.all([save(KEYS.user, user), patch ? save(KEYS.profilePatch, null) : null]);
    return user;
  } catch (_) {
    return undefined;
  }
}

const ERRORS = {
  INVALID_EMAIL: 'errInvalidEmail',
  WEAK_PASSWORD: 'errWeakPassword',
  EMAIL_TAKEN: 'errEmailTaken',
  BAD_CREDENTIALS: 'errBadCredentials',
  BAD_CODE: 'errBadCode',
  MAIL_OFF: 'errMailOff',
  TOO_MANY_ATTEMPTS: 'errTooMany',
  OFFLINE: 'errOffline',
  TIMEOUT: 'errTimeout',
};
export const authErrorText = (err, t) => t(ERRORS[err?.code] || 'errGeneric');
