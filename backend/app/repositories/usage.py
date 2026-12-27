"""service_usage: what the paid services were used for."""

from datetime import datetime
from decimal import Decimal
from uuid import UUID

import asyncpg

from app.domain.usage_types import Total, UsageRow, UseOfDay
from app.repositories.overview import UnknownTimeZone

_TOTAL = """
  count(*) as uses, coalesce(sum(cost_usd), 0) as cost_usd,
  count(*) filter (where price is null) as unpriced,
  count(*) filter (where price is not null and cost_usd is null) as unmeasured
"""


async def insert(
    conn: asyncpg.Connection,
    user_id: UUID | None,
    row: UsageRow,
    price: str | None,
    cost_usd: Decimal | None,
) -> None:
    """The person's profile is created if this is the first thing they do."""
    if user_id:
        await conn.execute("insert into profiles (id) values ($1) on conflict do nothing", user_id)
    await conn.execute(
        """
        insert into service_usage (user_id, guest, service, provider, model, origin, outcome,
                                   duration_ms, audio_ms, input_tokens, output_tokens, price,
                                   cost_usd)
        values ($1, $1::uuid is null, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12)
        """,
        user_id,
        row.service,
        row.provider,
        row.model,
        row.origin,
        row.outcome,
        row.duration_ms,
        row.audio_ms,
        row.input_tokens,
        row.output_tokens,
        price,
        cost_usd,
    )


async def by_day(
    conn: asyncpg.Connection, since: datetime, until: datetime, zone: str, *, examples: bool = False
) -> list[UseOfDay]:
    """One row for each day (in the time zone), service, model and origin."""
    try:
        rows = await conn.fetch(
            f"""
            select timezone($3, created_at)::date as day, service, provider, model, origin,
                   {_TOTAL},
                   count(*) filter (where guest) as guests,
                   count(*) filter (where outcome = 'cancelled') as cancelled,
                   count(*) filter (where outcome = 'failed') as failed,
                   coalesce(sum(audio_ms), 0)::bigint as audio_ms,
                   coalesce(sum(input_tokens), 0)::bigint as input_tokens,
                   coalesce(sum(output_tokens), 0)::bigint as output_tokens
            from service_usage where created_at >= $1 and created_at < $2 and demo = $4
            group by 1, 2, 3, 4, 5 order by 1, 2, 3, 4, 5
            """,
            since,
            until,
            zone,
            examples,
        )
    except asyncpg.InvalidParameterValueError as exc:
        raise UnknownTimeZone(zone) from exc
    return [UseOfDay(**dict(r)) for r in rows]


async def this_month(conn: asyncpg.Connection, zone: str, *, examples: bool = False) -> Total:
    row = await conn.fetchrow(
        f"""
        select {_TOTAL} from service_usage
        where created_at >= timezone($1, date_trunc('month', timezone($1, now()))) and demo = $2
        """,
        zone,
        examples,
    )
    assert row is not None
    return Total(**dict(row))
