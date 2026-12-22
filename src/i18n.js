// UI localization. The interface language = the person's "native language" setting.
// Four languages are translated completely, the rest see English.
// To add one: copy locales/en.js, translate every line, add it here. `npm test` checks
// that no key and no {variable} is missing.
import de from './locales/de.js';
import en from './locales/en.js';
import es from './locales/es.js';
import uk from './locales/uk.js';

export const STRINGS = { en, uk, de, es };
export const uiLang = (code) => (STRINGS[code] ? code : 'en');

// Hermes has no Intl.PluralRules, and our languages need only two rules
export function pluralForm(lang, n) {
  if (lang === 'uk') {
    const d = n % 10;
    const h = n % 100;
    if (d === 1 && h !== 11) return 'one';
    return d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'few' : 'many';
  }
  return n === 1 ? 'one' : 'many';
}

export function makeT(code) {
  const lang = uiLang(code);
  const t = (key, vars) => {
    let s = STRINGS[lang][key] ?? key;
    if (typeof s === 'object') s = s[pluralForm(lang, vars?.n)];
    if (vars) for (const k of Object.keys(vars)) s = s.replaceAll(`{${k}}`, String(vars[k]));
    return s;
  };
  t.lang = lang;
  return t;
}
