import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "../localization/languageManager";
import { ApiError, api, request, setUnauthorizedHandler } from "../services/apiClient";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  setLocale("en");
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "dhanara_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

describe("api client", () => {
  it("sends cookies, the language header and the CSRF token on writes", async () => {
    document.cookie = "dhanara_csrf=token-123";
    setLocale("kn");
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));

    await api.post("/api/learning/progress", { lesson_id: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/learning/progress");
    expect(init.credentials).toBe("include");
    expect(init.headers["X-Language"]).toBe("kn");
    expect(init.headers["X-CSRF-Token"]).toBe("token-123");
    expect(init.body).toBe(JSON.stringify({ lesson_id: 1 }));
  });

  it("does not send the CSRF token on reads", async () => {
    document.cookie = "dhanara_csrf=token-123";
    fetchMock.mockResolvedValue(jsonResponse([]));
    await api.get("/api/learning/modules");
    expect(fetchMock.mock.calls[0][1].headers["X-CSRF-Token"]).toBeUndefined();
  });

  it("retries a failed GET but never a failed POST", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValue(jsonResponse([1]));
    await expect(api.get("/api/learning/modules")).resolves.toEqual([1]);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await expect(api.post("/api/mentor/chat", { message: "hi" })).rejects.toMatchObject({
      code: "network_error",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("turns error responses into ApiError with field details", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: "validation_error", message: "x", fields: { password: "too_short" } }, 422),
    );
    const error = (await api.post("/api/auth/register", {}).catch((caught) => caught)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(422);
    expect(error.fields).toEqual({ password: "too_short" });
  });

  it("reports a platform timeout (504 without our JSON) as a timeout", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>FUNCTION_INVOCATION_TIMEOUT</html>", { status: 504 }),
    );
    await expect(api.post("/api/auth/demo")).rejects.toMatchObject({ status: 504, code: "timeout" });
    expect(fetchMock).toHaveBeenCalledTimes(1); // a POST is never retried
  });

  it("notifies the app on 401 unless told the 401 is expected", async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    fetchMock.mockImplementation(async () => jsonResponse({ code: "not_authenticated" }, 401));

    await expect(api.get("/api/users/me/dashboard")).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(request("/api/users/me", { redirectOn401: false })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("supports cancellation", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
    const pending = api.get("/api/learning/modules", controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1); // a cancelled request is not retried
  });
});
