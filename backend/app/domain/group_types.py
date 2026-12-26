"""Types of the study groups."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID


@dataclass(frozen=True, slots=True)
class Group:
    id: UUID
    name: str
    """Participants see it before they join."""
    description: str
    """For the team only."""
    join_code: str
    open: bool
    """Whether the code works."""
    members: int
    """Participants in it now."""
    created_at: datetime


@dataclass(frozen=True, slots=True)
class Stay:
    """Someone's time in a group."""

    participant_code: str
    joined_at: datetime
    left_at: datetime | None
    by_team: bool


@dataclass(frozen=True, slots=True)
class OpenedGroup:
    group: Group
    stays: Sequence[Stay]


@dataclass(frozen=True, slots=True)
class Joining:
    """What joining with a code does, or did."""

    group: str
    leaves: str | None
    """The group they are in now, which they leave. The same name when it is the same group."""


class GroupNotFound(Exception):
    pass


class GroupNameTaken(Exception):
    pass


class CodeRefused(Exception):
    """The code does not work. A closed group and one that never existed are not told apart."""


class TooManyTries(Exception):
    pass


class OnTheTeam(Exception):
    """People on the research team are not participants."""


class ParticipantNotFound(Exception):
    pass
