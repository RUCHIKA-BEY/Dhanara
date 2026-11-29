/** Main user flows with the backend replaced by a small fake (fetch mock). */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { ToastProvider } from "../components/ui/Overlays";
import { AuthProvider } from "../features/auth/AuthContext";
import { I18nProvider } from "../localization/I18nProvider";
import { setLocale } from "../localization/languageManager";

const USER = {
  mobile_id: "DH12345678",
  display_name: "Asha",
  created_at: "2026-11-01T10:00:00Z",
  deletion_requested: false,
  profile: {
    preferred_language: "en",
    age_bracket: "25_34",
    education_level: "graduate",
    employment_category: "salaried",
    financial_experience: "some",
    learning_preference: "reading",
    onboarding_completed: true,
    notify_reminders: true,
    notify_achievements: true,
  },
};

const DASHBOARD = {
  display_name: "Asha",
  has_assessment: false,
  assessment_in_progress: false,
  literacy_score: null,
  confidence_score: null,
  risk_profile: null,
  profile_type: null,
  topic_scores: {},
  score_history: [],
  learning: { completed_lessons: 0, total_lessons: 16, percent: 0, streak_days: 0, points: 0, by_category: [] },
  recommended: [],
  recommended_reasons: {},
  recent_activity: [],
  achievements: [],
};

const QUESTION = {
  done: false,
  allow_review: false,
  progress: { answered: 0, total: 20 },
  question: {
    id: 7,
    dimension: "literacy",
    topic: "budgeting",
    qtype: "single_choice",
    prompt: "What is a budget?",
    options: [
      { key: "a", text: "A plan for your income" },
      { key: "b", text: "A type of loan" },
    ],
  },
};

/** Route table for the fake backend: "METHOD path" -> [status, body]. */
let routes: Record<string, [number, unknown]>;
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  const key = `${init?.method ?? "GET"} ${url}`;
  const [status, body] = routes[key] ?? [404, { code: "not_found" }];
  // Like the real backend: once a question is answered, a different one is next.
  if (key === "POST /api/assessments/abc/answer") {
    routes["GET /api/assessments/abc/next-question"] = [
      200,
      {
        ...QUESTION,
        progress: { answered: 1, total: 20 },
        question: { ...QUESTION.question, id: 8, prompt: "Why is an emergency fund useful?" },
      },
    ];
  }
  return new Response(JSON.stringify(body), { status });
});

function renderApp(path: string) {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </I18nProvider>,
  );
}

beforeEach(() => {
  setLocale("en");
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  window.scrollTo = vi.fn();
  routes = { "GET /api/users/me": [401, { code: "not_authenticated" }] };
});

afterEach(() => vi.unstubAllGlobals());

