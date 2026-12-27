import asyncio
import time
from collections.abc import AsyncIterator, Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.asr.base import TranscriptChunk
from app.services.asr.fake import FakeASRService
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.base import EditRequest, EditResult
from app.services.llm.fake import FakeLLMEditor
from app.services.llm.registry import LLMRegistry

START: dict[str, Any] = {
    "type": "start",
    "protocol": 1,
    "token": None,
    "document_id": None,
    "language": "en",
    "level": 2,
    "style": None,
    "audio": {"encoding": "pcm_s16le", "sample_rate": 16000, "channels": 1},
}
SCRIPT = ("so i think uh the the point is clear", "and that is all")
ONE_SECOND = b"\x00\x00" * 16_000
CHUNK = ONE_SECOND[:3200]  # 100 ms


class BrokenASR:
    model_name = "broken"

    async def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        async for _ in audio:
            raise RuntimeError("provider down")
        yield TranscriptChunk("", True)  # pragma: no cover


class BrokenLLM:
    model_name = "broken"

    async def edit(self, request: EditRequest) -> EditResult:
        raise RuntimeError("provider down")


@pytest.fixture
def app() -> FastAPI:
    app = create_app()
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(
        FakeASRService(SCRIPT, ms_per_word=100)
    )
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(FakeLLMEditor())
    return app


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    with TestClient(app) as client:
        yield client


def receive_until_end(ws: Any) -> tuple[list[dict[str, Any]], int]:
    """Collects messages until the server closes; returns them and the close code."""
    messages: list[dict[str, Any]] = []
    with pytest.raises(WebSocketDisconnect) as closed:
        while True:
            messages.append(ws.receive_json())
    return messages, closed.value.code


def of_type(messages: list[dict[str, Any]], type_: str) -> list[dict[str, Any]]:
    return [m for m in messages if m["type"] == type_]


def test_full_session_streams_transcripts_and_edits(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ready = ws.receive_json()
        assert ready["type"] == "ready"
        assert ready["asr"] == "fake"
        assert ready["asr_model"] == "fake"
        assert ready["llm"] == "fake"
        assert ready["llm_model"] == "fake"
        assert ready["segment_position"] is None

        for _ in range(13):  # 1.3 s of audio = 13 words = both scripted sentences
            ws.send_bytes(CHUNK)
        ws.send_json({"type": "stop"})
        messages, code = receive_until_end(ws)

    assert code == 1000
    finals = of_type(messages, "transcript.final")
    assert [f["index"] for f in finals] == [0, 1]
    assert [f["text"] for f in finals] == list(SCRIPT)
    assert finals[0]["start_ms"] == 0
    assert {f["language"] for f in finals} == {"en"}
    assert of_type(messages, "transcript.partial")[0]["text"] == "so"

    edits = of_type(messages, "edit")
    revisions = [e["revision"] for e in edits]
    assert revisions == sorted(revisions)
    assert len(set(revisions)) == len(revisions)
    final_edit = edits[-1]
    assert final_edit["is_final"] is True
    assert final_edit["through_index"] == 1
    assert final_edit["text"] == "So I think the point is clear. And that is all."
    assert final_edit["prompt_version"] == "en/level-2.fake"
    assert all(not e["is_final"] for e in edits[:-1])

    done = messages[-1]
    assert done["type"] == "done"
    assert done["cancelled"] is False
    assert done["speech_duration_ms"] == 1300


def test_auto_edits_in_the_language_most_of_the_recording_is_in(app: FastAPI) -> None:
    script = ("ok let us go", "je voudrais parler de mon travail", "et de ma famille")
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(
        FakeASRService(script, ms_per_word=100, languages=("en", "fr", None))
    )
    with TestClient(app) as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "language": "auto", "fallback_language": "pt"})
        ws.receive_json()
        for _ in range(14):
            ws.send_bytes(CHUNK)
        ws.send_json({"type": "stop"})
        messages, _ = receive_until_end(ws)
    assert [f["language"] for f in of_type(messages, "transcript.final")] == ["en", "fr", "fr"]
    assert of_type(messages, "edit")[-1]["prompt_version"] == "fr/level-2.fake"


