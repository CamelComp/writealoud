"""Documents against a real Postgres (see tests/db.py): the REST API, the dictation writing each
recording on stop, saving the writing screen's state, and access between people."""

import io
import uuid
import zipfile
from typing import Any

import pytest
from fastapi import FastAPI
from starlette.websockets import WebSocketDisconnect

from app.domain.documents import MAX_DOCUMENTS, TRASH_DAYS, DocumentStore
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry
from tests.db import DBClient, bearer, rows, sql, user_id

SCRIPT = ("so i think", "and that is all")  # two finals in 0.7 s of audio at 100 ms per word
SEVEN_WORDS = b"\x00\x00" * (16_000 * 7 // 10)


@pytest.fixture
def docs_app(db_app: FastAPI) -> FastAPI:
    db_app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(
        FakeASRService(SCRIPT, ms_per_word=100)
    )
    return db_app


@pytest.fixture
def client(docs_app: FastAPI) -> Any:
    with DBClient(docs_app) as client:
        yield client


def create(client: DBClient, token: str, title: str = "") -> dict[str, Any]:
    response = client.post("/documents", json={"title": title}, headers=bearer(token))
    assert response.status_code == 201, response.text
    return response.json()  # type: ignore[no-any-return]


def get(client: DBClient, token: str, doc_id: str) -> dict[str, Any]:
    response = client.get(f"/documents/{doc_id}", headers=bearer(token))
    assert response.status_code == 200, response.text
    return response.json()  # type: ignore[no-any-return]


def dictate(
    client: DBClient,
    token: str,
    doc_id: str | None,
    *,
    level: int = 2,
    segment_id: str | None = None,
    audio: bytes = SEVEN_WORDS,
    before_stop: Any = None,
    language: str = "en",
) -> list[dict[str, Any]]:
    """One recording: start, audio, stop; every message the server sent."""
    messages: list[dict[str, Any]] = []
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(
            {
                "type": "start",
                "protocol": 1,
                "token": token,
                "document_id": doc_id,
                "segment_id": segment_id,
                "language": language,
                "level": level,
                "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
            }
        )
        messages.append(ws.receive_json())
        if messages[0]["type"] == "ready":
            for i in range(0, len(audio), 3200):
                ws.send_bytes(audio[i : i + 3200])
            if before_stop:
                before_stop()
            ws.send_json({"type": "stop"})
        try:
            while True:
                messages.append(ws.receive_json())
        except WebSocketDisconnect:
            pass
    return messages


def done_of(messages: list[dict[str, Any]]) -> dict[str, Any]:
    done = [m for m in messages if m["type"] == "done"]
    assert done, messages
    return done[0]


def content(revision: int, segments: list[dict[str, Any]], level: int = 2, levels: Any = None):
    return {
        "revision": revision,
        "level": level,
        "levels": levels if levels is not None else [level],
        "segments": segments,
    }


def as_sent(segment: dict[str, Any]) -> dict[str, Any]:
    """A segment from GET, as the writing screen sends it back."""
    return {
        "id": segment["id"],
        "raw_transcript": segment["raw_transcript"],
        "level": segment["level"],
        "language": segment["language"],
        "incomplete": segment["incomplete"],
        "texts": segment["texts"],
    }


# --- the REST API -------------------------------------------------------------------------


def test_create_list_open_rename_and_delete(client: DBClient) -> None:
    token = "ana"
    assert client.get("/documents", headers=bearer(token)).json() == []

    first = create(client, token, "  Essay draft  ")
    assert first["title"] == "Essay draft"
    assert first["revision"] == 0
    assert first["levels"] == []
    assert first["segments"] == []
    second = create(client, token, "Second")

    listed = client.get("/documents", headers=bearer(token)).json()
    assert [d["id"] for d in listed] == [second["id"], first["id"]]  # newest change first

    renamed = client.patch(
        f"/documents/{first['id']}", json={"title": "Final essay"}, headers=bearer(token)
    )
    assert renamed.status_code == 200
    assert renamed.json()["title"] == "Final essay"
    assert renamed.json()["revision"] == 0  # renaming is not a change of content
    assert get(client, token, first["id"])["title"] == "Final essay"

    deleted = client.delete(f"/documents/{first['id']}", headers=bearer(token))
    assert deleted.status_code == 204
    assert client.get(f"/documents/{first['id']}", headers=bearer(token)).status_code == 404
    assert [d["id"] for d in client.get("/documents", headers=bearer(token)).json()] == [
        second["id"]
    ]


def test_titles_are_limited(client: DBClient) -> None:
    token = "ana"
    response = client.post("/documents", json={"title": "x" * 201}, headers=bearer(token))
    assert response.status_code == 422


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/documents"),
        ("post", "/documents"),
        ("get", f"/documents/{uuid.uuid4()}"),
        ("patch", f"/documents/{uuid.uuid4()}"),
        ("delete", f"/documents/{uuid.uuid4()}"),
        ("put", f"/documents/{uuid.uuid4()}/content"),
    ],
)
def test_documents_need_a_signed_in_user(client: DBClient, method: str, path: str) -> None:
    response = client.request(method, path, json={})
    assert response.status_code == 401


