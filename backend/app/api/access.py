"""Who may do what: the caller's role, read from the database on every request.

    async def route(member: CurrentStaff): ...                     # anyone on the research team
    async def route(member: CurrentAdmin): ...                     # administrators
    async def route(member: Annotated[StaffMember, Depends(requires("view_costs"))]): ...

401 without an account, 403 `forbidden` for anyone the role table (`app/domain/roles.py`) does not
allow, 404 `staff_off` on a server without sign-in or without a database. Someone who loses their
role loses access on their next request. The role never comes from the browser, the token or its
`user_metadata`, which people can edit themselves.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, Query, status
from starlette.requests import HTTPConnection

from app.core.auth import CurrentUser, TokenVerifier, User, get_verifier
from app.core.db import Database
from app.domain.profiles import ProfileStore
from app.domain.roles import STAFF_ROLES, WITHOUT_ACCOUNTS, Permission, Role, may


def get_database(connection: HTTPConnection) -> Database | None:
    """The database, or None when the app runs without one."""
    return getattr(connection.app.state, "database", None)


def get_profiles(
    database: Annotated[Database | None, Depends(get_database)],
    verifier: Annotated[TokenVerifier | None, Depends(get_verifier)],
) -> ProfileStore | None:
    """None when this server keeps no accounts: it needs both sign-in and a database."""
    return ProfileStore(database) if database and verifier else None


def require_database(
    database: Annotated[Database | None, Depends(get_database)],
    verifier: Annotated[TokenVerifier | None, Depends(get_verifier)],
) -> Database:
    """For the stores of routes that need accounts."""
    if database is None or verifier is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "staff_off")
    return database


OptionalProfiles = Annotated[ProfileStore | None, Depends(get_profiles)]


@dataclass(frozen=True, slots=True)
class StaffMember:
    id: UUID
    role: Role


def _forbidden() -> HTTPException:
    return HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")


async def current_staff(
    database: Annotated[Database, Depends(require_database)], user: CurrentUser
) -> StaffMember:
    role = await ProfileStore(database).role_of(user.id)
    if role not in STAFF_ROLES:
        raise _forbidden()
    return StaffMember(id=user.id, role=role)


CurrentStaff = Annotated[StaffMember, Depends(current_staff)]


def requires(permission: Permission) -> Callable[[StaffMember], Awaitable[StaffMember]]:
    """A dependency that lets in only the roles with `permission`."""

    async def allowed(member: CurrentStaff) -> StaffMember:
        if not may(member.role, permission):
            raise _forbidden()
        return member

    return allowed


def read_examples(member: CurrentStaff, examples: Annotated[bool, Query()] = False) -> bool:
    """Whether to answer with the invented study instead of the real one. Only routes that read
    take it, so the invented one cannot be changed from the site."""
    if examples and not may(member.role, "see_examples"):
        raise _forbidden()
    return examples


Examples = Annotated[bool, Depends(read_examples)]


# Whoever manages the team: an administrator or a developer.
CurrentAdmin = Annotated[StaffMember, Depends(requires("manage_team"))]


async def may_choose_providers(profiles: ProfileStore | None, user: User | None) -> bool:
    """Whether the caller may ask for a speech recognition or text editing service by name."""
    if profiles is None:
        return "choose_providers" in WITHOUT_ACCOUNTS
    return user is not None and may(await profiles.role_of(user.id), "choose_providers")
