/**
 * Central API client. Every request in the app goes through `request()`.
 *
 * What it handles so pages do not have to:
 *  - base URL from VITE_API_BASE_URL (empty in dev: Vite proxies /api)
 *  - JSON encoding / decoding
 *  - the session cookie (credentials: "include"; the cookie is HttpOnly, so
 *    JavaScript never sees the token)
 *  - the CSRF header on state-changing requests
 *  - the X-Language header so content comes back in the UI language
 *  - one standard error type (ApiError)
 *  - 401 -> notify the app so it can redirect to login
 *  - cancellation through AbortSignal
 *  - retry for GET only (safe and idempotent); never for writes
 */
import { getLocale } from "../localization/languageManager";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const CSRF_COOKIE = "dhanara_csrf";
const GET_RETRIES = 2;

export type ApiErrorCode =
  | "network_error"
  | "not_authenticated"
  | "validation_error"
  | "rate_limited"
  | "server_error"
  | "timeout"
  | (string & {});

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  /** Field name -> reason code, present on validation errors. */
  readonly fields: Record<string, string>;

  constructor(status: number, code: ApiErrorCode, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

let onUnauthorized: () => void = () => {};

/** The auth layer registers what should happen when the session has expired. */
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

function readCookie(name: string): string {
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : "";
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  /** Set false for calls where a 401 is an expected answer (e.g. "am I logged in?"). */
  redirectOn401?: boolean;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal, redirectOn401 = true } = options;
  const headers: Record<string, string> = { "X-Language": getLocale() };

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // the browser sets the multipart boundary itself
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  if (method !== "GET") {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  const attempts = method === "GET" ? GET_RETRIES + 1 : 1;
  for (let attempt = 1; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${BASE_URL}${path}`, {
        method,
        headers,
        body: payload,
        signal,
        credentials: "include",
      });
    } catch (error) {
      if (signal?.aborted) throw error; // cancelled on purpose: let the caller ignore it
      if (attempt < attempts) {
        await wait(300 * attempt);
        continue;
      }
      throw new ApiError(0, "network_error", "Network error");
    }

    // Retry transient server failures, but only for GET.
    if (response.status >= 502 && response.status <= 504 && attempt < attempts) {
      await wait(300 * attempt);
      continue;
    }

    if (response.ok) {
      return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
    }

    const data = await response.json().catch(() => ({}));
    // A 504 without our JSON body comes from the hosting platform: the request
    // ran longer than the function time limit.
    const fallbackCode =
      response.status === 504 ? "timeout" : response.status >= 500 ? "server_error" : "error";
    const error = new ApiError(
      response.status,
      data.code ?? fallbackCode,
      data.message ?? response.statusText,
      data.fields ?? {},
    );
    if (response.status === 401 && redirectOn401) onUnauthorized();
    throw error;
  }
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
};
