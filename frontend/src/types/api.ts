/** TypeScript mirrors of the backend's Pydantic response models. */
import type { Locale } from "../localization/languageManager";

export interface Profile {
  preferred_language: Locale;
  age_bracket: string | null;
  education_level: string | null;
  employment_category: string | null;
  financial_experience: string | null;
  learning_preference: string | null;
  onboarding_completed: boolean;
  notify_reminders: boolean;
  notify_achievements: boolean;
}

export interface User {
  mobile_id: string;
  display_name: string;
  created_at: string;
  deletion_requested: boolean;
  /** A temporary "Try a demo account" user, deleted after 24 hours. */
  is_demo: boolean;
  profile: Profile;
}

export interface RegisterResponse {
  user: User;
  recovery_code: string;
}

export type ProfileUpdate = Partial<Omit<Profile, "preferred_language">> & {
  display_name?: string;
  preferred_language?: Locale;
  accept_communication?: boolean;
};

export interface Consent {
  consent_type: "terms" | "privacy" | "communication";
  granted: boolean;
  policy_version: string;
  created_at: string;
}

// ---- Learning ------------------------------------------------------------

export interface ModuleSummary {
  id: number;
  slug: string;
  category: string;
  title: string;
  summary: string;
  level: string;
  lesson_count: number;
  completed_lessons: number;
  estimated_minutes: number;
  prerequisite_slug: string | null;
  prerequisite_title: string | null;
  prerequisite_met: boolean;
}

export interface LessonSummary {
  id: number;
  slug: string;
  title: string;
  minutes: number;
  completed: boolean;
  best_quiz_percent: number | null;
}

export interface ModuleDetail extends ModuleSummary {
  lessons: LessonSummary[];
}

export interface ChoiceOption {
  key: string;
  text: string;
}

export interface QuizQuestion {
  key: string;
  prompt: string;
  options: ChoiceOption[];
}

export interface LessonDetail extends LessonSummary {
  module_slug: string;
  module_title: string;
  intro: string;
  sections: { heading: string; body: string }[];
  example: string;
  takeaways: string[];
  quiz: QuizQuestion[];
  body_translated: boolean;
  next_lesson_slug: string | null;
}

export interface ProgressResult {
  lesson_id: number;
  completed: boolean;
  module_completed: boolean;
  new_achievements: string[];
}

export interface QuizResult {
  correct: number;
  total: number;
  percent: number;
  feedback: { key: string; correct: boolean; correct_option: string; explanation: string }[];
  new_achievements: string[];
}

export interface Achievement {
  code: string;
  points: number;
  earned: boolean;
  earned_at: string | null;
}

export interface LearningOverview {
  completed_lessons: number;
  total_lessons: number;
  percent: number;
  streak_days: number;
  points: number;
  by_category: { category: string; completed: number; total: number }[];
}

export interface LearningHistoryItem {
  kind: "lesson_completed" | "quiz_taken";
  lesson_title: string;
  module_slug: string;
  lesson_slug: string;
  at: string;
  quiz_percent: number | null;
}

// ---- Dashboard -----------------------------------------------------------

export interface ActivityItem {
  kind: "lesson_completed" | "quiz_taken" | "assessment_completed" | "achievement_earned";
  label: string;
  at: string;
}

export interface Dashboard {
  display_name: string;
  has_assessment: boolean;
  assessment_in_progress: boolean;
  literacy_score: number | null;
  confidence_score: number | null;
  risk_profile: RiskProfile | null;
  profile_type: string | null;
  topic_scores: Record<string, number>;
  score_history: { at: string; literacy: number; confidence: number }[];
  learning: LearningOverview;
  recommended: ModuleSummary[];
  recommended_reasons: Record<string, string>;
  recent_activity: ActivityItem[];
  achievements: Achievement[];
}

// ---- Assessment ----------------------------------------------------------

export type RiskProfile = "cautious" | "balanced" | "growth_seeking";
export type QuestionType = "single_choice" | "multiple_choice" | "likert" | "slider";

export interface AssessmentProgress {
  answered: number;
  total: number;
}

export interface Assessment {
  id: string;
  status: "in_progress" | "completed";
  started_at: string;
  completed_at: string | null;
  progress: AssessmentProgress;
  allow_review: boolean;
}

export interface Question {
  id: number;
  dimension: "literacy" | "confidence" | "risk";
  topic: string;
  qtype: QuestionType;
  prompt: string;
  options: ChoiceOption[];
}

export interface NextQuestion {
  done: boolean;
  question: Question | null;
  progress: AssessmentProgress;
  allow_review: boolean;
}

export interface AnswerPayload {
  question_id: number;
  selected?: string[];
  value?: number;
}

export interface Recommendation {
  reason_code: string;
  priority: number;
  module: ModuleSummary;
}

export interface AssessmentResults {
  assessment_id: string;
  completed_at: string;
  literacy_score: number;
  confidence_score: number;
  risk_score: number;
  risk_profile: RiskProfile;
  topic_scores: Record<string, number>;
  profile_type: string;
  strengths: string[];
  gaps: string[];
  insights: string[];
  recommendations: Recommendation[];
}

export interface AssessmentHistoryItem {
  assessment_id: string;
  status: "in_progress" | "completed";
  started_at: string;
  completed_at: string | null;
  literacy_score: number | null;
  confidence_score: number | null;
  risk_profile: RiskProfile | null;
}

// ---- Finance -------------------------------------------------------------

export interface FinanceProfile {
  has_assessment: boolean;
  results: AssessmentResults | null;
}

export interface EligibilityInput {
  monthly_income: number;
  monthly_debt_payments: number;
  monthly_savings: number;
  emergency_fund_months: number;
  has_bank_account: boolean;
  credit_history: "none" | "limited" | "established";
  repayment_record: "on_time" | "sometimes_late" | "not_applicable";
  income_stability: "stable" | "variable";
}

export type FactorStatus = "strong" | "fair" | "needs_attention";

export interface EligibilityEstimate {
  band: "building" | "developing" | "well_prepared";
  debt_to_income_percent: number;
  factors: { code: string; status: FactorStatus }[];
  recommended_modules: ModuleSummary[];
  is_educational_estimate: boolean;
}

// ---- Mentor --------------------------------------------------------------

export interface MentorMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  provider: string | null;
  created_at: string;
}

export interface ChatResponse {
  conversation_id: string;
  user_message: MentorMessage;
  reply: MentorMessage;
  demo_mode: boolean;
}

export interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
}

export interface Conversation extends ConversationSummary {
  messages: MentorMessage[];
}

export interface MentorStatus {
  provider: "gemini" | "demo";
  demo_mode: boolean;
  voice_available: boolean;
}
