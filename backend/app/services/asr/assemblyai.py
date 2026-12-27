"""AssemblyAI Streaming (v3), over WebSocket.

API: https://www.assemblyai.com/docs/api-reference/streaming-api/streaming-api
Audio goes out as raw binary frames. The server sends `Turn` messages: the latest transcript of
the current turn (a partial) until the turn ends and comes back formatted (a final). On stop we
send `Terminate` and read until `Termination`. Billing counts the time the session is open.
"""

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Any
from urllib.parse import urlencode

from websockets.asyncio.client import ClientConnection, connect
from websockets.exceptions import ConnectionClosed, InvalidHandshake

from app.core.languages import LANGUAGES
from app.core.logging import get_logger
from app.services.asr.base import SAMPLE_RATE, ASRError, TranscriptChunk

DEFAULT_URL = "wss://streaming.assemblyai.com/v3/ws"
POLL_S = 0.25
END_TIMEOUT_S = 10.0
"""After stop, longest wait for `Termination`."""
MIN_LANGUAGE_CONFIDENCE = 0.5
"""A language detected with less than this is not reported."""

log = get_logger(__name__)


class AssemblyAIASRService:
    def __init__(
        self, api_key: str, *, model: str = "universal-3-6-pro", url: str = DEFAULT_URL
    ) -> None:
        self._api_key = api_key
        self._model = model
        self._url = url
        self.model_name = f"assemblyai/{model}"

    async def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        # The models are multilingual and follow the language by themselves; a chosen `language`
        # is not sent. `auto` keeps them to the languages the editor knows and asks which it was.
        params = {
            "sample_rate": SAMPLE_RATE,
            "encoding": "pcm_s16le",
            "speech_model": self._model,
            "mode": "max_accuracy",
        }
        if language == "auto":
            params["language_codes"] = json.dumps(LANGUAGES)
            params["language_detection"] = "true"
        try:
            ws = await connect(
                f"{self._url}?{urlencode(params)}",
                additional_headers={"Authorization": self._api_key},
                open_timeout=10,
            )
        except (OSError, InvalidHandshake, TimeoutError) as exc:
            raise ASRError(f"AssemblyAI connection failed: {exc}") from exc

        ended = asyncio.Event()
        sender = asyncio.create_task(_send_audio(ws, audio, ended))
        loop = asyncio.get_running_loop()
        end_at: float | None = None
        last_partial = ""
        try:
            while True:
                if sender.done() and not sender.cancelled() and sender.exception():
                    raise ASRError("Sending audio to AssemblyAI failed.") from sender.exception()
                now = loop.time()
                if ended.is_set() and end_at is None:
                    end_at = now + END_TIMEOUT_S
                if end_at is not None and now >= end_at:
                    log.warning("assemblyai_no_termination")
                    break
                try:
                    raw = await asyncio.wait_for(ws.recv(), POLL_S)
                except TimeoutError:
                    continue
                except ConnectionClosed as exc:
                    if ended.is_set():
                        break
                    raise ASRError(f"AssemblyAI closed the connection: {exc}") from exc

                message = json.loads(raw)
                kind = message.get("type")
                if kind == "Begin":
                    log.info(
                        "assemblyai_session_started",
                        session_id=message.get("id"),
                        model=(message.get("configuration") or {}).get("model"),
                    )
                elif kind == "Turn":
                    text = (message.get("transcript") or "").strip()
                    if message.get("end_of_turn") and message.get("turn_is_formatted"):
                        last_partial = ""
                        if text:
                            yield _final_with_times(text, message)
                    elif text and text != last_partial:
                        last_partial = text
                        yield TranscriptChunk(text, False)
                elif kind == "Termination":
                    log.info(
                        "assemblyai_session_ended",
                        audio_s=message.get("audio_duration_seconds"),
                        billed_s=message.get("session_duration_seconds"),
                    )
                    break
                elif kind == "Error":
                    raise ASRError(
                        f"AssemblyAI error {message.get('error_code')}: {message.get('error')}"
                    )
        finally:
            sender.cancel()
            await ws.close()


async def _send_audio(
    ws: ClientConnection, audio: AsyncIterator[bytes], ended: asyncio.Event
) -> None:
    async for chunk in audio:
        await ws.send(chunk)
    await ws.send(json.dumps({"type": "Terminate"}))
    ended.set()


def _final_with_times(text: str, message: dict[str, Any]) -> TranscriptChunk:
    words = message.get("words") or []
    language = message.get("language_code")
    if (message.get("language_confidence") or 0) < MIN_LANGUAGE_CONFIDENCE:
        language = None
    if not words:
        return TranscriptChunk(text, True, language=language)
    return TranscriptChunk(
        text,
        True,
        start_ms=int(words[0]["start"]),
        end_ms=int(words[-1]["end"]),
        language=language,
    )
