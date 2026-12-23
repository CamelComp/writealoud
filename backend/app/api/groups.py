"""The caller's study group: which one they are in, and joining with a code from the team.

A code that is wrong, old or of a closed group always gets the same answer. Joining gives access to
nothing.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.access import require_database
from app.core.auth import CurrentUser
from app.core.db import Database
from app.domain.group_types import CodeRefused, OnTheTeam, TooManyTries
from app.domain.groups import GroupStore

router = APIRouter(prefix="/groups", tags=["me"])


def get_groups(database: Annotated[Database, Depends(require_database)]) -> GroupStore:
    return GroupStore(database)


Groups = Annotated[GroupStore, Depends(get_groups)]


class MyGroupOut(BaseModel):
    group: str | None


class CodeIn(BaseModel):
    code: str = Field(min_length=1, max_length=40)
    """In the body, so it does not reach the access logs."""


class JoiningOut(BaseModel):
    group: str
    leaves: str | None
    """The group they are in now, if any."""


@router.get("/mine")
async def my_group(user: CurrentUser, groups: Groups) -> MyGroupOut:
    return MyGroupOut(group=await groups.mine(user.id))


async def _join(groups: GroupStore, user: CurrentUser, code: str, confirmed: bool) -> JoiningOut:
    try:
        joining = await groups.join(user.id, code, confirmed=confirmed)
    except CodeRefused as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "code_refused") from exc
    except TooManyTries as exc:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_tries") from exc
    except OnTheTeam as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, "on_the_team") from exc
    return JoiningOut(group=joining.group, leaves=joining.leaves)


@router.post("/check")
async def check_code(body: CodeIn, user: CurrentUser, groups: Groups) -> JoiningOut:
    """What joining would do. Changes nothing."""
    return await _join(groups, user, body.code, confirmed=False)


@router.post("/join")
async def join_group(body: CodeIn, user: CurrentUser, groups: Groups) -> JoiningOut:
    return await _join(groups, user, body.code, confirmed=True)
