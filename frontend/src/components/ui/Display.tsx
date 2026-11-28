/** Small presentational pieces: Card, Badge, ProgressBar, ScoreRing, Breadcrumb. */
import { ChevronRight } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../../localization/I18nProvider";

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "section" | "article" | "div";
  interactive?: boolean;
}

export function Card({ as: Tag = "section", interactive, className = "", ...rest }: CardProps) {
  return (
    <Tag className={`card ${interactive ? "card--interactive" : ""} ${className}`} {...rest} />
  );
}

type Tone = "default" | "success" | "warning" | "danger" | "info" | "gold" | "neutral";

export function Badge({
  tone = "default",
  icon,
  children,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className={`badge ${tone === "default" ? "" : `badge--${tone}`}`}>
      {icon}
      {children}
    </span>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  const percent = Math.max(0, Math.min(100, value));
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {/* Width is a truly dynamic value, so an inline style is appropriate here. */}
      <div className="progress__bar" style={{ width: `${percent}%` }} />
    </div>
  );
}

interface ScoreRingProps {
  value: number;
  label: string;
  size?: number;
  color?: string;
}

/** Radial score. The number is always shown as text; colour is decoration only. */
export function ScoreRing({ value, label, size = 112, color = "var(--color-primary)" }: ScoreRingProps) {
  const { t } = useI18n();
  const stroke = 10;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const percent = Math.max(0, Math.min(100, value));
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={t("common.scoreOutOf", { label, value: percent })}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-primary-soft)"
          strokeWidth={stroke}
        />
        <circle
          className="ring__value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
        <span className="font-display text-3xl font-semibold text-primary-dark">{percent}</span>
        <span className="text-xs text-text-muted">/ 100</span>
      </div>
    </div>
  );
}

export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("a11y.breadcrumb")} className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-text-muted">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-1">
            {index > 0 && <ChevronRight size={14} aria-hidden="true" className="rtl:rotate-180" />}
            {item.to ? (
              <Link to={item.to} className="rounded py-2 font-medium text-primary hover:underline">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-text">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1>{title}</h1>
        {subtitle && <p className="mt-1 text-text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

/** A visible, consistent "this is educational" notice. */
export function Disclaimer({ children }: { children: ReactNode }) {
  return (
    <p className="notice" role="note">
      {children}
    </p>
  );
}
