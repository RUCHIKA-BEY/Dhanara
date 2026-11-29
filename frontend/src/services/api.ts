/** One typed function per backend endpoint. Pages import from here, never call fetch. */
import type {
  Achievement,
  AnswerPayload,
  Assessment,
  AssessmentHistoryItem,
  AssessmentProgress,
  AssessmentResults,
  ChatResponse,
  Consent,
  Conversation,
  ConversationSummary,
  Dashboard,
  EligibilityEstimate,
  EligibilityInput,
  FinanceProfile,
  LearningHistoryItem,
  LearningOverview,
  LessonDetail,
  MentorStatus,
  ModuleDetail,
  ModuleSummary,
  NextQuestion,
  ProfileUpdate,
  ProgressResult,
  QuizResult,
  RegisterResponse,
  User,
} from "../types/api";
import { api, request } from "./apiClient";

export const authApi = {
  register: (body: {
    display_name: string;
    password: string;
    preferred_language: string;
    accept_terms: boolean;
    accept_privacy: boolean;
    accept_communication: boolean;
  }) => api.post<RegisterResponse>("/api/auth/register", body),
  login: (mobile_id: string, password: string) =>
    request<User>("/api/auth/login", {
      method: "POST",
      body: { mobile_id, password },
      redirectOn401: false, // a 401 here means "wrong password", not "session expired"
    }),
  /** Create a private, pre-filled demo account and sign into it. */
  demo: () =>
    request<User>("/api/auth/demo", { method: "POST", redirectOn401: false }),
  logout: () => api.post<void>("/api/auth/logout"),
  me: (signal?: AbortSignal) => request<User>("/api/users/me", { signal, redirectOn401: false }),
  resetPassword: (body: { mobile_id: string; recovery_code: string; new_password: string }) =>
    api.post<{ recovery_code: string }>("/api/auth/password/reset", body),
  changePassword: (current_password: string, new_password: string) =>
    api.post<void>("/api/auth/password/change", { current_password, new_password }),
};

export const userApi = {
  update: (body: ProfileUpdate) => api.put<User>("/api/users/me", body),
  dashboard: (signal?: AbortSignal) => api.get<Dashboard>("/api/users/me/dashboard", signal),
  consents: (signal?: AbortSignal) => api.get<Consent[]>("/api/users/me/consents", signal),
  requestDeletion: () => api.post<void>("/api/users/me/deletion-request"),
};

export const assessmentApi = {
  start: () => api.post<Assessment>("/api/assessments/start"),
  nextQuestion: (id: string, signal?: AbortSignal) =>
    api.get<NextQuestion>(`/api/assessments/${id}/next-question`, signal),
  answer: (id: string, body: AnswerPayload) =>
    api.post<AssessmentProgress>(`/api/assessments/${id}/answer`, body),
  complete: (id: string) => api.post<AssessmentResults>(`/api/assessments/${id}/complete`),
  results: (id: string, signal?: AbortSignal) =>
    api.get<AssessmentResults>(`/api/assessments/${id}/results`, signal),
  history: (signal?: AbortSignal) =>
    api.get<AssessmentHistoryItem[]>("/api/assessments/history", signal),
};

export const financeApi = {
  profile: (signal?: AbortSignal) => api.get<FinanceProfile>("/api/finance/profile", signal),
  estimate: (body: EligibilityInput) =>
    api.post<EligibilityEstimate>("/api/finance/eligibility-estimate", body),
};

export const learningApi = {
  modules: (signal?: AbortSignal) => api.get<ModuleSummary[]>("/api/learning/modules", signal),
  module: (slug: string, signal?: AbortSignal) =>
    api.get<ModuleDetail>(`/api/learning/modules/${slug}`, signal),
  lesson: (moduleSlug: string, lessonSlug: string, signal?: AbortSignal) =>
    api.get<LessonDetail>(`/api/learning/modules/${moduleSlug}/lessons/${lessonSlug}`, signal),
  complete: (lesson_id: number) =>
    api.post<ProgressResult>("/api/learning/progress", { lesson_id }),
  submitQuiz: (lesson_id: number, answers: Record<string, string>) =>
    api.post<QuizResult>("/api/learning/quiz/submit", { lesson_id, answers }),
  overview: (signal?: AbortSignal) => api.get<LearningOverview>("/api/learning/overview", signal),
  history: (signal?: AbortSignal) =>
    api.get<LearningHistoryItem[]>("/api/learning/history", signal),
  achievements: (signal?: AbortSignal) =>
    api.get<Achievement[]>("/api/learning/achievements", signal),
};

export const mentorApi = {
  status: (signal?: AbortSignal) => api.get<MentorStatus>("/api/mentor/status", signal),
  chat: (message: string, conversation_id?: string) =>
    api.post<ChatResponse>("/api/mentor/chat", { message, conversation_id }),
  conversations: (signal?: AbortSignal) =>
    api.get<ConversationSummary[]>("/api/mentor/conversations", signal),
  conversation: (id: string, signal?: AbortSignal) =>
    api.get<Conversation>(`/api/mentor/conversations/${id}`, signal),
  transcribe: (audio: Blob) => {
    const form = new FormData();
    form.append("audio", audio, "speech.webm");
    return api.post<{ text: string }>("/api/mentor/voice/transcribe", form);
  },
  speak: (text: string) =>
    api.post<{ audio_base64: string; mime_type: string }>("/api/mentor/voice/speak", { text }),
};
