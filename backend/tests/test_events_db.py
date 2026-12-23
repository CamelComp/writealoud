"""Usage events as they are written, and what made each text."""

import json
from typing import Any
from uuid import uuid4

import pytest
from fastapi import FastAPI

from app.core.config import Settings, get_settings
from app.services.factory import get_llm_registry
from app.services.llm.base import EditRequest, EditResult
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.registry import LLMRegistry
from tests.db import DBClient, bearer, rows, sql, user_id
from tests.study import document

START = {
    "type": "start",
    "protocol": 1,
    "language": "en",
    "level": 1,
    "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
}
CHUNK = b"\x00\x00" * 1600  # 100 ms


def written(client: DBClient) -> list[tuple[str, dict[str, Any]]]:
    """Everything recorded, in order."""
    assert client.portal is not None
    client.portal.call(client.app.state.events.drain)  # type: ignore[attr-defined]
    found = rows("select type, payload::text from events order by created_at")
    return [(r["type"], json.loads(r["payload"])) for r in found]


def dictate(client: DBClient, who: str | None, end: str, document_id: str | None = None) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "token": who, "document_id": document_id})
        assert ws.receive_json()["type"] == "ready"
        for _ in range(5):
            ws.send_bytes(CHUNK)
        if end != "disconnect":
            ws.send_json({"type": end})
            while ws.receive_json()["type"] != "done":
                pass


def send(client: DBClient, who: str, *events: dict[str, Any]) -> int:
    response = client.post("/events", json={"events": list(events)}, headers=bearer(who))
    assert response.status_code == 200, response.text
    return response.json()["recorded"]  # type: ignore[no-any-return]


def test_a_whole_session_in_order(db_client: DBClient) -> None:
    ana = bearer("ana")
    # Before anything of theirs is saved: their first event makes the profile.
    assert send(db_client, "ana", {"type": "level_chosen", "payload": {"level": 1}}) == 1
    made = db_client.post("/documents", json={}, headers=ana).json()["id"]
    dictate(db_client, "ana", "stop", made)
    body = {"text": "hello there", "level": 3}
    answer = db_client.post("/edit", json=body, headers=ana).json()
    opened = db_client.get(f"/documents/{made}", headers=ana).json()
    segment = opened["segments"][0]
    content = {
        "revision": opened["revision"],
        "level": 3,
        "levels": [1, 3],
        "segments": [{**segment, "texts": {**segment["texts"], "3": answer["text"]}}],
    }
    saved = db_client.put(f"/documents/{made}/content", json=content, headers=ana)
    assert saved.status_code == 200, saved.text
    # Sent later than it happened, together with something newer.
    send(
        db_client,
        "ana",
        {"type": "text_copied", "document_id": made, "payload": {"level": 3}},
    )
    db_client.delete(f"/documents/{made}", headers=ana)

    events = written(db_client)
    assert [type_ for type_, _ in events] == [
        "level_chosen",
        "document_created",
        "dictation_started",
        "dictation_ended",
        "version_generated",
        "document_opened",
        "document_saved",
        "text_copied",
        "document_deleted",
    ]
    payloads = dict(events)
    assert payloads["dictation_started"] == {"level": 1, "saved": True}
    assert payloads["dictation_ended"] == {"level": 1, "outcome": "stopped", "speech_ms": 500}
    generated = payloads["version_generated"]
    assert generated["ok"] is True
    assert (generated["chars_in"], generated["chars_out"]) == (11, len(answer["text"]))
    assert payloads["document_saved"] == {"level": 3, "levels": 2, "recordings": 1}
    assert "hello" not in str(events)
    about = rows("select document_id from events where type = 'dictation_ended'")
    assert str(about[0]["document_id"]) == made


@pytest.mark.parametrize(
    ("end", "outcome"), [("cancel", "cancelled"), ("disconnect", "disconnected")]
)
def test_recordings_that_do_not_finish(db_client: DBClient, end: str, outcome: str) -> None:
    dictate(db_client, "ana", end)
    assert written(db_client)[-1][1]["outcome"] == outcome


def test_the_time_limit(db_app: FastAPI, db_client: DBClient, db_settings: Settings) -> None:
    db_app.dependency_overrides[get_settings] = lambda: db_settings.model_copy(
        update={"dictation_max_audio_s": 1}
    )
    with db_client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "token": "ana"})
        for _ in range(10):
            ws.send_bytes(CHUNK)
        while ws.receive_json()["type"] != "done":
            pass
    ended = written(db_client)[-1][1]
    assert (ended["outcome"], ended["speech_ms"]) == ("limit", 1000)


