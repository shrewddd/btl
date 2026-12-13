import { defineCustomClientStrategy, getLocale, isLocale, type Locale } from "@/paraglide/runtime.js";

const key = "btl.language";

function readLanguage() {
  try {
    const saved = localStorage.getItem(key);
    return isLocale(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}

export let preference = readLanguage();

defineCustomClientStrategy("custom-preference", {
  getLocale: () => preference,
  setLocale: () => undefined,
});

export function selectLanguage(locale: Locale | undefined) {
  preference = locale;
  syncDocumentLanguage();
  try {
    if (locale) localStorage.setItem(key, locale);
    else localStorage.removeItem(key);
  } catch {
    return;
  }
}

export function syncDocumentLanguage() {
  document.documentElement.lang = getLocale();
}
