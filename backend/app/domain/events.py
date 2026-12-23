"""Usage events: what people with an account do, for the research, never what they write or say.

`CATALOG` is the whole list; docs/usage-events.md describes it, and a test keeps the two in step.
Every event is checked against it before it is written: an unknown type, an unknown field or a
wrong value is refused. Every field is a number, true or false, or a value of a short fixed list, so
no field can carry text (a test checks that for every payload).

To add one: a line in `CATALOG`, a row in the document, and a `record` where it happens (server) or
a `track` in the browser (frontend/src/features/events/track.ts).

Recording never gets in anyone's way: it happens after the answer, and a failure is only logged.
"""

import asyncio
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.core.db import Database
from app.core.logging import get_logger
from app.repositories import events as repo
from app.repositories.events import EventRow

log = get_logger(__name__)

LevelField = Annotated[int, Field(ge=1, le=3)]
Count = Annotated[int, Field(ge=0, le=1_000_000)]
Milliseconds = Annotated[int, Field(ge=0, le=86_400_000)]
DictationOutcome = Literal["stopped", "limit", "cancelled", "failed", "disconnected"]


class Payload(BaseModel):
    """Refuses fields it does not declare, and converts nothing."""

    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


class NoFields(Payload):
    pass


class AtLevel(Payload):
    level: LevelField


class DocumentSaved(Payload):
    level: LevelField
    levels: Annotated[int, Field(ge=0, le=3)]
    recordings: Count


class DictationStarted(Payload):
    level: LevelField
    saved: bool


class DictationEnded(Payload):
    level: LevelField
    outcome: DictationOutcome
    speech_ms: Milliseconds


class VersionGenerated(Payload):
    level: LevelField
    ok: bool
    latency_ms: Milliseconds
    chars_in: Count
    chars_out: Count


class Undone(Payload):
    change: Literal["recording", "clear"]


class Downloaded(Payload):
    level: LevelField
    format: Literal["txt", "docx"]


class ReadAloud(Payload):
    action: Literal["play", "pause", "resume", "stop"]
    level: LevelField
    rate: Annotated[float, Field(ge=0.25, le=4)]


@dataclass(frozen=True, slots=True)
class EventSpec:
    source: Literal["server", "browser"]
    payload: type[Payload] = NoFields


CATALOG: dict[str, EventSpec] = {
    "document_created": EventSpec("server"),
    "document_opened": EventSpec("server"),
    "document_saved": EventSpec("server", DocumentSaved),
    "document_deleted": EventSpec("server"),
    "dictation_started": EventSpec("server", DictationStarted),
    "dictation_ended": EventSpec("server", DictationEnded),
    "version_generated": EventSpec("server", VersionGenerated),
    "level_chosen": EventSpec("browser", AtLevel),
    "level_viewed": EventSpec("browser", AtLevel),
    "undo": EventSpec("browser", Undone),
    "clear": EventSpec("browser"),
    "text_copied": EventSpec("browser", AtLevel),
    "text_downloaded": EventSpec("browser", Downloaded),
    "read_aloud": EventSpec("browser", ReadAloud),
}

MAX_BATCH = 50
MAX_AGE = timedelta(minutes=10)
"""The browser sends events a little after they happen, and says how long after."""
MAX_WAITING = 500


class InvalidEvent(ValueError):
    """Not in the catalog. The message has names from the catalog only, never a value sent."""


def payload_fields() -> list[str]:
    return sorted({name for spec in CATALOG.values() for name in spec.payload.model_fields})


def check(type_: str, payload: dict[str, Any], *, source: Literal["server", "browser"]) -> Payload:
    """Raises InvalidEvent."""
    spec = CATALOG.get(type_)
    if spec is None or spec.source != source:
        raise InvalidEvent(f"not a {source} event")
    try:
        return spec.payload.model_validate(payload)
    except ValidationError:
        raise InvalidEvent(f"bad payload for {type_}") from None


@dataclass(frozen=True, slots=True)
class BrowserEvent:
    type: str
    payload: dict[str, Any] = field(default_factory=dict)
    document_id: UUID | None = None
    age: timedelta = timedelta()


class EventLog:
    def __init__(self, database: Database) -> None:
        self._db = database
        self._writing: set[asyncio.Task[None]] = set()

    def record(
        self, user_id: UUID, type_: str, *, document_id: UUID | None = None, **payload: Any
    ) -> None:
        """Records something the server saw happen, now, without making the caller wait."""
        try:
            checked = check(type_, payload, source="server")
        except InvalidEvent:
            log.exception("event_refused", event_type=type_)
            return
        if len(self._writing) >= MAX_WAITING:  # the database is not keeping up, or not there
            log.warning("event_dropped", event_type=type_)
            return
        row = EventRow(type_, document_id, checked.model_dump(mode="json"), datetime.now(UTC))
        task = asyncio.create_task(self._write(user_id, row))
        self._writing.add(task)
        task.add_done_callback(self._writing.discard)

    async def _write(self, user_id: UUID, row: EventRow) -> None:
        try:
            async with self._db.connection() as conn, conn.transaction():
                await repo.insert(conn, user_id, [row])
        except Exception as exc:
            log.warning("event_not_recorded", event_type=row.type, reason=type(exc).__name__)

    async def record_from_browser(self, user_id: UUID, events: Iterable[BrowserEvent]) -> int:
        """How many were written. The rest are not in the catalog, or are about a document that is
        not this person's."""
        now = datetime.now(UTC)
        rows = []
        for event in events:
            try:
                checked = check(event.type, event.payload, source="browser")
            except InvalidEvent as exc:
                log.info("event_refused", reason=str(exc))
                continue
            happened = now - max(timedelta(), min(event.age, MAX_AGE))
            rows.append(
                EventRow(event.type, event.document_id, checked.model_dump(mode="json"), happened)
            )
        if not rows:
            return 0
        async with self._db.connection() as conn, conn.transaction():
            return await repo.insert(conn, user_id, rows)

    async def drain(self) -> None:
        """Waits for the events still being written."""
        if self._writing:
            await asyncio.wait(set(self._writing), timeout=5)
