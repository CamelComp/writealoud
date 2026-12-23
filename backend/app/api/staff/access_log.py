"""GET /staff/access-log: what the team did with people's data and roles. Administrators only."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.api.access import StaffMember, require_database, requires
from app.core.db import Database
from app.domain.access_log import AccessLog, Action

router = APIRouter(prefix="/access-log", tags=["staff"])

PAGE = 50


class EntryOut(BaseModel):
    id: int
    created_at: datetime
    actor_name: str | None
    by_hand: bool
    """Made with scripts/set_role.py, not on the site."""
    action: str
    participant_code: str | None
    document_id: UUID | None
    subject_name: str | None
    details: dict[str, str | int | bool | None]


class AccessLogOut(BaseModel):
    entries: list[EntryOut]
    next_before: int | None
    """`before` for the next page; null on the last one."""


@router.get("")
async def read_access_log(
    _member: Annotated[StaffMember, Depends(requires("view_access_log"))],
    database: Annotated[Database, Depends(require_database)],
    before: Annotated[int | None, Query(ge=1, le=2**62)] = None,
    action: Action | None = None,
) -> AccessLogOut:
    """Newest first."""
    # One more than shown, to know whether there is another page.
    found = await AccessLog(database).read(before=before, limit=PAGE + 1, action=action)
    return AccessLogOut(
        entries=[
            EntryOut(
                id=e.id,
                created_at=e.created_at,
                actor_name=e.actor_name,
                by_hand=e.by_hand,
                action=e.action,
                participant_code=e.participant_code,
                document_id=e.document_id,
                subject_name=e.subject_name,
                details=dict(e.details),
            )
            for e in found[:PAGE]
        ],
        next_before=found[PAGE - 1].id if len(found) > PAGE else None,
    )
