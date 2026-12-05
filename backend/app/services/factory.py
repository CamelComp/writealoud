"""Builds the configured provider adapters. Used as FastAPI dependencies, so tests can override."""

from app.core.config import get_settings
from app.services.asr.base import ASRService
from app.services.asr.fake import FakeASRService
from app.services.llm.base import LLMEditor
from app.services.llm.fake import FakeLLMEditor


def get_asr_service() -> ASRService:
    match get_settings().asr_provider:
        case "fake":
            return FakeASRService()


def get_llm_editor() -> LLMEditor:
    match get_settings().llm_provider:
        case "fake":
            # A short delay makes the fake behave like a real model in the UI.
            return FakeLLMEditor(delay_s=0.3)
