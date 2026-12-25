"""profiles: the role of each person. Documents create the row too (`documents.lock_profile`);
both ways use `on conflict`, so whichever comes second finds the first one's row."""

from uuid import UUID

import asyncpg

from app.domain.roles import Role


async def role_of(conn: asyncpg.Connection, user_id: UUID) -> Role | None:
    """None = no profile yet."""
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select role from profiles where id = $1", user_id
    )


async def set_role(conn: asyncpg.Connection, user_id: UUID, role: Role) -> None:
    await conn.execute(
        "insert into profiles (id, role) values ($1, $2) "
        "on conflict (id) do update set role = excluded.role",
        user_id,
        role,
    )