describe("navigation and route protection", () => {
  it("sends signed-out visitors from a protected page to login", async () => {
    renderApp("/dashboard");
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  it("shows the app shell and dashboard to a signed-in user", async () => {
    routes = {
      "GET /api/users/me": [200, USER],
      "GET /api/users/me/dashboard": [200, DASHBOARD],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/dashboard");

    expect(await screen.findByRole("heading", { name: "Hello, Asha" })).toBeInTheDocument();
    // A new user sees an invitation to take the assessment, not invented scores.
    expect(screen.getByText("Start with your assessment")).toBeInTheDocument();
    expect(screen.queryByText("/ 100")).not.toBeInTheDocument();

    // Both navigations exist (sidebar for desktop, bottom bar for mobile) with working links.
    const navigations = screen.getAllByRole("navigation", { name: "Main navigation" });
    expect(navigations).toHaveLength(2);
    expect(within(navigations[0]).getByRole("link", { name: "Learning" })).toHaveAttribute("href", "/learn");
    expect(within(navigations[1]).getByRole("link", { name: "Mentor" })).toHaveAttribute("href", "/mentor");
  });

  it("sends a user who has not finished onboarding to the onboarding form", async () => {
    routes = {
      "GET /api/users/me": [200, { ...USER, profile: { ...USER.profile, onboarding_completed: false } }],
    };
    renderApp("/dashboard");
    expect(await screen.findByRole("heading", { name: "Nice to meet you, Asha" })).toBeInTheDocument();
  });

  it("shows a translated error state with retry when the API fails", async () => {
    routes = {
      "GET /api/users/me": [200, USER],
      "GET /api/users/me/dashboard": [500, { code: "server_error" }],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/dashboard");
    expect(await screen.findByRole("alert")).toHaveTextContent("Our server had a problem");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("forms", () => {
  it("validates the login form and shows server errors inline", async () => {
    const user = userEvent.setup();
    routes["POST /api/auth/login"] = [401, { code: "invalid_credentials" }];
    renderApp("/login");

    await user.click(await screen.findByRole("button", { name: "Log in" }));
    const mobileId = screen.getByLabelText(/Mobile ID/);
    expect(mobileId).toHaveAttribute("aria-invalid", "true");
    expect(mobileId).toHaveAccessibleDescription("This field is required.");
    expect(fetchMock).not.toHaveBeenCalledWith("/api/auth/login", expect.anything());

    await user.type(mobileId, "DH12345678");
    await user.type(screen.getByLabelText(/^Password/), "wrong-pass1");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("The Mobile ID or password is not correct.")).toBeInTheDocument();
  });

  it("logs in and lands on the dashboard", async () => {
    const user = userEvent.setup();
    routes = {
      ...routes,
      "POST /api/auth/login": [200, USER],
      "GET /api/users/me/dashboard": [200, DASHBOARD],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/login");
    await user.type(await screen.findByLabelText(/Mobile ID/), "DH12345678");
    await user.type(screen.getByLabelText(/^Password/), "learn1ng-well");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: "Hello, Asha" })).toBeInTheDocument();
  });

  it("validates registration before calling the API", async () => {
    const user = userEvent.setup();
    renderApp("/register");
    await user.type(await screen.findByLabelText(/Your name/), "A");
    await user.type(screen.getByLabelText(/^Password/), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Enter a name with at least 2 characters.")).toBeInTheDocument();
    expect(screen.getByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(screen.getAllByText("Please accept this to continue.")).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalledWith("/api/auth/register", expect.anything());
  });
});

describe("assessment flow", () => {
  it("submits one answer per question and cannot be double-submitted", async () => {
    const user = userEvent.setup();
    routes = {
      "GET /api/users/me": [200, USER],
      "GET /api/learning/achievements": [200, []],
      "GET /api/assessments/abc/next-question": [200, QUESTION],
      "POST /api/assessments/abc/answer": [200, { answered: 1, total: 20 }],
    };
    renderApp("/assessment/abc");

    expect(await screen.findByText("What is a budget?")).toBeInTheDocument();
    expect(screen.getByText("Question 1 of 20")).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toBeDisabled(); // nothing selected yet

    await user.click(screen.getByRole("radio", { name: "A plan for your income" }));
    expect(next).toBeEnabled();
    await user.dblClick(next);

    await waitFor(() => {
      const answers = fetchMock.mock.calls.filter(([url]) => url === "/api/assessments/abc/answer");
      expect(answers.map(([, init]) => init!.body)).toHaveLength(1);
      expect(JSON.parse(answers[0][1]!.body as string)).toEqual({ question_id: 7, selected: ["a"] });
    });

    // The next question arrives with nothing selected, so Next is disabled again.
    expect(await screen.findByText("Why is an emergency fund useful?")).toBeInTheDocument();
    expect(screen.getByText("Question 2 of 20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});

describe("demo account", () => {
  it("signs straight into a demo and shows the demo banner", async () => {
    const user = userEvent.setup();
    routes = {
      ...routes,
      "POST /api/auth/demo": [201, { ...USER, is_demo: true }],
      "GET /api/users/me/dashboard": [200, DASHBOARD],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/login");

    await user.click(await screen.findByRole("button", { name: "Try a demo account" }));
    expect(await screen.findByRole("heading", { name: "Hello, Asha" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("You are exploring a demo account");
    expect(screen.getByRole("link", { name: "Create your own account" })).toHaveAttribute("href", "/register");
    // No password was typed or sent: the demo needs none.
    const demoCall = fetchMock.mock.calls.find(([url]) => url === "/api/auth/demo");
    expect(demoCall?.[1]?.body).toBeUndefined();
  });

  it("explains when the demo is switched off", async () => {
    const user = userEvent.setup();
    routes["POST /api/auth/demo"] = [404, { code: "demo_disabled" }];
    renderApp("/login");
    await user.click(await screen.findByRole("button", { name: "Try a demo account" }));
    expect(await screen.findByText("The demo is not available right now. Please create an account instead."))
      .toBeInTheDocument();
  });

  it("hides the password form for demo accounts", async () => {
    const user = userEvent.setup();
    routes = {
      "GET /api/users/me": [200, { ...USER, is_demo: true }],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/profile");
    await user.click(await screen.findByRole("tab", { name: "Security" }));
    expect(screen.getByText(/Password changes are turned off in demo accounts/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Current password/)).not.toBeInTheDocument();
  });

  it("shows no demo banner for a regular account", async () => {
    routes = {
      "GET /api/users/me": [200, { ...USER, is_demo: false }],
      "GET /api/users/me/dashboard": [200, DASHBOARD],
      "GET /api/learning/achievements": [200, []],
    };
    renderApp("/dashboard");
    expect(await screen.findByRole("heading", { name: "Hello, Asha" })).toBeInTheDocument();
    expect(screen.queryByText(/You are exploring a demo account/)).not.toBeInTheDocument();
  });
});
