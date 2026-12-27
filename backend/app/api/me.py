"""GET /me: the caller's role and what they may do, for the site to know what to show.

Showing or hiding is a convenience: every route checks the permission again. Guests and servers
without accounts get an answer, not an error, and asking never creates a profile.
"""

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.access import OptionalProfiles
from app.core.auth import OptionalUser
from app.domain.roles import GUEST, PERMISSIONS, WITHOUT_ACCOUNTS, Permission, Role, views_of

router = APIRouter(tags=["me"])


class View(BaseModel):
    role: Role
    permissions: list[Permission]


class MeOut(BaseModel):
    signed_in: bool
    accounts: bool
    """Whether this server keeps accounts (it needs both sign-in and a database)."""
    role: Role | None
    """Null for a guest, and for everyone on a server without accounts."""
    permissions: list[Permission]
    views: list[View]
    """The profiles whose view of the site they may take. It changes nothing they may do."""


@router.get(
    "/me",
    responses={
        401: {"description": "The token sent is not valid"},
        503: {"description": "The database or the sign-in cannot be reached"},
    },
)
async def me(user: OptionalUser, profiles: OptionalProfiles) -> MeOut:
    role: Role | None = None
    if profiles is None:
        permissions = WITHOUT_ACCOUNTS
    elif user is None:
        permissions = GUEST
    else:
        role = await profiles.role_of(user.id)
        permissions = PERMISSIONS[role]
    return MeOut(
        signed_in=user is not None,
        accounts=profiles is not None,
        role=role,
        permissions=sorted(permissions),
        views=[
            View(role=below, permissions=sorted(PERMISSIONS[below]))
            for below in (views_of(role) if role else [])
        ],
    )
