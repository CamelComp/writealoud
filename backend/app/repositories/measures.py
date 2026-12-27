"""text_measures: the word measures of each edited text, kept after they are counted once."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

import asyncpg

from app.domain.study_types import Filters, Level
from app.domain.text_compare import VERSION, Measures
from app.repositories.study import RECORDINGS, filter_args


@dataclass(frozen=True, slots=True)
class Uncounted:
    segment_id: UUID
    level: Level
    updated_at: datetime
    before: str
    after: str
    language: str


# A cached row that still holds: same text, same calculation.
CURRENT = f"m.calculation = {VERSION} and m.text_updated_at = t.updated_at"

_UNCOUNTED = f"""
  from recordings r
  join segment_texts t on t.segment_id = r.id
  left join text_measures m on m.segment_id = t.segment_id and m.level = t.level and {CURRENT}
  where m.segment_id is null
"""


async def uncounted(conn: asyncpg.Connection, f: Filters, *, limit: int) -> list[Uncounted]:
    """Texts in the filters whose measures are missing or out of date."""
    args = filter_args(f)
    rows = await conn.fetch(
        f"""
        with {RECORDINGS}, wanted as (
          select t.segment_id, t.level, t.updated_at, t.text {_UNCOUNTED}
          limit ${len(args) + 1}
        )
        select w.*, s.raw_transcript, s.language
        from wanted w join segments s on s.id = w.segment_id
        """,
        *args,
        limit,
    )
    return [
        Uncounted(
            r["segment_id"],
            r["level"],
            r["updated_at"],
            r["raw_transcript"],
            r["text"],
            r["language"],
        )
        for r in rows
    ]


async def count_uncounted(conn: asyncpg.Connection, f: Filters) -> int:
    args = filter_args(f)
    return await conn.fetchval(  # type: ignore[no-any-return]
        f"with {RECORDINGS} select count(*) {_UNCOUNTED}", *args
    )


async def keep(conn: asyncpg.Connection, counted: Sequence[tuple[Uncounted, Measures]]) -> None:
    """A text deleted meanwhile is left out; one that changed gets a row that is already old."""
    await conn.execute(
        """
        insert into text_measures
        select x.* from unnest($1::uuid[], $2::smallint[], $3::smallint[], $4::timestamptz[],
                               $5::int[], $6::int[], $7::int[], $8::int[], $9::int[], $10::int[])
          as x(segment_id, level, calculation, text_updated_at, words_before, words_after, kept,
               sentences_after, hesitations_before, hesitations_removed)
        join segment_texts t on t.segment_id = x.segment_id and t.level = x.level
        order by x.segment_id, x.level
        on conflict (segment_id, level) do update set
          calculation = excluded.calculation,
          text_updated_at = excluded.text_updated_at,
          words_before = excluded.words_before,
          words_after = excluded.words_after,
          kept = excluded.kept,
          sentences_after = excluded.sentences_after,
          hesitations_before = excluded.hesitations_before,
          hesitations_removed = excluded.hesitations_removed
        """,
        [u.segment_id for u, _ in counted],
        [u.level for u, _ in counted],
        [VERSION for _ in counted],
        [u.updated_at for u, _ in counted],
        [m.words_before for _, m in counted],
        [m.words_after for _, m in counted],
        [m.kept for _, m in counted],
        [m.sentences_after for _, m in counted],
        [m.hesitations_before for _, m in counted],
        [m.hesitations_removed for _, m in counted],
    )
