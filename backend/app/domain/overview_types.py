"""Types of the study's overview."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID

from app.domain.study_types import Level


@dataclass(frozen=True, slots=True)
class Totals:
    participants: int
    documents: int
    recordings: int
    speech_ms: int
    untimed: int


@dataclass(frozen=True, slots=True)
class Day:
    """A day, or the week that starts on it."""

    start: date
    recordings: int
    participants: int
    speech_ms: int


@dataclass(frozen=True, slots=True)
class LevelUse:
    level: Level
    recorded: int
    """Recordings made at this level."""
    versions: int
    """Recordings that have a text at this level, whenever it was made."""
    participants: int
    """Who has a text at this level."""


@dataclass(frozen=True, slots=True)
class Spread:
    """The middle of a sample. The values are None when the sample is too small to say."""

    level: Level
    sample: int
    median: float | None
    low: float | None = None
    high: float | None = None


@dataclass(frozen=True, slots=True)
class GroupNumbers:
    """One study group beside the others. Someone who changed group is in both, each with what they
    recorded while in it."""

    id: UUID | None
    """None = recorded while in no group."""
    name: str | None
    totals: Totals
    recordings_each: float | None
    """Median of the participants."""
    kept: Sequence[Spread]
    editing_ms: float | None
    """Median of the recordings."""


@dataclass(frozen=True, slots=True)
class Overview:
    totals: Totals
    days: Sequence[Day]
    by_week: bool
    levels: Sequence[LevelUse]
    kept: Sequence[Spread]
    """Share of the words kept: each participant's own, then the median of participants, with the
    first and third quartiles."""
    editing_ms: Sequence[Spread]
    """How long the AI took: the median recording, and the 95th percentile as `high`."""
    groups: Sequence[GroupNumbers]
    """Empty when nobody is in a group, or when the filters choose one."""
    outcomes: Mapping[str, int]
    """How recordings ended, from the usage events."""
    uncounted: int
    """Texts not in `kept` yet, because their words are still being counted."""


@dataclass(frozen=True, slots=True)
class Dictation:
    """A recording's end, from the usage events."""

    ended_at: datetime
    participant_code: str
    document_id: UUID | None
    level: Level
    outcome: str
    speech_ms: int
