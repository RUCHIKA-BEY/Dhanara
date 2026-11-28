"""Minimal Sarvam AI client for speech-to-text and text-to-speech (backend only).

Endpoints and field names follow Sarvam's public REST documentation. They have
not been exercised against the live service in this repository (no key was
available during development), so verify with a real key before relying on voice.
"""

import httpx

API_ROOT = "https://api.sarvam.ai"

# Sarvam uses BCP-47 codes with a region.
LANGUAGE_CODES = {"en": "en-IN", "hi": "hi-IN", "kn": "kn-IN", "ta": "ta-IN", "te": "te-IN"}


class SarvamError(RuntimeError):
    pass


class SarvamClient:
    def __init__(self, api_key: str, timeout_seconds: float = 30.0):
        self._headers = {"api-subscription-key": api_key}
        self._timeout = timeout_seconds

    def transcribe(self, audio: bytes, filename: str, content_type: str, language: str) -> str:
        try:
            response = httpx.post(
                f"{API_ROOT}/speech-to-text",
                headers=self._headers,
                files={"file": (filename, audio, content_type)},
                data={"model": "saarika:v2.5", "language_code": LANGUAGE_CODES.get(language, "en-IN")},
                timeout=self._timeout,
            )
            response.raise_for_status()
            return response.json()["transcript"].strip()
        except (httpx.HTTPError, KeyError, ValueError) as error:
            raise SarvamError(type(error).__name__) from error

    def synthesize(self, text: str, language: str) -> str:
        """Return base64-encoded WAV audio."""
        try:
            response = httpx.post(
                f"{API_ROOT}/text-to-speech",
                headers=self._headers,
                json={
                    "text": text[:1500],
                    "target_language_code": LANGUAGE_CODES.get(language, "en-IN"),
                    "model": "bulbul:v2",
                },
                timeout=self._timeout,
            )
            response.raise_for_status()
            return response.json()["audios"][0]
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as error:
            raise SarvamError(type(error).__name__) from error
