import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { ACHIEVEMENTS } from '../src/achievements.js';
import { STRINGS, makeT, pluralForm } from '../src/i18n.js';

const root = new URL('../', import.meta.url);
const files = ['App.js', 'index.js', ...fs.readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).map((f) => 'src/' + f)];
const code = Object.fromEntries(files.map((f) => [f, fs.readFileSync(new URL(f, root), 'utf8')]));
const FORMS = { en: ['one', 'many'], de: ['one', 'many'], es: ['one', 'many'], uk: ['one', 'few', 'many'] };
const vars = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join();
const variants = (v) => (typeof v === 'object' ? Object.values(v) : [v]);

test('every language has the same keys, forms and {variables}', () => {
  for (const [lang, S] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(S).sort(), Object.keys(STRINGS.en).sort(), lang);
    for (const k of Object.keys(S)) {
      if (typeof S[k] === 'object') assert.deepEqual(Object.keys(S[k]), FORMS[lang], `${lang}.${k}`);
      for (const s of variants(S[k])) {
        assert.ok(s, `${lang}.${k} is empty`);
        // "One word" may omit the number
        const expected = vars(variants(STRINGS.en[k]).at(-1));
        assert.equal(vars(s), expected, `${lang}.${k}`);
      }
    }
    assert.equal([...S.dowLetters].length, 7, lang);
  }
});

test('Ukrainian plurals', () => {
  const f = (n) => pluralForm('uk', n);
  assert.deepEqual([0, 1, 2, 5, 11, 12, 21, 22, 111, 101].map(f), ['many', 'one', 'few', 'many', 'many', 'many', 'one', 'few', 'many', 'one']);
  assert.equal(makeT('uk').lang, 'uk');
  assert.equal(makeT('fr').lang, 'en');
});

test('every key used in the code exists, every string is used', () => {
  const all = Object.values(code).join('\n');
  for (const [f, src] of Object.entries(code)) {
    for (const m of src.matchAll(/\b(?:t|tt)\(\s*'(\w+)'(?!\s*\+)/g)) assert.ok(m[1] in STRINGS.en, `${f}: ${m[1]}`);
    for (const m of src.matchAll(/\bt\([^()'\n]*\? '(\w+)' : '(\w+)'/g)) for (const k of [m[1], m[2]]) assert.ok(k in STRINGS.en, `${f}: ${k}`);
  }
  for (const a of ACHIEVEMENTS) assert.ok('ach_' + a.id in STRINGS.en, a.id);
  const unused = Object.keys(STRINGS.en).filter((k) => !/^(ach_|cmp_)/.test(k) && !new RegExp(`['"]${k}['"]`).test(all));
  assert.deepEqual(unused, []);
});

test('no interface text is written past the translations', () => {
  for (const [f, src] of Object.entries(code)) {
    if (f === 'src/langs.js') continue; // names of languages
    const text = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    assert.doesNotMatch(text, /[А-Яа-яІіЇїЄєҐґ]/, f);
  }
});
