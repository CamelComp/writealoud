"""The study as CSV files, one table each. docs/data-dictionary.md describes every column, and a
test keeps the two in step.

Participants appear by code only. Columns that hold what someone wrote or said are marked `text`,
and are left out unless asked for: a text can name its author, or somebody else,
whatever the code says.
"""

import asyncio
import json
from collections.abc import AsyncIterator, Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal, get_args
from uuid import UUID

from app.core.db import Database
from app.domain.access_log_types import Entry
from app.domain.csv_format import BOM, Separator, lines
from app.domain.events import payload_fields
from app.domain.study_types import Filters
from app.domain.text_compare import VERSION, Measures, measure
from app.repositories import access_log
from app.repositories import exports as repo
from app.repositories.exports import After

Table = Literal["documents", "recordings", "measures", "events"]
TABLES: tuple[Table, ...] = get_args(Table)

BATCH: dict[Table, int] = {"documents": 100, "recordings": 100, "measures": 100, "events": 2000}
"""Rows in memory at a time; for the measures, recordings. A recording of ten minutes with all its
texts is some 100 KB; an event is a few bytes."""

INCOMPLETE = "THIS FILE IS INCOMPLETE"
"""Last line of a file the server could not finish, should anything save it anyway."""

Row = Mapping[str, Any]


@dataclass(frozen=True, slots=True)
class Column:
    name: str
    read: Callable[[Row], Any]
    text: bool = False


def _get(name: str) -> Callable[[Row], Any]:
    return lambda row: row[name]


def _has(level: int) -> Callable[[Row], bool]:
    return lambda row: level in row["levels"]


def _count(name: str) -> Callable[[Row], Any]:
    return lambda row: getattr(row["measures"], name)


def _field(name: str) -> Callable[[Row], Any]:
    return lambda row: row["fields"].get(name)


COLUMNS: dict[Table, tuple[Column, ...]] = {
    "documents": (
        Column("document_id", _get("id")),
        Column("participant", _get("participant_code")),
        Column("group", _get("group_name")),
        Column("created_at_utc", _get("at")),
        Column("updated_at_utc", _get("updated_at")),
        Column("first_recording_at_utc", _get("first_at")),
        Column("last_recording_at_utc", _get("last_at")),
        Column("recordings", _get("recordings")),
        Column("speech_ms", _get("speech_ms")),
        Column("recordings_without_duration", _get("untimed")),
        Column("language", _get("language")),
        Column("level_on_screen", _get("level")),
        Column("has_level_1", _has(1)),
        Column("has_level_2", _has(2)),
        Column("has_level_3", _has(3)),
        Column("has_manual_edit", _get("has_manual_edit")),
        Column("title", _get("title"), text=True),
        Column("edited_text", _get("edited_text"), text=True),
    ),
    "recordings": (
        Column("recording_id", _get("id")),
        Column("document_id", _get("document_id")),
        Column("participant", _get("participant_code")),
        Column("group", _get("group_name")),
        Column("number_in_document", _get("number")),
        Column("created_at_utc", _get("at")),
        Column("level", _get("level")),
        Column("style", _get("style")),
        Column("language", _get("language")),
        Column("connection_dropped", _get("incomplete")),
        Column("speech_ms", _get("speech_duration_ms")),
        Column("asr_model", _get("asr_model")),
        Column("asr_latency_ms", _get("asr_latency_ms")),
        Column("llm_model", _get("llm_model")),
        Column("prompt_version", _get("prompt_version")),
        Column("llm_latency_ms", _get("llm_latency_ms")),
        Column("transcript", _get("raw_transcript"), text=True),
        Column("first_ai_text", _get("ai_text"), text=True),
        Column("text_level_1", _get("text_1"), text=True),
        Column("text_level_2", _get("text_2"), text=True),
        Column("text_level_3", _get("text_3"), text=True),
    ),
    "measures": (
        Column("recording_id", _get("id")),
        Column("document_id", _get("document_id")),
        Column("participant", _get("participant_code")),
        Column("group", _get("group_name")),
        Column("recording_created_at_utc", _get("at")),
        Column("level", _get("level")),
        Column("recorded_at_this_level", lambda row: row["level"] == row["recorded_level"]),
        Column("llm_model", _get("llm_model")),
        Column("prompt_version", _get("prompt_version")),
        Column("words_before", _count("words_before")),
        Column("words_after", _count("words_after")),
        Column("words_kept", _count("kept")),
        Column("words_removed", _count("removed")),
        Column("words_added", _count("added")),
        Column("share_kept", _count("kept_share")),
        Column("sentences_after", _count("sentences_after")),
        Column("words_per_sentence", _count("words_per_sentence")),
        Column("hesitations_before", _count("hesitations_before")),
        Column("hesitations_removed", _count("hesitations_removed")),
        Column("calculation_version", lambda _row: VERSION),
    ),
    "events": (
        Column("event_id", _get("id")),
        Column("participant", _get("participant_code")),
        Column("group", _get("group_name")),
        Column("document_id", _get("document_id")),
        Column("created_at_utc", _get("at")),
        Column("type", _get("type")),
        *(Column(name, _field(name)) for name in payload_fields()),
    ),
}


