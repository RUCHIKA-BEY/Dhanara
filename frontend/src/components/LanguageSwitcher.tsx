import { Globe } from "lucide-react";
import { useAuth } from "../features/auth/AuthContext";
import { useI18n } from "../localization/I18nProvider";
import { LANGUAGES, type Locale } from "../localization/languageManager";
import { userApi } from "../services/api";

/**
 * Compact language picker. The UI switches immediately; if the user is signed
 * in, the choice is also saved to their profile so it follows them to other
 * devices. A failed save is not shown as an error: the language still changed.
 */
export function LanguageSwitcher({ tone = "light" }: { tone?: "light" | "dark" }) {
  const { locale, setLocale, t } = useI18n();
  const { user, setUser } = useAuth();

  function change(next: Locale) {
    setLocale(next);
    if (user) {
      userApi
        .update({ preferred_language: next })
        .then(setUser)
        .catch(() => {});
    }
  }

  const colors =
    tone === "dark"
      ? "border-white/30 bg-white/10 text-white"
      : "border-border bg-surface text-text";
  return (
    <label className={`relative flex min-h-11 items-center gap-2 rounded-full border px-3 ${colors}`}>
      <Globe size={18} aria-hidden="true" />
      <span className="sr-only">{t("topbar.language")}</span>
      <select
        value={locale}
        onChange={(event) => change(event.target.value as Locale)}
        className="cursor-pointer appearance-none bg-transparent pe-1 text-sm font-semibold outline-none"
      >
        {LANGUAGES.map((language) => (
          <option key={language.code} value={language.code} lang={language.code} className="text-text">
            {language.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Brand({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const { t } = useI18n();
  return (
    <span className="flex items-center gap-2">
      <img src="/icons/icon.svg" alt="" aria-hidden="true" className="size-8 rounded-lg" />
      <span
        className={`font-display text-xl font-semibold ${tone === "light" ? "text-white" : "text-primary-dark"}`}
      >
        {t("brand.name")}
      </span>
    </span>
  );
}
