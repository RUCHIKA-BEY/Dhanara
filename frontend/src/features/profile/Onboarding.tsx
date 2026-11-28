import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Checkbox, SelectField } from "../../components/ui/Field";
import { useI18n } from "../../localization/I18nProvider";
import { LANGUAGES, type Locale } from "../../localization/languageManager";
import { userApi } from "../../services/api";
import { formErrorMessage } from "../../utils/validation";
import { useAuth } from "../auth/AuthContext";
import {
  PROFILE_FIELDS,
  ProfileFields,
  choicesFromProfile,
  type ProfileChoices,
  type ProfileField,
} from "./ProfileFields";

/** Collects learning preferences once, after registration. Saved through PUT /api/users/me. */
export function Onboarding() {
  const { t, locale, setLocale } = useI18n();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState<ProfileChoices>(() =>
    user ? choicesFromProfile(user.profile) : ({} as ProfileChoices),
  );
  const [communication, setCommunication] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!user) return <Navigate to="/login" replace />;
  if (user.profile.onboarding_completed) return <Navigate to="/dashboard" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: Partial<Record<ProfileField, string>> = {};
    for (const field of PROFILE_FIELDS) {
      if (!values[field]) next[field] = t("validation.chooseOne");
    }
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const updated = await userApi.update({
        ...values,
        preferred_language: locale,
        onboarding_completed: true,
        // Only record a change of mind; never silently withdraw an earlier opt-in.
        ...(communication ? { accept_communication: true } : {}),
      });
      setUser(updated);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setFormError(formErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-xl">
      <div className="card">
        <h1 className="text-h2">
          {t("onboarding.title", { name: user.display_name })}
        </h1>
        <p className="mt-1 mb-5 text-text-muted">{t("onboarding.subtitle")}</p>

        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && (
            <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 font-medium text-danger-text">
              {formError}
            </p>
          )}
          <SelectField
            label={t("profile.fields.preferred_language.label")}
            hint={t("profile.fields.preferred_language.why")}
            value={locale}
            onChange={(event) => setLocale(event.target.value as Locale)}
            options={LANGUAGES.map((language) => ({ value: language.code, label: language.name }))}
          />
          <ProfileFields
            values={values}
            errors={errors}
            showReasons
            onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
          />
          <fieldset>
            <legend className="field__label">{t("consent.title")}</legend>
            <p className="text-sm text-text-muted">{t("onboarding.consentGiven")}</p>
            <Checkbox
              label={t("consent.communication")}
              checked={communication}
              onChange={(event) => setCommunication(event.target.checked)}
            />
          </fieldset>
          <Button type="submit" variant="accent" block loading={busy}>
            {t("onboarding.submit")}
          </Button>
        </form>
      </div>
    </div>
  );
}
