/**
 * Credit and loan insights. The readiness estimate is requested from the
 * backend; this page only collects the inputs and displays the answer.
 */
import { CircleAlert, CircleCheck, CircleMinus, ClipboardCheck, ShieldAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ModuleCard } from "../../components/LearningCards";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Badge, Card, PageHeader, ScoreRing } from "../../components/ui/Display";
import { Accordion, Tabs } from "../../components/ui/Disclosure";
import { SelectField, TextField } from "../../components/ui/Field";
import { DataBoundary, EmptyState, useErrorMessage } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { financeApi } from "../../services/api";
import type { ApiError } from "../../services/apiClient";
import type { EligibilityEstimate, EligibilityInput, FactorStatus } from "../../types/api";
import { serverFieldErrors, type FieldErrors } from "../../utils/validation";

const CONCEPTS = ["creditworthiness", "history", "eligibility", "dti", "responsible"];
const CHECKLIST = ["account", "budget", "emergency", "repay", "compare", "read"];

const STATUS_STYLE: Record<FactorStatus, { tone: "success" | "warning" | "danger"; icon: typeof CircleCheck }> = {
  strong: { tone: "success", icon: CircleCheck },
  fair: { tone: "warning", icon: CircleMinus },
  needs_attention: { tone: "danger", icon: CircleAlert },
};

function StrongDisclaimer() {
  const { t } = useI18n();
  return (
    <p role="note" className="flex gap-3 rounded-control border-2 border-warning bg-warning-soft p-4 font-medium">
      <ShieldAlert size={22} aria-hidden="true" className="mt-0.5 shrink-0 text-warning-text" />
      {t("insights.disclaimer")}
    </p>
  );
}

function ProfileSummary() {
  const { t } = useI18n();
  const profile = useAsync((signal) => financeApi.profile(signal));
  return (
    <Card>
      <h2 className="mb-3 text-h3">{t("insights.profile.title")}</h2>
      <DataBoundary state={profile}>
        {(data) =>
          data.results ? (
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-3">
                <ScoreRing value={data.results.literacy_score} label={t("scores.literacy")} size={88} />
                <span className="text-sm font-semibold">{t("scores.literacy")}</span>
              </div>
              <div className="flex items-center gap-3">
                <ScoreRing
                  value={data.results.confidence_score}
                  label={t("scores.confidence")}
                  size={88}
                  color="var(--color-accent)"
                />
                <span className="text-sm font-semibold">{t("scores.confidence")}</span>
              </div>
              <div className="min-w-48 flex-1">
                <p className="font-display text-xl font-semibold text-primary-dark">
                  {t(`profiles.${data.results.profile_type}.title`)}
                </p>
                <p className="text-sm text-text-muted">{t(`profiles.${data.results.profile_type}.text`)}</p>
                <ButtonLink
                  to={`/assessment/${data.results.assessment_id}/results`}
                  variant="ghost"
                  className="mt-1 -ms-4"
                >
                  {t("insights.profile.fullResults")}
                </ButtonLink>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={<ClipboardCheck size={26} />}
              title={t("dashboard.noAssessment.title")}
              message={t("insights.profile.empty")}
              action={<ButtonLink to="/assessment" variant="accent">{t("assessment.start")}</ButtonLink>}
            />
          )
        }
      </DataBoundary>
    </Card>
  );
}

const INITIAL = {
  monthly_income: "",
  monthly_debt_payments: "",
  monthly_savings: "",
  emergency_fund_months: "",
  has_bank_account: "",
  credit_history: "",
  repayment_record: "",
  income_stability: "",
};

