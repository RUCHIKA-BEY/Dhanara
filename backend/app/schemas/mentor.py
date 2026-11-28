"""Contracts for the AI mentor API."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: uuid.UUID | None = None


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: Literal["user", "assistant"]
    content: str
    provider: str | None
    created_at: datetime


class ChatOut(BaseModel):
    conversation_id: uuid.UUID
    user_message: MessageOut
    reply: MessageOut
    demo_mode: bool


class ConversationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    updated_at: datetime


class ConversationOut(ConversationSummary):
    messages: list[MessageOut]


class MentorStatus(BaseModel):
    provider: Literal["gemini", "demo"]
    demo_mode: bool
    voice_available: bool


class TranscriptOut(BaseModel):
    text: str


class SpeakIn(BaseModel):
    text: str = Field(min_length=1, max_length=1500)


class SpeechOut(BaseModel):
    audio_base64: str
    mime_type: str = "audio/wav"
