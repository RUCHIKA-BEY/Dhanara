"""Request and response contracts for authentication and the user profile."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Language = Literal["en", "hi", "kn", "ta", "te"]
AgeBracket = Literal["18_24", "25_34", "35_44", "45_54", "55_plus"]
EducationLevel = Literal["primary", "secondary", "higher_secondary", "graduate", "postgraduate"]
EmploymentCategory = Literal[
    "homemaker", "student", "salaried", "self_employed", "informal_work", "not_working"
]
FinancialExperience = Literal["new", "some", "experienced"]
LearningPreference = Literal["reading", "examples", "quizzes", "conversation"]


def _check_password(value: str) -> str:
    if not any(c.isalpha() for c in value) or not any(c.isdigit() for c in value):
        raise ValueError("password_needs_letter_and_digit")
    return value


class RegisterRequest(BaseModel):
    display_name: str = Field(min_length=2, max_length=60)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: Language = "en"
    accept_terms: bool
    accept_privacy: bool
    accept_communication: bool = False

    _password = field_validator("password")(_check_password)

    @field_validator("display_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("name_too_short")
        return value

    @field_validator("accept_terms", "accept_privacy")
    @classmethod
    def must_accept(cls, value: bool) -> bool:
        if not value:
            raise ValueError("consent_required")
        return value


class LoginRequest(BaseModel):
    mobile_id: str = Field(min_length=3, max_length=16)
    password: str = Field(min_length=1, max_length=128)


class PasswordResetRequest(BaseModel):
    mobile_id: str = Field(min_length=3, max_length=16)
    recovery_code: str = Field(min_length=8, max_length=20)
    new_password: str = Field(min_length=8, max_length=128)

    _password = field_validator("new_password")(_check_password)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    _password = field_validator("new_password")(_check_password)


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    preferred_language: Language
    age_bracket: AgeBracket | None
    education_level: EducationLevel | None
    employment_category: EmploymentCategory | None
    financial_experience: FinancialExperience | None
    learning_preference: LearningPreference | None
    onboarding_completed: bool
    notify_reminders: bool
    notify_achievements: bool


class UserOut(BaseModel):
    mobile_id: str
    display_name: str
    created_at: datetime
    deletion_requested: bool
    is_demo: bool = False
    profile: ProfileOut


class RegisterResponse(BaseModel):
    user: UserOut
    # Shown to the user exactly once; only a hash is stored.
    recovery_code: str


class PasswordResetResponse(BaseModel):
    recovery_code: str


class ProfileUpdate(BaseModel):
    """All fields optional: only the ones provided are changed."""

    display_name: str | None = Field(default=None, min_length=2, max_length=60)
    preferred_language: Language | None = None
    age_bracket: AgeBracket | None = None
    education_level: EducationLevel | None = None
    employment_category: EmploymentCategory | None = None
    financial_experience: FinancialExperience | None = None
    learning_preference: LearningPreference | None = None
    onboarding_completed: bool | None = None
    notify_reminders: bool | None = None
    notify_achievements: bool | None = None
    accept_communication: bool | None = None


class ConsentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    consent_type: str
    granted: bool
    policy_version: str
    created_at: datetime


class MessageResponse(BaseModel):
    code: str = "ok"
