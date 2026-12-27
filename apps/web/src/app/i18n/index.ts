import type { Locale } from "date-fns";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";

import type * as english from "./locales/en";
import * as initial from "./locales/en/initial";

export { useTranslation, Trans } from "react-i18next";

declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof english.messages };
    strictKeyChecks: true;
  }
}

type Language = {
  name: string;
  load: () => Promise<{
    messages: Record<string, Record<string, string>>;
    dateLocale: Locale;
  }>;
};

export const languages: Record<string, Language> = {
  en: { name: "English", load: () => import("./route-messages") },
};

export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  resources: { en: { translation: { ...initial.messages } } },
  initAsync: false,
  returnEmptyString: false,
  interpolation: { escapeValue: false },
});

export const translate = i18n.t;
const storageKey = "waxblock.language";
export let preference = "";
export let dateLocale = initial.dateLocale;
export let numberLocale: string | undefined;

export function detectLanguage(
  tags: readonly string[],
  supported = Object.keys(languages),
) {
  const codes = new Map(supported.map((code) => [code.toLowerCase(), code]));
  for (const tag of tags) {
    if (!tag) continue;
    const exact = codes.get(tag.toLowerCase());
    if (exact) return exact;
    try {
      const { language, script } = new Intl.Locale(tag).maximize();
      const match =
        codes.get((language + "-" + script).toLowerCase()) ??
        codes.get(language);
      if (match) return match;
    } catch {
      // Skip malformed browser tags.
    }
  }
  return "en";
}

export function numberFormatter(options: Intl.NumberFormatOptions) {
  const formatters = new Map<string | undefined, Intl.NumberFormat>();
  return {
    format(value: number | `${number}`) {
      // Compact suffixes are language-specific words, not just separators.
      const locale =
        options.notation === "compact" ? i18n.language : numberLocale;
      let formatter = formatters.get(locale);
      if (!formatter) {
        formatter = new Intl.NumberFormat(locale, options);
        formatters.set(locale, formatter);
      }
      return formatter.format(value);
    },
  };
}

// Only the last choice may take effect if two language chunks race.
let request = 0;

export async function selectLanguage(value: string) {
  const current = ++request;
  const manual = Object.keys(languages).includes(value) ? value : "";
  const language =
    manual ||
    detectLanguage(
      navigator.languages?.length ? navigator.languages : [navigator.language],
    );
  let pack: Awaited<ReturnType<Language["load"]>>;
  try {
    // English is already registered for every mounted page.
    pack = language === "en" ? initial : await languages[language].load();
  } catch {
    // Keep the active language (English at startup) and allow another attempt.
    return;
  }
  if (current !== request) return;
  if (language !== "en")
    i18n.addResourceBundle(language, "translation", pack.messages);
  preference = manual;
  dateLocale = pack.dateLocale;
  numberLocale = manual ? language : undefined;
  document.documentElement.lang = language;
  document.documentElement.dir = i18n.dir(language);
  try {
    if (manual) localStorage.setItem(storageKey, manual);
    else localStorage.removeItem(storageKey);
  } catch {
    // Browsers may block storage. The in-memory preference still works.
  }
  await i18n.changeLanguage(language);
}

export function initializeLanguage() {
  let saved = "";
  try {
    saved = localStorage.getItem(storageKey) ?? "";
  } catch {
    // Use browser detection when storage is unavailable.
  }
  return selectLanguage(saved);
}
