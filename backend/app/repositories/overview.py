"""The numbers of the overview. They count what `RECORDINGS` lets through, like every list."""

import json
from collections.abc import Sequence
from datetime import date
from typing import Any

import asyncpg

from app.domain.overview_types import Day, Dictation, GroupNumbers, LevelUse, Spread, Totals
from app.domain.study_types import Filters, Page
from app.repositories.measures import CURRENT
from app.repositories.study import EVENTS, RECORDINGS, filter_args


class UnknownTimeZone(ValueError):
    pass


async def totals(conn: asyncpg.Connection, f: Filters) -> Totals:
    r = await conn.fetchrow(
        f"""
        with {RECORDINGS}
        select count(distinct user_id) as participants, count(distinct document_id) as documents,
               count(*) as recordings, coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms,
               count(*) filter (where speech_duration_ms is null) as untimed
        from recordings
        """,
        *filter_args(f),
    )
    assert r is not None
    return Totals(**dict(r))


async def period(conn: asyncpg.Connection, f: Filters, zone: str) -> tuple[date, date] | None:
    """The first and last day to show, in the time zone: the filters', or the recordings' where
    there is no filter. Not after today. None when there is nothing."""
    args = filter_args(f)
    try:
        r = await conn.fetchrow(
            f"""
            with {RECORDINGS}
            select coalesce(timezone(${len(args) + 1}, $2)::date,
                            min(timezone(${len(args) + 1}, created_at))::date) as first,
                   least(coalesce(timezone(${len(args) + 1}, $3 - interval '1 microsecond')::date,
                                  max(timezone(${len(args) + 1}, created_at))::date),
                         timezone(${len(args) + 1}, now())::date) as last
            from recordings
            """,
            *args,
            zone,
        )
    except asyncpg.InvalidParameterValueError as exc:
        raise UnknownTimeZone(zone) from exc
    assert r is not None
    return (r["first"], r["last"]) if r["first"] and r["last"] else None


async def days(
    conn: asyncpg.Connection, f: Filters, zone: str, first: date, last: date, *, by_week: bool
) -> list[Day]:
    """One for each day or week from `first` to `last`, the empty ones too."""
    args = filter_args(f)
    n = len(args)
    unit = "week" if by_week else "day"
    rows = await conn.fetch(
        f"""
        with {RECORDINGS},
        counted as (
          select date_trunc('{unit}', timezone(${n + 1}, created_at))::date as start,
                 count(*) as recordings, count(distinct user_id) as participants,
                 coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms
          from recordings group by 1
        )
        select g::date as start, coalesce(c.recordings, 0) as recordings,
               coalesce(c.participants, 0) as participants, coalesce(c.speech_ms, 0) as speech_ms
        from generate_series(date_trunc('{unit}', ${n + 2}::date::timestamp), ${n + 3}::date,
                             interval '1 {unit}') g
        left join counted c on c.start = g::date
        order by 1
        """,
        *args,
        zone,
        first,
        last,
    )
    return [Day(r["start"], r["recordings"], r["participants"], r["speech_ms"]) for r in rows]


async def levels(conn: asyncpg.Connection, f: Filters) -> list[LevelUse]:
    rows = await conn.fetch(
        f"""
        with {RECORDINGS}
        select l as level,
               (select count(*) from recordings r where r.level = l) as recorded,
               count(t.segment_id) as versions, count(distinct r.user_id) as participants
        from generate_series(1, 3) l
        left join (recordings r join segment_texts t on t.segment_id = r.id) on t.level = l
        group by l order by l
        """,
        *filter_args(f),
    )
    return [LevelUse(**dict(r)) for r in rows]


def _shares(columns: str) -> str:
    """Of each participant's words, summed over their recordings, the share that was kept."""
    return f"""
        shares as (
          select {columns}, t.level, sum(m.kept)::float / sum(m.words_before) as share
          from recordings r
          join segment_texts t on t.segment_id = r.id
          join text_measures m on m.segment_id = t.segment_id and m.level = t.level and {CURRENT}
          group by {columns}, t.level
          having sum(m.words_before) > 0
        )
    """


async def kept(conn: asyncpg.Connection, f: Filters, *, enough: int) -> list[Spread]:
    """The quartiles of the participants' shares."""
    args = filter_args(f)
    rows = await conn.fetch(
        f"""
        with {RECORDINGS}, {_shares("r.user_id")}
        select level, count(*) as sample,
               percentile_cont(array[0.25, 0.5, 0.75]) within group (order by share) as at
        from shares group by level
        """,
        *args,
    )
    return _spreads(rows, enough=enough, enough_high=enough)


