"""Profiles: the role of each person with an account.

A profile is created with the person's first document, or by giving them a role. Until then they
have none and count as a participant; asking for a role never creates one.
"""

from uuid import UUID

from app.core.db import Database
from app.domain.roles import Role
from app.repositories import profiles as repo


class ProfileStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def role_of(self, user_id: UUID) -> Role:
        async with self._db.connection() as conn:
            return await repo.role_of(conn, user_id) or "participant"

    async def has_profile(self, user_id: UUID) -> bool:
        async with self._db.connection() as conn:
            return await repo.role_of(conn, user_id) is not None

    async def set_role(self, user_id: UUID, role: Role) -> None:
        """Creates the profile if the person has none yet."""
        async with self._db.connection() as conn, conn.transaction():
            await repo.set_role(conn, user_id, role)
