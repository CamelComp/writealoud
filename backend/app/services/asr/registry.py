"""The ASR providers: the generic registry (`app/services/registry.py`) bound to `ASRService`."""

from app.services.asr.base import ASRService
from app.services.registry import Provider, ProviderRegistry, ProviderUnavailable

ASRProvider = Provider
ASRProviderUnavailable = ProviderUnavailable
ASRRegistry = ProviderRegistry[ASRService]

__all__ = ["ASRProvider", "ASRProviderUnavailable", "ASRRegistry"]
