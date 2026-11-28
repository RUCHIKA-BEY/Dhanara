/** Loading, empty, error and offline states shared by every data-driven screen. */
import { CloudOff, Inbox, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { AsyncState } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { hasKey } from "../../localization/languageManager";
import type { ApiError } from "../../services/apiClient";
import { Button } from "./Button";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function PageSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-5xl p-4 md:p-8">
      <span className="sr-only">{t("common.loading")}</span>
      <Skeleton className="mb-6 h-9 w-2/3 max-w-sm" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
      </div>
      <Skeleton className="mt-4 h-56" />
    </div>
  );
}

export function EmptyState({
  title,
  message,
  action,
  icon,
}: {
  title: string;
  message?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <div
        className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary"
        aria-hidden="true"
      >
        {icon ?? <Inbox size={26} />}
      </div>
      <h3>{title}</h3>
      {message && <p className="mt-1 max-w-md text-text-muted">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Translate an API error into a human message, by error code. */
export function useErrorMessage() {
  const { t } = useI18n();
  return (error: ApiError | null | undefined): string => {
    if (!error) return "";
    const key = `errors.${error.code}`;
    return hasKey(key) ? t(key) : t("errors.generic");
  };
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const { t } = useI18n();
  const message = useErrorMessage();
  const offline = error.code === "network_error";
  return (
    <div role="alert" className="flex flex-col items-center px-4 py-10 text-center">
      <div
        className="mb-4 flex size-14 items-center justify-center rounded-full bg-danger-soft text-danger-text"
        aria-hidden="true"
      >
        {offline ? <CloudOff size={26} /> : <TriangleAlert size={26} />}
      </div>
      <h3>{offline ? t("errors.offlineTitle") : t("errors.title")}</h3>
      <p className="mt-1 max-w-md text-text-muted">{message(error)}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-5" onClick={onRetry}>
          {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

/**
 * Renders the right state for an async resource, then the content.
 * Keeps every page's loading / error handling identical.
 */
export function DataBoundary<T>({
  state,
  skeleton,
  children,
}: {
  state: AsyncState<T>;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}) {
  const { t } = useI18n();
  // Keep showing existing data while a background reload runs (e.g. language switch).
  if (state.data !== null && !state.error) return <>{children(state.data)}</>;
  if (state.loading) {
    return (
      <div role="status" aria-live="polite">
        <span className="sr-only">{t("common.loading")}</span>
        {skeleton ?? <Skeleton className="h-48" />}
      </div>
    );
  }
  if (state.error) return <ErrorState error={state.error} onRetry={state.reload} />;
  return null;
}
