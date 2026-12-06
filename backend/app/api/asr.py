"""GET /asr/providers: the ASR providers the test and researcher screens may choose from."""

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry

router = APIRouter(tags=["asr"])


class ASRProviderOut(BaseModel):
    id: str
    label: str
    model: str
    enabled: bool
    reason: str | None


class ASRProvidersOut(BaseModel):
    default: str | None
    """Provider used when `start.asr` is null; what participants always get."""
    providers: list[ASRProviderOut]


@router.get("/asr/providers")
def list_asr_providers(
    registry: Annotated[ASRRegistry, Depends(get_asr_registry)],
) -> ASRProvidersOut:
    return ASRProvidersOut(
        default=registry.default,
        providers=[
            ASRProviderOut(
                id=p.id, label=p.label, model=p.model, enabled=p.enabled, reason=p.reason
            )
            for p in registry.providers
        ],
    )
