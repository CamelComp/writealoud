"""Rows for the CSV files, a batch at a time. Each batch is its own short query that starts after
the last row of the one before, so a slow download holds neither memory nor a connection."""

from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any
from uuid import UUID

import asyncpg

from app.domain.study_types import Filters
from app.repositories.measures import CURRENT
from app.repositories.study import EVENTS, RECORDINGS, filter_args


@dataclass(frozen=True, slots=True)
class After:
    """The last row already read, by its time and id."""

    at: datetime
    id: UUID


async def freeze(conn: asyncpg.Connection, f: Filters) -> Filters:
    """The same filters up to now, so rows written meanwhile do not come in half."""
    now = await conn.fetchval("select now()")
    return replace(f, until=min(f.until, now) if f.until else now)


async def counts(conn: asyncpg.Connection, f: Filters) -> dict[str, int]:
    row = await conn.fetchrow(
        f"""
        with {RECORDINGS}
        select (select count(distinct document_id) from recordings) as documents,
               (select count(*) from recordings) as recordings,
               (select count(*) from recordings r join segment_texts t on t.segment_id = r.id)
                 as measures,
               (select count(*) {EVENTS}) as events
        """,
        *filter_args(f),
    )
    assert row is not None
    return dict(row)


def _next(f: Filters, after: After | None, limit: int) -> list[Any]:
    return [*filter_args(f), after and after.at, after and after.id, limit]


def _page(at: str, id_: str) -> str:
    return f"""
      where ($6::timestamptz is null or ({at}, {id_}) > ($6, $7::uuid))
      order by {at}, {id_} limit $8
    """


async def documents(
    conn: asyncpg.Connection, f: Filters, after: After | None, limit: int, *, texts: bool
) -> list[asyncpg.Record]:
    return await conn.fetch(  # type: ignore[no-any-return]
        f"""
        with {RECORDINGS},
        uses as (
          select document_id, document_created_at as at, participant_code,
                 min(created_at) as first_at, max(created_at) as last_at, count(*) as recordings,
                 coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms,
                 count(*) filter (where speech_duration_ms is null) as untimed,
                 (array_agg(group_name order by created_at, id))[1] as group_name
          from recordings group by 1, 2, 3
        ),
        page as (select * from uses {_page("at", "document_id")})
        select page.*, page.document_id as id, d.updated_at, d.language, d.level, d.levels,
               d.edited_text is not null as has_manual_edit
               {", d.title, d.edited_text" if texts else ""}
        from page join documents d on d.id = page.document_id
        order by page.at, page.document_id
        """,
        *_next(f, after, limit),
    )


async def recordings(
    conn: asyncpg.Connection, f: Filters, after: After | None, limit: int, *, texts: bool
) -> list[asyncpg.Record]:
    text_columns = """,
      s.raw_transcript, s.ai_text,
      (select text from segment_texts where segment_id = s.id and level = 1) as text_1,
      (select text from segment_texts where segment_id = s.id and level = 2) as text_2,
      (select text from segment_texts where segment_id = s.id and level = 3) as text_3
    """
    return await conn.fetch(  # type: ignore[no-any-return]
        f"""
        with {RECORDINGS},
        page as (
          select id, created_at as at, participant_code, group_name
          from recordings {_page("created_at", "id")}
        )
        select page.at, page.participant_code, page.group_name, s.id, s.document_id,
               s.position + 1 as number, s.level, s.style, s.language, s.incomplete, s.asr_model,
               s.llm_model, s.prompt_version, s.speech_duration_ms, s.asr_latency_ms,
               s.llm_latency_ms
               {text_columns if texts else ""}
        from page join segments s on s.id = page.id order by page.at, page.id
        """,
        *_next(f, after, limit),
    )


async def measures(
    conn: asyncpg.Connection, f: Filters, after: After | None, limit: int
) -> list[asyncpg.Record]:
    """A row for each level of `limit` recordings. `kept` is null when the words were not counted
    yet, and then the two texts come with it."""
    return await conn.fetch(  # type: ignore[no-any-return]
        f"""
        with {RECORDINGS},
        page as (
          select id, created_at as at, document_id, participant_code, group_name,
                 level as recorded_level
          from recordings {_page("created_at", "id")}
        )
        select page.*, t.level, t.llm_model, t.prompt_version, m.words_before, m.words_after,
               m.kept, m.sentences_after, m.hesitations_before, m.hesitations_removed,
               s.language, case when m.kept is null then s.raw_transcript end as before,
               case when m.kept is null then t.text end as after
        from page
        join segments s on s.id = page.id
        left join segment_texts t on t.segment_id = page.id
        left join text_measures m on m.segment_id = t.segment_id and m.level = t.level and {CURRENT}
        order by page.at, page.id, t.level
        """,
        *_next(f, after, limit),
    )


async def events(
    conn: asyncpg.Connection, f: Filters, after: After | None, limit: int
) -> list[asyncpg.Record]:
    return await conn.fetch(  # type: ignore[no-any-return]
        f"""
        select e.id, e.created_at as at, p.participant_code, g.name as group_name,
               e.document_id, e.type,
               e.payload::text as payload
        {EVENTS} and ($6::timestamptz is null or (e.created_at, e.id) > ($6, $7::uuid))
        order by e.created_at, e.id limit $8
        """,
        *_next(f, after, limit),
    )
