import type { ReactNode } from "react";
import { Link, Outlet } from "react-router-dom";
import { Brand, LanguageSwitcher } from "../components/LanguageSwitcher";
import { useI18n } from "../localization/I18nProvider";

/** Layout for signed-out screens: language selection, login, registration, recovery. */
export function PublicLayout() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-16 items-center justify-between px-4 md:px-8">
        <Link to="/" className="flex min-h-11 items-center rounded-lg" aria-label={t("brand.name")}>
          <Brand />
        </Link>
        <LanguageSwitcher />
      </header>
      <main id="main" className="page flex flex-1 items-start justify-center px-4 py-6 md:items-center md:py-10">
        <Outlet />
      </main>
      <footer className="px-4 py-5 text-center text-sm text-text-muted">{t("brand.tagline")}</footer>
    </div>
  );
}

/** The centred card used by the auth forms. */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full max-w-md">
      <div className="card">
        <h1 className="text-h2">{title}</h1>
        {subtitle && <p className="mt-1 mb-5 text-text-muted">{subtitle}</p>}
        {children}
      </div>
      {footer && <div className="mt-4 text-center text-[0.9375rem]">{footer}</div>}
    </div>
  );
}
