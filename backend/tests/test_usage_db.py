"""Measuring the paid services: every use gets a row, none gets in the way."""

import time
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from app.domain.prices import Prices
from app.services.asr.base import ASRError, TranscriptChunk
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.base import EditRequest, EditResult, LLMError
from app.services.llm.registry import LLMRegistry
from tests.db import DBClient, bearer, rows, set_role, sql, user_id
from tests.test_events_db import CHUNK, START, dictate

TABLE = '{"an-llm": {"input": 2, "output": 10}, "fake": {"audio_hour": 0.72}}'


class Editor:
    model_name = "an-llm"

    async def edit(self, request: EditRequest) -> EditResult:
        if "fail" in request.text:
            raise LLMError("no")
        return EditResult("Fine.", self.model_name, "v1", 5, input_tokens=1000, output_tokens=200)


@pytest.fixture
def client(db_client: DBClient) -> DBClient:
    """With a model that says its tokens, and a price for everything."""
    app: Any = db_client.app
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(Editor())
    app.state.usage._prices = Prices.parse(TABLE)
    return db_client


def used(client: DBClient, service: str) -> list[dict[str, Any]]:
    assert client.portal is not None
    client.portal.call(client.app.state.usage.drain)  # type: ignore[attr-defined]
    return [
        dict(r)
        for r in rows(
            "select *, price::text as price_used from service_usage where service = $1 "
            "order by created_at",
            service,
        )
    ]


def eventually(client: DBClient, service: str) -> list[dict[str, Any]]:
    """A recording that is cut off is written a moment after the connection closes."""
    for _ in range(100):
        if found := used(client, service):
            return found
        time.sleep(0.02)
    raise AssertionError(f"no {service} row")


def test_another_level_of_a_text(client: DBClient) -> None:
    client.post("/edit", json={"text": "hi", "level": 3}, headers=bearer("ana"))
    client.post("/edit", json={"text": "hi", "level": 3})
    assert client.post("/edit", json={"text": "fail", "level": 3}).status_code == 502
    mine, guest, failed = used(client, "llm")
    assert (mine["user_id"], mine["guest"]) == (user_id("ana"), False)
    assert (guest["user_id"], guest["guest"]) == (None, True)
    for row in (mine, guest):
        assert (row["origin"], row["outcome"], row["model"]) == ("level", "done", "an-llm")
        # 1,000 x $2/M + 200 x $10/M
        assert float(row["cost_usd"]) == 0.004
        assert row["audio_ms"] is None
    assert (failed["outcome"], failed["input_tokens"], failed["cost_usd"]) == ("failed", None, None)
    assert '"input"' in failed["price_used"]


def test_a_recording(client: DBClient) -> None:
    dictate(client, "ana", "stop")
    [session] = used(client, "asr")
    assert (session["origin"], session["outcome"], session["audio_ms"]) == (
        "dictation",
        "done",
        500,
    )
    assert float(session["cost_usd"]) == 0.0001  # half a second of $0.72 an hour
    edits = used(client, "llm")
    assert edits[-1]["outcome"] == "done"
    assert {e["origin"] for e in edits} == {"dictation"}


@pytest.mark.parametrize("end", ["cancel", "disconnect"])
def test_a_recording_cut_short_still_counts_its_audio(client: DBClient, end: str) -> None:
    dictate(client, None, end)
    [session] = eventually(client, "asr")
    assert (session["outcome"], session["guest"]) == ("cancelled", True)
    if end == "cancel":
        assert session["cost_usd"] is not None


def test_a_recognition_service_that_fails(client: DBClient) -> None:
    class Broken:
        model_name = "broken"

        async def transcribe_stream(
            self, audio: AsyncIterator[bytes], *, language: str = "en"
        ) -> AsyncIterator[TranscriptChunk]:
            async for _ in audio:
                raise ASRError("no")
            yield TranscriptChunk("", True)

    app: Any = client.app
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(Broken())
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.send_bytes(CHUNK)
        while ws.receive_json()["type"] != "error":
            pass
    [session] = eventually(client, "asr")
    assert (session["outcome"], session["price_used"]) == ("failed", None)


