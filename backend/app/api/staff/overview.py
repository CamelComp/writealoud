"""GET /staff/overview: the study at a glance. GET /staff/dictations: how recordings ended."""

from datetime import date, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.api.access import require_database
from app.api.staff.study import PAGE, OnePage, Reader, StudyFilters
from app.core.db import Database
from app.domain.events import DictationOutcome
from app.domain.overview import OverviewStore, UnknownTimeZone
from app.domain.overview_types import Spread

router = APIRouter(tags=["staff"])


def get_overview(database: Annotated[Database, Depends(require_database)]) -> OverviewStore:
    return OverviewStore(database)


Overviews = Annotated[OverviewStore, Depends(get_overview)]


TimeZone = Annotated[str, Query(pattern=r"^[A-Za-z0-9_+/-]{1,64}$")]
"""The time zone days begin in, such as `America/Toronto`."""


class TotalsOut(BaseModel):
    participants: int
    documents: int
    recordings: int
    speech_ms: int
    untimed: int


class DayOut(BaseModel):
    start: date
    recordings: int
    participants: int
    speech_ms: int


class LevelUseOut(BaseModel):
    level: int
    recorded: int
    versions: int
    participants: int


class SpreadOut(BaseModel):
    level: int
    sample: int
    median: float | None
    low: float | None
    high: float | None

    @classmethod
    def of(cls, s: Spread) -> "SpreadOut":
        return cls(level=s.level, sample=s.sample, median=s.median, low=s.low, high=s.high)


class OverviewOut(BaseModel):
    totals: TotalsOut
    days: list[DayOut]
    by_week: bool
    """Each entry of `days` is a week, named by its Monday."""
    levels: list[LevelUseOut]
    kept: list[SpreadOut]
    """Share of words kept: median of participants, first and third quartiles."""
    editing_ms: list[SpreadOut]
    """Median recording; `high` is the 95th percentile."""
    outcomes: dict[str, int]
    uncounted: int
    """Texts whose words are still to be counted, so missing from `kept`. Ask again."""


@router.get("/overview")
async def get_study_overview(
    _member: Reader,
    overviews: Overviews,
    filters: StudyFilters,
    zone: TimeZone = "UTC",
) -> OverviewOut:
    try:
        o = await overviews.overview(filters, zone)
    except UnknownTimeZone as exc:
        raise HTTPException(422, "unknown_time_zone") from exc
    t = o.totals
    return OverviewOut(
        totals=TotalsOut(
            participants=t.participants,
            documents=t.documents,
            recordings=t.recordings,
            speech_ms=t.speech_ms,
            untimed=t.untimed,
        ),
        days=[
            DayOut(
                start=d.start,
                recordings=d.recordings,
                participants=d.participants,
                speech_ms=d.speech_ms,
            )
            for d in o.days
        ],
        by_week=o.by_week,
        levels=[
            LevelUseOut(
                level=u.level,
                recorded=u.recorded,
                versions=u.versions,
                participants=u.participants,
            )
            for u in o.levels
        ],
        kept=[SpreadOut.of(s) for s in o.kept],
        editing_ms=[SpreadOut.of(s) for s in o.editing_ms],
        outcomes=dict(o.outcomes),
        uncounted=o.uncounted,
    )


class DictationOut(BaseModel):
    ended_at: datetime
    participant_code: str
    document_id: UUID | None
    level: int
    outcome: str
    speech_ms: int


class DictationsOut(BaseModel):
    total: int
    page_size: int
    dictations: list[DictationOut]


@router.get("/dictations")
async def list_dictations(
    _member: Reader,
    overviews: Overviews,
    filters: StudyFilters,
    page: OnePage,
    outcome: DictationOutcome | None = None,
) -> DictationsOut:
    """Every recording that ended, saved or not, the latest first."""
    total, found = await overviews.dictations(filters, outcome, page)
    return DictationsOut(
        total=total,
        page_size=PAGE,
        dictations=[
            DictationOut(
                ended_at=d.ended_at,
                participant_code=d.participant_code,
                document_id=d.document_id,
                level=d.level,
                outcome=d.outcome,
                speech_ms=d.speech_ms,
            )
            for d in found
        ],
    )
