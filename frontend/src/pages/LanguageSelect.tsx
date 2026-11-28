import { Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { useI18n } from "../localization/I18nProvider";
import { LANGUAGES } from "../localization/languageManager";

/** First-run screen: choose a language. The page itself re-renders in the chosen language. */
export function LanguageSelect() {
  const { t, locale, setLocale } = useI18n();
  const navigate = useNavigate();

  return (
    <div className="w-full max-w-lg">
      <div className="card">
        <p className="text-sm font-semibold text-primary">{t("brand.subBrand")}</p>
        <h1 className="mt-1">{t("language.title")}</h1>
        <p className="mt-2 text-text-muted">{t("language.intro")}</p>

        <fieldset className="mt-6">
          <legend className="field__label">{t("language.choose")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {LANGUAGES.map((language) => {
              const selected = language.code === locale;
              return (
                <label
                  key={language.code}
                  className={`option ${selected ? "option--selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="language"
                    className="sr-only"
                    checked={selected}
                    onChange={() => setLocale(language.code)}
                  />
                  <span className="flex-1">
                    <span lang={language.code} className="block text-lg font-semibold">
                      {language.name}
                    </span>
                    <span className="text-sm text-text-muted">{language.englishName}</span>
                  </span>
                  {selected && <Check size={20} className="text-primary" aria-hidden="true" />}
                </label>
              );
            })}
          </div>
        </fieldset>

        <Button
          variant="accent"
          block
          className="mt-6"
          onClick={() => {
            setLocale(locale); // persist even if the default was kept
            navigate("/welcome");
          }}
        >
          {t("common.continue")}
        </Button>
      </div>
    </div>
  );
}
