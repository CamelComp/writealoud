"""Builds the configured provider adapters. Used as FastAPI dependencies, so tests can override."""

from typing import Annotated

from fastapi import Depends

from app.core.config import Settings, get_settings
from app.services.asr.assemblyai import AssemblyAIASRService
from app.services.asr.base import ASRService
from app.services.asr.elevenlabs import ElevenLabsASRService
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRRegistry
from app.services.llm.anthropic import AnthropicLLMEditor
from app.services.llm.base import EditLevel, LLMEditor
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.openai import OpenAILLMEditor
from app.services.llm.registry import LLMRegistry
from app.services.registry import CatalogEntry

ELEVENLABS_LABELS = {
    "scribe_v3_live": "ElevenLabs Scribe v3 Live",
    "scribe_v2_realtime": "ElevenLabs Scribe v2 Realtime",
}
OPENAI_LABELS = {"gpt-6-luna": "OpenAI GPT-6 Luna"}
ANTHROPIC_LABELS = {"claude-haiku-5-5": "Claude Haiku 5.5"}


def get_asr_registry(settings: Annotated[Settings, Depends(get_settings)]) -> ASRRegistry:
    eleven_key = settings.elevenlabs_api_key.get_secret_value()
    assembly_key = settings.assemblyai_api_key.get_secret_value()
    # Order = selector order.
    catalog: dict[str, CatalogEntry[ASRService]] = {
        "elevenlabs": CatalogEntry(
            ELEVENLABS_LABELS.get(settings.elevenlabs_asr_model, "ElevenLabs Scribe"),
            settings.elevenlabs_asr_model,
            eleven_key,
            lambda: ElevenLabsASRService(eleven_key, model=settings.elevenlabs_asr_model),
        ),
        "assemblyai": CatalogEntry(
            "AssemblyAI Universal-3.6 Pro",
            settings.assemblyai_asr_model,
            assembly_key,
            lambda: AssemblyAIASRService(assembly_key, model=settings.assemblyai_asr_model),
        ),
        "fake": CatalogEntry("Fake (scripted text, no cost)", "fake", None, FakeASRService),
    }
    return ASRRegistry.from_catalog(catalog, settings.asr_enabled_list)


def get_llm_registry(settings: Annotated[Settings, Depends(get_settings)]) -> LLMRegistry:
    openai_key = settings.openai_api_key.get_secret_value()
    anthropic_key = settings.anthropic_api_key.get_secret_value()
    common = {"prompt_version": settings.llm_prompt_version, "timeout_s": settings.llm_timeout_s}
    catalog: dict[str, CatalogEntry[LLMEditor]] = {
        "openai": CatalogEntry(
            OPENAI_LABELS.get(settings.openai_llm_model, f"OpenAI {settings.openai_llm_model}"),
            settings.openai_llm_model,
            openai_key,
            lambda: OpenAILLMEditor(
                openai_key,
                model=settings.openai_llm_model,
                reasoning_effort={
                    EditLevel(level): effort
                    for level, effort in settings.openai_reasoning_effort_by_level.items()
                },
                **common,
            ),
        ),
        "anthropic": CatalogEntry(
            ANTHROPIC_LABELS.get(settings.anthropic_llm_model, settings.anthropic_llm_model),
            settings.anthropic_llm_model,
            anthropic_key,
            lambda: AnthropicLLMEditor(anthropic_key, model=settings.anthropic_llm_model, **common),
        ),
        # A short delay makes the fake behave like a real model in the UI.
        "fake": CatalogEntry(
            "Fake (mechanical cleanup, no cost)", "fake", None, lambda: FakeLLMEditor(delay_s=0.3)
        ),
    }
    return LLMRegistry.from_catalog(catalog, settings.llm_enabled_list)
