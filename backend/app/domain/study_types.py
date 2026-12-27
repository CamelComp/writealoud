"""Types of the study: what the research team reads about participants."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from uuid import UUID

Level = int


@dataclass(frozen=True, slots=True)
class Filters:
    """What part of the study to look at. The same on every screen."""

    participant: str | None = None
    """A participant code, or part of one."""
    since: datetime | None = None
    until: datetime | None = None
    """Recordings made from `since` on and before `until`."""
    level: Level | None = None
    """Only documents that have a version at this level."""
    group: UUID | None = None
    """Only what was recorded while its author was in this study group."""
    examples: bool = False
    """The invented study (scripts/seed_demo.py) instead of the real one. Never both."""


ParticipantSort = Literal["code", "first", "last", "documents", "recordings", "speech"]
DocumentSort = Literal["code", "created", "last", "recordings", "speech", "slowest"]


@dataclass(frozen=True, slots=True)
class Page:
    limit: int
    offset: int
    descending: bool


@dataclass(frozen=True, slots=True)
class Participant:
    """A participant, counting only the recordings the filters let through."""

    code: str
    group: str | None
    """The study group they are in now."""
    first_recording_at: datetime | None
    last_recording_at: datetime | None
    documents: int
    recordings: int
    speech_ms: int
    untimed: int
    """Recordings whose duration is not known: they are missing from `speech_ms`."""
    levels: Sequence[Level]


@dataclass(frozen=True, slots=True)
class StudyDocument:
    """A document as listed: its title, but nothing of its text."""

    id: UUID
    participant_code: str
    title: str
    created_at: datetime
    last_recording_at: datetime
    recordings: int
    speech_ms: int
    untimed: int
    levels: Sequence[Level]
    slowest_edit_ms: int | None
    """The longest the AI took with one of the recordings."""
    has_manual_edit: bool


@dataclass(frozen=True, slots=True)
class Recording:
    id: UUID
    position: int
    created_at: datetime
    level: Level
    """The level it was recorded at."""
    style: str | None
    language: str
    incomplete: bool
    raw_transcript: str
    ai_text: str | None
    """What the AI gave when the recording ended, at `level`. Never rewritten."""
    texts: Mapping[Level, str]
    """The text now at each level: made again, or edited by an undo, it replaces the one before."""
    made_by: Mapping[Level, tuple[str, str]]
    """Model and prompt version of the text now at each level, where known."""
    asr_model: str | None
    llm_model: str | None
    prompt_version: str | None
    speech_ms: int | None
    asr_latency_ms: int | None
    llm_latency_ms: int | None


@dataclass(frozen=True, slots=True)
class OpenedDocument:
    id: UUID
    participant_code: str
    title: str
    language: str
    level: Level
    """The one on the participant's screen at the last save."""
    levels: Sequence[Level]
    created_at: datetime
    updated_at: datetime
    edited_text: str | None
    recordings: Sequence[Recording]


@dataclass(frozen=True, slots=True)
class DeletedDocument:
    id: UUID
    participant_code: str
    title: str
    created_at: datetime
    deleted_at: datetime
    erased_at: datetime
    """When the backend may erase it for good."""
    recordings: int
    speech_ms: int


class NotInStudy(Exception):
    """No such participant's document: missing, in the trash, or of someone on the team."""
