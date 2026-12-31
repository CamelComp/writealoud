"""The research team: members, roles and invitations. Administrators only."""

from datetime import datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.api.access import CurrentAdmin, require_database
from app.core.db import Database
from app.core.logging import get_logger
from app.domain.roles import Role
from app.domain.team import (
    Invite,
    InviteRefused,
    InviteRole,
    LastAdministrator,
    MemberNotFound,
    NotAllowed,
    RoleSetByHand,
    StaffRole,
    TeamStore,
)

router = APIRouter(prefix="/team", tags=["staff"])
log = get_logger(__name__)

DEFAULT_DAYS = 7
MAX_DAYS = 30


def get_team(database: Annotated[Database, Depends(require_database)]) -> TeamStore:
    return TeamStore(database)


Team = Annotated[TeamStore, Depends(get_team)]


class MemberOut(BaseModel):
    id: UUID
    name: str | None
    role: Role
    you: bool
    last_sign_in: datetime | None


class InviteOut(BaseModel):
    id: UUID
    name: str
    role: InviteRole
    created_by: str | None
    created_at: datetime
    expires_at: datetime
    expired: bool

    @classmethod
    def of(cls, i: Invite) -> "InviteOut":
        return cls(
            id=i.id,
            name=i.name,
            role=i.role,
            created_by=i.created_by,
            created_at=i.created_at,
            expires_at=i.expires_at,
            expired=i.expired,
        )


class NewInviteOut(InviteOut):
    secret: str
    """Goes into the link, after the #. Shown only now: the server keeps its hash."""


class TeamOut(BaseModel):
    members: list[MemberOut]
    invites: list[InviteOut]
    """Not accepted and not cancelled."""


class InviteIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=80)
    """To recognize the person, such as "Research assistant 1"."""
    role: InviteRole
    days: int = Field(default=DEFAULT_DAYS, ge=1, le=MAX_DAYS)


class RoleIn(BaseModel):
    role: StaffRole


def _refused(exc: Exception) -> HTTPException:
    match exc:
        case NotAllowed():
            return HTTPException(status.HTTP_403_FORBIDDEN, "forbidden")
        case LastAdministrator():
            return HTTPException(status.HTTP_409_CONFLICT, "last_admin")
        case RoleSetByHand():
            return HTTPException(status.HTTP_409_CONFLICT, "role_set_by_hand")
        case InviteRefused(problem="invite_used"):
            return HTTPException(status.HTTP_409_CONFLICT, "invite_used")
        case _:
            return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


REFUSALS = (NotAllowed, LastAdministrator, RoleSetByHand, InviteRefused, MemberNotFound)


@router.get("")
async def get_members(member: CurrentAdmin, team: Team) -> TeamOut:
    return TeamOut(
        members=[
            MemberOut(
                id=m.id,
                name=m.name,
                role=m.role,
                you=m.id == member.id,
                last_sign_in=m.last_sign_in,
            )
            for m in await team.members()
        ],
        invites=[InviteOut.of(i) for i in await team.open_invites()],
    )


@router.post("/invites", status_code=status.HTTP_201_CREATED)
async def create_invite(body: InviteIn, member: CurrentAdmin, team: Team) -> NewInviteOut:
    try:
        invite, secret = await team.invite(
            member.id, role=body.role, name=body.name, valid_for=timedelta(days=body.days)
        )
    except REFUSALS as exc:
        raise _refused(exc) from exc
    log.info("staff_invite_created", invite_id=str(invite.id), role=invite.role)
    return NewInviteOut(**InviteOut.of(invite).model_dump(), secret=secret)


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_invite(invite_id: UUID, member: CurrentAdmin, team: Team) -> None:
    try:
        await team.cancel_invite(member.id, invite_id)
    except REFUSALS as exc:
        raise _refused(exc) from exc


@router.patch("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def change_role(member_id: UUID, body: RoleIn, member: CurrentAdmin, team: Team) -> None:
    await _change(team, member.id, member_id, body.role)


@router.delete("/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(member_id: UUID, member: CurrentAdmin, team: Team) -> None:
    """They become a participant again and keep their documents."""
    await _change(team, member.id, member_id, "participant")


async def _change(team: TeamStore, actor: UUID, member_id: UUID, role: Role) -> None:
    try:
        await team.change_role(actor, member_id, role)
    except REFUSALS as exc:
        raise _refused(exc) from exc
    log.info("staff_role_changed", member_id=str(member_id), role=role)