@dataclass(frozen=True, slots=True)
class Export:
    table: Table
    separator: Separator
    texts: bool
    """With the columns that hold what participants wrote and said."""

    @property
    def has_texts(self) -> bool:
        return self.texts and any(c.text for c in COLUMNS[self.table])

    @property
    def columns(self) -> Sequence[Column]:
        return [c for c in COLUMNS[self.table] if self.texts or not c.text]


class ExportStore:
    def __init__(self, database: Database) -> None:
        self._db = database

    async def counts(self, filters: Filters) -> Mapping[str, int]:
        """Rows in each file."""
        async with self._db.connection() as conn:
            return await repo.counts(conn, filters)

    async def start(self, filters: Filters, export: Export, *, by: UUID) -> AsyncIterator[bytes]:
        """Writes the export in the access log, and then gives the file, a batch at a time. The
        invented study is nobody's data: it is not logged."""
        async with self._db.connection() as conn, conn.transaction():
            filters = await repo.freeze(conn, filters)
            if filters.examples:
                return self._file(filters, export)
            rows = (await repo.counts(conn, filters))[export.table]
            await access_log.append(
                conn,
                Entry(
                    action="data_exported",
                    actor_id=by,
                    details={
                        "table": export.table,
                        "rows": rows,
                        "texts": export.has_texts,
                        "participant": filters.participant,
                        "level": filters.level,
                        "group": str(filters.group) if filters.group else None,
                        "since": filters.since.isoformat() if filters.since else None,
                        "until": filters.until.isoformat() if filters.until else None,
                    },
                ),
            )
        return self._file(filters, export)

    async def _file(self, filters: Filters, export: Export) -> AsyncIterator[bytes]:
        columns = export.columns
        yield BOM.encode() + lines([[c.name for c in columns]], export.separator)
        after: After | None = None
        try:
            while True:
                found = await self._batch(filters, export, after)
                if not found:
                    return
                after = After(found[-1]["at"], found[-1]["id"])
                yield await asyncio.to_thread(
                    lambda rows: lines(
                        [[c.read(row) for c in columns] for row in _ready(export.table, rows)],
                        export.separator,
                    ),
                    found,
                )
        except Exception:
            # The answer began as a success. This line, and the connection cut by the error, tell a
            # broken file from a whole one.
            yield lines([[INCOMPLETE]], export.separator)
            raise

    async def _batch(self, f: Filters, export: Export, after: After | None) -> Sequence[Row]:
        limit = BATCH[export.table]
        async with self._db.connection() as conn:
            match export.table:
                case "documents":
                    return await repo.documents(conn, f, after, limit, texts=export.texts)
                case "recordings":
                    return await repo.recordings(conn, f, after, limit, texts=export.texts)
                case "measures":
                    return await repo.measures(conn, f, after, limit)
                case "events":
                    return await repo.events(conn, f, after, limit)


def _ready(table: Table, rows: Sequence[Row]) -> Sequence[Row]:
    """Rows with what the columns read: the measures counted, an event's fields apart."""
    if table == "measures":
        return [{**row, "measures": _measures(row)} for row in rows if row["level"] is not None]
    if table == "events":
        return [{**row, "fields": json.loads(row["payload"])} for row in rows]
    return rows


def _measures(row: Row) -> Measures:
    if row["kept"] is None:
        return measure(row["before"], row["after"], row["language"])
    return Measures(
        words_before=row["words_before"],
        words_after=row["words_after"],
        kept=row["kept"],
        sentences_after=row["sentences_after"],
        hesitations_before=row["hesitations_before"],
        hesitations_removed=row["hesitations_removed"],
    )
