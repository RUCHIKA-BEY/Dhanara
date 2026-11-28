/**
 * Who is signed in. The answer always comes from the server (GET /api/users/me
 * using the HttpOnly cookie). Nothing about the session is kept in
 * localStorage, so there is nothing for a script to steal or forge.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { PageSkeleton } from "../../components/ui/States";
import { setLocale } from "../../localization/languageManager";
import { authApi } from "../../services/api";
import { setUnauthorizedHandler } from "../../services/apiClient";
import type { User } from "../../types/api";

interface AuthValue {
  user: User | null;
  /** True until the first "who am I?" request has finished. */
  checking: boolean;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    authApi
      .me(controller.signal)
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    // Any later 401 (expired session) drops the user; ProtectedRoute then redirects.
    setUnauthorizedHandler(() => setUser(null));
    return () => controller.abort();
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, checking, setUser, logout }), [user, checking, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

/** After login/registration: remember the user and adopt their saved language. */
export function useSignIn() {
  const { setUser } = useAuth();
  return useCallback(
    (user: User, adoptLanguage = true) => {
      if (adoptLanguage) setLocale(user.profile.preferred_language);
      setUser(user);
    },
    [setUser],
  );
}

/**
 * Route guard. This is a convenience for the user, not the security boundary:
 * the backend rejects every protected request without a valid session.
 */
export function ProtectedRoute({ requireOnboarding = true }: { requireOnboarding?: boolean }) {
  const { user, checking } = useAuth();
  const location = useLocation();

  if (checking) return <PageSkeleton />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (requireOnboarding && !user.profile.onboarding_completed) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}
