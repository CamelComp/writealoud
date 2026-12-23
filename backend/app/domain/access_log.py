"""The access log: what the research team did with people's data and roles.

Each entry says who, what, about which participant, document or member, and when. Never what a text
said. Entries are written in the same transaction as the action (or before a text is handed over),
so nothing happens without one. The table is append-only; only administrators read it.
"""

from collections.abc import Sequence

from app.core.db import Database
from app.domain.access_log_types import Action, Entry, LoggedEntry
from app.repositories import access_log as repo

__all__ = ["AccessLog", "Action", "Entry", "LoggedEntry"]


class AccessLog:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def read(
        self, *, before: int | None, limit: int, action: Action | None = None
    ) -> Sequence[LoggedEntry]:
        """Newest first; `before` is the id of the last entry already seen."""
        async with self._db.connection() as conn:
            return await repo.read(conn, before=before, limit=limit, action=action)
