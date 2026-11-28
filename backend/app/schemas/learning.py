"""Contracts for learning modules, lessons, quizzes, progress and the dashboard."""

from datetime import datetime

from pydantic import BaseModel, Field


class ModuleSummary(BaseModel):
    id: int
    slug: str
    category: str
    title: str
    summary: str
    level: str
    lesson_count: int
    completed_lessons: int
    estimated_minutes: int
    prerequisite_slug: str | None
    prerequisite_title: str | None
    prerequisite_met: bool


class LessonSummary(BaseModel):
    id: int
    slug: str
    title: str
    minutes: int
    completed: bool
    best_quiz_percent: int | None


class ModuleDetail(ModuleSummary):
    lessons: list[LessonSummary]


class LessonSection(BaseModel):
    heading: str
    body: str


class QuizOption(BaseModel):
    key: str
    text: str


class QuizQuestion(BaseModel):
    key: str
    prompt: str
    options: list[QuizOption]


class LessonDetail(LessonSummary):
    module_slug: str
    module_title: str
    intro: str
    sections: list[LessonSection]
    example: str
    takeaways: list[str]
    quiz: list[QuizQuestion]
    # False when the lesson body is shown in English because no translation exists yet.
    body_translated: bool
    next_lesson_slug: str | None


class AchievementOut(BaseModel):
    code: str
    points: int
    earned: bool
    earned_at: datetime | None


class ProgressIn(BaseModel):
    lesson_id: int


class ProgressResult(BaseModel):
    lesson_id: int
    completed: bool
    module_completed: bool
    new_achievements: list[str]


class QuizSubmitIn(BaseModel):
    lesson_id: int
    answers: dict[str, str] = Field(max_length=20)


class QuizAnswerFeedback(BaseModel):
    key: str
    correct: bool
    correct_option: str
    explanation: str


class QuizSubmitResult(BaseModel):
    correct: int
    total: int
    percent: int
    feedback: list[QuizAnswerFeedback]
    new_achievements: list[str]


class TopicProgress(BaseModel):
    category: str
    completed: int
    total: int


class LearningOverview(BaseModel):
    completed_lessons: int
    total_lessons: int
    percent: int
    streak_days: int
    points: int
    by_category: list[TopicProgress]


class LearningHistoryItem(BaseModel):
    kind: str  # lesson_completed | quiz_taken
    lesson_title: str
    module_slug: str
    lesson_slug: str
    at: datetime
    quiz_percent: int | None


class ActivityItem(BaseModel):
    kind: str  # lesson_completed | quiz_taken | assessment_completed | achievement_earned
    label: str  # lesson title or achievement code; empty for assessments
    at: datetime


class ScorePoint(BaseModel):
    at: datetime
    literacy: int
    confidence: int


class DashboardOut(BaseModel):
    display_name: str
    has_assessment: bool
    assessment_in_progress: bool
    literacy_score: int | None
    confidence_score: int | None
    risk_profile: str | None
    profile_type: str | None
    topic_scores: dict[str, int]
    score_history: list[ScorePoint]
    learning: LearningOverview
    recommended: list[ModuleSummary]
    recommended_reasons: dict[str, str]
    recent_activity: list[ActivityItem]
    achievements: list[AchievementOut]
