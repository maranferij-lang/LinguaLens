// Privacy policy, terms and support are pages of our own server (server/legal.js)
import { Alert, Linking } from 'react-native';
import { legalUrl } from './config';

export function openLegal(page, t) {
  return openUrl(legalUrl(page, t.lang), t);
}

export async function openUrl(url, t) {
  try {
    await Linking.openURL(url);
  } catch (_) {
    Alert.alert(t('openFailed'));
  }
}
