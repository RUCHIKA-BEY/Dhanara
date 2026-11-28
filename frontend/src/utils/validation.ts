/**
 * Form validation helpers. These only check the *shape* of input so the user
 * gets instant feedback; the backend validates everything again and is the
 * authority. All messages are translation keys.
 */
import { hasKey, t } from "../localization/languageManager";
import { ApiError } from "../services/apiClient";

export type FieldErrors = Record<string, string>;

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "validation.passwordLength";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "validation.passwordMix";
  return null;
}

/** Turn the backend's {field: reason} map into translated messages. */
export function serverFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError)) return {};
  const result: FieldErrors = {};
  for (const [field, reason] of Object.entries(error.fields)) {
    const key = `validation.server.${reason}`;
    result[field] = hasKey(key) ? t(key) : t("validation.invalid");
  }
  return result;
}

/** Message for an error that is not tied to one field. */
export function formErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const key = `errors.${error.code}`;
    return hasKey(key) ? t(key) : t("errors.generic");
  }
  return t("errors.generic");
}
