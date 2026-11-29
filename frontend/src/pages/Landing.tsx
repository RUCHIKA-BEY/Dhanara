import {
  BookOpen,
  ClipboardCheck,
  Languages,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Brand, LanguageSwitcher } from "../components/LanguageSwitcher";
import { ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Display";
import { DemoButton } from "../features/auth/DemoButton";
import { useI18n } from "../localization/I18nProvider";
import { LANGUAGES } from "../localization/languageManager";

const STEPS = ["assess", "understand", "learn", "track"] as const;
const FEATURES = [
  { key: "assessment", icon: ClipboardCheck },
  { key: "learning", icon: BookOpen },
  { key: "mentor", icon: MessageCircle },
  { key: "insights", icon: TrendingUp },
  { key: "languages", icon: Languages },
  { key: "privacy", icon: ShieldCheck },
] as const;

/** Public landing page. Everything on it is static copy from the locale files. */
export function Landing() {
  const { t } = useI18n();
  return (
    <div className="page">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
        <Link to="/welcome" className="flex min-h-11 items-center rounded-lg" aria-label={t("brand.name")}>
          <Brand />
        </Link>
        <nav aria-label={t("nav.main")} className="flex items-center gap-2">
          <LanguageSwitcher />
          <ButtonLink to="/login" variant="ghost" className="hidden sm:inline-flex">
            {t("auth.login.submit")}
          </ButtonLink>
        </nav>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-14 md:grid-cols-[1.1fr_0.9fr] md:px-8 md:pt-16 md:pb-20">
          <div>
            <Badge icon={<Sparkles size={14} aria-hidden="true" />}>{t("brand.subBrand")}</Badge>
            <h1 className="mt-4 text-display leading-tight md:text-5xl">
              {t("landing.hero.title")}
            </h1>
            <p className="mt-4 max-w-xl text-lg text-text-muted">{t("landing.hero.subtitle")}</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <ButtonLink to="/register" variant="accent">
                {t("landing.getStarted")}
              </ButtonLink>
              <ButtonLink to="/login" variant="secondary">
                {t("auth.login.submit")}
              </ButtonLink>
              <DemoButton variant="ghost" />
            </div>
            <p className="mt-4 text-sm text-text-muted">{t("landing.hero.note")}</p>
          </div>

          {/* A calm illustration of the product loop, built from real UI pieces. */}
          <div aria-hidden="true" className="rounded-[2rem] bg-primary-dark p-6 md:p-8">
            <div className="rounded-2xl bg-surface p-5">
              <p className="text-sm font-semibold text-text-muted">{t("landing.preview.label")}</p>
              <ol className="mt-3 space-y-3">
                {STEPS.map((step, index) => (
                  <li key={step} className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-dark">
                      {index + 1}
                    </span>
                    <span className="font-medium">{t(`landing.how.${step}.title`)}</span>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-5 font-display text-xl text-white">{t("brand.tagline")}</p>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-surface py-14" aria-labelledby="how-title">
          <div className="mx-auto max-w-6xl px-4 md:px-8">
            <h2 id="how-title">{t("landing.how.title")}</h2>
            <p className="mt-2 max-w-2xl text-text-muted">{t("landing.intro")}</p>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, index) => (
                <li key={step} className="rounded-card border border-border bg-bg p-5">
                  <span className="font-display text-3xl font-semibold text-primary">
                    {index + 1}
                  </span>
                  <h3 className="mt-2">{t(`landing.how.${step}.title`)}</h3>
                  <p className="mt-1 text-[0.9375rem] text-text-muted">
                    {t(`landing.how.${step}.text`)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8" aria-labelledby="features-title">
          <h2 id="features-title">{t("landing.features.title")}</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ key, icon: Icon }) => (
              <li key={key} className="card">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="mt-4">{t(`landing.features.${key}.title`)}</h3>
                <p className="mt-1 text-[0.9375rem] text-text-muted">
                  {t(`landing.features.${key}.text`)}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* Mentor + languages */}
        <section className="bg-primary-soft py-14" aria-labelledby="mentor-title">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-2 md:px-8">
            <div>
              <h2 id="mentor-title">{t("landing.mentor.title")}</h2>
              <p className="mt-2 text-text">{t("landing.mentor.text")}</p>
              <p className="mt-3 text-sm text-text-muted">{t("mentor.disclaimer")}</p>
            </div>
            <div>
              <h2 className="text-h3">{t("landing.languages.title")}</h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {LANGUAGES.map((language) => (
                  <li
                    key={language.code}
                    lang={language.code}
                    className="rounded-full border border-primary/30 bg-surface px-4 py-2 font-semibold text-primary-dark"
                  >
                    {language.name}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Testimonials: clearly labelled sample content */}
        <section className="mx-auto max-w-6xl px-4 py-14 md:px-8" aria-labelledby="stories-title">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="stories-title">{t("landing.stories.title")}</h2>
            <Badge tone="neutral">{t("landing.stories.sampleLabel")}</Badge>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {(["one", "two"] as const).map((story) => (
              <figure key={story} className="card">
                <blockquote className="text-lg">“{t(`landing.stories.${story}.quote`)}”</blockquote>
                <figcaption className="mt-3 text-sm text-text-muted">
                  {t(`landing.stories.${story}.by`)}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Call to action */}
        <section className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
          <div className="rounded-[2rem] bg-primary-dark px-6 py-10 text-center md:py-14">
            <h2 className="text-white">{t("landing.cta.title")}</h2>
            <p className="mx-auto mt-2 max-w-xl text-white/85">{t("landing.cta.text")}</p>
            <ButtonLink to="/register" variant="accent" className="mt-6">
              {t("landing.getStarted")}
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="border-t border-border px-4 py-8 text-center text-sm text-text-muted">
        <p className="mx-auto max-w-2xl">{t("landing.footer.disclaimer")}</p>
        <p className="mt-2">{t("landing.footer.rights")}</p>
      </footer>
    </div>
  );
}
