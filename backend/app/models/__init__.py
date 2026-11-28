"""Import every model so SQLAlchemy and Alembic see the complete schema."""

from app.models.assessment import (
    Assessment,
    AssessmentResponse,
    AssessmentScore,
    FinancialProfile,
    Question,
    Recommendation,
)
from app.models.conversation import AIConversation, AIMessage
from app.models.learning import (
    Achievement,
    LearningModule,
    Lesson,
    QuizResult,
    UserAchievement,
    UserProgress,
)
from app.models.user import AuditLog, User, UserConsent, UserProfile, UserSession

__all__ = [
    "AIConversation",
    "AIMessage",
    "Achievement",
    "Assessment",
    "AssessmentResponse",
    "AssessmentScore",
    "AuditLog",
    "FinancialProfile",
    "LearningModule",
    "Lesson",
    "Question",
    "QuizResult",
    "Recommendation",
    "User",
    "UserAchievement",
    "UserConsent",
    "UserProfile",
    "UserSession",
]
