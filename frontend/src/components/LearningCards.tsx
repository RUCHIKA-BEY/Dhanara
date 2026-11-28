/** Cards for learning content: module card, lesson row, achievement badge. */
import { Award, CircleCheck, Clock, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import { useI18n } from "../localization/I18nProvider";
import type { Achievement, LessonSummary, ModuleSummary } from "../types/api";
import { Badge, ProgressBar } from "./ui/Display";

export function ModuleCard({ module, reason }: { module: ModuleSummary; reason?: string }) {
  const { t } = useI18n();
  const percent = module.lesson_count
    ? Math.round((100 * module.completed_lessons) / module.lesson_count)
    : 0;
  const done = module.completed_lessons === module.lesson_count && module.lesson_count > 0;

  return (
    <article className="card card--interactive relative flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge>{t(`categories.${module.category}`)}</Badge>
        <Badge tone="neutral">{t(`learning.levels.${module.level}`)}</Badge>
        {done && (
          <Badge tone="success" icon={<CircleCheck size={14} aria-hidden="true" />}>
            {t("learning.completed")}
          </Badge>
        )}
      </div>
      <h3>
        {/* The stretched link makes the whole card clickable with one focus stop. */}
        <Link to={`/learn/${module.slug}`} className="after:absolute after:inset-0 after:rounded-card">
          {module.title}
        </Link>
      </h3>
      <p className="mt-1 flex-1 text-[0.9375rem] text-text-muted">{module.summary}</p>
      {reason && <p className="mt-3 text-sm font-medium text-primary">{reason}</p>}
      {!module.prerequisite_met && module.prerequisite_title && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-text-muted">
          <Lock size={14} aria-hidden="true" />
          {t("learning.suggestedFirst", { title: module.prerequisite_title })}
        </p>
      )}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-sm text-text-muted">
          <span>
            {t("learning.lessonsDone", {
              done: module.completed_lessons,
              total: module.lesson_count,
            })}
          </span>
          <span className="flex items-center gap-1">
            <Clock size={14} aria-hidden="true" />
            {t("learning.minutes", { count: module.estimated_minutes })}
          </span>
        </div>
        <ProgressBar value={percent} label={t("learning.moduleProgress", { title: module.title })} />
      </div>
    </article>
  );
}

export function LessonCard({
  lesson,
  moduleSlug,
  index,
}: {
  lesson: LessonSummary;
  moduleSlug: string;
  index: number;
}) {
  const { t } = useI18n();
  return (
    <article className="card card--interactive relative flex items-center gap-4">
      <span
        aria-hidden="true"
        className={`flex size-11 shrink-0 items-center justify-center rounded-full font-bold ${
          lesson.completed ? "bg-success-soft text-success-text" : "bg-primary-soft text-primary-dark"
        }`}
      >
        {lesson.completed ? <CircleCheck size={22} /> : index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="font-sans text-base font-semibold">
          <Link
            to={`/learn/${moduleSlug}/${lesson.slug}`}
            className="after:absolute after:inset-0 after:rounded-card"
          >
            {lesson.title}
          </Link>
        </h3>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-text-muted">
          <span>{t("learning.minutes", { count: lesson.minutes })}</span>
          {lesson.completed && <span>{t("learning.completed")}</span>}
          {lesson.best_quiz_percent !== null && (
            <span>{t("learning.bestQuiz", { percent: lesson.best_quiz_percent })}</span>
          )}
        </p>
      </div>
    </article>
  );
}

export function AchievementBadge({ achievement }: { achievement: Achievement }) {
  const { t } = useI18n();
  return (
    <li
      className={`flex items-center gap-3 rounded-control border p-3 ${
        achievement.earned ? "achievement--earned" : "border-border bg-bg"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
          achievement.earned ? "bg-gold text-text" : "bg-border text-text-muted"
        }`}
      >
        <Award size={20} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{t(`achievements.${achievement.code}.title`)}</span>
        <span className="block text-sm text-text-muted">
          {t(`achievements.${achievement.code}.text`)}
        </span>
        {/* Status in words, not only by colour. */}
        <span className="text-sm font-medium">
          {achievement.earned ? t("achievements.earned") : t("achievements.locked")}
        </span>
      </span>
    </li>
  );
}
