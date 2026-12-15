import { DEFAULT_LANG, STRINGS, type Lang, type StringKey } from '../i18n/strings';

const STORAGE_KEY = 'ascendant:lang';

export function getLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === 'en' || saved === 'id' ? saved : DEFAULT_LANG;
}

export function tr(key: StringKey, lang: Lang = getLang()) {
  return STRINGS[lang][key];
}

/** Ganti semua teks bertanda data-i18n / data-i18n-aria-label ke bahasa terpilih. */
export function applyLang(lang: Lang = getLang()) {
  document.documentElement.lang = lang;
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = STRINGS[lang][el.dataset.i18n as StringKey] ?? el.textContent;
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-aria-label]').forEach((el) => {
    const v = STRINGS[lang][el.dataset.i18nAriaLabel as StringKey];
    if (v) el.setAttribute('aria-label', v);
  });
}

export function setLang(lang: Lang) {
  localStorage.setItem(STORAGE_KEY, lang);
  applyLang(lang);
}
