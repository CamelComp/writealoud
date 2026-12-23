"""Postgres (asyncpg), used only when DATABASE_URL is set. Only `repositories/` runs SQL.

The app never depends on the database to start or to dictate: connections are opened on first use,
and a database that cannot be reached raises `DatabaseUnavailable`, which the API answers with 503.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import asyncpg

from app.core.config import Settings

CONNECT_TIMEOUT_S = 5

_CONNECTION_LOST = (OSError, TimeoutError, asyncpg.PostgresConnectionError, asyncpg.InterfaceError)


class DatabaseUnavailable(Exception):
    """The database cannot be reached right now."""


class Database:
    def __init__(self, pool: asyncpg.Pool) -> None:
        self._pool = pool

    @classmethod
    async def open(cls, settings: Settings) -> "Database":
        pool = await asyncpg.create_pool(
            dsn=settings.database_url.get_secret_value().strip(),
            min_size=0,  # nothing is connected here, so a database that is down stops nobody
            max_size=settings.database_pool_max,
            timeout=CONNECT_TIMEOUT_S,
            # Poolers in transaction mode (e.g. Supabase port 6543) break prepared statements;
            # caching them off costs little at this scale and works with every pooler mode.
            statement_cache_size=0,
            command_timeout=15,
        )
        return cls(pool)

    async def close(self) -> None:
        await self._pool.close()

    @asynccontextmanager
    async def connection(self) -> AsyncIterator[asyncpg.Connection]:
        try:
            conn = await self._pool.acquire(timeout=CONNECT_TIMEOUT_S)
        except (*_CONNECTION_LOST, asyncpg.PostgresError, ValueError) as exc:
            raise DatabaseUnavailable(type(exc).__name__) from exc
        try:
            yield conn
        except _CONNECTION_LOST as exc:
            raise DatabaseUnavailable(type(exc).__name__) from exc
        finally:
            await self._pool.release(conn)
