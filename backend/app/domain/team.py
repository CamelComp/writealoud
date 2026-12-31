"""The research team: invitations, roles and leaving.

- An administrator makes an invitation and sends the link themselves; the app sends no e-mail. The
  link's secret is returned once and only its hash is kept.
- Whoever accepts gets the role and stops counting as a participant. Leaving the team makes them a
  participant again, with their documents.
- There is always someone who can manage the team, an administrator or a developer: the last one
  cannot leave or be demoted. Every change of role waits for the same lock, so two at once are
  checked one after the other.
- A developer joins by invitation like anyone else, and only another developer may remove them.
  Only scripts/set_role.py turns that role into another one of the team, or the other way round.
- Whoever can no longer manage the team takes their open invitations with them, so nobody can come
  back in through a link they kept.
"""

import hashlib
import secrets
from datetime import timedelta
from uuid import UUID

from app.core.db import Database
from app.domain.access_log_types import Entry
from app.domain.roles import STAFF_ROLES, TEAM_MANAGERS, Role, may
from app.domain.team_types import (
    AlreadyOnTeam,
    Invite,
    InviteRefused,
    InviteRole,
    LastAdministrator,
    Member,
    MemberNotFound,
    NotAllowed,
    RoleSetByHand,
    StaffRole,
)
from app.repositories import access_log
from app.repositories import team as repo
from app.repositories.profiles import role_of

__all__ = [
    "AlreadyOnTeam",
    "Invite",
    "InviteRefused",
    "InviteRole",
    "LastAdministrator",
    "Member",
    "MemberNotFound",
    "NotAllowed",
    "RoleSetByHand",
    "StaffRole",
    "TeamStore",
]


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def _check(invite: Invite | None) -> Invite:
    if invite is None:
        raise InviteRefused("invite_unknown")
    if invite.accepted:
        raise InviteRefused("invite_used")
    if invite.cancelled:
        raise InviteRefused("invite_cancelled")
    if invite.expired:
        raise InviteRefused("invite_expired")
    return invite


class TeamStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def members(self) -> list[Member]:
        async with self._db.connection() as conn:
            return await repo.members(conn)

    async def open_invites(self) -> list[Invite]:
        """Not accepted and not cancelled, the expired ones included."""
        async with self._db.connection() as conn:
            return await repo.open_invites(conn)

    # --- invitations ----------------------------------------------------------------------

    async def invite(
        self, actor: UUID, *, role: InviteRole, name: str, valid_for: timedelta
    ) -> tuple[Invite, str]:
        """The invitation and its secret, which cannot be had again."""
        secret = secrets.token_urlsafe(32)
        async with self._db.connection() as conn, conn.transaction():
            await self._lock(conn, actor)
            invite = await repo.create_invite(
                conn, secret_hash=_hash(secret), role=role, name=name, by=actor, ttl=valid_for
            )
            await access_log.append(
                conn, Entry("invite_created", actor, subject_name=name, details={"role": role})
            )
        return invite, secret

    async def cancel_invite(self, actor: UUID, invite_id: UUID) -> None:
        async with self._db.connection() as conn, conn.transaction():
            await self._lock(conn, actor)
            invite = await repo.lock_invite(conn, invite_id=invite_id)
            if invite is None:
                raise InviteRefused("invite_unknown")
            if invite.accepted:
                raise InviteRefused("invite_used")
            if invite.cancelled:
                return
            await repo.cancel_invite(conn, invite_id)
            await access_log.append(
                conn,
                Entry(
                    "invite_cancelled",
                    actor,
                    subject_name=invite.name,
                    details={"role": invite.role},
                ),
            )

    async def look_at_invite(self, user_id: UUID, secret: str) -> tuple[Invite, bool]:
        """What accepting would do, and whether the person has texts that would leave the study.
        Raises InviteRefused or AlreadyOnTeam."""
        async with self._db.connection() as conn:
            invite = _check(await repo.find_invite(conn, _hash(secret)))
            if await role_of(conn, user_id) in STAFF_ROLES:
                raise AlreadyOnTeam
            return invite, await repo.has_documents(conn, user_id)

    async def accept_invite(self, user_id: UUID, secret: str) -> Role:
        """Raises InviteRefused or AlreadyOnTeam. Accepting twice in a row is the same as once."""
        async with self._db.connection() as conn, conn.transaction():
            await repo.lock_team(conn)
            invite = await repo.lock_invite(conn, secret_hash=_hash(secret))
            now = await role_of(conn, user_id)
            if invite and invite.accepted_by == user_id and now == invite.role:
                return now
            invite = _check(invite)
            if now in STAFF_ROLES:
                raise AlreadyOnTeam
            await repo.set_role(conn, user_id, invite.role, name=invite.name)
            await repo.mark_accepted(conn, invite.id, user_id)
            await access_log.append(
                conn,
                Entry(
                    "invite_accepted",
                    user_id,
                    subject_name=invite.name,
                    details={"role": invite.role},
                ),
            )
        return invite.role

    # --- roles ----------------------------------------------------------------------------

    async def change_role(self, actor: UUID, member_id: UUID, role: Role) -> None:
        """`participant` = leaves the team. Raises MemberNotFound, RoleSetByHand,
        LastAdministrator."""
        async with self._db.connection() as conn, conn.transaction():
            await self._lock(conn, actor)
            before = await role_of(conn, member_id)
            if before not in STAFF_ROLES:
                raise MemberNotFound
            if before == "developer" and not (
                role == "participant" and await role_of(conn, actor) == "developer"
            ):
                raise RoleSetByHand
            await self._set_role(conn, actor, member_id, role, name=None)

    async def set_role_by_hand(self, user_id: UUID, role: Role, *, name: str | None) -> None:
        """For scripts/set_role.py: whoever can reach the database. Creates the profile if there is
        none. Raises LastAdministrator."""
        async with self._db.connection() as conn, conn.transaction():
            await repo.lock_team(conn)
            await self._set_role(conn, None, user_id, role, name=name)

    async def _set_role(
        self, conn: repo.Connection, actor: UUID | None, person: UUID, role: Role, name: str | None
    ) -> None:
        before = await role_of(conn, person) or "participant"
        if before in TEAM_MANAGERS and role not in TEAM_MANAGERS:
            if await repo.count_managers(conn) <= 1:
                raise LastAdministrator
            await repo.cancel_invites_of(conn, person)
        await repo.set_role(conn, person, role, name=name)
        if before != role:
            await access_log.append(
                conn,
                Entry(
                    "role_changed",
                    actor,
                    subject_name=await repo.name_of(conn, person),
                    details={"from": before, "to": role},
                ),
            )

    async def _lock(self, conn: repo.Connection, actor: UUID) -> None:
        """One change to the team at a time, by someone who may still make it."""
        await repo.lock_team(conn)
        if not may(await role_of(conn, actor) or "participant", "manage_team"):
            raise NotAllowed
