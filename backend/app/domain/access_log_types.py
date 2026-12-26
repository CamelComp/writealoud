"""Types of the access log, shared by the domain and the repository."""

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from typing import Literal
from uuid import UUID

Action = Literal[
    "invite_created",
    "invite_cancelled",
    "invite_accepted",
    "role_changed",
    "document_opened",
    "document_recovered",
    "data_exported",
    "participant_added",
    "participant_removed",
]


@dataclass(frozen=True, slots=True)
class Entry:
    action: Action
    actor_id: UUID | None
    """None = changed by hand, with scripts/set_role.py."""
    participant_code: str | None = None
    document_id: UUID | None = None
    subject_name: str | None = None
    """The member or invitation it is about."""
    details: Mapping[str, str | int | bool | None] = field(default_factory=dict)
    """Roles, counts and fixed values. Never text a participant wrote."""


@dataclass(frozen=True, slots=True)
class LoggedEntry:
    id: int
    created_at: datetime
    actor_name: str | None
    by_hand: bool
    action: str
    participant_code: str | None
    document_id: UUID | None
    subject_name: str | None
    details: Mapping[str, str | int | bool | None]
