"""POST /events: usage events sent by the browser (docs/usage-events.md), and recording the
server's own.

Only for people with an account, on a server with sign-in and a database: 404 `events_off`
without either.
"""

from datetime import timedelta
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from starlette.requests import HTTPConnection

from app.core.auth import CurrentUser, TokenVerifier, User, get_verifier
from app.domain.dictation_messages import StartMessage
from app.domain.events import MAX_BATCH, BrowserEvent, DictationOutcome, EventLog

router = APIRouter(tags=["events"])


def get_event_log(connection: HTTPConnection) -> EventLog | None:
    """None when the app runs without a database."""
    return getattr(connection.app.state, "events", None)


OptionalEvents = Annotated[EventLog | None, Depends(get_event_log)]


def record(
    events: EventLog | None,
    user: User | None,
    type_: str,
    *,
    document_id: UUID | None = None,
    **payload: Any,
) -> None:
    """Records an event of someone with an account; for a guest, or without a database, nothing."""
    if events is not None and user is not None:
        events.record(user.id, type_, document_id=document_id, **payload)


class DictationEvents:
    """The two events of a recording: one that started always ends."""

    def __init__(self, events: EventLog | None) -> None:
        self._events = events
        self._user: User | None = None
        self._start: StartMessage | None = None

    def started(self, user: User | None, start: StartMessage) -> None:
        self._user, self._start = user, start
        record(
            self._events,
            user,
            "dictation_started",
            document_id=start.document_id,
            level=int(start.level),
            saved=start.document_id is not None,
        )

    def ended(self, outcome: DictationOutcome, speech_ms: int) -> None:
        if self._start is None:
            return
        record(
            self._events,
            self._user,
            "dictation_ended",
            document_id=self._start.document_id,
            level=int(self._start.level),
            outcome=outcome,
            speech_ms=speech_ms,
        )


class EventIn(BaseModel):
    type: str = Field(max_length=64)
    document_id: UUID | None = None
    payload: dict[str, Any] = Field(default_factory=dict)
    age_ms: int = Field(default=0, ge=0)
    """How long ago it happened: events are sent a few at a time."""


class EventsIn(BaseModel):
    events: list[EventIn] = Field(min_length=1, max_length=MAX_BATCH)


class EventsOut(BaseModel):
    recorded: int
    """The others are not in the catalog, or name a document that is not the caller's."""


def require_event_log(
    events: OptionalEvents, verifier: Annotated[TokenVerifier | None, Depends(get_verifier)]
) -> EventLog:
    if events is None or verifier is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "events_off")
    return events


@router.post("/events")
async def post_events(
    body: EventsIn, events: Annotated[EventLog, Depends(require_event_log)], user: CurrentUser
) -> EventsOut:
    return EventsOut(
        recorded=await events.record_from_browser(
            user.id,
            [
                BrowserEvent(
                    e.type,
                    e.payload,
                    e.document_id,
                    timedelta(milliseconds=min(e.age_ms, 86_400_000)),
                )
                for e in body.events
            ],
        )
    )
