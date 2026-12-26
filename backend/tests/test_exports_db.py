"""The CSV files: what is in them, who gets them, and what a broken one looks like."""

import csv
import io
import json
import re
import tracemalloc
from pathlib import Path
from typing import Any

import pytest

from app.core.db import DatabaseUnavailable
from app.domain import exports
from app.domain.exports import COLUMNS, INCOMPLETE, TABLES, Export, ExportStore, Table
from app.domain.study_types import Filters
from app.repositories import exports as repo
from tests.db import DBClient, bearer, rows, set_role, sql, user_id
from tests.study import DAY, code_of, days, document, person, recording

DICTIONARY = Path(__file__).parents[2] / "docs" / "data-dictionary.md"
NASTY = 'She said "où?",\n=SUM(A1); São João 👩‍🎓'


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    set_role("rita", "researcher")
    return db_client


def download(client: DBClient, table: str, **params: Any) -> list[dict[str, str]]:
    response = client.get(f"/staff/exports/{table}", params=params, headers=bearer("rita"))
    assert response.status_code == 200, response.text
    assert response.content.startswith(b"\xef\xbb\xbf")
    text = response.content.decode("utf-8-sig")
    separator = ";" if params.get("separator") == "semicolon" else ","
    found = list(csv.DictReader(io.StringIO(text, newline=""), delimiter=separator))
    assert all(None not in row and None not in row.values() for row in found)
    return found


def counts(client: DBClient, **params: Any) -> dict[str, int]:
    return client.get("/staff/exports", params=params, headers=bearer("rita")).json()


@pytest.mark.parametrize("table", TABLES)
def test_the_dictionary_describes_every_column(table: Table) -> None:
    section = DICTIONARY.read_text().split(f"\n## `{table}`")[1].split("\n## ")[0]
    described = re.findall(r"^\| `(\w+)` \|", section, re.MULTILINE)
    assert described == [column.name for column in COLUMNS[table]]


def test_a_text_comes_back_the_same(client: DBClient) -> None:
    opened = document("ana", title="=cmd()", edited_text="-" + NASTY)
    recording(opened, NASTY, {1: "'" + NASTY, 3: "+1"}, ai_text=NASTY)
    for separator in ("comma", "semicolon"):
        [row] = download(client, "recordings", texts=True, separator=separator)
        assert row["participant"] == code_of("ana")
        assert row["transcript"] == row["first_ai_text"] == NASTY
        assert row["text_level_1"] == "''" + NASTY  # the first ' is ours
        assert (row["text_level_2"], row["text_level_3"]) == ("", "'+1")
        [row] = download(client, "documents", texts=True, separator=separator)
        assert (row["title"], row["edited_text"]) == ("'=cmd()", "'-" + NASTY)
        assert row["has_manual_edit"] == "true"


def test_without_texts_there_is_none(client: DBClient) -> None:
    secret = "Ana Secretname"
    opened = document("ana", title=secret, edited_text=secret)
    recording(opened, secret, {1: secret})
    sql(
        "insert into events (user_id, document_id, type) values ($1, $2, 'document_opened')",
        user_id("ana"),
        opened,
    )
    for table in TABLES:
        [row] = download(client, table)
        everything = json.dumps(row)
        assert "Secretname" not in everything
        assert str(user_id("ana")) not in everything
        assert row["participant"] == code_of("ana")
        assert not {c.name for c in COLUMNS[table] if c.text} & row.keys()


def test_the_study_and_its_filters(client: DBClient) -> None:
    ana = document("ana")
    recording(ana, "um a b", {1: "a b.", 2: "a c. d"})
    recording(ana, "a", {1: "a"}, at=DAY + days(5), speech_ms=None)
    recording(document("ben"), at=DAY + days(1))
    recording(document("rita"))
    recording(document("ana", deleted_at=DAY))
    for name in ("ana", "rita"):
        person(name)
        sql(
            "insert into events (user_id, type, payload, created_at) "
            "values ($1, 'dictation_ended', "
            '\'{"level": 1, "outcome": "failed", "speech_ms": 5}\', $2)',
            user_id(name),
            DAY,
        )

    assert counts(client) == {"documents": 2, "recordings": 3, "measures": 4, "events": 1}
    only = {"participant": code_of("ana"), "until": (DAY + days(2)).isoformat()}
    assert counts(client, **only) == {
        "documents": 1,
        "recordings": 1,
        "measures": 2,
        "events": 1,
    }
    for table, expected in counts(client, **only).items():
        assert len(download(client, table, **only)) == expected
    assert counts(client, level=2)["documents"] == 1

    [first, second, *_] = download(client, "measures", separator="semicolon")
    assert first["recording_id"] == second["recording_id"]
    assert (first["words_before"], first["words_kept"], first["share_kept"]) == ("3", "2", "0,6667")
    assert (second["level"], second["recorded_at_this_level"]) == ("2", "false")
    assert (second["words_added"], second["words_per_sentence"]) == ("2", "1,5")
    [event] = download(client, "events")
    assert (event["type"], event["outcome"], event["speech_ms"]) == (
        "dictation_ended",
        "failed",
        "5",
    )
    assert event["rate"] == ""


