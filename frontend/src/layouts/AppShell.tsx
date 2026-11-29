/**
 * Signed-in layout. Desktop: fixed sidebar + top bar. Mobile: compact top bar
 * and a bottom navigation bar within thumb reach. Same routes, two layouts.
 */
import {
  Bell,
  BookOpen,
  ChartNoAxesColumn,
  ClipboardCheck,
  CloudOff,
  House,
  LogOut,
  MessageCircle,
  Sparkles,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Brand, LanguageSwitcher } from "../components/LanguageSwitcher";
import { useAuth } from "../features/auth/AuthContext";
import { useAsync, useOnline } from "../hooks/useAsync";
import { useI18n } from "../localization/I18nProvider";
import { formatDate } from "../localization/languageManager";
import { learningApi } from "../services/api";

const NAV_ITEMS = [
  { to: "/dashboard", key: "nav.dashboard", icon: House },
  { to: "/learn", key: "nav.learning", icon: BookOpen },
  { to: "/assessment", key: "nav.assessment", icon: ClipboardCheck },
  { to: "/mentor", key: "nav.mentor", icon: MessageCircle },
  { to: "/insights", key: "nav.insights", icon: ChartNoAxesColumn },
];

/** A button that toggles a small panel; closes on outside click, Escape or navigation. */
function Popover({
  label,
  button,
  children,
}: {
  label: string;
  button: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-primary hover:bg-primary-soft"
      >
        {button}
      </button>
      {open && (
        <div className="modal__panel absolute end-0 top-13 z-40 w-72 rounded-control border border-border bg-surface p-2 shadow-raised">
          {children}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { t } = useI18n();
  const achievements = useAsync((signal) => learningApi.achievements(signal));
  const earned = (achievements.data ?? [])
    .filter((item) => item.earned && item.earned_at)
    .sort((a, b) => (b.earned_at ?? "").localeCompare(a.earned_at ?? ""))
    .slice(0, 5);

  return (
    <Popover label={t("topbar.notifications")} button={<Bell size={20} aria-hidden="true" />}>
      <p className="px-3 pt-2 pb-1 text-sm font-semibold">{t("topbar.notifications")}</p>
      {earned.length === 0 ? (
        <p className="px-3 py-3 text-sm text-text-muted">{t("topbar.noNotifications")}</p>
      ) : (
        <ul>
          {earned.map((item) => (
            <li key={item.code} className="rounded-lg px-3 py-2 text-sm">
              <span className="font-medium">
                {t("topbar.badgeEarned", { name: t(`achievements.${item.code}.title`) })}
              </span>
              <span className="block text-text-muted">{formatDate(item.earned_at!)}</span>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}

function ProfileMenu() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const itemClass =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-[0.9375rem] font-medium hover:bg-primary-soft";

  return (
    <Popover
      label={t("topbar.profileMenu")}
      button={
        <span aria-hidden="true" className="font-semibold">
          {user?.display_name.trim().charAt(0).toUpperCase()}
        </span>
      }
    >
      <p className="truncate px-3 pt-2 font-semibold">{user?.display_name}</p>
      <p className="px-3 pb-2 text-sm text-text-muted">{user?.mobile_id}</p>
      <Link to="/profile" className={itemClass}>
        <UserRound size={18} aria-hidden="true" />
        {t("nav.profile")}
      </Link>
      <button
        type="button"
        className={itemClass}
        onClick={() => logout().then(() => navigate("/login"))}
      >
        <LogOut size={18} aria-hidden="true" />
        {t("nav.logout")}
      </button>
    </Popover>
  );
}

export function AppShell() {
  const { t } = useI18n();
  const { user } = useAuth();
  const online = useOnline();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // On navigation, start the new page at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-dvh md:ps-sidebar">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold"
      >
        {t("a11y.skipToContent")}
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 hidden w-sidebar flex-col bg-primary-dark p-5 md:flex">
        <Link to="/dashboard" className="mb-8 rounded-lg p-1">
          <Brand tone="light" />
        </Link>
        <nav aria-label={t("nav.main")} className="flex flex-1 flex-col gap-1">
          {NAV_ITEMS.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-h-12 items-center gap-3 rounded-xl px-4 font-medium transition-colors ${
                  isActive ? "bg-white text-primary-dark" : "text-white/85 hover:bg-white/10"
                }`
              }
            >
              <Icon size={20} aria-hidden="true" />
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <p className="text-sm text-white/70">{t("brand.tagline")}</p>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-bg/95 px-4 backdrop-blur md:px-8">
        <Link to="/dashboard" className="flex min-h-11 items-center rounded-lg md:hidden">
          <Brand />
        </Link>
        <span className="hidden text-sm text-text-muted md:block">{t("brand.subBrand")}</span>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Notifications />
          <ProfileMenu />
        </div>
      </header>

      {user?.is_demo && (
        <div role="note" className="notice mx-4 mt-4 flex-wrap items-center md:mx-8">
          <Sparkles size={18} aria-hidden="true" className="shrink-0" />
          <span className="flex-1">{t("demo.banner")}</span>
          <Link to="/register" className="inline-flex min-h-11 items-center font-semibold underline">
            {t("demo.createAccount")}
          </Link>
        </div>
      )}

      {!online && (
        <div role="status" className="notice notice--warning mx-4 mt-4 md:mx-8">
          <CloudOff size={18} aria-hidden="true" className="shrink-0" />
          {t("common.offlineBanner")}
        </div>
      )}

      {/* pb-24 keeps content clear of the mobile bottom bar */}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl px-4 pt-6 pb-24 outline-none md:px-8 md:pb-12"
      >
        <div key={location.pathname} className="page">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {NAV_ITEMS.map(({ to, key, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-15 flex-col items-center justify-center gap-0.5 px-1 text-[0.6875rem] font-semibold ${
                isActive ? "text-primary" : "text-text-muted"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${isActive ? "bg-primary-soft" : ""}`}
                >
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="max-w-full truncate">{t(`${key}Short`)}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
