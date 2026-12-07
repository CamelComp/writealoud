"""GET /asr/providers and GET /llm/providers: what the test and researcher screens may choose."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.registry import LLMRegistry
from app.services.registry import ProviderRegistry

router = APIRouter(tags=["providers"])


class ProviderOut(BaseModel):
    id: str
    label: str
    model: str
    enabled: bool
    reason: str | None


class ProvidersOut(BaseModel):
    default: str | None
    """Provider used when `start.asr` / `start.llm` is null; what participants always get."""
    providers: list[ProviderOut]


def _out(registry: ProviderRegistry[Any]) -> ProvidersOut:
    return ProvidersOut(
        default=registry.default,
        providers=[
            ProviderOut(id=p.id, label=p.label, model=p.model, enabled=p.enabled, reason=p.reason)
            for p in registry.providers
        ],
    )


@router.get("/asr/providers")
def list_asr_providers(
    registry: Annotated[ASRRegistry, Depends(get_asr_registry)],
) -> ProvidersOut:
    return _out(registry)


@router.get("/llm/providers")
def list_llm_providers(
    registry: Annotated[LLMRegistry, Depends(get_llm_registry)],
) -> ProvidersOut:
    return _out(registry)