function ReadinessEstimator() {
  const { t } = useI18n();
  const errorMessage = useErrorMessage();
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState<EligibilityEstimate | null>(null);

  const update = (field: keyof typeof INITIAL, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const options = (field: string, values: string[]) =>
    values.map((value) => ({ value, label: t(`insights.form.options.${field}.${value}`) }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    // Shape checks only (is it filled in, is it a number). All judgement is server-side.
    const next: FieldErrors = {};
    (Object.keys(INITIAL) as (keyof typeof INITIAL)[]).forEach((field) => {
      if (form[field] === "") next[field] = t("validation.required");
    });
    if (form.monthly_income !== "" && Number(form.monthly_income) <= 0) {
      next.monthly_income = t("validation.positiveNumber");
    }
    (["monthly_debt_payments", "monthly_savings", "emergency_fund_months"] as const).forEach((field) => {
      if (form[field] !== "" && Number(form[field]) < 0) next[field] = t("validation.notNegative");
    });
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    const payload: EligibilityInput = {
      monthly_income: Number(form.monthly_income),
      monthly_debt_payments: Number(form.monthly_debt_payments),
      monthly_savings: Number(form.monthly_savings),
      emergency_fund_months: Number(form.emergency_fund_months),
      has_bank_account: form.has_bank_account === "yes",
      credit_history: form.credit_history as EligibilityInput["credit_history"],
      repayment_record: form.repayment_record as EligibilityInput["repayment_record"],
      income_stability: form.income_stability as EligibilityInput["income_stability"],
    };
    setBusy(true);
    try {
      setEstimate(await financeApi.estimate(payload));
    } catch (error) {
      const fieldErrors = serverFieldErrors(error);
      setErrors(fieldErrors);
      if (!Object.keys(fieldErrors).length) setFormError(errorMessage(error as ApiError));
    } finally {
      setBusy(false);
    }
  }

  const money = (field: "monthly_income" | "monthly_debt_payments" | "monthly_savings") => (
    <TextField
      label={t(`insights.form.${field}.label`)}
      hint={t(`insights.form.${field}.hint`)}
      type="number"
      inputMode="decimal"
      min={0}
      value={form[field]}
      onChange={(event) => update(field, event.target.value)}
      error={errors[field]}
      required
    />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <h2 className="text-h3">{t("insights.form.title")}</h2>
        <p className="mt-1 mb-4 text-sm text-text-muted">{t("insights.form.privacy")}</p>
        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && (
            <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 font-medium text-danger-text">
              {formError}
            </p>
          )}
          {money("monthly_income")}
          {money("monthly_debt_payments")}
          {money("monthly_savings")}
          <TextField
            label={t("insights.form.emergency_fund_months.label")}
            hint={t("insights.form.emergency_fund_months.hint")}
            type="number"
            inputMode="decimal"
            min={0}
            value={form.emergency_fund_months}
            onChange={(event) => update("emergency_fund_months", event.target.value)}
            error={errors.emergency_fund_months}
            required
          />
          {(
            [
              ["has_bank_account", ["yes", "no"]],
              ["credit_history", ["none", "limited", "established"]],
              ["repayment_record", ["on_time", "sometimes_late", "not_applicable"]],
              ["income_stability", ["stable", "variable"]],
            ] as const
          ).map(([field, values]) => (
            <SelectField
              key={field}
              label={t(`insights.form.${field}.label`)}
              placeholder={t("common.select")}
              value={form[field]}
              onChange={(event) => update(field, event.target.value)}
              error={errors[field]}
              options={options(field, [...values])}
              required
            />
          ))}
          <Button type="submit" block loading={busy}>
            {t("insights.form.submit")}
          </Button>
        </form>
      </Card>

      <div aria-live="polite">
        {estimate ? (
          <Card>
            <p className="text-sm font-semibold text-text-muted">{t("insights.result.label")}</p>
            <h2 className="mt-1">{t(`insights.result.bands.${estimate.band}.title`)}</h2>
            <p className="mt-1">{t(`insights.result.bands.${estimate.band}.text`)}</p>
            <p className="mt-3 text-sm text-text-muted">
              {t("insights.result.dti", { percent: estimate.debt_to_income_percent })}
            </p>

            <h3 className="mt-5 mb-2">{t("insights.result.factors")}</h3>
            <ul className="divide-y divide-border">
              {estimate.factors.map((factor) => {
                const { tone, icon: Icon } = STATUS_STYLE[factor.status];
                return (
                  <li key={factor.code} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{t(`insights.factors.${factor.code}.title`)}</span>
                      <Badge tone={tone} icon={<Icon size={14} aria-hidden="true" />}>
                        {t(`insights.status.${factor.status}`)}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-text-muted">{t(`insights.factors.${factor.code}.text`)}</p>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4">
              <StrongDisclaimer />
            </div>

            <h3 className="mt-5 mb-3">{t("insights.result.nextSteps")}</h3>
            <div className="grid gap-3">
              {estimate.recommended_modules.map((module) => (
                <ModuleCard key={module.slug} module={module} />
              ))}
            </div>
          </Card>
        ) : (
          <Card>
            <EmptyState title={t("insights.result.emptyTitle")} message={t("insights.result.emptyText")} />
          </Card>
        )}
      </div>
    </div>
  );
}

function Learn() {
  const { t } = useI18n();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-labelledby="concepts-title">
        <h2 id="concepts-title" className="mb-3 text-h3">
          {t("insights.concepts.title")}
        </h2>
        <Accordion
          items={CONCEPTS.map((key) => ({
            id: key,
            title: t(`insights.concepts.${key}.title`),
            content: <p>{t(`insights.concepts.${key}.text`)}</p>,
          }))}
        />
      </section>
      <Card>
        <h2 className="mb-1 text-h3">{t("insights.checklist.title")}</h2>
        <p className="mb-3 text-sm text-text-muted">{t("insights.checklist.subtitle")}</p>
        <ul className="space-y-2.5">
          {CHECKLIST.map((key) => (
            <li key={key} className="flex gap-2.5">
              <CircleCheck size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-primary" />
              {t(`insights.checklist.${key}`)}
            </li>
          ))}
        </ul>
        <ButtonLink to="/learn/credit-loans" variant="secondary" className="mt-5">
          {t("insights.checklist.learnMore")}
        </ButtonLink>
      </Card>
    </div>
  );
}

export function Insights() {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      <PageHeader title={t("insights.title")} subtitle={t("insights.subtitle")} />
      <StrongDisclaimer />
      <ProfileSummary />
      <Tabs
        label={t("insights.title")}
        tabs={[
          { id: "estimate", label: t("insights.tabs.estimate"), content: <ReadinessEstimator /> },
          { id: "learn", label: t("insights.tabs.learn"), content: <Learn /> },
        ]}
      />
    </div>
  );
}
