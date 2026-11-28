"""Translations for *content* (questions, module titles, mentor demo replies).

English text is stored with the content itself. Other languages live in
app/seed/content/i18n/<lang>.json as flat {key: text} dictionaries, and any
missing key falls back to English. UI strings are handled by the frontend.
"""

import json
from functools import lru_cache
from pathlib import Path

from app.core.config import DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES

CONTENT_DIR = Path(__file__).resolve().parent.parent / "seed" / "content"

LANGUAGE_NAMES = {
    "en": "English",
    "hi": "हिन्दी",
    "kn": "ಕನ್ನಡ",
    "ta": "தமிழ்",
    "te": "తెలుగు",
}


@lru_cache
def load_dictionary(language: str) -> dict[str, str]:
    path = CONTENT_DIR / "i18n" / f"{language}.json"
    if language == DEFAULT_LANGUAGE or not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def tr(key: str, language: str, default: str) -> str:
    """Translate a content key, falling back to the English default."""
    if language not in SUPPORTED_LANGUAGES:
        return default
    return load_dictionary(language).get(key, default)


def has_translation(key: str, language: str) -> bool:
    return language == DEFAULT_LANGUAGE or key in load_dictionary(language)
