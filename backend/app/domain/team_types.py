"""Types of the research team, shared by the domain and the repository."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from uuid import UUID

from app.domain.roles import Role

StaffRole = Literal["researcher", "admin"]
"""The roles a member can be changed to on the site."""

InviteRole = Literal["researcher", "admin", "developer"]
"""The roles an invitation can give."""

InviteProblem = Literal["invite_unknown", "invite_used", "invite_expired", "invite_cancelled"]


@dataclass(frozen=True, slots=True)
class Member:
    id: UUID
    name: str | None
    """None for someone given their role by hand without a name."""
    role: Role
    last_sign_in: datetime | None = None
    """None also when the accounts are not in this database."""


@dataclass(frozen=True, slots=True)
class Invite:
    id: UUID
    role: InviteRole
    name: str
    created_by: str | None
    """The name of the administrator who made it."""
    created_at: datetime
    expires_at: datetime
    expired: bool
    cancelled: bool
    accepted_by: UUID | None
    accepted: bool


class InviteRefused(Exception):
    def __init__(self, problem: InviteProblem) -> None:
        super().__init__(problem)
        self.problem: InviteProblem = problem


class AlreadyOnTeam(Exception):
    """The invitation is kept: their role changes on the Team screen."""


class MemberNotFound(Exception):
    pass


class LastAdministrator(Exception):
    """Someone always has to be able to manage the team."""


class RoleSetByHand(Exception):
    """A developer is removed only by a developer, and otherwise changed by scripts/set_role.py."""


class NotAllowed(Exception):
    """The caller lost the permission while asking."""