def test_stop_without_speech_sends_done_without_edit(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        ws.send_json({"type": "stop"})
        messages, code = receive_until_end(ws)
    assert code == 1000
    assert [m["type"] for m in messages] == ["done"]


def test_cancel_skips_final_edit(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        ws.send_bytes(CHUNK)
        ws.send_json({"type": "cancel"})
        messages, code = receive_until_end(ws)
    assert code == 1000
    assert not [e for e in of_type(messages, "edit") if e["is_final"]]
    assert messages[-1]["type"] == "done"
    assert messages[-1]["cancelled"] is True


@pytest.mark.parametrize(
    ("first", "code"),
    [
        ({"type": "stop"}, "bad_message"),
        ({**START, "level": 7}, "bad_message"),
        ({**START, "protocol": 2}, "unsupported_protocol"),
        ({**START, "audio": {**START["audio"], "sample_rate": 48000}}, "unsupported_audio"),
        ({**START, "document_id": "6f1c2a9e-1b7d-4c55-9a43-0d2f5e8b7c10"}, "forbidden"),
        ({**START, "asr": "nope"}, "bad_message"),
        ({**START, "llm": "nope"}, "bad_message"),
    ],
)
def test_invalid_start_is_rejected(client: TestClient, first: dict[str, Any], code: str) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(first)
        messages, close_code = receive_until_end(ws)
    assert messages == [
        {"type": "error", "code": code, "message": messages[0]["message"], "fatal": True}
    ]
    assert close_code == 1008


def test_audio_before_start_is_rejected(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_bytes(CHUNK)
        messages, close_code = receive_until_end(ws)
    assert messages[0]["code"] == "bad_message"
    assert close_code == 1008


def test_unknown_fields_are_ignored(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json({**START, "future_field": True})
        assert ws.receive_json()["type"] == "ready"


@pytest.mark.parametrize("chunk", [b"\x00", b"\x00" * (32 * 1024 + 2)])
def test_bad_audio_chunk_is_rejected(client: TestClient, chunk: bytes) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        ws.send_bytes(chunk)
        messages, close_code = receive_until_end(ws)
    assert messages[-1]["code"] == "unsupported_audio"
    assert close_code == 1008


def test_second_start_is_rejected(client: TestClient) -> None:
    with client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        ws.send_json(START)
        messages, close_code = receive_until_end(ws)
    assert messages[-1]["code"] == "bad_message"
    assert close_code == 1008


def test_audio_limit_ends_session_normally(app: FastAPI) -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        dictation_max_audio_s=1, _env_file=None
    )
    with TestClient(app) as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        assert ws.receive_json()["max_duration_s"] == 1
        for _ in range(10):
            ws.send_bytes(CHUNK)
        messages, code = receive_until_end(ws)
    assert code == 1000
    assert {"type": "error", "code": "limit_exceeded", "fatal": False}.items() <= of_type(
        messages, "error"
    )[0].items()
    assert messages[-1]["type"] == "done"
    assert messages[-1]["speech_duration_ms"] == 1000


def test_asr_failure_is_fatal(app: FastAPI) -> None:
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(BrokenASR())
    with TestClient(app) as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        ws.send_bytes(CHUNK)
        messages, code = receive_until_end(ws)
    assert messages[-1] == {
        "type": "error",
        "code": "asr_unavailable",
        "message": "Speech recognition failed.",
        "fatal": True,
    }
    assert code == 1011


def test_llm_failure_keeps_transcript_flowing(app: FastAPI) -> None:
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(BrokenLLM())
    with TestClient(app) as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        for _ in range(13):
            ws.send_bytes(CHUNK)
        ws.send_json({"type": "stop"})
        messages, code = receive_until_end(ws)
    assert code == 1000
    assert len(of_type(messages, "transcript.final")) == 2
    assert not of_type(messages, "edit")
    assert all(
        e["code"] == "llm_unavailable" and not e["fatal"] for e in of_type(messages, "error")
    )
    assert messages[-1]["type"] == "done"


class SlowLLM:
    """Takes longer than the gap between finals, and records what it was asked to edit."""

    model_name = "slow"

    def __init__(self) -> None:
        self.requests: list[str] = []

    async def edit(self, request: EditRequest) -> EditResult:
        self.requests.append(request.text)
        await asyncio.sleep(0.4)
        return EditResult(request.text.upper(), self.model_name, "en/level-2.test", 400)


def test_edit_in_flight_finishes_and_one_more_follows(app: FastAPI) -> None:
    # Three finals 100 ms apart while each edit takes 400 ms: the first edit is not cancelled,
    # and a single follow-up edit covers the two finals that arrived meanwhile.
    script = ("one", "two", "three")
    slow = SlowLLM()
    app.dependency_overrides[get_asr_registry] = lambda: ASRRegistry.single(
        FakeASRService(script, ms_per_word=100)
    )
    app.dependency_overrides[get_llm_registry] = lambda: LLMRegistry.single(slow)
    with TestClient(app) as client, client.websocket_connect("/ws/dictation") as ws:
        ws.send_json(START)
        ws.receive_json()
        for _ in range(3):
            ws.send_bytes(CHUNK)
        time.sleep(1.2)  # let the live edits land before stopping
        ws.send_json({"type": "stop"})
        messages, code = receive_until_end(ws)

    assert code == 1000
    edits = of_type(messages, "edit")
    live = [e for e in edits if not e["is_final"]]
    assert [e["through_index"] for e in live] == [0, 2]
    assert live[-1]["text"] == "ONE\nTWO\nTHREE"
    assert slow.requests == ["one", "one\ntwo\nthree", "one\ntwo\nthree"]
    assert edits[-1]["is_final"] is True