def test_a_failure_to_record_does_not_show(client: DBClient) -> None:
    sql("alter table service_usage rename to away")
    try:
        assert client.post("/edit", json={"text": "hi", "level": 3}).status_code == 200
        dictate(client, None, "stop")
        assert client.portal is not None
        client.portal.call(client.app.state.usage.drain)  # type: ignore[attr-defined]
    finally:
        sql("alter table away rename to service_usage")


def add(at: datetime, cost: float | None, *, price: bool = True, **columns: Any) -> None:
    row = {
        "service": "llm",
        "provider": "openai",
        "model": "an-llm",
        "origin": "level",
        "outcome": "done",
        "audio_ms": None,
        "input_tokens": 10,
        "output_tokens": 1,
        **columns,
    }
    values = ", ".join(f"${i}" for i in range(4, 4 + len(row)))
    sql(
        "insert into service_usage "
        f"(created_at, cost_usd, price, guest, duration_ms, {', '.join(row)}) "
        f"values ($1, $2, $3::text::jsonb, true, 5, {values})",
        at,
        cost,
        "{}" if price else None,
        *row.values(),
    )


def test_a_week_worked_out_by_hand(client: DBClient) -> None:
    set_role("ada", "admin")
    monday = datetime(2026, 11, 2, 15, tzinfo=UTC)
    speech = {"service": "asr", "model": "an-asr", "origin": "dictation", "audio_ms": 60_000}
    speech |= {"input_tokens": None, "output_tokens": None}
    add(monday, 0.25)
    add(monday, 0.5)
    add(monday, None, outcome="cancelled", input_tokens=None, output_tokens=None)
    add(monday, 0.125, **speech)
    add(monday + timedelta(hours=12), 1)  # Tuesday in UTC, Monday in Toronto
    add(monday + timedelta(days=1), None, price=False, model="other")
    add(monday - timedelta(days=1), 100)  # not in the week
    add(datetime.now(UTC), 2)

    query = {"since": "2026-11-02T00:00:00Z", "until": "2026-11-09T00:00:00Z"}
    found = client.get("/staff/costs", params=query, headers=bearer("ada")).json()
    assert [(r["day"], r["model"], r["uses"], r["cost_usd"]) for r in found["rows"]] == [
        ("2026-11-02", "an-asr", 1, 0.125),
        ("2026-11-02", "an-llm", 3, 0.75),
        ("2026-11-03", "an-llm", 1, 1.0),
        ("2026-11-03", "other", 1, 0.0),
    ]
    assert sum(r["cost_usd"] for r in found["rows"]) == 1.875
    speech_row, llm, _, other = found["rows"]
    assert speech_row["audio_ms"] == 60_000
    assert (llm["unmeasured"], llm["unpriced"], llm["cancelled"]) == (1, 0, 1)
    assert (other["unmeasured"], other["unpriced"]) == (0, 1)
    assert found["month"] == {"uses": 1, "cost_usd": 2.0, "unpriced": 0, "unmeasured": 0}

    query["zone"] = "America/Toronto"
    found = client.get("/staff/costs", params=query, headers=bearer("ada")).json()
    assert found["rows"][1]["cost_usd"] == 1.75


def test_what_a_developer_uses_counts(client: DBClient) -> None:
    set_role("dana", "developer")
    client.post("/edit", json={"text": "hi", "level": 3}, headers=bearer("dana"))
    assert len(used(client, "llm")) == 1
    now = datetime.now(UTC)
    query = {
        "since": (now - timedelta(days=1)).isoformat(),
        "until": (now + timedelta(days=1)).isoformat(),
    }
    found = client.get("/staff/costs", params=query, headers=bearer("dana")).json()
    assert sum(r["uses"] for r in found["rows"]) == 1


def test_only_administrators_see_costs(client: DBClient) -> None:
    set_role("rita", "researcher")
    query = "?since=2026-11-02T00:00:00Z&until=2026-11-09T00:00:00Z"
    assert client.get(f"/staff/costs{query}", headers=bearer("rita")).status_code == 403


def test_the_use_outlives_the_person_without_them(client: DBClient) -> None:
    client.post("/edit", json={"text": "hi", "level": 3}, headers=bearer("ana"))
    used(client, "llm")
    sql("delete from profiles where id = $1", user_id("ana"))
    [row] = used(client, "llm")
    assert (row["user_id"], row["guest"]) == (None, False)
