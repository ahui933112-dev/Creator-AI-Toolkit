// Tiny i18n: English is the source language. t('English text') returns the Thai / Lao translation
// when one exists, otherwise the English text itself (so a missing translation never breaks the UI).
// Dictionaries live in ./dict/<lang>.<group>.js and are merged below.
import thCommon from './dict/th.common.js';
import thCreate from './dict/th.create.js';
import thAccount from './dict/th.account.js';
import thPricing from './dict/th.pricing.js';
import thGenres from './dict/th.genres.js';
import thAdmin from './dict/th.admin.js';
import thSeries from './dict/th.series.js';
import thLooks from './dict/th.looks.js';
import loCommon from './dict/lo.common.js';
import loCreate from './dict/lo.create.js';
import loAccount from './dict/lo.account.js';
import loPricing from './dict/lo.pricing.js';
import loGenres from './dict/lo.genres.js';
import loAdmin from './dict/lo.admin.js';
import loSeries from './dict/lo.series.js';
import loLooks from './dict/lo.looks.js';

export const LANGS = [
  { code: 'lo', label: 'ລາວ', name: 'Lao', locale: 'lo-LA' },
  { code: 'th', label: 'ไทย', name: 'Thai', locale: 'th-TH' },
  { code: 'en', label: 'English', name: 'English', locale: 'en-US' },
];

const dicts = {
  en: {},
  th: { ...thCommon, ...thCreate, ...thAccount, ...thPricing, ...thGenres, ...thAdmin, ...thSeries, ...thLooks },
  lo: { ...loCommon, ...loCreate, ...loAccount, ...loPricing, ...loGenres, ...loAdmin, ...loSeries, ...loLooks },
};

const KEY = 'hook.lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && dicts[saved]) return saved;
  } catch { /* storage can be blocked */ }
  const nav = (navigator.language || 'en').toLowerCase();
  if (nav.startsWith('lo')) return 'lo';
  if (nav.startsWith('th')) return 'th';
  return 'en';
}

let current = detect();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = () => current;
export const locale = () => LANGS.find((l) => l.code === current)?.locale || 'en-US';

export function setLang(code) {
  if (!dicts[code] || code === current) return;
  try { localStorage.setItem(KEY, code); } catch { /* ignore */ }
  current = code;
  document.documentElement.lang = code;
  location.reload(); // simplest + safest way to re-render every view in the new language
}

/** t('Hello {name}', { name }) -> translated string with {placeholders} replaced. */
export function t(text, vars) {
  let s = dicts[current]?.[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
  return s;
}
