from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import yaml
from pydantic import BaseModel, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]

_yaml_data: dict = {}
_yaml_path = ROOT / "config" / "settings.yaml"
if _yaml_path.exists():
    with open(_yaml_path) as _f:
        _yaml_data = yaml.safe_load(_f) or {}


class AppConfig(BaseModel):
    title: str = "FixVision AI"
    version: str = "1.0.0"
    api_v1_prefix: str = "/v1"


class LLMConfig(BaseModel):
    model: str = "gpt-4.1"
    temperature: float = 0.0
    max_tokens: int = 8192
    embedding_model: str = "text-embedding-3-small"


class SearchConfig(BaseModel):
    semantic_scholar_limit: int = 10
    arxiv_limit: int = 10
    relevance_threshold: float = 0.75
    cache_ttl_seconds: int = 3600


class FeedbackConfig(BaseModel):
    top_k_corrections: int = 5
    similarity_threshold: float = 0.80


class VectorStoreConfig(BaseModel):
    provider: str = "mongodb_atlas"
    index_name: str = "feedback_index"
    dimensions: int = 1536


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT / ".env",
        env_nested_delimiter="__",
        extra="ignore",
    )

    mongodb_uri: str
    redis_url: str
    openai_api_key: SecretStr
    admin_api_key: SecretStr
    anthropic_api_key: SecretStr | None = None
    semantic_scholar_api_key: str = ""
    tavily_api_key: str = ""
    log_level: str = "INFO"

    app: AppConfig = AppConfig(**_yaml_data.get("app", {}))
    llm: LLMConfig = LLMConfig(**_yaml_data.get("llm", {}))
    search: SearchConfig = SearchConfig(**_yaml_data.get("search", {}))
    feedback: FeedbackConfig = FeedbackConfig(**_yaml_data.get("feedback", {}))
    vector_store: VectorStoreConfig = VectorStoreConfig(**_yaml_data.get("vector_store", {}))


@lru_cache
def get_settings() -> Settings:
    return Settings()
