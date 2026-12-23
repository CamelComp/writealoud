"""profiles: reading the role of each person. The row is created by the first document
(`documents.lock_profile`) or the first role (`team.set_role`); both use `on conflict`, so whichever
comes second finds the first one's row."""

from uuid import UUID

import asyncpg

from app.domain.roles import Role


async def role_of(conn: asyncpg.Connection, user_id: UUID) -> Role | None:
    """None = no profile yet."""
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select role from profiles where id = $1", user_id
    )
