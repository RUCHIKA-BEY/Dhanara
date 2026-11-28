"""AI mentor endpoints. The browser never talks to Gemini or Sarvam directly."""

import uuid

from fastapi import APIRouter, Depends, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import api_error, get_current_user, get_language
from app.core.rate_limit import rate_limit
from app.integrations.sarvam.client import SarvamClient, SarvamError
from app.models import User
from app.schemas.mentor import (
    ChatIn,
    ChatOut,
    ConversationOut,
    ConversationSummary,
    MentorStatus,
    SpeakIn,
    SpeechOut,
    TranscriptOut,
)
from app.services import ai_mentor_service as service

router = APIRouter(prefix="/api/mentor", tags=["mentor"])

# Vercel rejects request bodies over 4.5 MB before they reach the app, so keep
# the limit below that to return a clear, translated error instead.
MAX_AUDIO_BYTES = 4 * 1024 * 1024


def require_voice() -> SarvamClient:
    client = service.get_voice_client()
    if client is None:
        raise api_error(status.HTTP_503_SERVICE_UNAVAILABLE, "voice_unavailable",
                        "Voice is not configured on this server.")
    return client


@router.get("/status", response_model=MentorStatus)
def mentor_status(user: User = Depends(get_current_user)):
    return service.mentor_status()


@router.post("/chat", response_model=ChatOut,
             dependencies=[Depends(rate_limit("mentor_chat", 20, 60))])
def chat(data: ChatIn, user: User = Depends(get_current_user),
         lang: str = Depends(get_language), db: Session = Depends(get_db)):
    return service.chat(db, user, data.message, data.conversation_id, lang)


@router.get("/conversations", response_model=list[ConversationSummary])
def conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return service.list_conversations(db, user)


@router.get("/conversations/{conversation_id}", response_model=ConversationOut)
def conversation(conversation_id: uuid.UUID, user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    return service.get_conversation(db, user, conversation_id)


@router.post("/voice/transcribe", response_model=TranscriptOut,
             dependencies=[Depends(rate_limit("mentor_voice", 10, 60))])
def transcribe(audio: UploadFile, user: User = Depends(get_current_user),
               lang: str = Depends(get_language), client: SarvamClient = Depends(require_voice)):
    data = audio.file.read(MAX_AUDIO_BYTES + 1)
    if len(data) > MAX_AUDIO_BYTES:
        raise api_error(413, "audio_too_large",
                        "The recording is too long.")
    try:
        text = client.transcribe(
            data, audio.filename or "speech.webm", audio.content_type or "audio/webm", lang
        )
    except SarvamError as error:
        raise api_error(status.HTTP_502_BAD_GATEWAY, "voice_failed",
                        "Could not process the recording.") from error
    return TranscriptOut(text=text)


@router.post("/voice/speak", response_model=SpeechOut,
             dependencies=[Depends(rate_limit("mentor_voice", 10, 60))])
def speak(data: SpeakIn, user: User = Depends(get_current_user),
          lang: str = Depends(get_language), client: SarvamClient = Depends(require_voice)):
    try:
        return SpeechOut(audio_base64=client.synthesize(data.text, lang))
    except SarvamError as error:
        raise api_error(status.HTTP_502_BAD_GATEWAY, "voice_failed",
                        "Could not create audio.") from error
