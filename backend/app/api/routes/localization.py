"""Public localization metadata and content dictionaries."""

from fastapi import APIRouter, status

from app.core.config import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES
from app.core.dependencies import api_error
from app.services.localization_service import LANGUAGE_NAMES, load_dictionary

router = APIRouter(prefix="/api", tags=["localization"])


def _dictionary(language: str) -> dict:
    if language not in SUPPORTED_LANGUAGES:
        raise api_error(status.HTTP_404_NOT_FOUND, "unsupported_language",
                        "That language is not supported yet.")
    return {
        "language": language,
        "default_language": DEFAULT_LANGUAGE,
        "supported": [{"code": code, "name": LANGUAGE_NAMES[code]} for code in SUPPORTED_LANGUAGES],
        # Content translations (questions, module titles). English is the built-in default.
        "content": load_dictionary(language),
    }


@router.get("/localization/{language}")
def localization(language: str):
    return _dictionary(language)


@router.get("/locales/{language}", include_in_schema=False)
def locales_alias(language: str):
    return _dictionary(language)
