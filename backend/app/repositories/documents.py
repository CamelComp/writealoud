"""documents, segments and segment_texts.

Every query that starts from a document id takes the owner's id too, or runs after `lock` checked
it inside the same transaction: the backend is the only access-control layer. Documents in the
trash (`deleted_at` set) do not exist for any of them.
"""

import json
from collections.abc import Mapping, Sequence
from typing import Any
from uuid import UUID

import asyncpg

from app.domain.document_types import (
    DictatedSegment,
    DocumentSummary,
    Level,
    MadeBy,
    Saved,
    Segment,
    SegmentContent,
)

PREVIEW_CHARS = 160

_SUMMARY = f"""
  d.id, d.title, d.language, d.level, d.levels, d.revision, d.created_at, d.updated_at,
  left(coalesce(nullif(d.ai_text, ''), d.raw_transcript), {PREVIEW_CHARS}) as preview,
  (select count(*) from segments s where s.document_id = d.id) as segment_count
"""


# A document is created when its first recording starts: until it has text or a title it is not
# listed or counted, so a recording that comes to nothing leaves nothing behind.
_LISTED = """
  d.deleted_at is null
  and (d.title <> '' or exists (select 1 from segments s where s.document_id = d.id))
"""


def _summary(row: Mapping[str, Any]) -> DocumentSummary:
    return DocumentSummary(
        id=row["id"],
        title=row["title"],
        language=row["language"],
        level=row["level"],
        levels=list(row["levels"]),
        revision=row["revision"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        preview=row["preview"],
        segment_count=row["segment_count"],
    )


async def list_for_user(conn: asyncpg.Connection, user_id: UUID) -> list[DocumentSummary]:
    rows = await conn.fetch(
        f"select {_SUMMARY} from documents d where d.user_id = $1 and {_LISTED} "
        "order by d.updated_at desc, d.id",
        user_id,
    )
    return [_summary(r) for r in rows]


async def lock_profile(conn: asyncpg.Connection, user_id: UUID) -> None:
    """The person's row, created the first time, locked so documents are counted one at a time."""
    await conn.execute("insert into profiles (id) values ($1) on conflict do nothing", user_id)
    await conn.execute("select 1 from profiles where id = $1 for update", user_id)


async def count_for_user(conn: asyncpg.Connection, user_id: UUID) -> int:
    return await conn.fetchval(  # type: ignore[no-any-return]
        f"select count(*) from documents d where d.user_id = $1 and {_LISTED}", user_id
    )


async def create(
    conn: asyncpg.Connection, user_id: UUID, *, title: str, language: str
) -> DocumentSummary:
    row = await conn.fetchrow(
        f"""
        with d as (
          insert into documents (user_id, title, language) values ($1, $2, $3) returning *
        )
        select {_SUMMARY} from d
        """,
        user_id,
        title,
        language,
    )
    assert row is not None
    return _summary(row)


async def get_summary(
    conn: asyncpg.Connection, user_id: UUID, document_id: UUID
) -> DocumentSummary | None:
    row = await conn.fetchrow(
        f"select {_SUMMARY} from documents d where d.id = $1 and d.user_id = $2 "
        "and d.deleted_at is null",
        document_id,
        user_id,
    )
    return _summary(row) if row else None


async def segments_of(conn: asyncpg.Connection, document_id: UUID) -> list[Segment]:
    """The segments of a document the caller already checked belongs to the user."""
    rows = await conn.fetch(
        """
        select s.id, s.position, s.raw_transcript, s.level, s.language, s.incomplete, s.created_at,
               coalesce(
                 (select jsonb_object_agg(t.level::text, t.text)
                  from segment_texts t where t.segment_id = s.id),
                 '{}'::jsonb
               )::text as texts
        from segments s
        where s.document_id = $1
        order by s.position
        """,
        document_id,
    )
    return [
        Segment(
            id=r["id"],
            position=r["position"],
            raw_transcript=r["raw_transcript"],
            level=r["level"],
            language=r["language"],
            incomplete=r["incomplete"],
            texts={int(k): v for k, v in json.loads(r["texts"]).items()},
            created_at=r["created_at"],
        )
        for r in rows
    ]


async def rename(conn: asyncpg.Connection, user_id: UUID, document_id: UUID, title: str) -> bool:
    """Renaming is not a change of content: the revision stays, so an open tab can still save."""
    result = await conn.execute(
        "update documents set title = $3 where id = $1 and user_id = $2 and deleted_at is null",
        document_id,
        user_id,
        title,
    )
    return result == "UPDATE 1"


async def delete(conn: asyncpg.Connection, user_id: UUID, document_id: UUID) -> bool:
    """Moves the document to the trash; `purge` erases it later."""
    result = await conn.execute(
        "update documents set deleted_at = now() "
        "where id = $1 and user_id = $2 and deleted_at is null",
        document_id,
        user_id,
    )
    return result == "UPDATE 1"


async def purge(conn: asyncpg.Connection, *, trash_days: int) -> int:
    """Erases documents, with their segments and texts (on delete cascade): `trash_days` after
    they were deleted, or a day after an empty one was last touched. How many went."""
    result = await conn.execute(
        """
        delete from documents d
        where d.deleted_at < now() - make_interval(days => $1)
           or (d.deleted_at is null and d.title = '' and d.updated_at < now() - interval '1 day'
               and not exists (select 1 from segments s where s.document_id = d.id))
        """,
        trash_days,
    )
    return int(result.removeprefix("DELETE "))


async def lock(conn: asyncpg.Connection, user_id: UUID, document_id: UUID) -> int | None:
    """Locks the user's document for a change (in a transaction); its revision, or None."""
    return await conn.fetchval(  # type: ignore[no-any-return]
        "select revision from documents where id = $1 and user_id = $2 and deleted_at is null "
        "for update",
        document_id,
        user_id,
    )


async def next_position(conn: asyncpg.Connection, user_id: UUID, document_id: UUID) -> int | None:
    row = await conn.fetchrow(
        """
        select coalesce((select max(position) + 1 from segments where document_id = d.id), 0)
               as position
        from documents d where d.id = $1 and d.user_id = $2 and d.deleted_at is null
        """,
        document_id,
        user_id,
    )
    return row["position"] if row else None


async def delete_segments_except(
    conn: asyncpg.Connection, document_id: UUID, keep: Sequence[UUID]
) -> None:
    await conn.execute(
        "delete from segments where document_id = $1 and not (id = any($2::uuid[]))",
        document_id,
        list(keep),
    )


async def upsert_segment(
    conn: asyncpg.Connection, document_id: UUID, position: int, segment: SegmentContent
) -> bool:
    """Inserts a segment, or moves a segment of this document to `position`.

    A known segment keeps its transcript, level and metrics: those come from the recording.
    False if the id belongs to a segment of another document (nothing is written then)."""
    row = await conn.fetchrow(
        """
        insert into segments (id, document_id, position, raw_transcript, ai_text, level,
                              language, incomplete)
        select $1, d.id, $3, $4, null, $5, coalesce($7, d.language), $6
        from documents d where d.id = $2
        on conflict (id) do update set position = excluded.position
          where segments.document_id = excluded.document_id
        returning id
        """,
        segment.id,
        document_id,
        position,
        segment.raw_transcript,
        segment.level,
        segment.incomplete,
        segment.language,
    )
    return row is not None


async def replace_texts(
    conn: asyncpg.Connection,
    segment_id: UUID,
    texts: Mapping[Level, str],
    made_by: Mapping[Level, MadeBy],
) -> None:
    """The segment's texts become exactly `texts`, one per level. A text that did not change keeps
    what made it, unless `made_by` says; one that did, and is not in `made_by`, is of unknown make.
    """
    levels = sorted(texts)
    await conn.execute(
        "delete from segment_texts where segment_id = $1 and not (level = any($2::smallint[]))",
        segment_id,
        levels,
    )
    if not levels:
        return
    await conn.execute(
        """
        insert into segment_texts (segment_id, level, text, llm_model, prompt_version)
        select $1, x.* from unnest($2::smallint[], $3::text[], $4::text[], $5::text[]) as x
        on conflict (segment_id, level) do update set
            text = excluded.text,
            llm_model = excluded.llm_model,
            prompt_version = excluded.prompt_version
          where segment_texts.text is distinct from excluded.text
             or (excluded.llm_model is not null
                 and (segment_texts.llm_model, segment_texts.prompt_version)
                     is distinct from (excluded.llm_model, excluded.prompt_version))
        """,
        segment_id,
        levels,
        [texts[level] for level in levels],
        [m.model if (m := made_by.get(level)) else None for level in levels],
        [m.prompt_version if (m := made_by.get(level)) else None for level in levels],
    )


async def append_segment(
    conn: asyncpg.Connection, document_id: UUID, segment: DictatedSegment
) -> int:
    """Adds a dictated segment after the last one (the document is locked); its position."""
    position: int = await conn.fetchval(
        """
        insert into segments (id, document_id, position, raw_transcript, ai_text, level, style,
                              language, asr_model, llm_model, prompt_version,
                              speech_duration_ms, llm_latency_ms)
        values ($1, $2,
                coalesce((select max(position) + 1 from segments where document_id = $2), 0),
                $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        returning position
        """,
        segment.id,
        document_id,
        segment.raw_transcript,
        segment.ai_text,
        segment.level,
        segment.style,
        segment.language,
        segment.asr_model,
        segment.llm_model,
        segment.prompt_version,
        segment.speech_duration_ms,
        segment.llm_latency_ms,
    )
    return position


async def finish_change(
    conn: asyncpg.Connection,
    document_id: UUID,
    *,
    level: Level,
    levels: Sequence[Level] | None = None,
    add_level: Level | None = None,
) -> Saved:
    """After a change to the segments: sets the level(s), refreshes the document's joined texts
    and its language (the one most recordings are in) and moves the revision on by one."""
    row = await conn.fetchrow(
        """
        update documents d set
          level = $2,
          levels = case
            when $3::smallint[] is not null then $3::smallint[]
            when $4::smallint is null or $4::smallint = any(d.levels) then d.levels
            else d.levels || $4::smallint
          end,
          language = coalesce(
            (select mode() within group (order by s.language)
             from segments s where s.document_id = d.id),
            d.language),
          raw_transcript = coalesce(
            (select string_agg(s.raw_transcript, E'\\n\\n' order by s.position)
             from segments s where s.document_id = d.id and btrim(s.raw_transcript) <> ''),
            ''),
          ai_text = coalesce(
            (select string_agg(t.text, E'\\n\\n' order by s.position)
             from segments s join segment_texts t on t.segment_id = s.id and t.level = $2
             where s.document_id = d.id and btrim(t.text) <> ''),
            ''),
          revision = d.revision + 1
        where d.id = $1
        returning revision, updated_at
        """,
        document_id,
        level,
        list(levels) if levels is not None else None,
        add_level,
    )
    assert row is not None
    return Saved(revision=row["revision"], updated_at=row["updated_at"])
