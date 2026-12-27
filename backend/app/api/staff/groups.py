"""Study groups: making them, their join codes, and who is in each."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.api.access import Examples, StaffMember, requires
from app.api.groups import Groups
from app.api.staff.study import Reader
from app.domain.group_types import Group, GroupNameTaken, GroupNotFound, ParticipantNotFound

router = APIRouter(prefix="/groups", tags=["staff"])

Manager = Annotated[StaffMember, Depends(requires("manage_groups"))]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
WholeCode = Annotated[
    str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[Pp]-[A-Za-z0-9]{8}$")
]


class GroupOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str
    join_code: str
    open: bool
    members: int
    created_at: datetime


class GroupsOut(BaseModel):
    groups: list[GroupOut]


class StayOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    participant_code: str
    joined_at: datetime
    left_at: datetime | None
    by_team: bool


class OpenedGroupOut(GroupOut):
    stays: list[StayOut]


class GroupIn(BaseModel):
    name: Name
    """Participants see it before they join: not the condition of the study."""
    description: Description = ""


class GroupChangeIn(BaseModel):
    name: Name | None = None
    description: Description | None = None
    open: bool | None = None


class ParticipantIn(BaseModel):
    code: WholeCode
    model_config = ConfigDict(extra="forbid")


class AddedOut(BaseModel):
    left: str | None = Field(description="The group they were in before, if any.")


def _refused(exc: Exception) -> HTTPException:
    match exc:
        case GroupNameTaken():
            return HTTPException(status.HTTP_409_CONFLICT, "name_taken")
        case ParticipantNotFound():
            return HTTPException(status.HTTP_404_NOT_FOUND, "participant_unknown")
        case _:
            return HTTPException(status.HTTP_404_NOT_FOUND, "not_found")


REFUSALS = (GroupNameTaken, GroupNotFound, ParticipantNotFound)


def _out(group: Group) -> GroupOut:
    return GroupOut.model_validate(group)


@router.get("")
async def list_groups(_member: Reader, groups: Groups, examples: Examples) -> GroupsOut:
    """All of them, for the filter too."""
    return GroupsOut(groups=[_out(g) for g in await groups.groups(examples=examples)])


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_group(body: GroupIn, member: Manager, groups: Groups) -> GroupOut:
    try:
        return _out(await groups.create(member.id, name=body.name, description=body.description))
    except REFUSALS as exc:
        raise _refused(exc) from exc


@router.get("/{group_id}")
async def open_group(
    group_id: UUID, _member: Reader, groups: Groups, examples: Examples
) -> OpenedGroupOut:
    try:
        opened = await groups.open(group_id, examples=examples)
    except REFUSALS as exc:
        raise _refused(exc) from exc
    return OpenedGroupOut(
        **_out(opened.group).model_dump(),
        stays=[StayOut.model_validate(s) for s in opened.stays],
    )


@router.patch("/{group_id}")
async def change_group(
    group_id: UUID, body: GroupChangeIn, _member: Manager, groups: Groups
) -> GroupOut:
    try:
        return _out(
            await groups.change(
                group_id, name=body.name, description=body.description, open_=body.open
            )
        )
    except REFUSALS as exc:
        raise _refused(exc) from exc


@router.post("/{group_id}/code")
async def change_code(group_id: UUID, _member: Manager, groups: Groups) -> GroupOut:
    """A new join code. The old one stops working."""
    try:
        return _out(await groups.change(group_id, another_code=True))
    except REFUSALS as exc:
        raise _refused(exc) from exc


@router.post("/{group_id}/participants")
async def add_participant(
    group_id: UUID, body: ParticipantIn, member: Manager, groups: Groups
) -> AddedOut:
    """Goes into the access log. Someone in another group leaves it."""
    try:
        return AddedOut(left=await groups.add(member.id, group_id, body.code))
    except REFUSALS as exc:
        raise _refused(exc) from exc


@router.delete("/{group_id}/participants/{code}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_participant(group_id: UUID, code: str, member: Manager, groups: Groups) -> None:
    """Goes into the access log. What they recorded meanwhile stays in the group."""
    try:
        await groups.remove(member.id, group_id, code.upper())
    except REFUSALS as exc:
        raise _refused(exc) from exc
