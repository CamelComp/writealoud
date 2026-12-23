"""events: the usage log for the research. What may go in is checked in domain/events.py."""

import json
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

import asyncpg


@dataclass(frozen=True, slots=True)
class EventRow:
    type: str
    document_id: UUID | None
    payload: dict[str, Any]
    created_at: datetime


async def insert(conn: asyncpg.Connection, user_id: UUID, rows: Sequence[EventRow]) -> int:
    """Writes one person's events, leaving out any about a document that is not theirs. How many
    were written. The person's profile is created if this is the first thing they do."""
    await conn.execute("insert into profiles (id) values ($1) on conflict do nothing", user_id)
    result = await conn.execute(
        """
        insert into events (user_id, type, document_id, payload, created_at)
        select $1, e.type, e.document_id, e.payload::jsonb, e.created_at
        from unnest($2::text[], $3::uuid[], $4::text[], $5::timestamptz[])
             as e(type, document_id, payload, created_at)
        where e.document_id is null
           or exists (select 1 from documents d where d.id = e.document_id and d.user_id = $1)
        """,
        user_id,
        [r.type for r in rows],
        [r.document_id for r in rows],
        [json.dumps(r.payload) for r in rows],
        [r.created_at for r in rows],
    )
    return int(result.rsplit(" ", 1)[-1])
