import {
  Award,
  BookOpen,
  ChartNoAxesColumn,
  ClipboardCheck,
  Flame,
  MessageCircle,
  Star,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AchievementBadge, ModuleCard } from "../../components/LearningCards";
import { ButtonLink } from "../../components/ui/Button";
import { Badge, Card, Disclaimer, ProgressBar, ScoreRing } from "../../components/ui/Display";
import { DataBoundary, EmptyState, PageSkeleton } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { formatDate } from "../../localization/languageManager";
import { userApi } from "../../services/api";
import type { ActivityItem, Dashboard as DashboardData } from "../../types/api";
import { CategoryProgressChart, ScoreHistoryChart, TopicChart } from "./Charts";

/** A score with its meaning and a link to the related learning area. */
function MetricCard({
  title,
  explanation,
  linkTo,
  linkLabel,
  children,
}: {
  title: string;
  explanation: string;
  linkTo: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <h2 className="font-sans text-base font-semibold text-text">{title}</h2>
      <div className="my-4 flex items-center gap-4">{children}</div>
      <p className="flex-1 text-sm text-text-muted">{explanation}</p>
      <Link to={linkTo} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">
        {linkLabel}
      </Link>
    </Card>
  );
}

function band(score: number): "low" | "mid" | "high" {
  // Display wording only: picks which explanatory sentence to show for a
  // score the backend already calculated.
  if (score < 40) return "low";
  return score < 70 ? "mid" : "high";
}

function activityText(item: ActivityItem, t: (key: string, params?: Record<string, string>) => string) {
  if (item.kind === "achievement_earned") {
    return t("activity.achievement_earned", { name: t(`achievements.${item.label}.title`) });
  }
  return t(`activity.${item.kind}`, { name: item.label });
}

