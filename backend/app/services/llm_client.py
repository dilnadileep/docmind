"""LLM client abstraction, Gemini REST implementation, and offline 'none' provider."""

from abc import ABC, abstractmethod
from collections.abc import Sequence
from dataclasses import dataclass
import logging
import re
from typing import Literal

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

_CONTEXT_BLOCK_RE = re.compile(
    r"<document_context>\s*(.*?)\s*</document_context>",
    re.DOTALL,
)


class LlmProviderError(Exception):
    """Raised when an LLM provider request fails, times out, or is misconfigured."""


@dataclass(frozen=True)
class ChatMessage:
    """Provider-agnostic chat turn."""

    role: Literal["user", "assistant"]
    content: str


class LlmClient(ABC):
    """Interface for text generation backends."""

    @abstractmethod
    def generate(self, system_prompt: str, messages: Sequence[ChatMessage]) -> str:
        """Generate an assistant response given a system prompt and message history."""


class NoopLlmClient(LlmClient):
    """Offline provider (LLM_PROVIDER=none) that returns retrieved passages directly."""

    def generate(self, system_prompt: str, messages: Sequence[ChatMessage]) -> str:
        """Return formatted retrieved passages from the last user message without external calls."""
        if not messages:
            return "LLM disabled. No passages available."

        last_content = messages[-1].content
        match = _CONTEXT_BLOCK_RE.search(last_content)
        passages = match.group(1).strip() if match else last_content.strip()
        if not passages:
            return "LLM disabled. No relevant passages found."
        return f"LLM disabled. Most relevant passages:\n\n{passages}"


class GeminiLlmClient(LlmClient):
    """Google Gemini REST client using httpx without logging secrets or full prompts."""

    def __init__(
        self,
        api_key: str,
        model: str,
        timeout_seconds: int = 30,
        max_output_tokens: int = 800,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._timeout_seconds = timeout_seconds
        self._max_output_tokens = max_output_tokens

    def generate(self, system_prompt: str, messages: Sequence[ChatMessage]) -> str:
        """Call Gemini generateContent endpoint and extract the text reply."""
        if not self._api_key.strip():
            logger.error("Gemini LLM provider selected but LLM_API_KEY is empty")
            raise LlmProviderError("LLM API key is not configured")

        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self._model}:generateContent"
        contents = [
            {
                "role": "model" if msg.role == "assistant" else "user",
                "parts": [{"text": msg.content}],
            }
            for msg in messages
        ]
        payload: dict[str, object] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "maxOutputTokens": self._max_output_tokens,
            },
        }

        try:
            with httpx.Client(timeout=float(self._timeout_seconds)) as client:
                response = client.post(
                    url,
                    headers={
                        "Content-Type": "application/json",
                        "x-goog-api-key": self._api_key,
                    },
                    json=payload,
                )
        except httpx.TimeoutException as exc:
            logger.warning("Gemini request timed out after %ss", self._timeout_seconds)
            raise LlmProviderError("Gemini request timed out") from exc
        except httpx.HTTPError as exc:
            logger.warning("Gemini transport error: %s", type(exc).__name__)
            raise LlmProviderError("Gemini transport error") from exc

        if response.status_code >= 400:
            logger.warning("Gemini API returned HTTP %s", response.status_code)
            raise LlmProviderError(f"Gemini API error (status {response.status_code})")

        try:
            data = response.json()
            candidates = data["candidates"]
            parts = candidates[0]["content"]["parts"]
            text = "".join(
                str(part["text"]) for part in parts if isinstance(part, dict) and "text" in part
            ).strip()
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            logger.warning("Unexpected Gemini response structure")
            raise LlmProviderError("Malformed Gemini response") from exc

        if not text:
            logger.warning("Gemini returned an empty response")
            raise LlmProviderError("Empty response from Gemini")

        return text


def get_llm_client() -> LlmClient:
    """Build the configured LlmClient from application settings."""
    provider = settings.llm_provider.strip().lower()
    if provider == "none":
        return NoopLlmClient()
    if provider == "gemini":
        return GeminiLlmClient(
            api_key=settings.llm_api_key,
            model=settings.llm_model,
            timeout_seconds=settings.llm_timeout_seconds,
            max_output_tokens=settings.llm_max_output_tokens,
        )
    raise LlmProviderError(f"Unsupported LLM_PROVIDER: {settings.llm_provider}")
