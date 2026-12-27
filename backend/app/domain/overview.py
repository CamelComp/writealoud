"""The study at a glance: how much it was used, and what the AI did, with the shared filters.

Small samples are not dressed up: a median needs ENOUGH values and a 95th percentile
ENOUGH_FOR_P95; below that the answer is the size of the sample alone. There are no statistical
tests. docs/analysis-measures.md says how each number is made.
"""

import asyncio
import time

from asyncpg import Connection

from app.core.db import Database
from app.domain.overview_types import Dictation, GroupNumbers, Overview
from app.domain.study_types import Filters, Page
from app.domain.text_compare import Measures, measure
from app.repositories import measures as measures_repo
from app.repositories import overview as repo
from app.repositories.measures import Uncounted
from app.repositories.overview import UnknownTimeZone

__all__ = ["OverviewStore", "UnknownTimeZone"]

ENOUGH = 3
ENOUGH_FOR_P95 = 20
MAX_DAYS = 120
"""A longer period is shown by week."""

COUNTING_S = 1.5
"""How long one request may count words. What is left is said, and the next request goes on."""
BATCH = 400


class OverviewStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def overview(self, filters: Filters, zone: str) -> Overview:
        """Raises UnknownTimeZone."""
        uncounted = await self._count_words(filters)
        async with self._db.connection() as conn, conn.transaction(isolation="repeatable_read"):
            period = await repo.period(conn, filters, zone)
            by_week = period is not None and (period[1] - period[0]).days >= MAX_DAYS
            return Overview(
                totals=await repo.totals(conn, filters),
                days=await repo.days(conn, filters, zone, *period, by_week=by_week)
                if period
                else [],
                by_week=by_week,
                levels=await repo.levels(conn, filters),
                kept=await repo.kept(conn, filters, enough=ENOUGH),
                editing_ms=await repo.editing_ms(
                    conn, filters, enough=ENOUGH, enough_high=ENOUGH_FOR_P95
                ),
                groups=await self._groups(conn, filters),
                outcomes=await repo.outcomes(conn, filters),
                uncounted=uncounted,
            )

    async def _groups(self, conn: Connection, filters: Filters) -> list[GroupNumbers]:
        if filters.group:
            return []
        groups = await repo.by_group(conn, filters, enough=ENOUGH)
        return groups if any(group.id for group in groups) else []

    async def _count_words(self, filters: Filters) -> int:
        """Counts texts that are new or changed since the last time; how many are still left."""
        until = time.monotonic() + COUNTING_S
        async with self._db.connection() as conn:
            while todo := await measures_repo.uncounted(conn, filters, limit=BATCH):
                await measures_repo.keep(conn, await asyncio.to_thread(_measured, todo))
                if len(todo) < BATCH:
                    return 0
                if time.monotonic() > until:
                    return await measures_repo.count_uncounted(conn, filters)
        return 0

    async def dictations(
        self, filters: Filters, outcome: str | None, page: Page
    ) -> tuple[int, list[Dictation]]:
        async with self._db.connection() as conn:
            return await repo.dictations(conn, filters, outcome, page)


def _measured(texts: list[Uncounted]) -> list[tuple[Uncounted, Measures]]:
    return [(t, measure(t.before, t.after, t.language)) for t in texts]
