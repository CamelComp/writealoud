"""ElevenLabs Scribe realtime (v3 Live by default, or v2 Realtime), over WebSocket.

API: https://elevenlabs.io/docs/api-reference/speech-to-text/v-1-speech-to-text-realtime
Audio goes out as base64 JSON chunks. The server sends partials while the person speaks and
commits a final at each pause (VAD); on stop we force one last commit. The transcript is
verbatim by default (fillers and repetitions kept); the LLM editor relies on that.
"""

import asyncio
import base64
import json
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import urlencode

from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed, InvalidHandshake

from app.core.logging import get_logger
from app.services.asr.base import SAMPLE_RATE, ASRError, TranscriptChunk

DEFAULT_URL = "wss://api.elevenlabs.io/v1/speech-to-text/realtime"
POLL_S = 0.25
END_TIMEOUT_S = 5.0
"""After stop, longest wait for the last final."""
SETTLE_S = 1.0
"""After stop, a final followed by this much quiet means nothing else is coming."""

ERROR_TYPES = frozenset(
    {
        "auth_error",
        "quota_exceeded",
        "transcriber_error",
        "input_error",
        "invalid_request",
        "error",
        "commit_throttled",
        "unaccepted_terms",
        "rate_limited",
        "queue_overflow",
        "resource_exhausted",
        "session_time_limit_exceeded",
        "chunk_size_exceeded",
        "insufficient_audio_activity",
    }
)

log = get_logger(__name__)


class ElevenLabsASRService:
    def __init__(
        self,
        api_key: str,
        *,
        model: str = "scribe_v3_live",
        vad_silence_s: float | None = None,
        url: str = DEFAULT_URL,
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._vad_silence_s = vad_silence_s
        self._url = url
        self.model_name = f"elevenlabs/{model}"

    async def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        params: dict[str, Any] = {
            "model_id": self._model,
            "audio_format": f"pcm_{SAMPLE_RATE}",
            "commit_strategy": "vad",
            "include_timestamps": "true",
        }
        if language == "auto":  # without a language_code it is detected
            params["include_language_detection"] = "true"
        else:
            params["language_code"] = language
        if self._vad_silence_s is not None:
            params["vad_silence_threshold_secs"] = self._vad_silence_s
        try:
            ws = await connect(
                f"{self._url}?{urlencode(params)}",
                additional_headers={"xi-api-key": self._api_key},
                open_timeout=10,
            )
        except (OSError, InvalidHandshake, TimeoutError) as exc:
            raise ASRError(f"ElevenLabs connection failed: {exc}") from exc

        ended = asyncio.Event()
        sender = asyncio.create_task(_send_audio(ws, audio, ended))
        loop = asyncio.get_running_loop()
        end_at: float | None = None
        settle_at: float | None = None
        pending: str | None = None  # committed text still waiting for its timestamps
        last_partial = ""
        try:
            while True:
                if sender.done() and not sender.cancelled() and sender.exception():
                    raise ASRError("Sending audio to ElevenLabs failed.") from sender.exception()
                now = loop.time()
                if ended.is_set() and end_at is None:
                    end_at = now + END_TIMEOUT_S
                if end_at is not None and (now >= end_at or (settle_at and now >= settle_at)):
                    break
                try:
                    raw = await asyncio.wait_for(ws.recv(), POLL_S)
                except TimeoutError:
                    continue
                except ConnectionClosed as exc:
                    if ended.is_set():
                        break
                    raise ASRError(f"ElevenLabs closed the connection: {exc}") from exc

                message = json.loads(raw)
                kind = message.get("message_type")
                if kind == "session_started":
                    log.info("elevenlabs_session_started", session_id=message.get("session_id"))
                elif kind == "partial_transcript":
                    text = (message.get("text") or "").strip()
                    if text and text != last_partial:  # empty or repeated = keepalive
                        last_partial = text
                        yield TranscriptChunk(text, False)
                elif kind == "committed_transcript":
                    if pending:
                        yield TranscriptChunk(pending, True)
                    pending = (message.get("text") or "").strip()
                    last_partial = ""
                    if ended.is_set():
                        settle_at = loop.time() + SETTLE_S
                elif kind == "committed_transcript_with_timestamps":
                    pending = None
                    if final := _final_with_times(message):
                        yield final
                    if ended.is_set():
                        settle_at = loop.time() + SETTLE_S
                elif kind in ERROR_TYPES:
                    if ended.is_set():
                        # e.g. the closing commit had no new audio: nothing left to transcribe.
                        log.info(
                            "elevenlabs_error_after_stop", kind=kind, error=message.get("error")
                        )
                        break
                    raise ASRError(f"ElevenLabs {kind}: {message.get('error')}")
            if pending:
                yield TranscriptChunk(pending, True)
        finally:
            sender.cancel()
            await ws.close()


async def _send_audio(
    ws: ClientConnection, audio: AsyncIterator[bytes], ended: asyncio.Event
) -> None:
    async for chunk in audio:
        await ws.send(_chunk_message(chunk, commit=False))
    # Stop: commit whatever was said since the last pause.
    await ws.send(_chunk_message(b"", commit=True))
    ended.set()


def _chunk_message(chunk: bytes, *, commit: bool) -> str:
    return json.dumps(
        {
            "message_type": "input_audio_chunk",
            "audio_base_64": base64.b64encode(chunk).decode("ascii"),
            "commit": commit,
            "sample_rate": SAMPLE_RATE,
        }
    )


def _final_with_times(message: dict[str, Any]) -> TranscriptChunk | None:
    text = (message.get("text") or "").strip()
    if not text:
        return None
    words = [w for w in message.get("words") or [] if w.get("type") == "word"]
    language = message.get("language_code")
    if not words:
        return TranscriptChunk(text, True, language=language)
    return TranscriptChunk(
        text,
        True,
        start_ms=round(float(words[0]["start"]) * 1000),
        end_ms=round(float(words[-1]["end"]) * 1000),
        language=language,
    )
