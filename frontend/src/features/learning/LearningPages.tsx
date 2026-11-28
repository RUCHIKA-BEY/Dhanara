/** Learning: module library, module detail and the lesson page with its quiz. */
import { CircleCheck, CircleX, Flame, Lightbulb, Star } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { AchievementBadge, LessonCard, ModuleCard } from "../../components/LearningCards";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Badge, Breadcrumb, Card, PageHeader, ProgressBar } from "../../components/ui/Display";
import { useToast } from "../../components/ui/Overlays";
import { DataBoundary, EmptyState, PageSkeleton, useErrorMessage } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { learningApi } from "../../services/api";
import type { ApiError } from "../../services/apiClient";
import type { LessonDetail, QuizResult } from "../../types/api";
import { OptionSelector } from "../assessment/QuestionCard";

/** Announce newly earned badges returned by the backend. */
function useAchievementToasts() {
  const { t } = useI18n();
  const toast = useToast();
  return (codes: string[]) =>
    codes.forEach((code) =>
      toast(t("topbar.badgeEarned", { name: t(`achievements.${code}.title`) }), "success"),
    );
}

// ---------------------------------------------------------------- library

export function LearningLibrary() {
  const { t } = useI18n();
  const modules = useAsync((signal) => learningApi.modules(signal));
  const overview = useAsync((signal) => learningApi.overview(signal));
  const achievements = useAsync((signal) => learningApi.achievements(signal));
  const [category, setCategory] = useState("all");

  return (
    <>
      <PageHeader title={t("learning.title")} subtitle={t("learning.subtitle")} />

      <DataBoundary state={overview}>
        {(data) => (
          <Card className="mb-6">
            <div className="grid gap-5 md:grid-cols-[1.4fr_1fr_1fr] md:items-center">
              <div>
                <h2 className="mb-2 font-sans text-base font-semibold text-text">
                  {t("dashboard.learningProgress")}
                </h2>
                <ProgressBar value={data.percent} label={t("dashboard.learningProgress")} />
                <p className="mt-2 text-sm text-text-muted">
                  {t("learning.lessonsDone", { done: data.completed_lessons, total: data.total_lessons })}
                </p>
              </div>
              <p className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-gold-soft text-warning-text" aria-hidden="true">
                  <Flame size={22} />
                </span>
                <span>
                  <span className="block text-sm text-text-muted">{t("dashboard.streak")}</span>
                  <span className="font-display text-xl font-semibold">
                    {t("dashboard.streakDays", { count: data.streak_days })}
                  </span>
                </span>
              </p>
              <p className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-full bg-gold-soft text-warning-text" aria-hidden="true">
                  <Star size={22} />
                </span>
                <span>
                  <span className="block text-sm text-text-muted">{t("dashboard.points")}</span>
                  <span className="font-display text-xl font-semibold">{data.points}</span>
                </span>
              </p>
            </div>
          </Card>
        )}
      </DataBoundary>

      <DataBoundary state={modules} skeleton={<PageSkeleton />}>
        {(list) => {
          const categories = ["all", ...new Set(list.map((module) => module.category))];
          const visible = category === "all" ? list : list.filter((m) => m.category === category);
          return (
            <>
              <div role="group" aria-label={t("learning.filter")} className="mb-5 flex gap-2 overflow-x-auto pb-1">
                {categories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={category === item}
                    onClick={() => setCategory(item)}
                    className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
                      category === item
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-surface text-text hover:border-primary"
                    }`}
                  >
                    {item === "all" ? t("learning.allCategories") : t(`categories.${item}`)}
                  </button>
                ))}
              </div>
              {visible.length === 0 ? (
                <EmptyState title={t("learning.empty.title")} message={t("learning.empty.text")} />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((module) => (
                    <ModuleCard key={module.slug} module={module} />
                  ))}
                </div>
              )}
            </>
          );
        }}
      </DataBoundary>

      <section className="mt-8" aria-labelledby="badges-title">
        <h2 id="badges-title" className="mb-3 text-h3">
          {t("achievements.title")}
        </h2>
        <DataBoundary state={achievements}>
          {(list) => (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((achievement) => (
                <AchievementBadge key={achievement.code} achievement={achievement} />
              ))}
            </ul>
          )}
        </DataBoundary>
      </section>
    </>
  );
}

// ---------------------------------------------------------- module detail

export function ModuleDetailPage() {
  const { t } = useI18n();
  const { moduleSlug = "" } = useParams();
  const module = useAsync((signal) => learningApi.module(moduleSlug, signal), [moduleSlug]);

  return (
    <DataBoundary state={module} skeleton={<PageSkeleton />}>
      {(data) => {
        const percent = data.lesson_count
          ? Math.round((100 * data.completed_lessons) / data.lesson_count)
          : 0;
        const nextLesson = data.lessons.find((lesson) => !lesson.completed) ?? data.lessons[0];
        return (
          <>
            <Breadcrumb items={[{ label: t("nav.learning"), to: "/learn" }, { label: data.title }]} />
            <PageHeader
              title={data.title}
              subtitle={data.summary}
              action={
                nextLesson && (
                  <ButtonLink to={`/learn/${data.slug}/${nextLesson.slug}`} variant="accent">
                    {data.completed_lessons > 0 ? t("learning.continue") : t("learning.startModule")}
                  </ButtonLink>
                )
              }
            />
            <Card className="mb-5">
              <div className="mb-3 flex flex-wrap gap-2">
                <Badge>{t(`categories.${data.category}`)}</Badge>
                <Badge tone="neutral">{t(`learning.levels.${data.level}`)}</Badge>
                <Badge tone="neutral">{t("learning.minutes", { count: data.estimated_minutes })}</Badge>
              </div>
              <ProgressBar value={percent} label={t("learning.moduleProgress", { title: data.title })} />
              <p className="mt-2 text-sm text-text-muted">
                {t("learning.lessonsDone", { done: data.completed_lessons, total: data.lesson_count })}
              </p>
              {data.prerequisite_title && (
                <p className={`notice mt-4 ${data.prerequisite_met ? "" : "notice--warning"}`}>
                  {data.prerequisite_met
                    ? t("learning.prerequisiteMet", { title: data.prerequisite_title })
                    : t("learning.suggestedFirst", { title: data.prerequisite_title })}
                </p>
              )}
            </Card>
            <h2 className="mb-3 text-h3">{t("learning.lessons")}</h2>
            <ol className="space-y-3">
              {data.lessons.map((lesson, index) => (
                <li key={lesson.slug}>
                  <LessonCard lesson={lesson} moduleSlug={data.slug} index={index} />
                </li>
              ))}
            </ol>
          </>
        );
      }}
    </DataBoundary>
  );
}

// ------------------------------------------------------------------ lesson

function Quiz({ lesson }: { lesson: LessonDetail }) {
  const { t } = useI18n();
  const errorMessage = useErrorMessage();
  const announce = useAchievementToasts();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const complete = lesson.quiz.every((question) => answers[question.key]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      // Grading happens on the server; the page only shows what comes back.
      const response = await learningApi.submitQuiz(lesson.id, answers);
      setResult(response);
      announce(response.new_achievements);
    } catch (caught) {
      setError(errorMessage(caught as ApiError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-h3">{t("quiz.title")}</h2>
      <p className="mt-1 mb-5 text-sm text-text-muted">{t("quiz.subtitle")}</p>
      <div className="space-y-6">
        {lesson.quiz.map((question, index) => {
          const feedback = result?.feedback.find((item) => item.key === question.key);
          return (
            <fieldset key={question.key}>
              <legend className="mb-3 font-semibold">
                {index + 1}. {question.prompt}
              </legend>
              <OptionSelector
                name={`quiz-${lesson.id}-${question.key}`}
                options={question.options}
                multiple={false}
                selected={answers[question.key] ? [answers[question.key]] : []}
                onChange={([key]) => setAnswers((current) => ({ ...current, [question.key]: key }))}
                disabled={result !== null}
              />
              {feedback && (
                <p
                  className={`notice mt-3 ${feedback.correct ? "" : "notice--warning"}`}
                  role="status"
                >
                  {feedback.correct ? (
                    <CircleCheck size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                  ) : (
                    <CircleX size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
                  )}
                  <span>
                    <strong>{feedback.correct ? t("quiz.correct") : t("quiz.notQuite")}</strong>{" "}
                    {!feedback.correct &&
                      t("quiz.correctAnswer", {
                        answer:
                          question.options.find((o) => o.key === feedback.correct_option)?.text ?? "",
                      })}{" "}
                    {feedback.explanation}
                  </span>
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      {error && (
        <p role="alert" className="mt-4 font-medium text-danger-text">
          {error}
        </p>
      )}
      <div className="mt-6" aria-live="polite">
        {result ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-semibold">
              {t("quiz.score", { correct: result.correct, total: result.total })}{" "}
              <span className="font-normal text-text-muted">
                {result.correct === result.total ? t("quiz.praise") : t("quiz.encourage")}
              </span>
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null);
                setAnswers({});
              }}
            >
              {t("quiz.tryAgain")}
            </Button>
          </div>
        ) : (
          <Button onClick={submit} loading={busy} disabled={!complete}>
            {t("quiz.submit")}
          </Button>
        )}
      </div>
    </Card>
  );
}

export function LessonPage() {
  const { t } = useI18n();
  const { moduleSlug = "", lessonSlug = "" } = useParams();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const announce = useAchievementToasts();
  const lesson = useAsync(
    (signal) => learningApi.lesson(moduleSlug, lessonSlug, signal),
    [moduleSlug, lessonSlug],
  );
  const [saving, setSaving] = useState(false);

  async function markComplete(data: LessonDetail) {
    setSaving(true);
    try {
      const response = await learningApi.complete(data.id);
      lesson.setData({ ...data, completed: response.completed });
      toast(response.module_completed ? t("learning.moduleFinished") : t("learning.lessonSaved"), "success");
      announce(response.new_achievements);
    } catch (error) {
      toast(errorMessage(error as ApiError), "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DataBoundary state={lesson} skeleton={<PageSkeleton />}>
      {(data) => (
        <div className="mx-auto max-w-3xl">
          <Breadcrumb
            items={[
              { label: t("nav.learning"), to: "/learn" },
              { label: data.module_title, to: `/learn/${data.module_slug}` },
              { label: data.title },
            ]}
          />
          <article className="space-y-5">
            <header>
              <h1>{data.title}</h1>
              <p className="mt-2 flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{t("learning.minutes", { count: data.minutes })}</Badge>
                {data.completed && (
                  <Badge tone="success" icon={<CircleCheck size={14} aria-hidden="true" />}>
                    {t("learning.completed")}
                  </Badge>
                )}
              </p>
            </header>

            {!data.body_translated && <p className="notice">{t("learning.notTranslated")}</p>}

            <Card as="div">
              {/* 65-75 characters per line keeps long-form text comfortable to read. */}
              <div className="max-w-[68ch] space-y-5 text-[1.0625rem] leading-relaxed">
                <p className="text-lg font-medium">{data.intro}</p>
                {data.sections.map((section) => (
                  <section key={section.heading}>
                    <h2 className="mb-1 text-h3">{section.heading}</h2>
                    <p>{section.body}</p>
                  </section>
                ))}
              </div>
            </Card>

            <Card className="border-gold bg-gold-soft">
              <h2 className="mb-2 flex items-center gap-2 text-h3">
                <Lightbulb size={20} aria-hidden="true" />
                {t("learning.example")}
              </h2>
              <p>{data.example}</p>
            </Card>

            <Card>
              <h2 className="mb-3 text-h3">{t("learning.takeaways")}</h2>
              <ul className="space-y-2">
                {data.takeaways.map((takeaway) => (
                  <li key={takeaway} className="flex gap-2.5">
                    <CircleCheck size={20} className="mt-0.5 shrink-0 text-success-text" aria-hidden="true" />
                    {takeaway}
                  </li>
                ))}
              </ul>
            </Card>

            {data.quiz.length > 0 && <Quiz key={data.id} lesson={data} />}

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
              {data.completed ? (
                <p className="flex min-h-11 items-center gap-2 font-semibold text-success-text">
                  <CircleCheck size={20} aria-hidden="true" />
                  {t("learning.lessonComplete")}
                </p>
              ) : (
                <Button variant="accent" loading={saving} onClick={() => markComplete(data)}>
                  {t("learning.markComplete")}
                </Button>
              )}
              {data.next_lesson_slug ? (
                <ButtonLink to={`/learn/${data.module_slug}/${data.next_lesson_slug}`} variant="secondary">
                  {t("learning.nextLesson")}
                </ButtonLink>
              ) : (
                <ButtonLink to={`/learn/${data.module_slug}`} variant="secondary">
                  {t("learning.backToModule")}
                </ButtonLink>
              )}
            </div>
          </article>
        </div>
      )}
    </DataBoundary>
  );
}
