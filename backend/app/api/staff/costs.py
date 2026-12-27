"""GET /staff/costs: what the paid services were used for, and what it is thought to have cost."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, BaseModel

from app.api.access import Examples, StaffMember, require_database, requires
from app.api.staff.overview import TimeZone
from app.api.usage import OptionalUsage
from app.repositories.overview import UnknownTimeZone

router = APIRouter(tags=["staff"], dependencies=[Depends(require_database)])


class TotalOut(BaseModel):
    uses: int
    cost_usd: float
    """Estimated, of the uses that have a cost."""
    unpriced: int
    """Without a cost: no price for the model when it was used."""
    unmeasured: int
    """Without a cost: the service did not say what it counted."""


class UseOut(TotalOut):
    day: date
    service: str
    provider: str
    model: str
    origin: str
    guests: int
    cancelled: int
    failed: int
    audio_ms: int
    input_tokens: int
    output_tokens: int


class CostsOut(BaseModel):
    rows: list[UseOut]
    """One for each day, service, model and origin with some use."""
    month: TotalOut
    """The month so far, whatever the period."""
    prices_invalid: bool


@router.get("/costs")
async def read_costs(
    _admin: Annotated[StaffMember, Depends(requires("view_costs"))],
    usage: OptionalUsage,
    examples: Examples,
    since: Annotated[AwareDatetime, Query()],
    until: Annotated[AwareDatetime, Query()],
    zone: TimeZone = "UTC",
) -> CostsOut:
    """`until` is not included. Days and the month are the ones of `zone`."""
    if usage is None:
        raise HTTPException(404, "staff_off")
    try:
        costs = await usage.costs(since, until, zone, examples=examples)
    except UnknownTimeZone as exc:
        raise HTTPException(422, "unknown_time_zone") from exc
    return CostsOut(
        rows=[UseOut.model_validate(r, from_attributes=True) for r in costs.rows],
        month=TotalOut.model_validate(costs.month, from_attributes=True),
        prices_invalid=costs.prices_invalid,
    )
