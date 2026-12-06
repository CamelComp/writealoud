"""One dictation session: one WebSocket connection, one recording.

Forwards audio to the ASR, relays its transcripts, asks the LLM to edit the text as finals arrive
and runs a final edit pass on stop. Knows nothing about FastAPI: it talks to the client through
the `send` callback and is driven by the API layer (`app/api/dictation.py`).
See docs/dictation-protocol.md.
"""

import array
import asyncio
import contextlib
from collections.abc import AsyncIterator, Awaitable, Callable
from uuid import UUID, uuid4

from app.core.logging import get_logger
from app.domain.dictation_messages import (
    AUDIO_BYTES_PER_SECOND,
    DoneMessage,
    EditMessage,
    ErrorCode,
    ErrorMessage,
    ReadyMessage,
    ServerMessage,
    StartMessage,
    TranscriptFinalMessage,
    TranscriptPartialMessage,
)
from app.services.asr.base import ASRService
from app.services.llm.base import EditRequest, LLMEditor

Send = Callable[[ServerMessage], Awaitable[None]]

log = get_logger(__name__)


class DictationSession:
    def __init__(
        self,
        *,
        params: StartMessage,
        asr: ASRService,
        asr_provider: str,
        llm: LLMEditor,
        send: Send,
        max_audio_s: int,
    ) -> None:
        self.id: UUID = uuid4()
        self._params = params
        self._asr = asr
        self._asr_provider = asr_provider
        self._llm = llm
        self._send = send
        self._max_audio_s = max_audio_s
        self._log = log.bind(session_id=str(self.id))

        self._audio: asyncio.Queue[bytes | None] = asyncio.Queue()
        self._audio_bytes = 0
        self._audio_peak = 0  # loudest sample (0 to 32768), logged to spot a silent mic
        self._audio_closed = False
        self._partials = 0
        self._finals: list[str] = []
        self._revision = 0
        self._ai_text = ""
        self._asr_task: asyncio.Task[None] | None = None
        self._edit_task: asyncio.Task[None] | None = None

        self.failed = asyncio.Event()
        """Set after a fatal error was sent to the client; the caller must close the connection."""

    @property
    def speech_duration_ms(self) -> int:
        return self._audio_bytes * 1000 // AUDIO_BYTES_PER_SECOND

    async def open(self) -> None:
        self._asr_task = asyncio.create_task(self._run_asr())
        await self._send(
            ReadyMessage(
                session_id=self.id,
                segment_position=None,  # scratch sessions only, until documents exist
                asr=self._asr_provider,
                asr_model=self._asr.model_name,
                max_duration_s=self._max_audio_s,
            )
        )
        self._log.info(
            "dictation_started",
            level=int(self._params.level),
            language=self._params.language,
            asr_model=self._asr.model_name,
        )

    def push_audio(self, chunk: bytes) -> bool:
        """Queues an audio chunk. Returns True when the session's audio limit is reached."""
        if self._audio_closed:
            return False
        self._audio_bytes += len(chunk)
        if len(chunk) % 2 == 0 and chunk:
            samples = array.array("h", chunk)
            self._audio_peak = max(self._audio_peak, max(samples), -min(samples))
        self._audio.put_nowait(chunk)
        return self.speech_duration_ms >= self._max_audio_s * 1000

    async def finish(self, *, limit_exceeded: bool = False) -> None:
        """Ends the recording: waits for the last transcripts, runs the final edit, sends `done`."""
        if limit_exceeded:
            await self._send(
                ErrorMessage(
                    code="limit_exceeded",
                    message=f"Sessions are limited to {self._max_audio_s} s of audio.",
                    fatal=False,
                )
            )
        self._close_audio()
        if self._asr_task:
            await self._asr_task
        if self.failed.is_set():
            return
        await self._cancel_edit()
        if self._finals:
            await self._edit(is_final=True)
        await self._send(
            DoneMessage(
                cancelled=False,
                segment_position=None,
                # Scratch session: nothing persisted, so nothing to report (protocol §5.6).
                raw_transcript="",
                ai_text="",
                speech_duration_ms=self.speech_duration_ms,
            )
        )
        self._log.info(
            "dictation_finished",
            speech_duration_ms=self.speech_duration_ms,
            finals=len(self._finals),
            partials=self._partials,
            audio_peak=self._audio_peak,
            edits=self._revision,
        )

    async def cancel(self) -> None:
        await self.abort()
        await self._send(
            DoneMessage(
                cancelled=True,
                segment_position=None,
                raw_transcript="",
                ai_text="",
                speech_duration_ms=self.speech_duration_ms,
            )
        )
        self._log.info("dictation_cancelled", speech_duration_ms=self.speech_duration_ms)

    async def abort(self) -> None:
        """Stops all work without telling the client (connection lost, or before closing)."""
        self._close_audio()
        await self._cancel_edit()
        if self._asr_task and not self._asr_task.done():
            self._asr_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._asr_task

    # --- internals -----------------------------------------------------------------------

    def _close_audio(self) -> None:
        if not self._audio_closed:
            self._audio_closed = True
            self._audio.put_nowait(None)

    async def _audio_stream(self) -> AsyncIterator[bytes]:
        while (chunk := await self._audio.get()) is not None:
            yield chunk

    async def _run_asr(self) -> None:
        try:
            async for chunk in self._asr.transcribe_stream(
                self._audio_stream(), language=self._params.language
            ):
                if not chunk.is_final:
                    self._partials += 1
                    await self._send(TranscriptPartialMessage(text=chunk.text))
                    continue
                index = len(self._finals)
                self._finals.append(chunk.text)
                await self._send(
                    TranscriptFinalMessage(
                        index=index, text=chunk.text, start_ms=chunk.start_ms, end_ms=chunk.end_ms
                    )
                )
                await self._schedule_edit()
        except asyncio.CancelledError:
            raise
        except Exception:
            self._log.exception("asr_failed")
            await self._fail("asr_unavailable", "Speech recognition failed.")

    async def _schedule_edit(self) -> None:
        # Edit trigger v1: re-edit after every final, dropping any edit still in flight.
        # The real policy is decided in task 26.5 and will live in domain/edit_trigger.py.
        await self._cancel_edit()
        self._edit_task = asyncio.create_task(self._edit(is_final=False))

    async def _cancel_edit(self) -> None:
        task, self._edit_task = self._edit_task, None
        if task and not task.done():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task

    async def _edit(self, *, is_final: bool) -> None:
        through_index = len(self._finals) - 1
        request = EditRequest(
            text="\n".join(self._finals),
            level=self._params.level,
            language=self._params.language,
            style=self._params.style,
        )
        try:
            result = await self._llm.edit(request)
        except asyncio.CancelledError:
            raise
        except Exception:
            self._log.exception("llm_failed", is_final=is_final)
            await self._send(
                ErrorMessage(
                    code="llm_unavailable",
                    message="Editing failed; the transcript is still being recorded.",
                    fatal=False,
                )
            )
            return
        self._revision += 1
        self._ai_text = result.text
        message = EditMessage(
            revision=self._revision,
            text=result.text,
            through_index=through_index,
            is_final=is_final,
            model=result.model_name,
            prompt_version=result.prompt_version,
            latency_ms=result.latency_ms,
        )
        # Once the result is in, deliver it even if a newer edit cancels this task meanwhile.
        await asyncio.shield(self._send(message))

    async def _fail(self, code: ErrorCode, message: str) -> None:
        if self.failed.is_set():
            return
        self.failed.set()
        await self._send(ErrorMessage(code=code, message=message, fatal=True))
