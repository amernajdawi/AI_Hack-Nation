from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any, TypeVar

import litellm
import yaml
from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_PROMPTS_DIR = Path(__file__).resolve().parents[2] / "app" / "resources" / "prompts"

litellm.drop_params = True  # silently drop unsupported params (e.g. top_p on o-series)

T = TypeVar("T", bound=BaseModel)


@dataclass
class PromptConfig:
    """Loaded prompt YAML — mirrors the backend-llm-prompt skill schema."""

    prompt_name: str
    model: str
    temperature: float
    top_p: float
    max_tokens: int
    reasoning_effort: str | None
    system_prompt: str
    user_prompt_template: str


class LiteLLMGateway:
    """Single Responsibility: all LLM I/O — completion and embedding — goes through here."""

    def __init__(self) -> None:
        self._settings = get_settings()
        import os
        os.environ["OPENAI_API_KEY"] = self._settings.openai_api_key.get_secret_value()
        if self._settings.anthropic_api_key:
            os.environ["ANTHROPIC_API_KEY"] = self._settings.anthropic_api_key.get_secret_value()

    @staticmethod
    def load_prompt_config(filename: str) -> PromptConfig:
        """Load a prompt YAML from app/resources/prompts/."""
        path = _PROMPTS_DIR / filename
        with open(path) as f:
            data = yaml.safe_load(f)
        return PromptConfig(
            prompt_name=data["prompt_name"],
            model=data["model"],
            temperature=data["temperature"],
            top_p=data.get("top_p", 1.0),
            max_tokens=data["max_tokens"],
            reasoning_effort=data.get("reasoning_effort"),
            system_prompt=data["system_prompt"],
            user_prompt_template=data["user_prompt_template"],
        )

    async def call(
        self,
        config: PromptConfig,
        *,
        response_model: type[T] | None = None,
        **template_vars: Any,
    ) -> str | T:
        """Call LLM using a PromptConfig. Returns str or a validated Pydantic model."""
        user_content = config.user_prompt_template.format(**template_vars)
        messages = [
            {"role": "system", "content": config.system_prompt},
            {"role": "user", "content": user_content},
        ]
        kwargs: dict[str, Any] = {
            "model": config.model,
            "messages": messages,
            "temperature": config.temperature,
            "max_tokens": config.max_tokens,
            "top_p": config.top_p,
            "seed": 42,
        }
        if config.reasoning_effort:
            kwargs["reasoning_effort"] = config.reasoning_effort

        if response_model is not None:
            import json
            schema = response_model.model_json_schema()
            schema["additionalProperties"] = False
            kwargs["response_format"] = {
                "type": "json_schema",
                "json_schema": {
                    "name": config.prompt_name,
                    "strict": True,
                    "schema": schema,
                },
            }
            response = await litellm.acompletion(**kwargs)
            raw = response.choices[0].message.content
            return response_model.model_validate_json(raw)

        response = await litellm.acompletion(**kwargs)
        return response.choices[0].message.content

    async def complete(
        self,
        messages: list[dict],
        model: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> str:
        """Low-level completion — prefer call() with a PromptConfig for new features."""
        cfg = self._settings.llm
        response = await litellm.acompletion(
            model=model or cfg.model,
            messages=messages,
            temperature=temperature if temperature is not None else cfg.temperature,
            max_tokens=max_tokens or cfg.max_tokens,
            seed=42,
        )
        return response.choices[0].message.content

    async def embed(self, text: str, model: str | None = None) -> list[float]:
        """Generate an embedding vector for the given text."""
        cfg = self._settings.llm
        response = await litellm.aembedding(
            model=model or cfg.embedding_model,
            input=[text],
        )
        return response.data[0].embedding
