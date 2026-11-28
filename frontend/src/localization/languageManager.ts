/**
 * Language manager: the single place that knows the current language and how
 * to translate a key. It has no React in it, so the API client and tests can
 * use it too. React components subscribe through I18nProvider.
 */
import en from "./locales/en.json";
import hi from "./locales/hi.json";
import kn from "./locales/kn.json";
import ta from "./locales/ta.json";
import te from "./locales/te.json";

export type Locale = "en" | "hi" | "kn" | "ta" | "te";

export const LANGUAGES: { code: Locale; name: string; englishName: string }[] = [
  { code: "en", name: "English", englishName: "English" },
  { code: "hi", name: "हिन्दी", englishName: "Hindi" },
  { code: "kn", name: "ಕನ್ನಡ", englishName: "Kannada" },
  { code: "ta", name: "தமிழ்", englishName: "Tamil" },
  { code: "te", name: "తెలుగు", englishName: "Telugu" },
];

const DEFAULT_LOCALE: Locale = "en";
const STORAGE_KEY = "dhanara.locale";
// None of the current languages is right-to-left; adding one (e.g. "ur") here
// is all that is needed for the document direction to flip.
const RTL_LOCALES: string[] = [];

type Dictionary = { [key: string]: string | Dictionary };
const dictionaries: Record<Locale, Dictionary> = { en, hi, kn, ta, te };

let current: Locale = readStoredLocale() ?? DEFAULT_LOCALE;
const listeners = new Set<(locale: Locale) => void>();

function isLocale(value: unknown): value is Locale {
  return LANGUAGES.some((language) => language.code === value);
}

function readStoredLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isLocale(stored) ? stored : null;
  } catch {
    return null; // storage can be unavailable (private mode, tests)
  }
}

/** True once the user has explicitly chosen a language on this device. */
export function hasChosenLocale(): boolean {
  return readStoredLocale() !== null;
}

function applyToDocument(locale: Locale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = RTL_LOCALES.includes(locale) ? "rtl" : "ltr";
}

export function getLocale(): Locale {
  return current;
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale)) return;
  current = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* the choice still applies for this session */
  }
  applyToDocument(locale);
  listeners.forEach((listener) => listener(locale));
}

export function subscribe(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function lookup(dictionary: Dictionary, key: string): string | undefined {
  let node: string | Dictionary | undefined = dictionary;
  for (const part of key.split(".")) {
    if (typeof node !== "object") return undefined;
    node = node[part];
  }
  return typeof node === "string" ? node : undefined;
}

/**
 * Translate `key` (dot path, e.g. "auth.login.title"). `{name}` placeholders
 * are filled from `params`. Falls back to English, then to the key itself so a
 * missing string is visible instead of blank.
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const template = lookup(dictionaries[current], key) ?? lookup(dictionaries.en, key) ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** True if a key exists (used for optional, code-driven keys). */
export function hasKey(key: string): boolean {
  return lookup(dictionaries.en, key) !== undefined;
}

/** Locale-aware date, e.g. "10 Nov 2026". */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(`${current}-IN`, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

applyToDocument(current);
