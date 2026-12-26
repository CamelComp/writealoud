"""POST /edit: edit a transcript at a level, without audio.

Used to make another level's version of text that was already dictated: the writing screen sends
each recording's transcript again, one ASR final per line, exactly as the dictation session does.
Nothing is stored; that comes with documents. Guests may use it; a bearer token, if sent, must
be valid.
"""

import time
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.access import OptionalProfiles, may_choose_providers
from app.api.events import OptionalEvents, record
from app.api.usage import OptionalUsage, meter
from app.core.auth import OptionalUser
from app.core.logging import get_logger
from app.services.factory import get_llm_registry
from app.services.llm.base import EditLevel, EditRequest
from app.services.llm.registry import LLMRegistry
from app.services.registry import ProviderUnavailable

router = APIRouter(tags=["edit"])
log = get_logger(__name__)

# A 10-minute recording (the session limit) is a few thousand words.
MAX_TEXT_CHARS = 20_000


class EditIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_CHARS)
    """The raw transcript, one ASR final per line."""
    level: EditLevel
    language: str = Field(default="en", min_length=2, max_length=8)
    style: str | None = Field(default=None, max_length=100)
    llm: str | None = Field(default=None, max_length=40)
    """LLM provider id from `GET /llm/providers`; null = the server's default. On a server with
    accounts only the research team may choose."""


class EditOut(BaseModel):
    text: str
    llm: str
    model: str
    prompt_version: str
    latency_ms: int


class EditErrorOut(BaseModel):
    detail: Literal[
        "bad_message",
        "forbidden",
        "llm_unavailable",
        "unauthorized",
        "auth_unavailable",
        "database_unavailable",
    ]


@router.post(
    "/edit",
    responses={
        400: {"model": EditErrorOut},
        401: {"model": EditErrorOut, "description": "The token sent is not valid"},
        403: {"model": EditErrorOut, "description": "`llm` is for the research team only"},
        502: {"model": EditErrorOut},
        503: {"model": EditErrorOut, "description": "The token or the role cannot be checked now"},
    },
)
async def edit(
    body: EditIn,
    user: OptionalUser,
    profiles: OptionalProfiles,
    registry: Annotated[LLMRegistry, Depends(get_llm_registry)],
    events: OptionalEvents,
    usage: OptionalUsage,
) -> EditOut:
    if body.llm is not None and not await may_choose_providers(profiles, user):
        raise HTTPException(403, "forbidden")
    try:
        provider, editor = registry.create(body.llm)
    except ProviderUnavailable as exc:
        raise HTTPException(400, "bad_message") from exc
    editor = meter(usage, user, "level").llm(provider, editor)

    request = EditRequest(
        text=body.text, level=body.level, language=body.language, style=body.style
    )
    began = time.monotonic()

    def generated(ok: bool, chars_out: int) -> None:
        record(
            events,
            user,
            "version_generated",
            level=int(body.level),
            ok=ok,
            latency_ms=round((time.monotonic() - began) * 1000),
            chars_in=len(body.text),
            chars_out=chars_out,
        )

    try:
        result = await editor.edit(request)
    except Exception as exc:
        generated(ok=False, chars_out=0)
        log.exception("reedit_failed", level=int(body.level), llm=provider)
        raise HTTPException(502, "llm_unavailable") from exc

    generated(ok=True, chars_out=len(result.text))
    log.info(
        "reedit_done",
        level=int(body.level),
        llm=provider,
        latency_ms=result.latency_ms,
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
    )
    return EditOut(
        text=result.text,
        llm=provider,
        model=result.model_name,
        prompt_version=result.prompt_version,
        latency_ms=result.latency_ms,
    )
