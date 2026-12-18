import { defineCustomClientStrategy, isLocale } from "@/paraglide/runtime.js";

type BackHandler = () => void;

declare global {
  interface Window {
    Telegram?: {
      WebApp: {
        platform: string;
        ready(): void;
        expand(): void;
        openTelegramLink(url: string): void;
        isVersionAtLeast(version: string): boolean;
        setBackgroundColor(color: string): void;
        setHeaderColor(color: string): void;
        setBottomBarColor(color: string): void;
        BackButton: {
          show(): void;
          hide(): void;
          onClick(handler: BackHandler): void;
          offClick(handler: BackHandler): void;
        };
        initData: string;
        initDataUnsafe: { user?: { first_name: string; photo_url?: string; language_code?: string } };
      };
    };
  }
}

const webApp = window.Telegram?.WebApp;
export const user = webApp?.initDataUnsafe.user;

defineCustomClientStrategy("custom-telegram", {
  getLocale() {
    const language = user?.language_code?.split("-")[0]?.toLowerCase();
    return isLocale(language) ? language : undefined;
  },
  setLocale: () => undefined,
});

export function telegramAuthHeaders(): Record<string, string> {
  return webApp?.initData ? { Authorization: `tma ${webApp.initData}` } : {};
}

export function initializeTelegram() {
  if (!webApp || webApp.platform === "unknown") return;

  const background = getComputedStyle(document.documentElement).getPropertyValue("--background").trim();
  if (/^#[\da-f]{6}$/i.test(background)) {
    if (webApp.isVersionAtLeast("6.1")) webApp.setBackgroundColor(background);
    if (webApp.isVersionAtLeast("6.9")) webApp.setHeaderColor(background);
    if (webApp.isVersionAtLeast("7.10")) webApp.setBottomBarColor(background);
  }

  webApp.expand();
  webApp.ready();
}

export function openTelegramChannel(handle: string) {
  const url = `https://t.me/${handle}`;
  if (webApp && webApp.platform !== "unknown") {
    webApp.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function onTelegramBack(close: BackHandler) {
  if (!webApp?.isVersionAtLeast("6.1")) return;

  const button = webApp.BackButton;
  button.onClick(close);
  button.show();
  return () => {
    button.offClick(close);
    button.hide();
  };
}
