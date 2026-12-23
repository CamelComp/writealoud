"""The overview against a small study worked out by hand."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

import pytest

from app.domain import overview
from app.domain.overview import ENOUGH_FOR_P95
from tests.db import DBClient, bearer, rows, set_role, sql, user_id
from tests.study import DAY, code_of, days, document, person, recording


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    set_role("rita", "researcher")
    return db_client


def ask(client: DBClient, path: str = "/overview", **params: Any) -> Any:
    response = client.get(f"/staff{path}", params=params, headers=bearer("rita"))
    assert response.status_code == 200, response.text
    return response.json()


def ended(name: str, outcome: str, *, document_id: UUID | None = None, at: datetime = DAY) -> None:
    person(name)
    sql(
        "insert into events (user_id, document_id, type, payload, created_at) values ($1, $2, "
        "'dictation_ended', "
        "jsonb_build_object('level', 1, 'outcome', $3::text, 'speech_ms', 5), $4)",
        user_id(name),
        document_id,
        outcome,
        at,
    )


def test_a_study_worked_out_by_hand(client: DBClient) -> None:
    # Ana: two recordings, one day apart, 10 words said, 5 of them kept at Minimal.
    ana = document("ana")
    recording(ana, "a b c d e f g h", {1: "a b c d", 2: "a"}, latency_ms=100, speech_ms=30_000)
    recording(ana, "i j", {1: "i"}, latency_ms=200, at=DAY + days(1), speech_ms=None)
    # Ben and Cy: one each. 4 of 4 and 1 of 4 kept at Minimal.
    recording(document("ben"), "a b c d", {1: "A, b, c, d."}, latency_ms=900, speech_ms=60_000)
    recording(document("cy"), "a b c d", {1: "a x"}, latency_ms=None, at=DAY + days(3))
    # None of this counts.
    recording(document("rita"), "a b", {1: "z"})
    recording(document("ana", deleted_at=DAY), "a b", {1: "z"})

    found = ask(client)
    assert found["totals"] == {
        "participants": 3,
        "documents": 3,
        "recordings": 4,
        "speech_ms": 150_000,
        "untimed": 1,
    }
    assert [(d["start"], d["recordings"], d["participants"]) for d in found["days"]] == [
        ("2026-11-02", 2, 2),
        ("2026-11-03", 1, 1),
        ("2026-11-04", 0, 0),
        ("2026-11-05", 1, 1),
    ]
    assert found["levels"] == [
        {"level": 1, "recorded": 4, "versions": 4, "participants": 3},
        {"level": 2, "recorded": 0, "versions": 1, "participants": 1},
        {"level": 3, "recorded": 0, "versions": 0, "participants": 0},
    ]
    # Shares by participant: 5/10, 4/4, 1/4. By recording it would be 0.5, 0.5, 1, 0.25.
    assert found["kept"] == [
        {"level": 1, "sample": 3, "median": 0.5, "low": 0.375, "high": 0.75},
        {"level": 2, "sample": 1, "median": None, "low": None, "high": None},
        {"level": 3, "sample": 0, "median": None, "low": None, "high": None},
    ]
    minimal = found["editing_ms"][0]
    assert (minimal["sample"], minimal["median"]) == (3, 200)
    assert minimal["high"] is None  # three values have no 95th percentile
    assert found["uncounted"] == 0

    # The filters are the lists' own.
    only = ask(client, participant=code_of("ana"))
    assert only["totals"]["recordings"] == 2
    listed = ask(client, "/documents", participant=code_of("ana"))
    assert listed["total"] == only["totals"]["documents"]
    since = (DAY + days(1)).isoformat()
    assert ask(client, since=since)["totals"]["recordings"] == 2
    assert ask(client, level=2)["totals"]["documents"] == 1


def test_an_empty_study(client: DBClient) -> None:
    found = ask(client)
    assert found["totals"]["participants"] == 0
    assert (found["days"], found["outcomes"]) == ([], {})


def test_days_begin_in_the_readers_time_zone(client: DBClient) -> None:
    late = datetime(2026, 11, 3, 2, tzinfo=UTC)  # still the 2nd in Toronto
    recording(document("ana"), at=late)
    assert [d["start"] for d in ask(client)["days"]] == ["2026-11-03"]
    assert [d["start"] for d in ask(client, zone="America/Toronto")["days"]] == ["2026-11-02"]
    wrong = client.get("/staff/overview?zone=Nowhere/Land", headers=bearer("rita"))
    assert (wrong.status_code, wrong.json()) == (422, {"detail": "unknown_time_zone"})


def test_a_long_period_is_shown_by_week(client: DBClient) -> None:
    recording(document("ana"), at=DAY - days(200))
    recording(document("ana"), at=DAY)
    found = ask(client)
    assert found["by_week"] is True
    assert len(found["days"]) == 30
    assert found["days"][-1] == {
        "start": "2026-11-02",  # a Monday
        "recordings": 1,
        "participants": 1,
        "speech_ms": 60_000,
    }
    # A period with no use still shows its days.
    empty = ask(client, since=(DAY - days(20)).isoformat(), until=(DAY - days(10)).isoformat())
    assert [d["recordings"] for d in empty["days"]] == [0] * 11


def test_the_95th_percentile_needs_a_sample(client: DBClient) -> None:
    opened = document("ana")
    for n in range(ENOUGH_FOR_P95 + 1):
        recording(opened, latency_ms=n * 100)
    spread = ask(client)["editing_ms"][0]
    assert (spread["median"], spread["high"]) == (1000, 1900)


def test_how_recordings_ended(client: DBClient) -> None:
    kept = document("ana")
    recording(kept)
    ended("ana", "stopped", document_id=kept)
    ended("ana", "failed", at=DAY + days(1))
    ended("ben", "failed", document_id=document("ben", deleted_at=DAY))  # in the trash
    ended("ben", "cancelled")
    ended("rita", "failed")
    assert ask(client)["outcomes"] == {"stopped": 1, "failed": 1, "cancelled": 1}
    assert ask(client, level=1)["outcomes"] == {"stopped": 1}

    listed = ask(client, "/dictations", outcome="failed")
    assert listed["total"] == 1
    assert listed["dictations"][0]["participant_code"] == code_of("ana")
    assert ask(client, "/dictations")["total"] == 3


def test_measures_are_kept_and_follow_the_text(
    client: DBClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    for name in ("ana", "ben", "cy"):
        recording(document(name), "a b c d", {1: "a b"})
    assert ask(client)["kept"][0]["median"] == 0.5
    counted: list[int] = []
    measured = overview._measured
    monkeypatch.setattr(
        overview, "_measured", lambda texts: counted.append(len(texts)) or measured(texts)
    )
    ask(client)
    assert counted == []
    sql("update segment_texts set text = 'a b c d'")
    assert ask(client)["kept"][0]["median"] == 1
    assert counted == [3]
    sql("update text_measures set calculation = 0")  # an older calculation
    assert ask(client)["kept"][0]["median"] == 1
    assert counted == [3, 3]
    sql("delete from segments")
    assert rows("select 1 from text_measures") == []


def test_what_is_not_counted_yet_is_said(client: DBClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(overview, "COUNTING_S", 0)
    monkeypatch.setattr(overview, "BATCH", 2)
    for name in ("ana", "ben", "cy"):
        recording(document(name), "a b c d", {1: "a b"})
    first = ask(client)
    assert (first["uncounted"], first["kept"][0]["sample"]) == (1, 2)
    second = ask(client)
    assert (second["uncounted"], second["kept"][0]["sample"]) == (0, 3)
