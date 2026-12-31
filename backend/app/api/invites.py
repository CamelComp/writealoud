"""Accepting an invitation to the research team. For anyone with an account who has the link.

The secret travels in the body, never in an address, so it does not reach the access logs. It has
256 random bits: there is nothing to guess, so saying why a link does not work gives nothing away.
"""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.access import require_database
from app.core.auth import CurrentUser
from app.core.db import Database
from app.core.logging import get_logger
from app.domain.roles import Role
from app.domain.team import AlreadyOnTeam, InviteRefused, InviteRole, TeamStore

router = APIRouter(prefix="/invites", tags=["me"])
log = get_logger(__name__)


class SecretIn(BaseModel):
    secret: str = Field(min_length=1, max_length=200)


class InviteOut(BaseModel):
    name: str
    role: InviteRole
    expires_at: datetime
    has_documents: bool
    """The caller has texts, which would leave the study's data."""


class AcceptedOut(BaseModel):
    role: Role


def _refused(exc: InviteRefused | AlreadyOnTeam) -> HTTPException:
    if isinstance(exc, AlreadyOnTeam):
        return HTTPException(status.HTTP_409_CONFLICT, "already_on_team")
    code = 404 if exc.problem == "invite_unknown" else 409
    return HTTPException(code, exc.problem)


@router.post("/check")
async def check_invite(
    body: SecretIn, user: CurrentUser, database: Annotated[Database, Depends(require_database)]
) -> InviteOut:
    """What accepting would do. Changes nothing."""
    try:
        invite, has_documents = await TeamStore(database).look_at_invite(user.id, body.secret)
    except (InviteRefused, AlreadyOnTeam) as exc:
        raise _refused(exc) from exc
    return InviteOut(
        name=invite.name,
        role=invite.role,
        expires_at=invite.expires_at,
        has_documents=has_documents,
    )


@router.post("/accept")
async def accept_invite(
    body: SecretIn, user: CurrentUser, database: Annotated[Database, Depends(require_database)]
) -> AcceptedOut:
    try:
        role = await TeamStore(database).accept_invite(user.id, body.secret)
    except (InviteRefused, AlreadyOnTeam) as exc:
        raise _refused(exc) from exc
    log.info("staff_invite_accepted", user_id=str(user.id), role=role)
    return AcceptedOut(role=role)
