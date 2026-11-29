/** Profile and settings: preferences, security, privacy/consent and history. */
import { LogOut } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Badge, Card, PageHeader } from "../../components/ui/Display";
import { Tabs } from "../../components/ui/Disclosure";
import { Checkbox, SelectField, TextField } from "../../components/ui/Field";
import { Modal, useToast } from "../../components/ui/Overlays";
import { DataBoundary, EmptyState } from "../../components/ui/States";
import { useAsync } from "../../hooks/useAsync";
import { useI18n } from "../../localization/I18nProvider";
import { LANGUAGES, formatDate, type Locale } from "../../localization/languageManager";
import { assessmentApi, authApi, learningApi, userApi } from "../../services/api";
import type { User } from "../../types/api";
import {
  formErrorMessage,
  passwordProblem,
  serverFieldErrors,
  type FieldErrors,
} from "../../utils/validation";
import { HistoryTable } from "../assessment/AssessmentPages";
import { useAuth } from "../auth/AuthContext";
import { ProfileFields, choicesFromProfile, type ProfileChoices } from "./ProfileFields";

function Preferences({ user }: { user: User }) {
  const { t, locale, setLocale } = useI18n();
  const { setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.display_name);
  const [values, setValues] = useState<ProfileChoices>(choicesFromProfile(user.profile));
  const [reminders, setReminders] = useState(user.profile.notify_reminders);
  const [badges, setBadges] = useState(user.profile.notify_achievements);
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setNameError(t("validation.nameLength"));
    setNameError("");
    setBusy(true);
    try {
      // Empty selections are left out so they are not sent as invalid values.
      const chosen = Object.fromEntries(Object.entries(values).filter(([, value]) => value));
      const updated = await userApi.update({
        display_name: name.trim(),
        preferred_language: locale,
        notify_reminders: reminders,
        notify_achievements: badges,
        ...chosen,
      });
      setUser(updated);
      toast(t("profile.saved"), "success");
    } catch (error) {
      toast(formErrorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="text-h3">{t("profile.about")}</h2>
        <TextField
          label={t("auth.displayName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={nameError}
          maxLength={60}
          required
        />
        <SelectField
          label={t("profile.fields.preferred_language.label")}
          hint={t("profile.languageHint")}
          value={locale}
          onChange={(event) => setLocale(event.target.value as Locale)}
          options={LANGUAGES.map((language) => ({ value: language.code, label: language.name }))}
        />
        <ProfileFields
          values={values}
          onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
        />
      </Card>
      <div className="space-y-4">
        <Card>
          <fieldset>
            <legend className="mb-2 font-display text-h3 font-semibold text-primary-dark">
              {t("profile.notifications.title")}
            </legend>
            <Checkbox
              label={t("profile.notifications.reminders")}
              checked={reminders}
              onChange={(event) => setReminders(event.target.checked)}
            />
            <Checkbox
              label={t("profile.notifications.achievements")}
              checked={badges}
              onChange={(event) => setBadges(event.target.checked)}
            />
            <p className="mt-1 text-sm text-text-muted">{t("profile.notifications.note")}</p>
          </fieldset>
        </Card>
        <Button type="submit" loading={busy} block>
          {t("common.save")}
        </Button>
      </div>
    </form>
  );
}

function Security({ user }: { user: User }) {
  const { t } = useI18n();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: FieldErrors = {};
    if (!form.current) found.current_password = t("validation.required");
    const problem = passwordProblem(form.next);
    if (problem) found.new_password = t(problem);
    if (form.confirm !== form.next) found.confirm = t("validation.passwordMatch");
    setErrors(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      await authApi.changePassword(form.current, form.next);
      setForm({ current: "", next: "", confirm: "" });
      toast(t("profile.security.changed"), "success");
    } catch (error) {
      const fieldErrors = serverFieldErrors(error);
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
      else setErrors({ current_password: formErrorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {user.is_demo ? (
        <Card>
          <h2 className="mb-2 text-h3">{t("profile.security.changePassword")}</h2>
          <p className="notice">{t("profile.security.demoNote")}</p>
        </Card>
      ) : (
        <Card>
          <h2 className="mb-4 text-h3">{t("profile.security.changePassword")}</h2>
          <form onSubmit={submit} noValidate className="space-y-4">
            <TextField
              label={t("profile.security.current")}
              type="password"
              autoComplete="current-password"
              value={form.current}
              onChange={(event) => setForm({ ...form, current: event.target.value })}
              error={errors.current_password}
              required
            />
            <TextField
              label={t("auth.newPassword")}
              hint={t("auth.passwordHint")}
              type="password"
              autoComplete="new-password"
              value={form.next}
              onChange={(event) => setForm({ ...form, next: event.target.value })}
              error={errors.new_password}
              required
            />
            <TextField
              label={t("auth.confirmPassword")}
              type="password"
              autoComplete="new-password"
              value={form.confirm}
              onChange={(event) => setForm({ ...form, confirm: event.target.value })}
              error={errors.confirm}
              required
            />
            <Button type="submit" loading={busy}>
              {t("profile.security.changePassword")}
            </Button>
          </form>
        </Card>
      )}
      <Card>
        <h2 className="mb-3 text-h3">{t("profile.security.account")}</h2>
        <dl className="space-y-3">
          <div>
            <dt className="text-sm text-text-muted">{t("auth.mobileId")}</dt>
            <dd className="text-lg font-bold tracking-wide">{user.mobile_id}</dd>
          </div>
          <div>
            <dt className="text-sm text-text-muted">{t("profile.security.memberSince")}</dt>
            <dd>{formatDate(user.created_at)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-text-muted">{t("profile.security.sessionNote")}</p>
        <Button
          variant="secondary"
          className="mt-4"
          icon={<LogOut size={18} aria-hidden="true" />}
          onClick={() => logout().then(() => navigate("/login"))}
        >
          {t("nav.logout")}
        </Button>
      </Card>
    </div>
  );
}

function Privacy() {
  const { t } = useI18n();
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const consents = useAsync((signal) => userApi.consents(signal));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  // The newest record of each type is the consent currently in force.
  const communication = consents.data?.find((item) => item.consent_type === "communication");

  async function toggleCommunication(granted: boolean) {
    try {
      await userApi.update({ accept_communication: granted });
      consents.reload();
      toast(t("profile.saved"), "success");
    } catch (error) {
      toast(formErrorMessage(error), "error");
    }
  }

  async function requestDeletion() {
    setBusy(true);
    try {
      await userApi.requestDeletion();
      setUser(null);
      toast(t("profile.privacy.deletionRequested"), "success");
      navigate("/welcome", { replace: true });
    } catch (error) {
      toast(formErrorMessage(error), "error");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <h2 className="mb-1 text-h3">{t("profile.privacy.consents")}</h2>
        <p className="mb-3 text-sm text-text-muted">{t("profile.privacy.consentsHelp")}</p>
        <DataBoundary state={consents}>
          {(items) => (
            <>
              <Checkbox
                label={t("consent.communication")}
                checked={communication?.granted ?? false}
                onChange={(event) => toggleCommunication(event.target.checked)}
              />
              <ul className="mt-2 divide-y divide-border">
                {items.map((item, index) => (
                  <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span>
                      <span className="block font-medium">{t(`consent.types.${item.consent_type}`)}</span>
                      <span className="text-sm text-text-muted">
                        {formatDate(item.created_at)} · {t("profile.privacy.version", { version: item.policy_version })}
                      </span>
                    </span>
                    <Badge tone={item.granted ? "success" : "neutral"}>
                      {item.granted ? t("profile.privacy.granted") : t("profile.privacy.withdrawn")}
                    </Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DataBoundary>
      </Card>

      <Card>
        <h2 className="mb-1 text-h3">{t("profile.privacy.deleteTitle")}</h2>
        <p className="mb-4 text-[0.9375rem] text-text-muted">{t("profile.privacy.deleteText")}</p>
        <Button variant="danger" onClick={() => setConfirming(true)}>
          {t("profile.privacy.deleteButton")}
        </Button>
      </Card>

      <Modal
        open={confirming}
        title={t("profile.privacy.deleteConfirmTitle")}
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" loading={busy} onClick={requestDeletion}>
              {t("profile.privacy.deleteButton")}
            </Button>
          </>
        }
      >
        <p>{t("profile.privacy.deleteConfirmText")}</p>
      </Modal>
    </div>
  );
}

function History() {
  const { t } = useI18n();
  const assessments = useAsync((signal) => assessmentApi.history(signal));
  const learning = useAsync((signal) => learningApi.history(signal));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <h2 className="mb-3 text-h3">{t("assessment.history.title")}</h2>
        <DataBoundary state={assessments}>{(items) => <HistoryTable items={items} />}</DataBoundary>
      </Card>
      <Card>
        <h2 className="mb-3 text-h3">{t("profile.history.learning")}</h2>
        <DataBoundary state={learning}>
          {(items) =>
            items.length === 0 ? (
              <EmptyState title={t("dashboard.noActivity.title")} message={t("dashboard.noActivity.text")} />
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item, index) => (
                  <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span>
                      <Link
                        to={`/learn/${item.module_slug}/${item.lesson_slug}`}
                        className="font-medium text-primary underline"
                      >
                        {item.lesson_title}
                      </Link>
                      <span className="block text-sm text-text-muted">
                        {item.kind === "quiz_taken"
                          ? t("profile.history.quiz", { percent: item.quiz_percent ?? 0 })
                          : t("learning.completed")}
                      </span>
                    </span>
                    <time dateTime={item.at} className="text-sm text-text-muted">
                      {formatDate(item.at)}
                    </time>
                  </li>
                ))}
              </ul>
            )
          }
        </DataBoundary>
      </Card>
    </div>
  );
}

export function Profile() {
  const { t } = useI18n();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageHeader title={t("profile.title")} subtitle={t("profile.subtitle")} />
      <Tabs
        label={t("profile.title")}
        tabs={[
          { id: "preferences", label: t("profile.tabs.preferences"), content: <Preferences user={user} /> },
          { id: "security", label: t("profile.tabs.security"), content: <Security user={user} /> },
          { id: "privacy", label: t("profile.tabs.privacy"), content: <Privacy /> },
          { id: "history", label: t("profile.tabs.history"), content: <History /> },
        ]}
      />
    </>
  );
}
