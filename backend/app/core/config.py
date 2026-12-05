"""Application settings, read only from environment variables (or `.env`)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "WriteAloud API"
    app_env: Literal["development", "production", "test"] = "development"
    log_level: str = "INFO"
    log_format: Literal["json", "console"] = "json"

    # Comma-separated list, e.g. "http://localhost:5173,https://writealoud.vercel.app"
    cors_origins: str = Field(default="http://localhost:5173")

    supabase_url: str = ""
    supabase_secret_key: SecretStr = SecretStr("")
    openai_api_key: SecretStr = SecretStr("")
    anthropic_api_key: SecretStr = SecretStr("")

    # Providers. "fake" runs the whole dictation flow without API keys or cost.
    asr_provider: Literal["fake"] = "fake"
    llm_provider: Literal["fake"] = "fake"

    # Dictation sessions (docs/dictation-protocol.md §7).
    dictation_max_audio_s: int = 600
    dictation_start_timeout_s: float = 10.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
