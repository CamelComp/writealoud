"""Documents without a database, and with one that is down: nobody is kept from dictating."""

import io
import uuid
import zipfile
from typing import Any

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.auth import get_verifier
from app.core.config import Settings
from app.main import create_app
from tests.db import NamesAsTokens, bearer

START: dict[str, Any] = {
    "type": "start",
    "protocol": 1,
    "token": None,
    "language": "en",
    "level": 1,
    "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
}


def test_document_routes_do_not_exist_without_a_database(client: TestClient) -> None:
    doc = uuid.uuid4()
    with client:
        assert client.get("/documents").json() == {"detail": "documents_off"}
        assert client.post("/documents", json={}).status_code == 404
        assert client.get(f"/documents/{doc}").status_code == 404
        assert client.patch(f"/documents/{doc}", json={"title": "x"}).status_code == 404
        assert client.delete(f"/documents/{doc}").status_code == 404
        body = {"revision": 0, "level": 1, "levels": [], "segments": []}
        assert client.put(f"/documents/{doc}/content", json=body).status_code == 404


def test_dictation_into_a_document_is_forbidden_without_a_database(client: TestClient) -> None:
    with client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "document_id": str(uuid.uuid4())})
        message = ws.receive_json()
        assert (message["code"], message["fatal"]) == ("forbidden", True)
        try:
            ws.receive_json()
        except WebSocketDisconnect as closed:
            assert closed.code == 1008


def test_a_scratch_session_ignores_a_segment_id(client: TestClient) -> None:
    with client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "document_id": None, "segment_id": str(uuid.uuid4())})
        ready = ws.receive_json()
        assert ready["type"] == "ready"
        assert ready["segment_position"] is None
        ws.send_json({"type": "stop"})
        done = ws.receive_json()
        assert done["type"] == "done"
        assert done["segment_id"] is None
        assert done["document_revision"] is None


def test_export_works_without_a_database(client: TestClient) -> None:
    with client:
        response = client.post("/export/docx", json={"text": "Hello.\n\nSecond.", "title": "T"})
    assert response.status_code == 200
    assert response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    assert zipfile.is_zipfile(io.BytesIO(response.content))


def app_with_the_database_down() -> TestClient:
    settings = Settings(
        _env_file=None,  # type: ignore[call-arg]
        database_url="postgresql://nobody:x@127.0.0.1:1/none",  # type: ignore[arg-type]
    )
    app = create_app(settings)
    app.dependency_overrides[get_verifier] = NamesAsTokens
    return TestClient(app)


def test_the_app_starts_and_guests_dictate_with_the_database_down() -> None:
    with app_with_the_database_down() as client:
        assert client.get("/health").status_code == 200
        with client.websocket_connect("/ws/dictation") as ws:
            ws.send_json(START)
            assert ws.receive_json()["type"] == "ready"


def test_documents_answer_503_with_the_database_down() -> None:
    with app_with_the_database_down() as client:
        response = client.get("/documents", headers=bearer("ana"))
        assert response.status_code == 503
        assert response.json() == {"detail": "database_unavailable"}


def test_a_recording_goes_on_and_reports_save_failed_with_the_database_down() -> None:
    with app_with_the_database_down() as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "token": "ana", "document_id": str(uuid.uuid4())})
        assert ws.receive_json()["type"] == "ready"
        for _ in range(40):
            ws.send_bytes(b"\x00\x00" * 1600)
        ws.send_json({"type": "stop"})
        messages = [ws.receive_json()]
        while messages[-1]["type"] != "done":
            messages.append(ws.receive_json())
        assert [m["code"] for m in messages if m["type"] == "error"] == ["save_failed"]
        assert [m for m in messages if m["type"] == "edit"]
        assert messages[-1]["document_revision"] is None
