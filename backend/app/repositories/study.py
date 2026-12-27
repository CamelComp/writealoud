"""Read-only queries about participants, for the research team, and recovering from the trash.

Two rules hold in every query, because `RECORDINGS` states them once: only people whose role is
`participant` now (or, for the invented study, `demo_participant`: one or the other, never both),
and no document in the trash. Nothing returns a user id: a participant is a code.
The caller has already checked the permission.
"""

import json
from collections.abc import Sequence
from typing import Any
from uuid import UUID

import asyncpg

from app.domain.study_types import (
    DeletedDocument,
    DocumentSort,
    Filters,
    OpenedDocument,
    Page,
    Participant,
    ParticipantSort,
    Recording,
    StudyDocument,
)

# The recordings the filters let through, one row each. Every number shown to the team is counted
# from here, so the same filters give the same numbers on every screen. A recording belongs to the
# study group its author was in when it was made; stays do not overlap, so there is one at most.
RECORDINGS = """
  recordings as (
    select s.id, s.document_id, s.created_at, s.level, s.speech_duration_ms, s.llm_latency_ms,
           d.user_id, d.title, d.levels, d.created_at as document_created_at,
           d.edited_text is not null as has_manual_edit, p.participant_code,
           g.id as group_id, g.name as group_name
    from segments s
    join documents d on d.id = s.document_id and d.deleted_at is null
    join profiles p on p.id = d.user_id and p.role = $6
    left join group_stays y on y.user_id = p.id and s.created_at >= y.joined_at
                               and (y.left_at is null or s.created_at < y.left_at)
    left join study_groups g on g.id = y.group_id
    where ($1::text is null or strpos(p.participant_code, $1) > 0)
      and ($2::timestamptz is null or s.created_at >= $2)
      and ($3::timestamptz is null or s.created_at < $3)
      and ($4::smallint is null or $4 = any(d.levels))
      and ($5::uuid is null or g.id = $5)
  )
"""

# The usage events of the same people and documents. Those about no document, such as a recording
# that was not saved, are left out by the level, which is about documents.
EVENTS = """
  from events e
  join profiles p on p.id = e.user_id and p.role = $6
  left join documents d on d.id = e.document_id
  left join group_stays y on y.user_id = p.id and e.created_at >= y.joined_at
                             and (y.left_at is null or e.created_at < y.left_at)
  left join study_groups g on g.id = y.group_id
  where d.deleted_at is null
    and ($1::text is null or strpos(p.participant_code, $1) > 0)
    and ($2::timestamptz is null or e.created_at >= $2)
    and ($3::timestamptz is null or e.created_at < $3)
    and ($4::smallint is null or $4 = any(d.levels))
    and ($5::uuid is null or g.id = $5)
"""


def role_in(*, examples: bool) -> str:
    """The role of the people of the real study, or of the invented one."""
    return "demo_participant" if examples else "participant"


def filter_args(f: Filters) -> list[Any]:
    """The parameters of `RECORDINGS` and `EVENTS`, in order. A query's own come after them."""
    return [f.participant, f.since, f.until, f.level, f.group, role_in(examples=f.examples)]


def _where_next(args: Sequence[Any]) -> tuple[str, str]:
    return f"${len(args) + 1}", f"${len(args) + 2}"


_PARTICIPANT_ORDER: dict[ParticipantSort, str] = {
    "code": "p.participant_code",
    "first": "u.first_at",
    "last": "u.last_at",
    "documents": "coalesce(u.documents, 0)",
    "recordings": "coalesce(u.recordings, 0)",
    "speech": "coalesce(u.speech_ms, 0)",
}


