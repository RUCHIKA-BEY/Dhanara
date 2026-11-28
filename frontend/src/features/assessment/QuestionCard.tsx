/**
 * Renders one assessment question for any of the four question types and
 * reports the chosen answer upward. It knows nothing about scoring.
 */
import { Check } from "lucide-react";
import { useId } from "react";
import { useI18n } from "../../localization/I18nProvider";
import type { AnswerPayload, ChoiceOption, Question } from "../../types/api";

export type DraftAnswer = { selected: string[]; value: number | null };

export const emptyDraft = (question: Question): DraftAnswer => ({
  selected: [],
  // A slider always has a position, so it starts in the middle.
  value: question.qtype === "slider" ? 50 : null,
});

export function isAnswered(question: Question, draft: DraftAnswer): boolean {
  if (question.qtype === "likert") return draft.value !== null;
  if (question.qtype === "slider") return draft.value !== null;
  return draft.selected.length > 0;
}

export function toPayload(question: Question, draft: DraftAnswer): AnswerPayload {
  if (question.qtype === "likert" || question.qtype === "slider") {
    return { question_id: question.id, value: draft.value ?? 0 };
  }
  return { question_id: question.id, selected: draft.selected };
}

/** Radio or checkbox list styled as large, thumb-friendly rows. */
export function OptionSelector({
  name,
  options,
  multiple,
  selected,
  onChange,
  disabled,
}: {
  name: string;
  options: ChoiceOption[];
  multiple: boolean;
  selected: string[];
  onChange: (selected: string[]) => void;
  disabled?: boolean;
}) {
  function toggle(key: string) {
    if (!multiple) return onChange([key]);
    onChange(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  }
  return (
    <div className="space-y-2.5">
      {options.map((option) => {
        const checked = selected.includes(option.key);
        return (
          <label key={option.key} className={`option ${checked ? "option--selected" : ""}`}>
            <input
              type={multiple ? "checkbox" : "radio"}
              name={name}
              className="sr-only"
              checked={checked}
              disabled={disabled}
              onChange={() => toggle(option.key)}
            />
            {/* The tick repeats the selected state without relying on colour. */}
            <span
              aria-hidden="true"
              className={`flex size-6 shrink-0 items-center justify-center border-2 ${
                multiple ? "rounded-md" : "rounded-full"
              } ${checked ? "border-primary bg-primary text-white" : "border-text-muted"}`}
            >
              {checked && <Check size={15} strokeWidth={3} />}
            </span>
            <span>{option.text}</span>
          </label>
        );
      })}
    </div>
  );
}

interface Props {
  question: Question;
  draft: DraftAnswer;
  onChange: (draft: DraftAnswer) => void;
  disabled?: boolean;
}

export function QuestionCard({ question, draft, onChange, disabled }: Props) {
  const { t } = useI18n();
  const id = useId();
  const multiple = question.qtype === "multiple_choice";

  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 w-full">
        <span className="badge mb-3">{t(`assessment.dimensions.${question.dimension}`)}</span>
        <span className="block font-display text-h2 leading-snug font-semibold text-primary-dark">
          {question.prompt}
        </span>
      </legend>

      {(question.qtype === "single_choice" || multiple) && (
        <>
          <p className="mb-4 text-sm text-text-muted">
            {multiple ? t("assessment.chooseMany") : t("assessment.chooseOne")}
          </p>
          <OptionSelector
            name={id}
            options={question.options}
            multiple={multiple}
            selected={draft.selected}
            onChange={(selected) => onChange({ ...draft, selected })}
            disabled={disabled}
          />
        </>
      )}

      {question.qtype === "likert" && (
        <>
          <p className="mb-4 text-sm text-text-muted">{t("assessment.likertHelp")}</p>
          <OptionSelector
            name={id}
            options={question.options}
            multiple={false}
            selected={draft.value === null ? [] : [String(draft.value)]}
            onChange={([key]) => onChange({ ...draft, value: Number(key) })}
            disabled={disabled}
          />
        </>
      )}

      {question.qtype === "slider" && (
        <div className="mt-6">
          <label htmlFor={id} className="sr-only">
            {question.prompt}
          </label>
          <output htmlFor={id} className="block text-center font-display text-4xl font-semibold text-primary-dark">
            {draft.value}
            <span className="text-lg text-text-muted"> / 100</span>
          </output>
          <input
            id={id}
            type="range"
            min={0}
            max={100}
            step={5}
            value={draft.value ?? 50}
            onChange={(event) => onChange({ ...draft, value: Number(event.target.value) })}
            aria-valuetext={t("assessment.sliderValue", { value: draft.value ?? 50 })}
            className="mt-4 h-11 w-full cursor-pointer accent-primary"
          />
          <div className="flex justify-between text-sm text-text-muted">
            <span>{t("assessment.sliderMin")}</span>
            <span>{t("assessment.sliderMax")}</span>
          </div>
        </div>
      )}
    </fieldset>
  );
}
