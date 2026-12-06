"""Builds the configured provider adapters. Used as FastAPI dependencies, so tests can override."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends

from app.core.config import Settings, get_settings
from app.services.asr.assemblyai import AssemblyAIASRService
from app.services.asr.base import ASRService
from app.services.asr.elevenlabs import ElevenLabsASRService
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRProvider, ASRRegistry
from app.services.llm.base import LLMEditor
from app.services.llm.fake import FakeLLMEditor

ELEVENLABS_LABELS = {
    "scribe_v3_live": "ElevenLabs Scribe v3 Live",
    "scribe_v2_realtime": "ElevenLabs Scribe v2 Realtime",
}


def get_asr_registry(settings: Annotated[Settings, Depends(get_settings)]) -> ASRRegistry:
    eleven_key = settings.elevenlabs_api_key.get_secret_value()
    assembly_key = settings.assemblyai_api_key.get_secret_value()
    # id → (label, model, API key or None when none is needed, builder). Order = selector order.
    catalog: dict[str, tuple[str, str, str | None, Callable[[], ASRService]]] = {
        "elevenlabs": (
            ELEVENLABS_LABELS.get(settings.elevenlabs_asr_model, "ElevenLabs Scribe"),
            settings.elevenlabs_asr_model,
            eleven_key,
            lambda: ElevenLabsASRService(eleven_key, model=settings.elevenlabs_asr_model),
        ),
        "assemblyai": (
            "AssemblyAI Universal-3.6 Pro",
            settings.assemblyai_asr_model,
            assembly_key,
            lambda: AssemblyAIASRService(assembly_key, model=settings.assemblyai_asr_model),
        ),
        "fake": ("Fake (scripted text, no cost)", "fake", None, FakeASRService),
    }
    listed = settings.asr_enabled_list
    providers: list[ASRProvider] = []
    for provider_id, (label, model, key, _) in catalog.items():
        if provider_id not in listed:
            providers.append(ASRProvider(provider_id, label, model, False, "Not enabled"))
        elif key == "":
            providers.append(ASRProvider(provider_id, label, model, False, "Missing API key"))
        else:
            providers.append(ASRProvider(provider_id, label, model, True))
    usable = {p.id for p in providers if p.enabled}
    default = next((p for p in listed if p in usable), None)
    builders = {provider_id: entry[3] for provider_id, entry in catalog.items()}
    return ASRRegistry(providers, builders, default)


def get_llm_editor() -> LLMEditor:
    match get_settings().llm_provider:
        case "fake":
            # A short delay makes the fake behave like a real model in the UI.
            return FakeLLMEditor(delay_s=0.3)