def test_the_measures_kept_and_counted_now_are_the_same(client: DBClient) -> None:
    recording(document("ana"), "um well I go there", {1: "I went there.", 2: "I went."})
    counted = download(client, "measures")
    client.get("/staff/overview", headers=bearer("rita"))  # keeps them
    assert len(rows("select 1 from text_measures")) == 2
    assert download(client, "measures") == counted


@pytest.mark.parametrize("table", TABLES)
def test_every_batch_arrives_once(
    client: DBClient, monkeypatch: pytest.MonkeyPatch, table: Table
) -> None:
    monkeypatch.setitem(exports.BATCH, table, 2)
    for name in ("ana", "ben", "cy"):
        opened = document(name)  # at the same instant as the others
        recording(opened, texts={1: "a", 2: "b"})
        recording(opened, texts={})  # nothing to measure, and not the end of the file
        sql(
            "insert into events (user_id, document_id, type, created_at) "
            "select $1, $2, 'document_opened', $3 from generate_series(1, 3)",
            user_id(name),
            opened,
            DAY,
        )
    found = download(client, table)
    assert len(found) == counts(client)[table] > 2
    assert len({tuple(row.values()) for row in found}) == len(found)


def test_each_export_is_in_the_access_log(client: DBClient) -> None:
    recording(document("ana"))
    counts(client)
    assert rows("select 1 from access_log") == []
    download(client, "recordings", texts=True, level=1)
    download(client, "events", texts=True)
    first, second = rows("select actor_id, action, details::text as d from access_log order by id")
    assert (first["actor_id"], first["action"]) == (user_id("rita"), "data_exported")
    details = json.loads(first["d"])
    assert (details["table"], details["rows"], details["texts"]) == ("recordings", 1, True)
    assert (details["level"], details["participant"]) == (1, None)
    assert json.loads(second["d"])["texts"] is False  # events have none


def test_an_error_midway_does_not_look_like_a_whole_file(
    client: DBClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setitem(exports.BATCH, "recordings", 1)
    recording(document("ana"))
    recording(document("ben"), at=DAY + days(1))
    real, sent = repo.recordings, []

    async def second_fails(conn: Any, f: Any, after: Any, *args: Any, **kwargs: Any) -> Any:
        if after:
            raise DatabaseUnavailable("gone")
        return await real(conn, f, after, *args, **kwargs)

    monkeypatch.setattr(repo, "recordings", second_fails)
    lines = exports.lines
    monkeypatch.setattr(exports, "lines", lambda *args: sent.append(lines(*args)) or sent[-1])
    # The server cuts the connection: no client sees the end of the answer.
    with pytest.raises(RuntimeError, match="already started"):
        client.get("/staff/exports/recordings", headers=bearer("rita"))
    assert len(sent) == 3
    assert sent[-1].decode().strip() == INCOMPLETE


def test_a_large_export_stays_small_in_memory(client: DBClient) -> None:
    """30 MB of texts go out a batch at a time, never all in memory."""
    opened = document("ana")
    sql(
        "insert into segments (document_id, position, raw_transcript, level) "
        "select $1, n, repeat('word ', 5000), 1 from generate_series(1, 1200) n",
        opened,
    )

    async def export() -> tuple[int, int]:
        app: Any = client.app
        store = ExportStore(app.state.database)
        whole = Export(table="recordings", separator="comma", texts=True)
        tracemalloc.start()
        size = 0
        async for part in await store.start(Filters(), whole, by=user_id("rita")):
            size += len(part)
        peak = tracemalloc.get_traced_memory()[1]
        tracemalloc.stop()
        return size, peak

    assert client.portal is not None
    size, peak = client.portal.call(export)
    assert size > 30_000_000
    assert peak < 15_000_000
