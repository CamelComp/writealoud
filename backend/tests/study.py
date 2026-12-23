"""Invented study data, written straight into the test database."""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from tests.db import rows, sql, user_id

DAY = datetime(2026, 11, 2, 15, tzinfo=UTC)


def person(name: str, role: str = "participant") -> str:
    """Creates the profile if needed; its code."""
    sql(
        "insert into profiles (id, role) values ($1, $2) on conflict (id) do nothing",
        user_id(name),
        role,
    )
    return code_of(name)


def code_of(name: str) -> str:
    return str(
        rows("select participant_code from profiles where id = $1", user_id(name))[0][
            "participant_code"
        ]
    )


def document(name: str, *, title: str = "", created: datetime = DAY, **columns: Any) -> UUID:
    person(name)
    document_id = uuid4()
    extra = "".join(f", {c}" for c in columns)
    values = "".join(f", ${i}" for i in range(5, 5 + len(columns)))
    sql(
        f"insert into documents (id, user_id, title, created_at{extra}) "
        f"values ($1, $2, $3, $4{values})",
        document_id,
        user_id(name),
        title,
        created,
        *columns.values(),
    )
    return document_id


def recording(
    document_id: UUID,
    said: str = "um hello there",
    texts: dict[int, str] | None = None,
    *,
    at: datetime | None = None,
    level: int = 1,
    speech_ms: int | None = 60_000,
    latency_ms: int | None = 900,
    ai_text: str | None = None,
) -> UUID:
    """A recording with a text at each level of `texts`; `ai_text` is the first output."""
    texts = {level: "Hello there."} if texts is None else texts
    segment_id = uuid4()
    sql(
        """
        insert into segments (id, document_id, position, raw_transcript, ai_text, level, created_at,
                              asr_model, llm_model, prompt_version, speech_duration_ms,
                              llm_latency_ms)
        values ($1, $2, (select count(*) from segments where document_id = $2), $3, $4, $5, $6,
                'fake', 'fake', 'level-1.v1', $7, $8)
        """,
        segment_id,
        document_id,
        said,
        ai_text if ai_text is not None else texts.get(level),
        level,
        at or DAY,
        speech_ms,
        latency_ms,
    )
    for text_level, text in texts.items():
        sql("insert into segment_texts values ($1, $2, $3)", segment_id, text_level, text)
    sql(
        "update documents set levels = (select array_agg(distinct l) from "
        "unnest(levels || $2::smallint[]) l) where id = $1",
        document_id,
        list(texts),
    )
    return segment_id


def days(n: float) -> timedelta:
    return timedelta(days=n)
