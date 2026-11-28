"""Minimal Google Gemini client (REST `generateContent`), used only by the backend.

We call the REST API directly with httpx instead of adding an SDK dependency.
The API key is sent in a header and never appears in a URL or a log line.
"""

import httpx

API_ROOT = "https://generativelanguage.googleapis.com/v1beta"


class GeminiError(RuntimeError):
    pass


class GeminiClient:
    def __init__(self, api_key: str, model: str, timeout_seconds: float = 20.0):
        self._api_key = api_key
        self._model = model
        self._timeout = timeout_seconds

    def generate(self, system_prompt: str, messages: list[dict[str, str]]) -> str:
        """`messages` is [{"role": "user" | "assistant", "content": "..."}], oldest first."""
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [
                {
                    # Gemini calls the assistant role "model".
                    "role": "model" if message["role"] == "assistant" else "user",
                    "parts": [{"text": message["content"]}],
                }
                for message in messages
            ],
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 700},
        }
        try:
            response = httpx.post(
                f"{API_ROOT}/models/{self._model}:generateContent",
                headers={"x-goog-api-key": self._api_key},
                json=payload,
                timeout=self._timeout,
            )
            response.raise_for_status()
            parts = response.json()["candidates"][0]["content"]["parts"]
            text = "".join(part.get("text", "") for part in parts).strip()
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as error:
            # Deliberately generic: upstream error bodies are not passed to users.
            raise GeminiError(type(error).__name__) from error
        if not text:
            raise GeminiError("empty_response")
        return text
