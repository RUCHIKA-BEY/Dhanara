/** Shows an assessment result. Used on the results page and the insights page. */
import { CircleCheck, Lightbulb, Target } from "lucide-react";
import { ModuleCard } from "../../components/LearningCards";
import { Badge, Card, Disclaimer, ScoreRing } from "../../components/ui/Display";
import { useI18n } from "../../localization/I18nProvider";
import type { AssessmentResults } from "../../types/api";

function TopicList({ topics, empty }: { topics: string[]; empty: string }) {
  const { t } = useI18n();
  if (topics.length === 0) return <p className="text-[0.9375rem] text-text-muted">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {topics.map((topic) => (
        <li key={topic}>
          <Badge tone="neutral">{t(`topics.${topic}`)}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function ResultsView({ results }: { results: AssessmentResults }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <Disclaimer>{t("scores.disclaimer")}</Disclaimer>

      <Card className="bg-primary-soft">
        <p className="text-sm font-semibold text-primary">{t("results.yourProfile")}</p>
        <h2 className="mt-1">{t(`profiles.${results.profile_type}.title`)}</h2>
        <p className="mt-2 max-w-3xl">{t(`profiles.${results.profile_type}.text`)}</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="flex items-center gap-4">
          <ScoreRing value={results.literacy_score} label={t("scores.literacy")} />
          <div>
            <h3 className="font-sans text-base font-semibold text-text">{t("scores.literacy")}</h3>
            <p className="text-sm text-text-muted">{t("scores.literacyHelp")}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <ScoreRing
            value={results.confidence_score}
            label={t("scores.confidence")}
            color="var(--color-accent)"
          />
          <div>
            <h3 className="font-sans text-base font-semibold text-text">{t("scores.confidence")}</h3>
            <p className="text-sm text-text-muted">{t("scores.confidenceHelp")}</p>
          </div>
        </Card>
        <Card>
          <h3 className="font-sans text-base font-semibold text-text">{t("scores.risk")}</h3>
          <p className="mt-2 font-display text-2xl font-semibold text-primary-dark">
            {t(`risk.${results.risk_profile}.title`)}
          </p>
          <p className="mt-1 text-sm text-text-muted">{t(`risk.${results.risk_profile}.text`)}</p>
          <p className="mt-2 text-sm text-text-muted">{t("scores.riskHelp")}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h3 className="mb-3 flex items-center gap-2">
            <CircleCheck size={20} className="text-success-text" aria-hidden="true" />
            {t("results.strengths")}
          </h3>
          <TopicList topics={results.strengths} empty={t("results.noStrengths")} />
        </Card>
        <Card>
          <h3 className="mb-3 flex items-center gap-2">
            <Target size={20} className="text-warning-text" aria-hidden="true" />
            {t("results.gaps")}
          </h3>
          <TopicList topics={results.gaps} empty={t("results.noGaps")} />
        </Card>
      </div>

      <Card>
        <h3 className="mb-3 flex items-center gap-2">
          <Lightbulb size={20} className="text-primary" aria-hidden="true" />
          {t("results.insights")}
        </h3>
        <ul className="list-disc space-y-2 ps-5">
          {results.insights.map((insight) => (
            <li key={insight}>{t(`insightCodes.${insight}`)}</li>
          ))}
        </ul>
      </Card>

      <section aria-labelledby="results-modules">
        <h2 id="results-modules" className="mb-3 text-h3">
          {t("results.recommended")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.recommendations.map((item) => (
            <ModuleCard
              key={item.module.slug}
              module={item.module}
              reason={t(`reasons.${item.reason_code}`)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