def test_a_mistake_of_ours_is_refused_too(db_client: DBClient) -> None:
    db_client.app.state.events.record(user_id("ana"), "dictation_ended", level=9)  # type: ignore[attr-defined]
    assert written(db_client) == []


class BrokenLLM(FakeLLMEditor):
    async def edit(self, request: EditRequest) -> EditResult:
        raise RuntimeError


def test_a_version_that_failed(db_app: FastAPI, db_client: DBClient) -> None:
    db_app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(BrokenLLM())
    body = {"text": "hello", "level": 2}
    assert db_client.post("/edit", json=body, headers=bearer("ana")).status_code == 502
    type_, payload = written(db_client)[0]
    assert (type_, payload["ok"], payload["chars_out"]) == ("version_generated", False, 0)


def test_guests_leave_nothing(db_client: DBClient) -> None:
    dictate(db_client, None, "stop")
    db_client.post("/edit", json={"text": "hello", "level": 2})
    assert written(db_client) == []
    event = {"events": [{"type": "clear"}]}
    assert db_client.post("/events", json=event).status_code == 401


def test_what_does_not_fit_is_left_out(db_client: DBClient) -> None:
    theirs = document("ben")
    mine = document("ana")
    recorded = send(
        db_client,
        "ana",
        {"type": "clear", "document_id": str(theirs)},
        {"type": "clear", "document_id": str(uuid4())},
        {"type": "clear", "payload": {"text": "my words"}},
        {"type": "dictation_ended", "payload": {}},
        {"type": "clear", "document_id": str(mine)},
    )
    assert recorded == 1
    assert len(written(db_client)) == 1


def test_an_event_keeps_the_time_it_happened(db_client: DBClient) -> None:
    send(db_client, "ana", {"type": "clear", "age_ms": 0}, {"type": "undo", **OLD})
    assert [t for t, _ in written(db_client)] == ["undo", "clear"]
    # However old the browser says it is, it is not from another day.
    send(db_client, "ana", {**{"type": "clear"}, "age_ms": 10**9})
    oldest = rows("select now() - min(created_at) < interval '11 minutes' as recent from events")
    assert oldest[0]["recent"]


OLD = {"payload": {"change": "clear"}, "age_ms": 4_000}


def test_recording_never_gets_in_the_way(db_client: DBClient) -> None:
    sql("alter table events rename to events_gone")
    try:
        response = db_client.post("/documents", json={}, headers=bearer("ana"))
        assert response.status_code == 201
        dictate(db_client, "ana", "stop", response.json()["id"])
        assert db_client.portal is not None
        db_client.portal.call(db_client.app.state.events.drain)  # type: ignore[attr-defined]
    finally:
        sql("alter table events_gone rename to events")


# --- what made each text ----------------------------------------------------------------------


def made_by(level: int) -> tuple[str | None, str | None]:
    row = rows("select llm_model, prompt_version from segment_texts where level = $1", level)[0]
    return row["llm_model"], row["prompt_version"]


def test_what_made_each_text(db_client: DBClient) -> None:
    ana = bearer("ana")
    made = db_client.post("/documents", json={}, headers=ana).json()["id"]
    dictate(db_client, "ana", "stop", made)
    assert made_by(1) == ("fake", "en/level-1.fake")  # the dictation knows

    def save(texts: dict[str, str], **more: Any) -> None:
        now = db_client.get(f"/documents/{made}", headers=ana).json()
        segment = {**now["segments"][0], **more}
        segment["texts"] = {**segment["texts"], **texts}
        body = {"revision": now["revision"], "level": 1, "levels": [1, 3], "segments": [segment]}
        response = db_client.put(f"/documents/{made}/content", json=body, headers=ana)
        assert response.status_code == 200, response.text

    some = {"model": "gemini-3", "prompt_version": "en/level-3.v2"}
    save({"3": "Hi."}, made_by={"3": some})
    assert made_by(3) == ("gemini-3", "en/level-3.v2")
    assert made_by(1) == ("fake", "en/level-1.fake")
    save({})  # a page that does not say, with the same text: still known
    assert made_by(3) == ("gemini-3", "en/level-3.v2")
    save({"3": "Hi!"})  # an older page, with another text: not known any more
    assert made_by(3) == (None, None)
    # Something else in the field never stops the save.
    for wrong in ("x", {"3": "x"}, {"3": {**some, "model": "my words, at length"}}, {"9": some}):
        save({"3": f"Hi {wrong}"}, made_by=wrong)
        assert made_by(3) == (None, None)
