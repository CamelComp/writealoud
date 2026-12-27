"""study_groups, group_stays and group_code_misses.

Invented groups (`demo`) are only read, and only when asked for: nothing here changes them, and
their join codes do not work."""

from collections.abc import Mapping
from datetime import timedelta
from typing import Any
from uuid import UUID

import asyncpg

from app.domain.group_types import Group, GroupNameTaken, Stay

_GROUP = """
  g.id, g.name, g.description, g.join_code, g.closed_at is null as open, g.created_at,
  (select count(*) from group_stays s join profiles p on p.id = s.user_id
   where s.group_id = g.id and s.left_at is null
     and p.role in ('participant', 'demo_participant')) as members
"""


def _group(row: Mapping[str, Any]) -> Group:
    return Group(**dict(row))


async def groups(conn: asyncpg.Connection, *, examples: bool = False) -> list[Group]:
    rows = await conn.fetch(
        f"select {_GROUP} from study_groups g where g.demo = $1 order by g.created_at desc, g.id",
        examples,
    )
    return [_group(r) for r in rows]


async def group(
    conn: asyncpg.Connection, group_id: UUID, *, examples: bool = False
) -> Group | None:
    row = await conn.fetchrow(
        f"select {_GROUP} from study_groups g where g.id = $1 and g.demo = $2", group_id, examples
    )
    return _group(row) if row else None


async def create(
    conn: asyncpg.Connection, *, name: str, description: str, code: str, by: UUID
) -> UUID:
    """Raises GroupNameTaken."""
    try:
        return await conn.fetchval(  # type: ignore[no-any-return]
            "insert into study_groups (name, description, join_code, created_by) "
            "values ($1, $2, $3, $4) returning id",
            name,
            description,
            code,
            by,
        )
    except asyncpg.UniqueViolationError as exc:
        raise _taken(exc) from exc


def _taken(exc: asyncpg.UniqueViolationError) -> Exception:
    return GroupNameTaken() if exc.constraint_name == "study_groups_name_key" else exc


async def change(
    conn: asyncpg.Connection,
    group_id: UUID,
    *,
    name: str | None,
    description: str | None,
    code: str | None,
    open_: bool | None,
) -> bool:
    """Changes what is given; whether there is such a group. Raises GroupNameTaken."""
    try:
        changed = await conn.fetchval(
            """
            update study_groups set
              name = coalesce($2, name), description = coalesce($3, description),
              join_code = coalesce($4, join_code),
              closed_at = case when $5::boolean then null
                               when not $5::boolean then coalesce(closed_at, now())
                               else closed_at end
            where id = $1 and not demo returning true
            """,
            group_id,
            name,
            description,
            code,
            open_,
        )
    except asyncpg.UniqueViolationError as exc:
        raise _taken(exc) from exc
    return bool(changed)


async def stays(conn: asyncpg.Connection, group_id: UUID) -> list[Stay]:
    """Everyone who is or was in it, those in it now first."""
    rows = await conn.fetch(
        """
        select p.participant_code, s.joined_at, s.left_at, s.by_team
        from group_stays s join profiles p on p.id = s.user_id
                                          and p.role in ('participant', 'demo_participant')
        where s.group_id = $1 order by s.left_at desc nulls first, s.joined_at desc, s.id desc
        """,
        group_id,
    )
    return [Stay(**dict(r)) for r in rows]


# --- one person ---------------------------------------------------------------------------


async def lock_person(conn: asyncpg.Connection, user_id: UUID) -> str:
    """Their role, with their row locked: one change of group at a time for each person. The
    profile is created if this is the first thing they do."""
    await conn.execute("insert into profiles (id) values ($1) on conflict do nothing", user_id)
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select role from profiles where id = $1 for update", user_id
    )


async def find_participant(conn: asyncpg.Connection, code: str) -> UUID | None:
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select id from profiles where participant_code = $1 and role = 'participant' for update",
        code,
    )


async def group_of(conn: asyncpg.Connection, user_id: UUID) -> tuple[UUID, str] | None:
    row = await conn.fetchrow(
        "select g.id, g.name from group_stays s join study_groups g on g.id = s.group_id "
        "where s.user_id = $1 and s.left_at is null",
        user_id,
    )
    return (row["id"], row["name"]) if row else None


async def open_group_with(conn: asyncpg.Connection, code: str) -> tuple[UUID, str] | None:
    row = await conn.fetchrow(
        "select id, name from study_groups where join_code = $1 and closed_at is null and not demo",
        code,
    )
    return (row["id"], row["name"]) if row else None


async def leave(conn: asyncpg.Connection, user_id: UUID) -> None:
    await conn.execute(
        "update group_stays set left_at = now() where user_id = $1 and left_at is null", user_id
    )


async def enter(conn: asyncpg.Connection, user_id: UUID, group_id: UUID, *, by_team: bool) -> None:
    await conn.execute(
        "insert into group_stays (user_id, group_id, by_team) values ($1, $2, $3)",
        user_id,
        group_id,
        by_team,
    )


async def misses(conn: asyncpg.Connection, user_id: UUID, *, within: timedelta) -> int:
    """Codes that did not work lately. Older ones are erased."""
    await conn.execute(
        "delete from group_code_misses where user_id = $1 and created_at < now() - $2::interval",
        user_id,
        within,
    )
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select count(*) from group_code_misses where user_id = $1", user_id
    )


async def add_miss(conn: asyncpg.Connection, user_id: UUID) -> None:
    await conn.execute("insert into group_code_misses (user_id) values ($1)", user_id)
