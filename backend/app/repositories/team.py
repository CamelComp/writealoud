"""staff_invites, and the role and name of the research team's members in profiles."""

from collections.abc import Mapping
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

import asyncpg

from app.domain.roles import STAFF_ROLES, TEAM_MANAGERS, Role
from app.domain.team_types import Invite, Member

Connection = asyncpg.Connection

_TEAM_LOCK = 7_301_001
"""Any number no other advisory lock uses."""


async def lock_team(conn: Connection) -> None:
    """Until the end of the transaction, no one else changes a role or an invitation."""
    await conn.execute("select pg_advisory_xact_lock($1)", _TEAM_LOCK)


async def members(conn: Connection) -> list[Member]:
    rows = await conn.fetch(
        "select id, staff_name, role from profiles where role = any($1::text[]) "
        "order by role, lower(staff_name) nulls last, created_at",
        list(STAFF_ROLES),
    )
    signed_in = await _last_sign_ins(conn, [r["id"] for r in rows])
    return [
        Member(
            id=r["id"], name=r["staff_name"], role=r["role"], last_sign_in=signed_in.get(r["id"])
        )
        for r in rows
    ]


async def _last_sign_ins(conn: Connection, ids: list[UUID]) -> dict[UUID, datetime | None]:
    """From Supabase Auth's own table. Empty where the accounts live somewhere else, or where this
    user may not read them: the team is listed all the same."""
    readable = await conn.fetchval(
        """
        select has_schema_privilege(n.oid, 'usage')
          and has_column_privilege(c.oid, 'id', 'select')
          and has_column_privilege(c.oid, 'last_sign_in_at', 'select')
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'auth' and c.relname = 'users'
        """
    )
    if not readable:
        return {}
    rows = await conn.fetch(
        "select id, last_sign_in_at from auth.users where id = any($1::uuid[])", ids
    )
    return {r["id"]: r["last_sign_in_at"] for r in rows}


async def name_of(conn: Connection, user_id: UUID) -> str | None:
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select staff_name from profiles where id = $1", user_id
    )


async def has_documents(conn: Connection, user_id: UUID) -> bool:
    """Deleted ones count too, until they are erased."""
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select exists (select 1 from documents where user_id = $1)", user_id
    )


async def count_managers(conn: Connection) -> int:
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select count(*) from profiles where role = any($1::text[])", list(TEAM_MANAGERS)
    )


async def set_role(conn: Connection, user_id: UUID, role: Role, *, name: str | None) -> None:
    """Creates the profile if needed. Without a name, the person keeps the one they have."""
    await conn.execute(
        """
        insert into profiles (id, role, staff_name) values ($1, $2, $3)
        on conflict (id) do update set role = excluded.role,
          staff_name = coalesce(excluded.staff_name, profiles.staff_name)
        """,
        user_id,
        role,
        name,
    )


_INVITE = """
  i.id, i.role, i.name, i.created_at, i.expires_at, i.accepted_by,
  i.accepted_at is not null as accepted, i.cancelled_at is not null as cancelled,
  i.expires_at <= now() as expired,
  (select p.staff_name from profiles p where p.id = i.created_by) as created_by
"""


def _invite(row: Mapping[str, Any]) -> Invite:
    return Invite(
        id=row["id"],
        role=row["role"],
        name=row["name"],
        created_by=row["created_by"],
        created_at=row["created_at"],
        expires_at=row["expires_at"],
        expired=row["expired"],
        cancelled=row["cancelled"],
        accepted_by=row["accepted_by"],
        accepted=row["accepted"],
    )


async def create_invite(
    conn: Connection, *, secret_hash: str, role: Role, name: str, by: UUID, ttl: timedelta
) -> Invite:
    row = await conn.fetchrow(
        f"""
        with i as (
          insert into staff_invites (secret_hash, role, name, created_by, expires_at)
          values ($1, $2, $3, $4, now() + $5) returning *
        )
        select {_INVITE} from i
        """,
        secret_hash,
        role,
        name,
        by,
        ttl,
    )
    assert row is not None
    return _invite(row)


async def open_invites(conn: Connection) -> list[Invite]:
    rows = await conn.fetch(
        f"select {_INVITE} from staff_invites i "
        "where i.accepted_at is null and i.cancelled_at is null order by i.created_at desc"
    )
    return [_invite(r) for r in rows]


async def find_invite(conn: Connection, secret_hash: str) -> Invite | None:
    row = await conn.fetchrow(
        f"select {_INVITE} from staff_invites i where i.secret_hash = $1", secret_hash
    )
    return _invite(row) if row else None


async def lock_invite(
    conn: Connection, *, invite_id: UUID | None = None, secret_hash: str | None = None
) -> Invite | None:
    row = await conn.fetchrow(
        f"select {_INVITE} from staff_invites i where i.id = $1 or i.secret_hash = $2 for update",
        invite_id,
        secret_hash,
    )
    return _invite(row) if row else None


async def mark_accepted(conn: Connection, invite_id: UUID, user_id: UUID) -> None:
    await conn.execute(
        "update staff_invites set accepted_at = now(), accepted_by = $2 where id = $1",
        invite_id,
        user_id,
    )


async def cancel_invite(conn: Connection, invite_id: UUID) -> None:
    await conn.execute("update staff_invites set cancelled_at = now() where id = $1", invite_id)


async def cancel_invites_of(conn: Connection, user_id: UUID) -> None:
    await conn.execute(
        "update staff_invites set cancelled_at = now() "
        "where created_by = $1 and accepted_at is null and cancelled_at is null",
        user_id,
    )
