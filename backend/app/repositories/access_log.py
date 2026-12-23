"""access_log: append and read. Nothing here updates or deletes, and the database refuses to."""

import json
from datetime import timedelta

import asyncpg

from app.domain.access_log_types import Action, Entry, LoggedEntry


async def append(
    conn: asyncpg.Connection, entry: Entry, *, unless_within: timedelta | None = None
) -> None:
    """Written with the action, in the same transaction. The member's name is the one of now.
    `unless_within`: not if they did the same with the same document that short a time ago."""
    await conn.execute(
        """
        insert into access_log (actor_id, actor_name, action, participant_code, document_id,
                                subject_name, details)
        select $1, (select staff_name from profiles where id = $1), $2, $3, $4, $5, $6::jsonb
        where $7::interval is null or not exists (
          select 1 from access_log
          where actor_id = $1 and action = $2 and document_id = $4 and created_at > now() - $7)
        """,
        entry.actor_id,
        entry.action,
        entry.participant_code,
        entry.document_id,
        entry.subject_name,
        json.dumps(dict(entry.details)),
        unless_within,
    )


async def read(
    conn: asyncpg.Connection, *, before: int | None, limit: int, action: Action | None
) -> list[LoggedEntry]:
    rows = await conn.fetch(
        """
        select id, created_at, actor_id, actor_name, action, participant_code, document_id,
               subject_name, details::text as details
        from access_log
        where ($1::bigint is null or id < $1) and ($2::text is null or action = $2)
        order by id desc
        limit $3
        """,
        before,
        action,
        limit,
    )
    return [
        LoggedEntry(
            id=r["id"],
            created_at=r["created_at"],
            actor_name=r["actor_name"],
            by_hand=r["actor_id"] is None,
            action=r["action"],
            participant_code=r["participant_code"],
            document_id=r["document_id"],
            subject_name=r["subject_name"],
            details=json.loads(r["details"]),
        )
        for r in rows
    ]
