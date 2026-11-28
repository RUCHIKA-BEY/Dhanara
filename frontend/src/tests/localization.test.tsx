import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ToastProvider } from "../components/ui/Overlays";
import { AuthProvider } from "../features/auth/AuthContext";
import { Login } from "../features/auth/AuthPages";
import { I18nProvider } from "../localization/I18nProvider";
import { getLocale, hasChosenLocale, setLocale, t } from "../localization/languageManager";
import en from "../localization/locales/en.json";
import hi from "../localization/locales/hi.json";
import kn from "../localization/locales/kn.json";
import ta from "../localization/locales/ta.json";
import te from "../localization/locales/te.json";

type Tree = { [key: string]: string | Tree };

function keysOf(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : keysOf(value, `${prefix}${key}.`),
  );
}

describe("language manager", () => {
  it("translates, interpolates and falls back", () => {
    setLocale("en");
    expect(t("auth.login.submit")).toBe("Log in");
    expect(t("dashboard.welcome", { name: "Asha" })).toBe("Hello, Asha");
    expect(t("no.such.key")).toBe("no.such.key");
  });

  it("persists the chosen language and updates the document", () => {
    expect(hasChosenLocale()).toBe(false);
    setLocale("ta");
    expect(getLocale()).toBe("ta");
    expect(localStorage.getItem("dhanara.locale")).toBe("ta");
    expect(document.documentElement.lang).toBe("ta");
    expect(document.documentElement.dir).toBe("ltr");
    expect(hasChosenLocale()).toBe(true);
    expect(t("auth.login.submit")).toBe("உள்நுழை");
  });

  it("ignores unsupported languages", () => {
    setLocale("en");
    // @ts-expect-error deliberately invalid
    setLocale("fr");
    expect(getLocale()).toBe("en");
  });

  it("has identical keys in all five languages", () => {
    const expected = keysOf(en).sort();
    for (const dictionary of [hi, kn, ta, te]) {
      expect(keysOf(dictionary).sort()).toEqual(expected);
    }
  });
});

describe("language switching in the UI", () => {
  it("re-renders every visible string immediately", () => {
    setLocale("en");
    render(
      <I18nProvider>
        <MemoryRouter>
          <AuthProvider>
            <ToastProvider>
              <Login />
            </ToastProvider>
          </AuthProvider>
        </MemoryRouter>
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Mobile ID/)).toBeInTheDocument();

    act(() => setLocale("hi"));
    expect(screen.getByRole("heading", { name: "फिर से स्वागत है" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "लॉग इन करें" })).toBeInTheDocument();
    expect(screen.queryByText("Welcome back")).not.toBeInTheDocument();

    act(() => setLocale("te"));
    expect(screen.getByRole("heading", { name: "మళ్లీ స్వాగతం" })).toBeInTheDocument();
  });
});