async def editing_ms(
    conn: asyncpg.Connection, f: Filters, *, enough: int, enough_high: int
) -> list[Spread]:
    rows = await conn.fetch(
        f"""
        with {RECORDINGS}
        select level, count(*) as sample,
               percentile_cont(array[0.5, 0.5, 0.95]) within group (order by llm_latency_ms) as at
        from recordings where llm_latency_ms is not null group by level
        """,
        *filter_args(f),
    )
    return _spreads(rows, enough=enough, enough_high=enough_high)


def _spreads(rows: Sequence[Any], *, enough: int, enough_high: int) -> list[Spread]:
    found = {r["level"]: r for r in rows}
    spreads = []
    for level in (1, 2, 3):
        r = found.get(level)
        sample = r["sample"] if r else 0
        low, median, high = r["at"] if r and sample >= enough else (None, None, None)
        spreads.append(Spread(level, sample, median, low, high if sample >= enough_high else None))
    return spreads


async def by_group(conn: asyncpg.Connection, f: Filters, *, enough: int) -> list[GroupNumbers]:
    """The groups with recordings in the filters, by name; those recorded in no group come last."""
    args = filter_args(f)
    rows = await conn.fetch(
        f"""
        with {RECORDINGS},
        each as (select group_id, user_id, count(*) as n from recordings group by 1, 2)
        select group_id as id, group_name as name, count(distinct user_id) as participants,
               count(distinct document_id) as documents, count(*) as recordings,
               coalesce(sum(speech_duration_ms), 0)::bigint as speech_ms,
               count(*) filter (where speech_duration_ms is null) as untimed,
               (select percentile_cont(0.5) within group (order by n) from each
                where each.group_id is not distinct from r.group_id) as recordings_each,
               count(llm_latency_ms) as edits,
               percentile_cont(0.5) within group (order by llm_latency_ms) as editing_ms
        from recordings r group by 1, 2 order by lower(group_name) nulls last
        """,
        *args,
    )
    shares = await conn.fetch(
        f"""
        with {RECORDINGS}, {_shares("r.user_id, r.group_id")}
        select group_id, level, count(*) as sample,
               percentile_cont(array[0.25, 0.5, 0.75]) within group (order by share) as at
        from shares group by 1, 2
        """,
        *args,
    )
    return [
        GroupNumbers(
            id=r["id"],
            name=r["name"],
            totals=Totals(
                participants=r["participants"],
                documents=r["documents"],
                recordings=r["recordings"],
                speech_ms=r["speech_ms"],
                untimed=r["untimed"],
            ),
            recordings_each=r["recordings_each"] if r["participants"] >= enough else None,
            kept=_spreads(
                [s for s in shares if s["group_id"] == r["id"]], enough=enough, enough_high=enough
            ),
            editing_ms=r["editing_ms"] if r["edits"] >= enough else None,
        )
        for r in rows
    ]


_ENDED = f"{EVENTS} and e.type = 'dictation_ended'"


async def outcomes(conn: asyncpg.Connection, f: Filters) -> dict[str, int]:
    rows = await conn.fetch(
        f"select e.payload->>'outcome' as outcome, count(*) as n {_ENDED} group by 1",
        *filter_args(f),
    )
    return {r["outcome"]: r["n"] for r in rows}


async def dictations(
    conn: asyncpg.Connection, f: Filters, outcome: str | None, page: Page
) -> tuple[int, list[Dictation]]:
    args = filter_args(f)
    n = len(args)
    rows = await conn.fetch(
        f"""
        select e.created_at, p.participant_code, e.document_id, e.payload::text as payload,
               count(*) over () as total
        {_ENDED} and (${n + 1}::text is null or e.payload->>'outcome' = ${n + 1})
        order by e.created_at desc, e.id limit ${n + 2} offset ${n + 3}
        """,
        *args,
        outcome,
        page.limit,
        page.offset,
    )
    found = []
    for r in rows:
        payload = json.loads(r["payload"])
        found.append(
            Dictation(
                ended_at=r["created_at"],
                participant_code=r["participant_code"],
                document_id=r["document_id"],
                level=payload["level"],
                outcome=payload["outcome"],
                speech_ms=payload["speech_ms"],
            )
        )
    return rows[0]["total"] if rows else 0, found
