"""Types of the documents feature, shared by the domain and the repository."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from uuid import UUID

Level = int  # 1, 2 or 3 (EditLevel); plain int here to keep the domain free of the LLM types


@dataclass(frozen=True, slots=True)
class DocumentSummary:
    id: UUID
    title: str
    language: str
    level: Level
    levels: list[Level]
    revision: int
    created_at: datetime
    updated_at: datetime
    preview: str
    """Start of the edited text at the document's level (or of the transcript)."""
    segment_count: int


@dataclass(frozen=True, slots=True)
class Segment:
    id: UUID
    position: int
    raw_transcript: str
    level: Level
    language: str
    incomplete: bool
    texts: dict[Level, str]
    created_at: datetime


@dataclass(frozen=True, slots=True)
class Document:
    summary: DocumentSummary
    segments: list[Segment]


@dataclass(frozen=True, slots=True)
class MadeBy:
    """The model and prompt that made a text."""

    model: str
    prompt_version: str


@dataclass(frozen=True, slots=True)
class SegmentContent:
    """A segment as the writing screen sends it."""

    id: UUID
    raw_transcript: str
    level: Level
    incomplete: bool
    texts: Mapping[Level, str]
    made_by: Mapping[Level, MadeBy] = field(default_factory=dict)
    """What made each text, when the browser knows. It is believed as it comes."""
    language: str | None = None
    """The language spoken; None = the document's."""


@dataclass(frozen=True, slots=True)
class Content:
    """The whole state of a document as the writing screen shows it."""

    revision: int
    """The revision the screen last saw; the save is refused if the document moved on."""
    level: Level
    levels: Sequence[Level]
    segments: Sequence[SegmentContent]


@dataclass(frozen=True, slots=True)
class DictatedSegment:
    """What a dictation session produced, written once when the recording stops."""

    id: UUID
    raw_transcript: str
    ai_text: str | None
    text: str
    """The text at `level` the person sees: the AI text, or the transcript if there is none."""
    level: Level
    style: str | None
    language: str
    asr_model: str | None
    llm_model: str | None
    prompt_version: str | None
    speech_duration_ms: int | None
    llm_latency_ms: int | None


@dataclass(frozen=True, slots=True)
class Saved:
    revision: int
    updated_at: datetime
    position: int | None = field(default=None)


class DocumentNotFound(Exception):
    """No such document for this person (it may exist for someone else: same answer)."""


class DocumentLimit(Exception):
    """The person already has as many documents as an account may hold."""


class RevisionConflict(Exception):
    """The document changed since the revision the caller saw (another tab or device)."""

    def __init__(self, current: int) -> None:
        super().__init__(f"document is at revision {current}")
        self.current = current


class SegmentConflict(Exception):
    """A segment id in the save belongs to another document."""
