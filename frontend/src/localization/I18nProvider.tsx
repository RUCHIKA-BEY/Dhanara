/**
 * Connects the language manager to React. When the language changes, the
 * context value changes, so every component that calls useI18n() re-renders
 * and the whole screen switches language at once.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getLocale, setLocale, subscribe, t, type Locale } from "./languageManager";

interface I18nValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: typeof t;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(getLocale());

  useEffect(() => subscribe(setLocaleState), []);

  // A new object per locale: that identity change is what triggers re-renders.
  const value = useMemo<I18nValue>(() => ({ locale, setLocale, t }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
