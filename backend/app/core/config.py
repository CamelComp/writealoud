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

    # Supabase project whose sign-in tokens are accepted. Empty = no sign-in: everyone is a guest.
    supabase_url: str = ""
    supabase_secret_key: SecretStr = SecretStr("")

    # Postgres connection string. Empty = nothing is saved. Documents need SUPABASE_URL too.
    database_url: SecretStr = SecretStr("")
    database_pool_max: int = 5

    openai_api_key: SecretStr = SecretStr("")
    anthropic_api_key: SecretStr = SecretStr("")

    # Providers. "fake" runs the whole dictation flow without API keys or cost.
    # ASR: comma-separated list of the providers that may be used; the first is the default.
    # Known: elevenlabs, assemblyai, fake (app/services/factory.py).
    asr_enabled: str = "fake"
    # LLM (text editing): same rule. Known: openai, anthropic, fake.
    llm_enabled: str = "fake"

    elevenlabs_api_key: SecretStr = SecretStr("")
    # scribe_v3_live (newest, Nov 2026) or scribe_v2_realtime (the one in the L2 benchmark).
    elevenlabs_asr_model: str = "scribe_v3_live"
    assemblyai_api_key: SecretStr = SecretStr("")
    assemblyai_asr_model: str = "universal-3-6-pro"

    # LLM editors: GPT-6 Luna is the default, Claude Haiku 5.5 the alternative.
    openai_llm_model: str = "gpt-6-luna"
    anthropic_llm_model: str = "claude-haiku-5-5"
    # Prompt version in backend/prompts/<language>/level-N.<version>.md (never edit a used one).
    llm_prompt_version: str = "v2"
    # OpenAI reasoning effort per level (Minimal,Medium,Maximum): none, low, medium, high...
    openai_reasoning_effort: str = "none,none,low"
    llm_timeout_s: float = 20.0

    # What each model costs, as JSON (app/domain/prices.py). Empty = use is recorded without a cost.
    usage_prices: str = ""

    # Dictation sessions (docs/dictation-protocol.md §7).
    dictation_max_audio_s: int = 600
    dictation_start_timeout_s: float = 10.0

    @property
    def database_enabled(self) -> bool:
        return bool(self.database_url.get_secret_value().strip())

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def asr_enabled_list(self) -> list[str]:
        return _split(self.asr_enabled)

    @property
    def llm_enabled_list(self) -> list[str]:
        return _split(self.llm_enabled)

    @property
    def openai_reasoning_effort_by_level(self) -> dict[int, str]:
        efforts = _split(self.openai_reasoning_effort)
        if len(efforts) != 3:
            raise ValueError("OPENAI_REASONING_EFFORT needs 3 values: Minimal,Medium,Maximum")
        return dict(zip((1, 2, 3), efforts, strict=True))


def _split(value: str) -> list[str]:
    return [p.strip().lower() for p in value.split(",") if p.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
