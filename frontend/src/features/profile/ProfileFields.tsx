/** The profile preference fields, shared by onboarding and the settings page. */
import { SelectField } from "../../components/ui/Field";
import { useI18n } from "../../localization/I18nProvider";
import type { Profile } from "../../types/api";

/** Allowed values mirror the backend's validation (schemas/auth.py). */
export const PROFILE_OPTIONS = {
  age_bracket: ["18_24", "25_34", "35_44", "45_54", "55_plus"],
  education_level: ["primary", "secondary", "higher_secondary", "graduate", "postgraduate"],
  employment_category: [
    "homemaker",
    "student",
    "salaried",
    "self_employed",
    "informal_work",
    "not_working",
  ],
  financial_experience: ["new", "some", "experienced"],
  learning_preference: ["reading", "examples", "quizzes", "conversation"],
} as const;

export type ProfileField = keyof typeof PROFILE_OPTIONS;
export type ProfileChoices = Record<ProfileField, string>;

export const PROFILE_FIELDS = Object.keys(PROFILE_OPTIONS) as ProfileField[];

export function choicesFromProfile(profile: Profile): ProfileChoices {
  return {
    age_bracket: profile.age_bracket ?? "",
    education_level: profile.education_level ?? "",
    employment_category: profile.employment_category ?? "",
    financial_experience: profile.financial_experience ?? "",
    learning_preference: profile.learning_preference ?? "",
  };
}

interface Props {
  values: ProfileChoices;
  errors?: Partial<Record<ProfileField, string>>;
  onChange: (field: ProfileField, value: string) => void;
  /** Show "why we ask" under each field (used during onboarding). */
  showReasons?: boolean;
}

export function ProfileFields({ values, errors = {}, onChange, showReasons = false }: Props) {
  const { t } = useI18n();
  return (
    <>
      {PROFILE_FIELDS.map((field) => (
        <SelectField
          key={field}
          label={t(`profile.fields.${field}.label`)}
          hint={showReasons ? t(`profile.fields.${field}.why`) : undefined}
          placeholder={t("common.select")}
          value={values[field]}
          onChange={(event) => onChange(field, event.target.value)}
          error={errors[field]}
          options={PROFILE_OPTIONS[field].map((value) => ({
            value,
            label: t(`profile.options.${field}.${value}`),
          }))}
          required
        />
      ))}
    </>
  );
}
