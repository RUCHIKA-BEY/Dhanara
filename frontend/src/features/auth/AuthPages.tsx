/** Login, registration and password recovery screens. */
import { Copy, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button, ButtonLink } from "../../components/ui/Button";
import { Checkbox, TextField } from "../../components/ui/Field";
import { useToast } from "../../components/ui/Overlays";
import { AuthCard } from "../../layouts/PublicLayout";
import { useI18n } from "../../localization/I18nProvider";
import { authApi } from "../../services/api";
import type { User } from "../../types/api";
import {
  formErrorMessage,
  passwordProblem,
  serverFieldErrors,
  type FieldErrors,
} from "../../utils/validation";
import { useSignIn } from "./AuthContext";
import { DemoButton } from "./DemoButton";

function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-control bg-danger-soft px-4 py-3 text-[0.9375rem] font-medium text-danger-text">
      {message}
    </p>
  );
}

/** Shows a secret the user must write down (Mobile ID, recovery code). */
function SecretRow({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  const toast = useToast();
  return (
    <div className="rounded-control border border-border bg-bg p-4">
      <p className="text-sm font-semibold text-text-muted">{label}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <code className="text-xl font-bold tracking-wide break-all text-primary-dark">{value}</code>
        <Button
          variant="ghost"
          icon={<Copy size={18} aria-hidden="true" />}
          onClick={() =>
            navigator.clipboard
              ?.writeText(value)
              .then(() => toast(t("common.copied"), "success"))
              .catch(() => toast(t("errors.copyFailed"), "error"))
          }
        >
          {t("common.copy")}
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ login

export function Login() {
  const { t } = useI18n();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileId, setMobileId] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!mobileId.trim()) next.mobile_id = t("validation.required");
    if (!password) next.password = t("validation.required");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const user = await authApi.login(mobileId.trim(), password);
      signIn(user);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? "/dashboard", { replace: true });
    } catch (error) {
      setFormError(formErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title={t("auth.login.title")}
      subtitle={t("auth.login.subtitle")}
      footer={
        <>
          {t("auth.login.noAccount")}{" "}
          <Link to="/register" className="font-semibold text-primary underline">
            {t("auth.register.submit")}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormError message={formError} />
        <TextField
          label={t("auth.mobileId")}
          hint={t("auth.mobileIdHint")}
          value={mobileId}
          onChange={(event) => setMobileId(event.target.value)}
          error={errors.mobile_id}
          autoComplete="username"
          autoCapitalize="characters"
          required
        />
        <TextField
          label={t("auth.password")}
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={errors.password}
          autoComplete="current-password"
          required
        />
        <Button type="submit" block loading={busy}>
          {t("auth.login.submit")}
        </Button>
        <p className="text-center">
          <Link to="/forgot-password" className="inline-block py-2 font-semibold text-primary underline">
            {t("auth.login.forgot")}
          </Link>
        </p>
      </form>
      <div className="mt-2 border-t border-border pt-5">
        <DemoButton block />
        <p className="mt-2 text-center text-sm text-text-muted">{t("demo.hint")}</p>
      </div>
    </AuthCard>
  );
}

// --------------------------------------------------------------- register

export function Register() {
  const { t, locale } = useI18n();
  const signIn = useSignIn();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    display_name: "",
    password: "",
    confirm: "",
    accept_terms: false,
    accept_privacy: false,
    accept_communication: false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  // After success we hold the new account here until the user confirms they saved the codes.
  const [created, setCreated] = useState<{ user: User; recoveryCode: string } | null>(null);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<typeof form>) => setForm((value) => ({ ...value, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (form.display_name.trim().length < 2) next.display_name = t("validation.nameLength");
    const problem = passwordProblem(form.password);
    if (problem) next.password = t(problem);
    if (form.confirm !== form.password) next.confirm = t("validation.passwordMatch");
    if (!form.accept_terms) next.accept_terms = t("validation.consentRequired");
    if (!form.accept_privacy) next.accept_privacy = t("validation.consentRequired");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const response = await authApi.register({
        display_name: form.display_name.trim(),
        password: form.password,
        preferred_language: locale,
        accept_terms: form.accept_terms,
        accept_privacy: form.accept_privacy,
        accept_communication: form.accept_communication,
      });
      setCreated({ user: response.user, recoveryCode: response.recovery_code });
    } catch (error) {
      const fieldErrors = serverFieldErrors(error);
      setErrors(fieldErrors);
      if (!Object.keys(fieldErrors).length) setFormError(formErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <AuthCard title={t("auth.created.title")} subtitle={t("auth.created.subtitle")}>
        <div className="space-y-3">
          <SecretRow label={t("auth.mobileId")} value={created.user.mobile_id} />
          <SecretRow label={t("auth.recoveryCode")} value={created.recoveryCode} />
          <p className="notice notice--warning">
            <KeyRound size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
            {t("auth.created.warning")}
          </p>
          <Checkbox
            label={t("auth.created.confirm")}
            checked={saved}
            onChange={(event) => setSaved(event.target.checked)}
          />
          <Button
            variant="accent"
            block
            disabled={!saved}
            onClick={() => {
              signIn(created.user, false);
              navigate("/onboarding", { replace: true });
            }}
          >
            {t("common.continue")}
          </Button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
      footer={
        <>
          {t("auth.register.haveAccount")}{" "}
          <Link to="/login" className="font-semibold text-primary underline">
            {t("auth.login.submit")}
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormError message={formError} />
        <TextField
          label={t("auth.displayName")}
          hint={t("auth.displayNameHint")}
          value={form.display_name}
          onChange={(event) => update({ display_name: event.target.value })}
          error={errors.display_name}
          autoComplete="given-name"
          maxLength={60}
          required
        />
        <TextField
          label={t("auth.password")}
          hint={t("auth.passwordHint")}
          type="password"
          value={form.password}
          onChange={(event) => update({ password: event.target.value })}
          error={errors.password}
          autoComplete="new-password"
          required
        />
        <TextField
          label={t("auth.confirmPassword")}
          type="password"
          value={form.confirm}
          onChange={(event) => update({ confirm: event.target.value })}
          error={errors.confirm}
          autoComplete="new-password"
          required
        />
        <fieldset>
          <legend className="field__label">{t("consent.title")}</legend>
          <Checkbox
            label={t("consent.terms")}
            checked={form.accept_terms}
            onChange={(event) => update({ accept_terms: event.target.checked })}
            error={errors.accept_terms}
            required
          />
          <Checkbox
            label={t("consent.privacy")}
            checked={form.accept_privacy}
            onChange={(event) => update({ accept_privacy: event.target.checked })}
            error={errors.accept_privacy}
            required
          />
          <Checkbox
            label={t("consent.communication")}
            checked={form.accept_communication}
            onChange={(event) => update({ accept_communication: event.target.checked })}
          />
        </fieldset>
        <p className="text-sm text-text-muted">{t("auth.register.noEmail")}</p>
        <Button type="submit" variant="accent" block loading={busy}>
          {t("auth.register.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}

// -------------------------------------------------------- forgot / reset

/** Step 1: explain how recovery works (there is no email or OTP). */
export function ForgotPassword() {
  const { t } = useI18n();
  return (
    <AuthCard
      title={t("auth.forgot.title")}
      subtitle={t("auth.forgot.subtitle")}
      footer={
        <Link to="/login" className="font-semibold text-primary underline">
          {t("auth.backToLogin")}
        </Link>
      }
    >
      <ol className="mb-5 list-decimal space-y-2 ps-5 text-[0.9375rem]">
        <li>{t("auth.forgot.step1")}</li>
        <li>{t("auth.forgot.step2")}</li>
        <li>{t("auth.forgot.step3")}</li>
      </ol>
      <ButtonLink to="/reset-password" block>
        {t("auth.forgot.haveCode")}
      </ButtonLink>
      <p className="mt-4 text-sm text-text-muted">{t("auth.forgot.noCode")}</p>
    </AuthCard>
  );
}

/** Step 2: Mobile ID + recovery code + new password. */
export function ResetPassword() {
  const { t } = useI18n();
  const [form, setForm] = useState({ mobile_id: "", recovery_code: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState<string | null>(null);

  const update = (patch: Partial<typeof form>) => setForm((value) => ({ ...value, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next: FieldErrors = {};
    if (!form.mobile_id.trim()) next.mobile_id = t("validation.required");
    if (form.recovery_code.trim().length < 8) next.recovery_code = t("validation.required");
    const problem = passwordProblem(form.password);
    if (problem) next.new_password = t(problem);
    if (form.confirm !== form.password) next.confirm = t("validation.passwordMatch");
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const response = await authApi.resetPassword({
        mobile_id: form.mobile_id.trim(),
        recovery_code: form.recovery_code.trim(),
        new_password: form.password,
      });
      setNewCode(response.recovery_code);
    } catch (error) {
      const fieldErrors = serverFieldErrors(error);
      setErrors(fieldErrors);
      if (!Object.keys(fieldErrors).length) setFormError(formErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (newCode) {
    return (
      <AuthCard title={t("auth.reset.doneTitle")} subtitle={t("auth.reset.doneSubtitle")}>
        <div className="space-y-4">
          <SecretRow label={t("auth.recoveryCode")} value={newCode} />
          <ButtonLink to="/login" block>
            {t("auth.backToLogin")}
          </ButtonLink>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t("auth.reset.title")}
      subtitle={t("auth.reset.subtitle")}
      footer={
        <Link to="/login" className="font-semibold text-primary underline">
          {t("auth.backToLogin")}
        </Link>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormError message={formError} />
        <TextField
          label={t("auth.mobileId")}
          value={form.mobile_id}
          onChange={(event) => update({ mobile_id: event.target.value })}
          error={errors.mobile_id}
          autoComplete="username"
          required
        />
        <TextField
          label={t("auth.recoveryCode")}
          hint={t("auth.recoveryCodeHint")}
          value={form.recovery_code}
          onChange={(event) => update({ recovery_code: event.target.value })}
          error={errors.recovery_code}
          autoComplete="off"
          required
        />
        <TextField
          label={t("auth.newPassword")}
          hint={t("auth.passwordHint")}
          type="password"
          value={form.password}
          onChange={(event) => update({ password: event.target.value })}
          error={errors.new_password}
          autoComplete="new-password"
          required
        />
        <TextField
          label={t("auth.confirmPassword")}
          type="password"
          value={form.confirm}
          onChange={(event) => update({ confirm: event.target.value })}
          error={errors.confirm}
          autoComplete="new-password"
          required
        />
        <Button type="submit" block loading={busy}>
          {t("auth.reset.submit")}
        </Button>
      </form>
    </AuthCard>
  );
}
