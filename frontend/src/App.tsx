import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ButtonLink } from "./components/ui/Button";
import { EmptyState, PageSkeleton } from "./components/ui/States";
import {
  AssessmentFlow,
  AssessmentIntro,
  AssessmentResultsPage,
} from "./features/assessment/AssessmentPages";
import { ProtectedRoute, useAuth } from "./features/auth/AuthContext";
import { ForgotPassword, Login, Register, ResetPassword } from "./features/auth/AuthPages";
import { Insights } from "./features/finance/Insights";
import { LearningLibrary, LessonPage, ModuleDetailPage } from "./features/learning/LearningPages";
import { Mentor } from "./features/mentor/Mentor";
import { Onboarding } from "./features/profile/Onboarding";
import { Profile } from "./features/profile/Profile";
import { AppShell } from "./layouts/AppShell";
import { PublicLayout } from "./layouts/PublicLayout";
import { useI18n } from "./localization/I18nProvider";
import { hasChosenLocale } from "./localization/languageManager";
import { Landing } from "./pages/Landing";
import { LanguageSelect } from "./pages/LanguageSelect";

// The dashboard pulls in the charting library, the largest dependency by far.
// Loading it on demand keeps the first page (landing, login) small and fast.
const Dashboard = lazy(() =>
  import("./features/dashboard/Dashboard").then((module) => ({ default: module.Dashboard })),
);

/** "/" decides where a visitor belongs. */
function Home() {
  const { user, checking } = useAuth();
  if (checking) return <PageSkeleton />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <Navigate to={hasChosenLocale() ? "/welcome" : "/language"} replace />;
}

/** Signed-in users have no reason to see the login or registration forms. */
function GuestOnly({ children }: { children: React.ReactNode }) {
  const { user, checking } = useAuth();
  if (checking) return <PageSkeleton />;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function NotFound() {
  const { t } = useI18n();
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <EmptyState
        title={t("notFound.title")}
        message={t("notFound.text")}
        action={<ButtonLink to="/">{t("notFound.home")}</ButtonLink>}
      />
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/welcome" element={<Landing />} />

      <Route element={<PublicLayout />}>
        <Route path="/language" element={<LanguageSelect />} />
        <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* Signed in, but preferences not collected yet. */}
        <Route element={<ProtectedRoute requireOnboarding={false} />}>
          <Route path="/onboarding" element={<Onboarding />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route
            path="/dashboard"
            element={
              <Suspense fallback={<PageSkeleton />}>
                <Dashboard />
              </Suspense>
            }
          />
          <Route path="/assessment" element={<AssessmentIntro />} />
          <Route path="/assessment/:id" element={<AssessmentFlow />} />
          <Route path="/assessment/:id/results" element={<AssessmentResultsPage />} />
          <Route path="/learn" element={<LearningLibrary />} />
          <Route path="/learn/:moduleSlug" element={<ModuleDetailPage />} />
          <Route path="/learn/:moduleSlug/:lessonSlug" element={<LessonPage />} />
          <Route path="/mentor" element={<Mentor />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
