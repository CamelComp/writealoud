"""The real ASR adapters against local servers that speak each provider's protocol."""

import asyncio
import base64
import json
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from websockets.asyncio.server import ServerConnection, serve

from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.asr.assemblyai import AssemblyAIASRService
from app.services.asr.base import ASRError, TranscriptChunk
from app.services.asr.elevenlabs import ElevenLabsASRService

CHUNK = b"\x01\x00" * 1600  # 100 ms of pcm_s16le, 16 kHz

Handler = Callable[[ServerConnection], Awaitable[None]]


async def _audio(chunks: int) -> AsyncIterator[bytes]:
    for _ in range(chunks):
        yield CHUNK
        await asyncio.sleep(0)


def _run(
    handler: Handler, make: Callable[[str], Any], chunks: int = 3, language: str = "en"
) -> list[TranscriptChunk]:
    async def main() -> list[TranscriptChunk]:
        async with serve(handler, "127.0.0.1", 0) as server:
            port = server.sockets[0].getsockname()[1]
            service = make(f"ws://127.0.0.1:{port}/ws")
            return [c async for c in service.transcribe_stream(_audio(chunks), language=language)]

    return asyncio.run(asyncio.wait_for(main(), 15))


# --- ElevenLabs --------------------------------------------------------------------------


def _elevenlabs_server(seen: dict[str, Any], detected: str | None = None) -> Handler:
    async def handler(ws: ServerConnection) -> None:
        seen["query"] = parse_qs(urlsplit(ws.request.path).query)
        seen["key"] = ws.request.headers.get("xi-api-key")
        seen["audio"] = b""
        await ws.send(json.dumps({"message_type": "session_started", "session_id": "s1"}))
        async for raw in ws:
            msg = json.loads(raw)
            assert msg["message_type"] == "input_audio_chunk"
            assert msg["sample_rate"] == 16000
            seen["audio"] += base64.b64decode(msg["audio_base_64"])
            if not msg["commit"]:
                await ws.send(json.dumps({"message_type": "partial_transcript", "text": "so I"}))
                await ws.send(json.dumps({"message_type": "partial_transcript", "text": "so I"}))
                continue
            await ws.send(
                json.dumps({"message_type": "committed_transcript", "text": "so I think"})
            )
            words = [
                {"text": "so", "start": 0.12, "end": 0.3, "type": "word"},
                {"text": " ", "start": 0.3, "end": 0.31, "type": "spacing"},
                {"text": "think", "start": 0.5, "end": 0.92, "type": "word"},
            ]
            await ws.send(
                json.dumps(
                    {
                        "message_type": "committed_transcript_with_timestamps",
                        "text": "so I think",
                        "words": words,
                        "language_code": detected,
                    }
                )
            )

    return handler


def test_elevenlabs_streams_partials_and_timed_final() -> None:
    seen: dict[str, Any] = {}
    chunks = _run(_elevenlabs_server(seen), lambda url: ElevenLabsASRService("secret", url=url))

    assert seen["key"] == "secret"
    assert seen["query"]["model_id"] == ["scribe_v3_live"]
    assert seen["query"]["audio_format"] == ["pcm_16000"]
    assert seen["query"]["language_code"] == ["en"]
    assert "include_language_detection" not in seen["query"]
    assert seen["query"]["commit_strategy"] == ["vad"]
    assert seen["audio"] == CHUNK * 3
    # Repeated partials are keepalives and are dropped; the final comes once, with its times.
    assert chunks == [
        TranscriptChunk("so I", False),
        TranscriptChunk("so I think", True, start_ms=120, end_ms=920),
    ]


def test_elevenlabs_auto_detects_the_language() -> None:
    seen: dict[str, Any] = {}
    chunks = _run(
        _elevenlabs_server(seen, "fr"),
        lambda url: ElevenLabsASRService("k", url=url),
        language="auto",
    )
    assert "language_code" not in seen["query"]
    assert seen["query"]["include_language_detection"] == ["true"]
    assert [c.language for c in chunks if c.is_final] == ["fr"]


def test_elevenlabs_error_before_stop_raises() -> None:
    async def handler(ws: ServerConnection) -> None:
        await ws.send(json.dumps({"message_type": "auth_error", "error": "Invalid API key"}))
        await ws.close()

    with pytest.raises(ASRError, match="auth_error"):
        _run(handler, lambda url: ElevenLabsASRService("bad", url=url), chunks=50)