function DashboardContent({ data }: { data: DashboardData }) {
  const { t } = useI18n();
  const next = data.recommended[0];

  return (
    <div className="space-y-6">
      <header>
        <h1>{t("dashboard.welcome", { name: data.display_name })}</h1>
        <p className="mt-1 text-text-muted">{t("dashboard.subtitle")}</p>
      </header>

      {/* New users see an invitation, never placeholder numbers. */}
      {!data.has_assessment ? (
        <Card className="bg-primary-soft">
          <EmptyState
            icon={<ClipboardCheck size={26} />}
            title={t("dashboard.noAssessment.title")}
            message={t("dashboard.noAssessment.text")}
            action={
              <ButtonLink to="/assessment" variant="accent">
                {data.assessment_in_progress ? t("assessment.resume") : t("assessment.start")}
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <MetricCard
              title={t("scores.literacy")}
              explanation={t(`scores.literacyMeaning.${band(data.literacy_score!)}`)}
              linkTo="/learn"
              linkLabel={t("dashboard.improveLiteracy")}
            >
              <ScoreRing value={data.literacy_score!} label={t("scores.literacy")} />
            </MetricCard>
            <MetricCard
              title={t("scores.confidence")}
              explanation={t(`scores.confidenceMeaning.${band(data.confidence_score!)}`)}
              linkTo="/learn/financial-planning"
              linkLabel={t("dashboard.buildConfidence")}
            >
              <ScoreRing
                value={data.confidence_score!}
                label={t("scores.confidence")}
                color="var(--color-accent)"
              />
            </MetricCard>
            <MetricCard
              title={t("scores.risk")}
              explanation={t(`risk.${data.risk_profile}.text`)}
              linkTo="/learn/investments"
              linkLabel={t("dashboard.learnRisk")}
            >
              <div>
                <p className="font-display text-2xl font-semibold text-primary-dark">
                  {t(`risk.${data.risk_profile}.title`)}
                </p>
                {data.profile_type && (
                  <Badge tone="info">{t(`profiles.${data.profile_type}.title`)}</Badge>
                )}
              </div>
            </MetricCard>
          </div>
          <Disclaimer>{t("scores.disclaimer")}</Disclaimer>
        </>
      )}

      {/* Quick actions */}
      <nav aria-label={t("dashboard.quickActions")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ButtonLink to="/assessment" variant="secondary" icon={<ClipboardCheck size={18} aria-hidden="true" />}>
          {t("assessment.start")}
        </ButtonLink>
        <ButtonLink
          to={next ? `/learn/${next.slug}` : "/learn"}
          variant="accent"
          icon={<BookOpen size={18} aria-hidden="true" />}
        >
          {t("learning.continue")}
        </ButtonLink>
        <ButtonLink to="/mentor" variant="secondary" icon={<MessageCircle size={18} aria-hidden="true" />}>
          {t("mentor.ask")}
        </ButtonLink>
        <ButtonLink to="/insights" variant="secondary" icon={<ChartNoAxesColumn size={18} aria-hidden="true" />}>
          {t("insights.view")}
        </ButtonLink>
      </nav>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Learning progress, streak, points */}
        <Card>
          <h2 className="text-h3">{t("dashboard.learningProgress")}</h2>
          <p className="mt-3 mb-2 text-sm text-text-muted">
            {t("learning.lessonsDone", {
              done: data.learning.completed_lessons,
              total: data.learning.total_lessons,
            })}
          </p>
          <ProgressBar value={data.learning.percent} label={t("dashboard.learningProgress")} />
          <dl className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-control bg-gold-soft p-3">
              <dt className="flex items-center gap-1.5 text-sm text-text-muted">
                <Flame size={16} aria-hidden="true" className="text-warning-text" />
                {t("dashboard.streak")}
              </dt>
              <dd className="font-display text-2xl font-semibold">
                {t("dashboard.streakDays", { count: data.learning.streak_days })}
              </dd>
            </div>
            <div className="rounded-control bg-gold-soft p-3">
              <dt className="flex items-center gap-1.5 text-sm text-text-muted">
                <Star size={16} aria-hidden="true" className="text-warning-text" />
                {t("dashboard.points")}
              </dt>
              <dd className="font-display text-2xl font-semibold">{data.learning.points}</dd>
            </div>
          </dl>
        </Card>

        {/* Recommended next */}
        <section className="lg:col-span-2" aria-labelledby="recommended-title">
          <h2 id="recommended-title" className="mb-3 text-h3">
            {t("dashboard.recommended")}
          </h2>
          {data.recommended.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Award size={26} />}
                title={t("dashboard.allDone.title")}
                message={t("dashboard.allDone.text")}
                action={<ButtonLink to="/learn" variant="secondary">{t("learning.browse")}</ButtonLink>}
              />
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.recommended.slice(0, 2).map((module) => {
                const reason = data.recommended_reasons[module.slug];
                return (
                  <ModuleCard
                    key={module.slug}
                    module={module}
                    reason={reason ? t(`reasons.${reason}`) : undefined}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        {data.has_assessment && (
          <>
            <Card>
              <ScoreHistoryChart history={data.score_history} />
              {data.score_history.length === 1 && (
                <p className="mt-2 text-sm text-text-muted">{t("dashboard.charts.oneAttempt")}</p>
              )}
            </Card>
            <Card>
              <TopicChart topics={data.topic_scores} />
              <p className="mt-2 text-sm text-text-muted">{t("dashboard.charts.signalHelp")}</p>
            </Card>
          </>
        )}
        <Card className={data.has_assessment ? "lg:col-span-2" : ""}>
          <CategoryProgressChart categories={data.learning.by_category} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Recent activity */}
        <Card>
          <h2 className="text-h3">{t("dashboard.recentActivity")}</h2>
          {data.recent_activity.length === 0 ? (
            <EmptyState title={t("dashboard.noActivity.title")} message={t("dashboard.noActivity.text")} />
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {data.recent_activity.map((item, index) => (
                <li key={index} className="flex items-center justify-between gap-3 py-3">
                  <span className="text-[0.9375rem]">{activityText(item, t)}</span>
                  <time dateTime={item.at} className="shrink-0 text-sm text-text-muted">
                    {formatDate(item.at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Achievements */}
        <Card>
          <h2 className="text-h3">{t("achievements.title")}</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {data.achievements.map((achievement) => (
              <AchievementBadge key={achievement.code} achievement={achievement} />
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function Dashboard() {
  const state = useAsync((signal) => userApi.dashboard(signal));
  return (
    <DataBoundary state={state} skeleton={<PageSkeleton />}>
      {(data) => <DashboardContent data={data} />}
    </DataBoundary>
  );
}