async def participants(
    conn: asyncpg.Connection, f: Filters, sort: ParticipantSort, page: Page, *, everyone: bool
) -> tuple[int, list[Participant]]:
    """How many there are, and one page. `everyone` also lists people without any recording the
    filters let through."""
    args = filter_args(f)
    limit, offset = _where_next(args)
    direction = "desc" if page.descending else "asc"
    rows = await conn.fetch(
        f"""
        with {RECORDINGS},
        uses as (
          select user_id, min(created_at) as first_at, max(created_at) as last_at,
                 count(distinct document_id) as documents, count(*) as recordings,
                 coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms,
                 count(*) filter (where speech_duration_ms is null) as untimed
          from recordings group by user_id
        ),
        used_levels as (
          select r.user_id, array_agg(distinct l order by l) as levels
          from (select distinct user_id, document_id, levels from recordings) r,
               unnest(r.levels) as l
          group by r.user_id
        ),
        matching as (
          select p.participant_code, g.name as group_name, u.*, l.levels as used_levels,
                 row_number() over (order by {_PARTICIPANT_ORDER[sort]} {direction} nulls last,
                                             p.participant_code) as place
          from profiles p
          {"left join" if everyone else "join"} uses u on u.user_id = p.id
          left join used_levels l on l.user_id = p.id
          left join group_stays y on y.user_id = p.id and y.left_at is null
          left join study_groups g on g.id = y.group_id
          where p.role = $6 and ($1::text is null or strpos(p.participant_code, $1) > 0)
        )
        select m.*, (select count(*) from matching) as total
        from matching m order by m.place limit {limit} offset {offset}
        """,
        *args,
        page.limit,
        page.offset,
    )
    return rows[0]["total"] if rows else 0, [
        Participant(
            code=r["participant_code"],
            group=r["group_name"],
            first_recording_at=r["first_at"],
            last_recording_at=r["last_at"],
            documents=r["documents"] or 0,
            recordings=r["recordings"] or 0,
            speech_ms=r["speech_ms"] or 0,
            untimed=r["untimed"] or 0,
            levels=r["used_levels"] or [],
        )
        for r in rows
    ]


_DOCUMENT_ORDER: dict[DocumentSort, str] = {
    "code": "participant_code",
    "created": "document_created_at",
    "last": "last_at",
    "recordings": "recordings",
    "speech": "speech_ms",
    "slowest": "coalesce(slowest, -1)",
}


async def documents(
    conn: asyncpg.Connection, f: Filters, sort: DocumentSort, page: Page
) -> tuple[int, list[StudyDocument]]:
    """Documents with at least one recording the filters let through."""
    args = filter_args(f)
    limit, offset = _where_next(args)
    direction = "desc" if page.descending else "asc"
    rows = await conn.fetch(
        f"""
        with {RECORDINGS},
        matching as (
          select document_id, participant_code, title, document_created_at, levels,
                 has_manual_edit,
                 max(created_at) as last_at, count(*) as recordings,
                 coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms,
                 count(*) filter (where speech_duration_ms is null) as untimed,
                 max(llm_latency_ms) as slowest
          from recordings
          group by document_id, participant_code, title, document_created_at, levels,
                   has_manual_edit
        )
        select m.*, (select count(*) from matching) as total
        from matching m
        order by {_DOCUMENT_ORDER[sort]} {direction}, document_created_at desc, document_id
        limit {limit} offset {offset}
        """,
        *args,
        page.limit,
        page.offset,
    )
    return rows[0]["total"] if rows else 0, [
        StudyDocument(
            id=r["document_id"],
            participant_code=r["participant_code"],
            title=r["title"],
            created_at=r["document_created_at"],
            last_recording_at=r["last_at"],
            recordings=r["recordings"],
            speech_ms=r["speech_ms"],
            untimed=r["untimed"],
            levels=sorted(r["levels"]),
            slowest_edit_ms=r["slowest"],
            has_manual_edit=r["has_manual_edit"],
        )
        for r in rows
    ]