# --- AssemblyAI --------------------------------------------------------------------------


def _assemblyai_server(seen: dict[str, Any], detected: dict[str, Any] | None = None) -> Handler:
    async def handler(ws: ServerConnection) -> None:
        seen["query"] = parse_qs(urlsplit(ws.request.path).query)
        seen["key"] = ws.request.headers.get("Authorization")
        seen["audio"] = b""
        await ws.send(json.dumps({"type": "Begin", "id": "b1", "configuration": {"model": "x"}}))
        async for raw in ws:
            if isinstance(raw, bytes):
                seen["audio"] += raw
                turn = {"type": "Turn", "turn_order": 0, "transcript": "so i"}
                await ws.send(
                    json.dumps({**turn, "end_of_turn": False, "turn_is_formatted": False})
                )
                continue
            assert json.loads(raw) == {"type": "Terminate"}
            words = [
                {"text": "So", "start": 80, "end": 200},
                {"text": "think.", "start": 400, "end": 880},
            ]
            await ws.send(
                json.dumps(
                    {
                        "type": "Turn",
                        "turn_order": 0,
                        "transcript": "So I think.",
                        "end_of_turn": True,
                        "turn_is_formatted": True,
                        "words": words,
                        **(detected or {}),
                    }
                )
            )
            await ws.send(json.dumps({"type": "Termination", "audio_duration_seconds": 0.3}))
            await ws.close()

    return handler


def test_assemblyai_streams_partials_and_formatted_final() -> None:
    seen: dict[str, Any] = {}
    chunks = _run(_assemblyai_server(seen), lambda url: AssemblyAIASRService("secret", url=url))

    assert seen["key"] == "secret"
    assert seen["query"]["sample_rate"] == ["16000"]
    assert seen["query"]["encoding"] == ["pcm_s16le"]
    assert seen["query"]["speech_model"] == ["universal-3-6-pro"]
    assert "language_codes" not in seen["query"]
    assert seen["audio"] == CHUNK * 3
    assert chunks == [
        TranscriptChunk("so i", False),
        TranscriptChunk("So I think.", True, start_ms=80, end_ms=880),
    ]


@pytest.mark.parametrize(("confidence", "language"), [(0.92, "pt"), (0.3, None)])
def test_assemblyai_auto_detects_the_language(confidence: float, language: str | None) -> None:
    seen: dict[str, Any] = {}
    chunks = _run(
        _assemblyai_server(seen, {"language_code": "pt", "language_confidence": confidence}),
        lambda url: AssemblyAIASRService("k", url=url),
        language="auto",
    )
    assert json.loads(seen["query"]["language_codes"][0]) == ["en", "fr", "pt"]
    assert seen["query"]["language_detection"] == ["true"]
    assert [c.language for c in chunks if c.is_final] == [language]


def test_assemblyai_error_raises() -> None:
    async def handler(ws: ServerConnection) -> None:
        await ws.send(json.dumps({"type": "Error", "error_code": 3006, "error": "bad model"}))
        await ws.close()

    with pytest.raises(ASRError, match="3006"):
        _run(handler, lambda url: AssemblyAIASRService("k", url=url), chunks=50)


# --- provider list -----------------------------------------------------------------------


def test_provider_list_shows_what_is_enabled() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(
        asr_enabled="assemblyai, elevenlabs,fake",
        elevenlabs_api_key="k",
        _env_file=None,
    )
    body = TestClient(app).get("/asr/providers").json()

    by_id = {p["id"]: p for p in body["providers"]}
    assert [p["id"] for p in body["providers"]] == ["elevenlabs", "assemblyai", "fake"]
    assert by_id["elevenlabs"]["enabled"] is True
    assert by_id["assemblyai"] == {
        **by_id["assemblyai"],
        "enabled": False,
        "reason": "Missing API key",
    }
    # AssemblyAI is listed first but has no key, so the default falls to ElevenLabs.
    assert body["default"] == "elevenlabs"


def test_provider_list_defaults_to_fake() -> None:
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None)
    body = TestClient(app).get("/asr/providers").json()
    assert body["default"] == "fake"
    assert [p["id"] for p in body["providers"] if p["enabled"]] == ["fake"]
