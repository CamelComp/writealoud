"""Which ASR providers exist, which are switched on, and building one for a session.

A provider is usable when it is listed in `ASR_ENABLED` and, unless it is the fake, has its API
key. The first usable one in `ASR_ENABLED` is the default. The test and researcher screens let
the user pick one (`GET /asr/providers`, `start.asr`); participants always get the default, so
everyone in a study is transcribed by the same model.
"""

from collections.abc import Callable
from dataclasses import dataclass

from app.services.asr.base import ASRService


@dataclass(frozen=True, slots=True)
class ASRProvider:
    id: str
    label: str
    model: str
    enabled: bool
    reason: str | None = None
    """Why it is switched off, for the selector."""


class ASRProviderUnavailable(Exception):
    pass


class ASRRegistry:
    def __init__(
        self,
        providers: list[ASRProvider],
        builders: dict[str, Callable[[], ASRService]],
        default: str | None,
    ) -> None:
        self.providers = providers
        self._builders = builders
        self.default = default

    @classmethod
    def single(cls, service: ASRService, provider_id: str = "fake") -> "ASRRegistry":
        """One enabled provider that always returns `service` (tests)."""
        provider = ASRProvider(provider_id, provider_id, service.model_name, True)
        return cls([provider], {provider_id: lambda: service}, provider_id)

    def create(self, provider_id: str | None = None) -> tuple[str, ASRService]:
        chosen = provider_id or self.default
        provider = next((p for p in self.providers if p.id == chosen), None)
        if provider is None or not provider.enabled:
            raise ASRProviderUnavailable(f"ASR provider '{chosen}' is not available.")
        return provider.id, self._builders[provider.id]()