# --- the dictation writes each recording when it stops ------------------------------------


def test_a_recording_is_saved_to_its_document_on_stop(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    segment_id = str(uuid.uuid4())

    messages = dictate(client, token, doc["id"], level=2, segment_id=segment_id)
    assert messages[0]["type"] == "ready"
    assert messages[0]["segment_position"] == 0
    done = done_of(messages)
    finals = [m["text"] for m in messages if m["type"] == "transcript.final"]
    assert finals == ["so i think", "and that is all"]
    assert done["segment_position"] == 0
    assert done["segment_id"] == segment_id
    assert done["document_revision"] == 1
    # The line breaks between finals are kept: POST /edit depends on them.
    assert done["raw_transcript"] == "so i think\nand that is all"
    assert done["ai_text"]

    saved = get(client, token, doc["id"])
    assert saved["revision"] == 1
    assert saved["level"] == 2
    assert saved["levels"] == [2]
    [segment] = saved["segments"]
    assert segment["id"] == segment_id
    assert segment["raw_transcript"] == "so i think\nand that is all"
    assert segment["texts"] == {"2": done["ai_text"]}
    assert segment["incomplete"] is False

    [row] = rows(
        "select ai_text, asr_model, llm_model, prompt_version, speech_duration_ms, "
        "llm_latency_ms, language from segments"
    )
    assert row["ai_text"] == done["ai_text"]
    assert row["asr_model"] == "fake"
    assert row["llm_model"] and row["prompt_version"]
    assert row["speech_duration_ms"] == 700
    assert row["llm_latency_ms"] is not None
    assert row["language"] == "en"
    [document] = rows("select raw_transcript, ai_text from documents")
    assert document["raw_transcript"] == "so i think\nand that is all"
    assert document["ai_text"] == done["ai_text"]


def test_recordings_are_appended_in_order(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    first = done_of(dictate(client, token, doc["id"], level=2))
    second_messages = dictate(client, token, doc["id"], level=1)
    assert second_messages[0]["segment_position"] == 1
    second = done_of(second_messages)
    assert (first["segment_position"], second["segment_position"]) == (0, 1)
    assert second["document_revision"] == 2

    saved = get(client, token, doc["id"])
    assert [s["position"] for s in saved["segments"]] == [0, 1]
    assert [s["level"] for s in saved["segments"]] == [2, 1]
    assert saved["levels"] == [2, 1]
    assert saved["level"] == 1


def test_a_server_chosen_segment_id_is_reported(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    done = done_of(dictate(client, token, doc["id"]))
    assert uuid.UUID(done["segment_id"])
    assert get(client, token, doc["id"])["segments"][0]["id"] == done["segment_id"]


def test_a_cancelled_or_silent_recording_saves_nothing(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(
            {
                "type": "start",
                "protocol": 1,
                "token": token,
                "document_id": doc["id"],
                "language": "en",
                "level": 1,
                "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
            }
        )
        assert ws.receive_json()["type"] == "ready"
        ws.send_bytes(SEVEN_WORDS[:3200])
        ws.send_json({"type": "cancel"})
        while (message := ws.receive_json())["type"] != "done":
            pass
        assert message["cancelled"] is True

    silent = done_of(dictate(client, token, doc["id"], audio=b""))
    assert silent["segment_position"] is None
    assert silent["document_revision"] is None
    assert get(client, token, doc["id"])["segments"] == []
    assert get(client, token, doc["id"])["revision"] == 0


def test_a_failed_write_is_reported_and_the_text_still_arrives(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    # The document disappears mid-recording (deleted in another tab): the write fails.
    messages = dictate(
        client,
        token,
        doc["id"],
        before_stop=lambda: client.delete(f"/documents/{doc['id']}", headers=bearer(token)),
    )
    errors = [m for m in messages if m["type"] == "error"]
    assert [(e["code"], e["fatal"]) for e in errors] == [("save_failed", False)]
    edits = [m for m in messages if m["type"] == "edit"]
    assert edits and edits[-1]["is_final"]
    done = done_of(messages)
    assert done["segment_position"] is None
    assert done["segment_id"] is None


def test_scratch_sessions_still_save_nothing(client: DBClient) -> None:
    token = "ana"
    done = done_of(dictate(client, token, None))
    assert done["segment_position"] is None
    assert done["raw_transcript"] == ""
    assert rows("select count(*) as n from segments")[0]["n"] == 0


# --- saving the writing screen's state ----------------------------------------------------


def test_a_new_version_is_saved_and_comes_back(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    done_of(dictate(client, token, doc["id"], level=2))
    saved = get(client, token, doc["id"])
    segment = as_sent(saved["segments"][0])
    segment["texts"] = {**segment["texts"], "1": "So I think, and that is all."}

    response = client.put(
        f"/documents/{doc['id']}/content",
        json=content(saved["revision"], [segment], level=1, levels=[2, 1]),
        headers=bearer(token),
    )
    assert response.status_code == 200, response.text
    assert response.json()["revision"] == 2

    reloaded = get(client, token, doc["id"])
    assert reloaded["levels"] == [2, 1]
    assert reloaded["level"] == 1
    assert reloaded["segments"][0]["texts"]["1"] == "So I think, and that is all."
    # The recording's own data is untouched by a save.
    assert reloaded["segments"][0]["raw_transcript"] == "so i think\nand that is all"
    [row] = rows("select ai_text, asr_model from segments")
    assert row["asr_model"] == "fake"
    assert row["ai_text"] == saved["segments"][0]["texts"]["2"]
    assert rows("select ai_text from documents")[0]["ai_text"] == "So I think, and that is all."


def test_each_recording_keeps_its_language_and_the_document_has_the_most_common(
    client: DBClient,
) -> None:
    token = "ana"
    doc = create(client, token)
    dictate(client, token, doc["id"], language="fr")
    dictate(client, token, doc["id"], language="fr")
    dictate(client, token, doc["id"], language="pt")
    saved = get(client, token, doc["id"])
    assert [s["language"] for s in saved["segments"]] == ["fr", "fr", "pt"]
    assert saved["language"] == "fr"

    # A recording only the screen has comes with its language, or gets the document's.
    segments = [as_sent(s) for s in saved["segments"]]
    lost = {**segments[2], "id": str(uuid.uuid4())}
    unnamed = {k: v for k, v in lost.items() if k != "language"} | {"id": str(uuid.uuid4())}
    r = client.put(
        f"/documents/{doc['id']}/content",
        json=content(saved["revision"], [segments[2], lost, unnamed]),
        headers=bearer(token),
    )
    assert r.status_code == 200, r.text
    reloaded = get(client, token, doc["id"])
    assert [s["language"] for s in reloaded["segments"]] == ["pt", "pt", "fr"]
    assert reloaded["language"] == "pt"


def test_undo_clear_and_undo_clear_stay_coherent(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    dictate(client, token, doc["id"])
    dictate(client, token, doc["id"])
    saved = get(client, token, doc["id"])
    first = as_sent(saved["segments"][0])
    url = f"/documents/{doc['id']}/content"

    # Undo the last recording.
    r = client.put(url, json=content(saved["revision"], [first]), headers=bearer(token))
    assert r.status_code == 200
    assert [s["id"] for s in get(client, token, doc["id"])["segments"]] == [first["id"]]

    # Clear.
    r = client.put(url, json=content(r.json()["revision"], [], levels=[]), headers=bearer(token))
    assert r.status_code == 200
    cleared = get(client, token, doc["id"])
    assert cleared["segments"] == []
    assert cleared["levels"] == []
    assert rows("select count(*) as n from segment_texts")[0]["n"] == 0

    # Undo the clear: the screen sends the segments back, they are written again.
    r = client.put(url, json=content(r.json()["revision"], [first]), headers=bearer(token))
    assert r.status_code == 200
    restored = get(client, token, doc["id"])
    assert [as_sent(s) for s in restored["segments"]] == [first]

    # A new recording after that goes after the restored one.
    assert done_of(dictate(client, token, doc["id"]))["segment_position"] == 1


def test_segments_can_be_reordered_within_a_save(client: DBClient) -> None:
    # Positions are unique per document; a save renumbers them in one transaction.
    token = "ana"
    doc = create(client, token)
    dictate(client, token, doc["id"])
    dictate(client, token, doc["id"])
    saved = get(client, token, doc["id"])
    first, second = (as_sent(s) for s in saved["segments"])
    r = client.put(
        f"/documents/{doc['id']}/content",
        json=content(saved["revision"], [second, first]),
        headers=bearer(token),
    )
    assert r.status_code == 200, r.text
    assert [s["id"] for s in get(client, token, doc["id"])["segments"]] == [
        second["id"],
        first["id"],
    ]


def test_a_recording_the_dictation_could_not_save_is_saved_once(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    lost = {
        "id": str(uuid.uuid4()),
        "raw_transcript": "so i think\nand that",
        "level": 3,
        "incomplete": True,
        "texts": {"3": "So I think, and that"},
    }
    url = f"/documents/{doc['id']}/content"
    r = client.put(url, json=content(0, [lost], level=3), headers=bearer(token))
    assert r.status_code == 200
    # Sending it again (a retry) does not duplicate it.
    r = client.put(url, json=content(1, [lost], level=3), headers=bearer(token))
    assert r.status_code == 200
    [segment] = get(client, token, doc["id"])["segments"]
    assert segment["incomplete"] is True
    assert segment["texts"] == {"3": "So I think, and that"}
    assert segment["raw_transcript"] == "so i think\nand that"


def test_a_save_from_a_stale_revision_is_refused(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    url = f"/documents/{doc['id']}/content"
    assert client.put(url, json=content(0, [], levels=[]), headers=bearer(token)).status_code == 200
    # Another tab saved, or a recording was added: revision 0 is out of date.
    stale = client.put(url, json=content(0, [], levels=[]), headers=bearer(token))
    assert stale.status_code == 409
    assert stale.json() == {"detail": "revision_conflict"}
    done_of(dictate(client, token, doc["id"]))
    assert client.put(url, json=content(1, [], levels=[]), headers=bearer(token)).status_code == 409


def test_saves_are_validated(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    url = f"/documents/{doc['id']}/content"
    bad_level = {
        "id": str(uuid.uuid4()),
        "raw_transcript": "x",
        "level": 2,
        "texts": {"4": "x"},
    }
    assert client.put(url, json=content(0, [bad_level]), headers=bearer(token)).status_code == 422
    assert client.put(url, json=content(0, [], level=0), headers=bearer(token)).status_code == 422


# --- access between people ----------------------------------------------------------------


def test_nobody_can_reach_someone_elses_documents(client: DBClient) -> None:
    ana = "ana"
    bia = "bia"
    lee = "dr.lee"
    doc = create(client, ana, "Ana's essay")
    dictate(client, ana, doc["id"])
    revision = get(client, ana, doc["id"])["revision"]

    for other in (bia, lee):
        assert client.get("/documents", headers=bearer(other)).json() == []
        h = bearer(other)
        assert client.get(f"/documents/{doc['id']}", headers=h).status_code == 404
        assert (
            client.patch(f"/documents/{doc['id']}", json={"title": "x"}, headers=h).status_code
            == 404
        )
        assert (
            client.put(
                f"/documents/{doc['id']}/content", json=content(revision, []), headers=h
            ).status_code
            == 404
        )
        assert client.delete(f"/documents/{doc['id']}", headers=h).status_code == 404

    # Ana's document is untouched.
    still = get(client, ana, doc["id"])
    assert still["title"] == "Ana's essay"
    assert len(still["segments"]) == 1


def test_nobody_can_dictate_into_someone_elses_document(client: DBClient) -> None:
    ana = "ana"
    bia = "bia"
    doc = create(client, ana)
    messages = dictate(client, bia, doc["id"])
    assert messages[0]["type"] == "error"
    assert messages[0]["code"] == "forbidden"
    assert messages[0]["fatal"] is True
    assert dictate(client, bia, str(uuid.uuid4()))[0]["code"] == "forbidden"
    assert get(client, ana, doc["id"])["segments"] == []


def test_a_save_cannot_take_over_someone_elses_segment(client: DBClient) -> None:
    ana = "ana"
    bia = "bia"
    ana_doc = create(client, ana)
    dictate(client, ana, ana_doc["id"])
    ana_segment = get(client, ana, ana_doc["id"])["segments"][0]

    bia_doc = create(client, bia)
    stolen = {**as_sent(ana_segment), "texts": {"2": "overwritten"}}
    response = client.put(
        f"/documents/{bia_doc['id']}/content", json=content(0, [stolen]), headers=bearer(bia)
    )
    assert response.status_code == 409
    assert response.json() == {"detail": "segment_conflict"}
    # Nothing changed on either side.
    assert get(client, ana, ana_doc["id"])["segments"][0]["texts"] == ana_segment["texts"]
    assert get(client, bia, bia_doc["id"])["segments"] == []
    assert get(client, bia, bia_doc["id"])["revision"] == 0


def test_a_segment_id_from_another_document_of_the_same_person_is_refused(
    client: DBClient,
) -> None:
    ana = "ana"
    one = create(client, ana)
    two = create(client, ana)
    dictate(client, ana, one["id"])
    segment = as_sent(get(client, ana, one["id"])["segments"][0])
    response = client.put(
        f"/documents/{two['id']}/content", json=content(0, [segment]), headers=bearer(ana)
    )
    assert response.status_code == 409
    assert len(get(client, ana, one["id"])["segments"]) == 1


def test_deleting_a_person_deletes_their_documents(client: DBClient) -> None:
    token = "ana"
    doc = create(client, token)
    dictate(client, token, doc["id"])
    sql("delete from profiles where id = $1", user_id(token))
    counts = rows(
        "select (select count(*) from documents) as d, (select count(*) from segments) as s, "
        "(select count(*) from segment_texts) as t"
    )[0]
    assert (counts["d"], counts["s"], counts["t"]) == (0, 0, 0)


# --- privacy and export -------------------------------------------------------------------


def test_texts_never_reach_the_logs(client: DBClient, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level("INFO")
    token = "ana"
    doc = create(client, token, "Secret title")
    done = done_of(dictate(client, token, doc["id"]))
    saved = get(client, token, doc["id"])
    segment = as_sent(saved["segments"][0])
    segment["texts"]["1"] = "A very private sentence."
    client.put(
        f"/documents/{doc['id']}/content",
        json=content(saved["revision"], [segment], levels=[2, 1]),
        headers=bearer(token),
    )
    client.post("/export/docx", json={"text": "A very private sentence."}, headers=bearer(token))
    logs = caplog.text
    assert "document_saved" in logs  # the logs were captured
    for secret in ("Secret title", "A very private sentence", "so i think", done["ai_text"]):
        assert secret not in logs


def test_guests_can_export_but_a_bad_token_is_refused(client: DBClient) -> None:
    response = client.post("/export/docx", json={"text": "Hello"})
    assert response.status_code == 200
    assert zipfile.is_zipfile(io.BytesIO(response.content))
    refused = client.post("/export/docx", json={"text": "Hello"}, headers=bearer("expired"))
    assert refused.status_code == 401


# --- profiles, empty documents and the limit ----------------------------------------------


def test_the_first_document_creates_the_profile(client: DBClient) -> None:
    assert client.get("/documents", headers=bearer("ana")).json() == []
    assert rows("select * from profiles") == []
    create(client, "ana")
    create(client, "ana")
    [profile] = rows("select id, role from profiles")
    assert (profile["id"], profile["role"]) == (user_id("ana"), "participant")


def test_a_document_is_listed_once_it_has_text_or_a_title(client: DBClient) -> None:
    listed = lambda: [d["id"] for d in client.get("/documents", headers=bearer("ana")).json()]  # noqa: E731
    spoken, named = create(client, "ana"), create(client, "ana")
    assert listed() == []
    dictate(client, "ana", spoken["id"])
    assert listed() == [spoken["id"]]
    client.patch(f"/documents/{named['id']}", json={"title": "Plan"}, headers=bearer("ana"))
    assert set(listed()) == {spoken["id"], named["id"]}


def test_an_account_holds_a_limited_number_of_documents(client: DBClient) -> None:
    first = create(client, "ana", "First")
    sql(
        "insert into documents (user_id, title) select $1, 'x' from generate_series(2, $2::int)",
        user_id("ana"),
        MAX_DOCUMENTS,
    )
    refused = client.post("/documents", json={}, headers=bearer("ana"))
    assert (refused.status_code, refused.json()) == (409, {"detail": "document_limit"})
    create(client, "bia")  # someone else is not affected

    # The ones already there keep working, and deleting one makes room.
    assert done_of(dictate(client, "ana", first["id"]))["document_revision"] == 1
    client.delete(f"/documents/{first['id']}", headers=bearer("ana"))
    create(client, "ana")


# --- the trash ----------------------------------------------------------------------------


def test_a_deleted_document_is_gone_for_its_owner_and_recoverable(client: DBClient) -> None:
    doc = create(client, "ana", "Essay")
    dictate(client, "ana", doc["id"])
    before = get(client, "ana", doc["id"])
    url, h = f"/documents/{doc['id']}", bearer("ana")
    assert client.delete(url, headers=h).status_code == 204

    assert client.get("/documents", headers=h).json() == []
    assert client.get(url, headers=h).status_code == 404
    assert client.delete(url, headers=h).status_code == 404
    assert client.patch(url, json={"title": "x"}, headers=h).status_code == 404
    assert client.put(f"{url}/content", json=content(1, []), headers=h).status_code == 404
    assert dictate(client, "ana", doc["id"])[0]["code"] == "forbidden"

    # What docs/deployment.md tells an administrator to run.
    sql("update documents set deleted_at = null where id = $1", uuid.UUID(doc["id"]))
    assert get(client, "ana", doc["id"])["segments"] == before["segments"]


def test_the_trash_is_emptied_after_its_time(client: DBClient) -> None:
    kept, recent, old = (create(client, "ana", t) for t in ("kept", "recent", "old"))
    dictate(client, "ana", old["id"])
    for doc, days in ((recent, TRASH_DAYS - 1), (old, TRASH_DAYS + 1)):
        sql(
            "update documents set deleted_at = now() - make_interval(days => $2) where id = $1",
            uuid.UUID(doc["id"]),
            days,
        )
    assert client.store(DocumentStore.purge) == 1
    left = {str(r["id"]) for r in rows("select id from documents")}
    assert left == {kept["id"], recent["id"]}
    assert rows("select count(*) as n from segment_texts")[0]["n"] == 0


def test_abandoned_empty_documents_are_erased(client: DBClient) -> None:
    abandoned, fresh = create(client, "ana"), create(client, "ana")
    sql("alter table documents disable trigger documents_set_updated_at")
    try:
        sql(
            "update documents set updated_at = now() - interval '2 days' where id = $1",
            uuid.UUID(abandoned["id"]),
        )
    finally:
        sql("alter table documents enable trigger documents_set_updated_at")
    assert client.store(DocumentStore.purge) == 1
    assert [str(r["id"]) for r in rows("select id from documents")] == [fresh["id"]]