async def document(
    conn: asyncpg.Connection, document_id: UUID, *, examples: bool = False
) -> OpenedDocument | None:
    row = await conn.fetchrow(
        """
        select d.id, p.participant_code, d.title, d.language, d.level, d.levels, d.created_at,
               d.updated_at, d.edited_text
        from documents d
        join profiles p on p.id = d.user_id and p.role = $2
        where d.id = $1 and d.deleted_at is null
        """,
        document_id,
        role_in(examples=examples),
    )
    if row is None:
        return None
    recordings = await conn.fetch(
        """
        select s.*, coalesce(
                 (select jsonb_object_agg(t.level::text,
                                          jsonb_build_array(t.text, t.llm_model, t.prompt_version))
                  from segment_texts t where t.segment_id = s.id),
                 '{}'::jsonb)::text as versions
        from segments s where s.document_id = $1 order by s.position
        """,
        document_id,
    )
    versions = [json.loads(r["versions"]) for r in recordings]
    return OpenedDocument(
        id=row["id"],
        participant_code=row["participant_code"],
        title=row["title"],
        language=row["language"],
        level=row["level"],
        levels=sorted(row["levels"]),
        created_at=row["created_at"],
        updated_at=row["updated_at"],
        edited_text=row["edited_text"],
        recordings=[
            Recording(
                id=r["id"],
                position=r["position"],
                created_at=r["created_at"],
                level=r["level"],
                style=r["style"],
                language=r["language"],
                incomplete=r["incomplete"],
                raw_transcript=r["raw_transcript"],
                ai_text=r["ai_text"],
                texts={int(level): text for level, (text, _, _) in v.items()},
                made_by={int(lv): (m, p) for lv, (_, m, p) in v.items() if m and p},
                asr_model=r["asr_model"],
                llm_model=r["llm_model"],
                prompt_version=r["prompt_version"],
                speech_ms=r["speech_duration_ms"],
                asr_latency_ms=r["asr_latency_ms"],
                llm_latency_ms=r["llm_latency_ms"],
            )
            for r, v in zip(recordings, versions, strict=True)
        ],
    )


async def trash(
    conn: asyncpg.Connection, *, trash_days: int, limit: int, offset: int, examples: bool = False
) -> tuple[int, list[DeletedDocument]]:
    """Participants' deleted documents, the latest first. Ones that never had anything are left
    out, as in their owner's list."""
    rows = await conn.fetch(
        """
        with deleted as (
          select d.id, p.participant_code, d.title, d.created_at, d.deleted_at,
                 (count(s.id))::int as recordings,
                 coalesce(sum(s.speech_duration_ms), 0)::bigint as speech_ms
          from documents d
          join profiles p on p.id = d.user_id and p.role = $4
          left join segments s on s.document_id = d.id
          where d.deleted_at is not null
          group by d.id, p.participant_code
          having d.title <> '' or count(s.id) > 0
        )
        select t.*, t.deleted_at + make_interval(days => $1) as erased_at,
               (select count(*) from deleted) as total
        from deleted t order by t.deleted_at desc, t.id limit $2 offset $3
        """,
        trash_days,
        limit,
        offset,
        role_in(examples=examples),
    )
    return rows[0]["total"] if rows else 0, [
        DeletedDocument(
            id=r["id"],
            participant_code=r["participant_code"],
            title=r["title"],
            created_at=r["created_at"],
            deleted_at=r["deleted_at"],
            erased_at=r["erased_at"],
            recordings=r["recordings"],
            speech_ms=r["speech_ms"],
        )
        for r in rows
    ]


async def recover(conn: asyncpg.Connection, document_id: UUID) -> str | None:
    """Takes a participant's document out of the trash; their code, or None if it is not there."""
    return await conn.fetchval(  # type: ignore[no-any-return]
        """
        update documents d set deleted_at = null
        from profiles p
        where d.id = $1 and d.deleted_at is not null
          and p.id = d.user_id and p.role = 'participant'
        returning p.participant_code
        """,
        document_id,
    )
