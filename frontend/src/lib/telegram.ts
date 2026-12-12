import { defineCustomClientStrategy, isLocale } from "../paraglide/runtime.js";

declare global {
  interface Window {
    Telegram?: {
      WebApp: {
        ready(): void;
        initDataUnsafe: { user?: { language_code?: string } };
      };
    };
  }
}

export const telegram = window.Telegram?.WebApp;

defineCustomClientStrategy("custom-telegram", {
  getLocale() {
    const language = telegram?.initDataUnsafe.user?.language_code?.split("-")[0]?.toLowerCase();
    return isLocale(language) ? language : undefined;
  },
  setLocale: () => undefined,
});
