/** Assessment: intro screen, adaptive question flow and the results page. */
import { Clock, GraduationCap, Lock, TrendingUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Badge, Breadcrumb, Card, Disclaimer, PageHeader, ProgressBar } from "../../components/ui/Display";
import { useToast } from "../../components/ui/Overlays";
import { DataBoundary, EmptyState, PageSkeleton, useErrorMessage } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { formatDate } from "../../localization/languageManager";
import { assessmentApi } from "../../services/api";
import { ApiError } from "../../services/apiClient";
import type { AssessmentHistoryItem } from "../../types/api";
import { QuestionCard, emptyDraft, isAnswered, toPayload, type DraftAnswer } from "./QuestionCard";
import { ResultsView } from "./ResultsView";

// ------------------------------------------------------------------ intro

export function HistoryTable({ items }: { items: AssessmentHistoryItem[] }) {
  const { t } = useI18n();
  if (items.length === 0) {
    return <EmptyState title={t("assessment.history.empty")} message={t("assessment.history.emptyText")} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] text-start text-[0.9375rem]">
        <caption className="sr-only">{t("assessment.history.title")}</caption>
        <thead className="text-sm text-text-muted">
          <tr className="border-b border-border">
            <th scope="col" className="py-2 pe-3 text-start font-semibold">{t("common.date")}</th>
            <th scope="col" className="py-2 pe-3 text-start font-semibold">{t("scores.literacy")}</th>
            <th scope="col" className="py-2 pe-3 text-start font-semibold">{t("scores.confidence")}</th>
            <th scope="col" className="py-2 pe-3 text-start font-semibold">{t("scores.risk")}</th>
            <th scope="col" className="py-2 text-start font-semibold">{t("common.status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => (
            <tr key={item.assessment_id}>
              <td className="py-3 pe-3">{formatDate(item.completed_at ?? item.started_at)}</td>
              <td className="py-3 pe-3">{item.literacy_score ?? "–"}</td>
              <td className="py-3 pe-3">{item.confidence_score ?? "–"}</td>
              <td className="py-3 pe-3">
                {item.risk_profile ? t(`risk.${item.risk_profile}.title`) : "–"}
              </td>
              <td className="py-3">
                {item.status === "completed" ? (
                  <Link
                    to={`/assessment/${item.assessment_id}/results`}
                    className="inline-block py-1 font-semibold text-primary underline"
                  >
                    {t("assessment.history.view")}
                  </Link>
                ) : (
                  <Badge tone="warning">{t("assessment.history.inProgress")}</Badge>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AssessmentIntro() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const history = useAsync((signal) => assessmentApi.history(signal));
  const [starting, setStarting] = useState(false);
  const inProgress = history.data?.some((item) => item.status === "in_progress") ?? false;

  async function start() {
    setStarting(true);
    try {
      const assessment = await assessmentApi.start();
      navigate(`/assessment/${assessment.id}`);
    } catch (error) {
      toast(errorMessage(error as ApiError), "error");
      setStarting(false);
    }
  }

  const points = [
    { icon: GraduationCap, key: "purpose" },
    { icon: Clock, key: "duration" },
    { icon: Lock, key: "privacy" },
    { icon: TrendingUp, key: "educational" },
  ];

  return (
    <>
      <PageHeader title={t("assessment.intro.title")} subtitle={t("assessment.intro.subtitle")} />
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <ul className="space-y-4">
            {points.map(({ icon: Icon, key }) => (
              <li key={key} className="flex gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <div>
                  <h2 className="font-sans text-base font-semibold text-text">
                    {t(`assessment.intro.${key}.title`)}
                  </h2>
                  <p className="text-[0.9375rem] text-text-muted">{t(`assessment.intro.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <Disclaimer>{t("scores.disclaimer")}</Disclaimer>
          </div>
          <Button variant="accent" block className="mt-5" loading={starting} onClick={start}>
            {inProgress ? t("assessment.resume") : t("assessment.start")}
          </Button>
        </Card>

        <Card>
          <h2 className="mb-3 text-h3">{t("assessment.history.title")}</h2>
          <DataBoundary state={history}>{(items) => <HistoryTable items={items} />}</DataBoundary>
        </Card>
      </div>
    </>
  );
}

// ------------------------------------------------------------------- flow

export function AssessmentFlow() {
  const { t } = useI18n();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const step = useAsync((signal) => assessmentApi.nextQuestion(id, signal), [id]);
  // The draft answer is stored together with the question it belongs to. A draft
  // for any other question is ignored, so a selection can never leak from one
  // question to the next (not even for the single render before effects run).
  const [stored, setStored] = useState<{ questionId: number; draft: DraftAnswer } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const headingRef = useRef<HTMLDivElement>(null);
  // A ref, not state: state only updates on the next render, so two clicks in
  // the same instant would both see "not submitting". A ref changes immediately.
  const inFlight = useRef(false);
  // The question most recently accepted by the server. Until the next question
  // arrives, the old one stays on screen but must not be submitted again.
  const answeredId = useRef<number | null>(null);
  const questionId = step.data?.question?.id;

  // New question: move focus to it for keyboard and screen-reader users.
  useEffect(() => {
    if (questionId !== undefined) headingRef.current?.focus();
  }, [questionId]);

  // All questions answered: ask the backend to score, then show results.
  const done = step.data?.done ?? false;
  useEffect(() => {
    if (!done) return;
    let cancelled = false;
    assessmentApi
      .complete(id)
      .then(() => !cancelled && navigate(`/assessment/${id}/results`, { replace: true }))
      .catch((error) => !cancelled && setSubmitError(errorMessage(error as ApiError)));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, id]);

  async function submit() {
    const question = step.data?.question;
    // Guards against double submission (double tap, impatient retry).
    if (!question || inFlight.current || answeredId.current === question.id) return;
    // A slider has a default position, so it can be submitted without being moved.
    const draft = stored?.questionId === question.id ? stored.draft : emptyDraft(question);
    if (!isAnswered(question, draft)) return;
    inFlight.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      await assessmentApi.answer(id, toPayload(question, draft));
      answeredId.current = question.id;
      step.reload();
    } catch (error) {
      // 409 = this question was already answered (e.g. a retry after a slow
      // network). The answer is saved, so simply move on.
      if (error instanceof ApiError && error.status === 409) {
        answeredId.current = question.id;
        step.reload();
      } else setSubmitError(errorMessage(error as ApiError));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Breadcrumb items={[{ label: t("nav.assessment"), to: "/assessment" }, { label: t("assessment.inProgress") }]} />
      <DataBoundary state={step} skeleton={<PageSkeleton />}>
        {(data) => {
          const { answered, total } = data.progress;
          if (data.done || !data.question) {
            return (
              <Card>
                <div role="status" aria-live="polite" className="py-10 text-center">
                  {submitError ? (
                    <>
                      <p className="text-danger-text">{submitError}</p>
                      <Button className="mt-4" variant="secondary" onClick={step.reload}>
                        {t("common.retry")}
                      </Button>
                    </>
                  ) : (
                    <p className="text-lg font-semibold">{t("assessment.calculating")}</p>
                  )}
                </div>
              </Card>
            );
          }
          const question = data.question;
          const draft =
            stored?.questionId === question.id ? stored.draft : emptyDraft(question);
          const setDraft = (next: DraftAnswer) => setStored({ questionId: question.id, draft: next });
          const current = Math.min(answered + 1, total);
          return (
            <>
              <div className="mb-5">
                <p aria-live="polite" className="mb-2 text-sm font-semibold text-text-muted">
                  {t("assessment.progress", { current, total })}
                </p>
                <ProgressBar value={(100 * answered) / total} label={t("assessment.progressLabel")} />
              </div>
              <Card>
                <div ref={headingRef} tabIndex={-1} className="outline-none">
                  <QuestionCard
                    key={question.id}
                    question={question}
                    draft={draft}
                    onChange={setDraft}
                    disabled={submitting}
                  />
                </div>
                {submitError && (
                  <p role="alert" className="mt-4 font-medium text-danger-text">
                    {submitError}
                  </p>
                )}
              </Card>
              {/* Sticky on mobile so the main action stays within thumb reach. */}
              <div className="sticky bottom-20 mt-4 md:static">
                <Button
                  variant="accent"
                  block
                  loading={submitting || step.loading}
                  disabled={!isAnswered(question, draft)}
                  onClick={submit}
                >
                  {current === total ? t("assessment.finish") : t("common.next")}
                </Button>
              </div>
              <p className="mt-3 text-center text-sm text-text-muted">
                {data.allow_review ? t("assessment.reviewAllowed") : t("assessment.noReview")}
              </p>
            </>
          );
        }}
      </DataBoundary>
    </div>
  );
}

// ---------------------------------------------------------------- results

export function AssessmentResultsPage() {
  const { t } = useI18n();
  const { id = "" } = useParams();
  const results = useAsync((signal) => assessmentApi.results(id, signal), [id]);
  return (
    <>
      <Breadcrumb items={[{ label: t("nav.assessment"), to: "/assessment" }, { label: t("results.title") }]} />
      <PageHeader
        title={t("results.title")}
        subtitle={t("results.subtitle")}
        action={<ButtonLink to="/learn" variant="accent">{t("learning.continue")}</ButtonLink>}
      />
      <DataBoundary state={results} skeleton={<PageSkeleton />}>
        {(data) => <ResultsView results={data} />}
      </DataBoundary>
    </>
  );
}
