"""Which providers of one kind (ASR, LLM) exist, which are switched on, and building one.

A provider is usable when it is listed in its `*_ENABLED` setting and, unless it is a fake, has
its API key. The first usable one in that setting is the default. The test and researcher
screens let the user pick one (`GET /asr/providers`, `GET /llm/providers`, `start.asr`,
`start.llm`); participants always get the default, so everyone in a study gets the same models.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol


class _HasModel(Protocol):
    model_name: str


@dataclass(frozen=True, slots=True)
class Provider:
    id: str
    label: str
    model: str
    enabled: bool
    reason: str | None = None
    """Why it is switched off, for the selector."""


@dataclass(frozen=True, slots=True)
class CatalogEntry[T: _HasModel]:
    label: str
    model: str
    api_key: str | None
    """None when the provider needs no key (the fakes)."""
    build: Callable[[], T]


class ProviderUnavailable(Exception):
    pass


class ProviderRegistry[T: _HasModel]:
    def __init__(
        self,
        providers: list[Provider],
        builders: dict[str, Callable[[], T]],
        default: str | None,
    ) -> None:
        self.providers = providers
        self._builders = builders
        self.default = default

    @classmethod
    def from_catalog(
        cls, catalog: dict[str, CatalogEntry[T]], enabled: list[str]
    ) -> "ProviderRegistry[T]":
        """`catalog` order is the selector order; `enabled` order decides the default."""
        providers: list[Provider] = []
        for provider_id, entry in catalog.items():
            if provider_id not in enabled:
                providers.append(
                    Provider(provider_id, entry.label, entry.model, False, "Not enabled")
                )
            elif entry.api_key == "":
                providers.append(
                    Provider(provider_id, entry.label, entry.model, False, "Missing API key")
                )
            else:
                providers.append(Provider(provider_id, entry.label, entry.model, True))
        usable = {p.id for p in providers if p.enabled}
        default = next((p for p in enabled if p in usable), None)
        builders = {provider_id: entry.build for provider_id, entry in catalog.items()}
        return cls(providers, builders, default)

    @classmethod
    def single(cls, service: T, provider_id: str = "fake") -> "ProviderRegistry[T]":
        """One enabled provider that always returns `service` (tests)."""
        provider = Provider(provider_id, provider_id, service.model_name, True)
        return cls([provider], {provider_id: lambda: service}, provider_id)

    def create(self, provider_id: str | None = None) -> tuple[str, T]:
        chosen = provider_id or self.default
        provider = next((p for p in self.providers if p.id == chosen), None)
        if provider is None or not provider.enabled:
            raise ProviderUnavailable(f"Provider '{chosen}' is not available.")
        return provider.id, self._builders[provider.id]()
