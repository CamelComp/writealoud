"""The LLM editors: the generic registry (`app/services/registry.py`) bound to `LLMEditor`."""

from app.services.llm.base import LLMEditor
from app.services.registry import Provider, ProviderRegistry, ProviderUnavailable

LLMProvider = Provider
LLMProviderUnavailable = ProviderUnavailable
LLMRegistry = ProviderRegistry[LLMEditor]

__all__ = ["LLMProvider", "LLMProviderUnavailable", "LLMRegistry"]
