"""One dictation session: one WebSocket connection, one recording.

Forwards audio to the ASR, relays its transcripts, asks the LLM to edit the text as finals arrive
and runs a final edit pass on stop. Knows nothing about FastAPI: it talks to the client through
the `send` callback and is driven by the API layer (`app/api/dictation.py`).
See docs/dictation-protocol.md.

Edit trigger (v1): after every ASR final, the LLM re-edits the whole session text. If
an edit is still running when a final arrives, it is allowed to finish and one more edit runs
right after with everything dictated so far: finals that arrive close together never leave the
screen without an update. On stop, any running edit is dropped and the final pass runs.
"""

import array
import asyncio
import contextlib
from collections.abc import AsyncIterator, Awaitable, Callable
from uuid import UUID, uuid4

from app.core.languages import SpokenLanguage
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
from app.domain.document_types import DictatedSegment, Saved
from app.services.asr.base import ASRService
from app.services.llm.base import EditRequest, LLMEditor

Send = Callable[[ServerMessage], Awaitable[None]]
Persist = Callable[[DictatedSegment], Awaitable[Saved]]
"""Writes the finished recording to its document (`DocumentStore.add_dictated_segment`, bound
to the user and document by the API layer). None = scratch session: nothing is persisted."""

log = get_logger(__name__)


class DictationSession:
    def __init__(
        self,
        *,
        params: StartMessage,
        asr: ASRService,
        asr_provider: str,
        llm: LLMEditor,
        llm_provider: str,
        send: Send,
        max_audio_s: int,
        persist: Persist | None = None,
        segment_position: int | None = None,
    ) -> None:
        self.id: UUID = uuid4()
        self.segment_id: UUID = params.segment_id or uuid4()
        self._persist = persist
        self._segment_position = segment_position if persist else None
        self._params = params
        self._asr = asr
        self._asr_provider = asr_provider
        self._llm = llm
        self._llm_provider = llm_provider
        self._send = send
        self._max_audio_s = max_audio_s
        self._log = log.bind(session_id=str(self.id))

        self._audio: asyncio.Queue[bytes | None] = asyncio.Queue()
        self._audio_bytes = 0
        self._audio_peak = 0  # loudest sample (0 to 32768), logged to spot a silent mic
        self._audio_closed = False
        self._partials = 0
        self._finals: list[str] = []
        self._language = SpokenLanguage(params.language, params.fallback_language)
        self._revision = 0
        self._ai_text = ""
        self._asr_task: asyncio.Task[None] | None = None
        self._edit_task: asyncio.Task[None] | None = None
        self._edit_pending = False
        self._last_edit: tuple[str, str, int] | None = None  # model, prompt version, latency
        self._llm_input_tokens = 0
        self._llm_output_tokens = 0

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
                segment_position=self._segment_position,
                asr=self._asr_provider,
                asr_model=self._asr.model_name,
                llm=self._llm_provider,
                llm_model=self._llm.model_name,
                max_duration_s=self._max_audio_s,
            )
        )
        self._log.info(
            "dictation_started",
            level=int(self._params.level),
            language=self._params.language,
            asr_model=self._asr.model_name,
            llm_model=self._llm.model_name,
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
        saved = await self._save()
        await self._send(
            DoneMessage(
                cancelled=False,
                # Nothing persisted (scratch session, nothing said, or the write failed):
                # nothing to report (protocol §5.6).
                segment_position=saved.position if saved else None,
                raw_transcript=self._raw_transcript if saved else "",
                ai_text=self._ai_text if saved else "",
                speech_duration_ms=self.speech_duration_ms,
                segment_id=self.segment_id if saved else None,
                document_revision=saved.revision if saved else None,
            )
        )
        self._log.info(
            "dictation_finished",
            speech_duration_ms=self.speech_duration_ms,
            finals=len(self._finals),
            partials=self._partials,
            audio_peak=self._audio_peak,
            edits=self._revision,
            language=self._language.current,
            llm_input_tokens=self._llm_input_tokens,
            llm_output_tokens=self._llm_output_tokens,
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

    @property
    def _raw_transcript(self) -> str:
        # One final per line: re-editing (POST /edit) depends on these breaks.
        return "\n".join(self._finals)

    async def _save(self) -> Saved | None:
        """Writes the recording to its document. A failure is reported (`save_failed`) but does
        not end the session: the client still has the text and saves it itself."""
        if self._persist is None or not self._finals:
            return None
        model, prompt_version, latency_ms = self._last_edit or (None, None, None)
        segment = DictatedSegment(
            id=self.segment_id,
            raw_transcript=self._raw_transcript,
            ai_text=self._ai_text or None,
            # What the screen shows when there is no edited text: the transcript.
            text=self._ai_text or " ".join(self._finals),
            level=int(self._params.level),
            style=self._params.style,
            language=self._language.current,
            asr_model=self._asr.model_name,
            llm_model=model,
            prompt_version=prompt_version,
            speech_duration_ms=self.speech_duration_ms,
            llm_latency_ms=latency_ms,
        )
        try:
            saved = await self._persist(segment)
        except Exception:
            self._log.exception("segment_save_failed")
            await self._send(
                ErrorMessage(
                    code="save_failed",
                    message="The recording could not be saved; the text is still on screen.",
                    fatal=False,
                )
            )
            return None
        self._log.info("segment_saved", position=saved.position, revision=saved.revision)
        return saved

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
                self._language.hear(chunk.text, chunk.language)
                await self._send(
                    TranscriptFinalMessage(
                        index=index,
                        text=chunk.text,
                        language=self._language.current,
                        start_ms=chunk.start_ms,
                        end_ms=chunk.end_ms,
                    )
                )
                self._schedule_edit()
        except asyncio.CancelledError:
            raise
        except Exception:
            self._log.exception("asr_failed")
            await self._fail("asr_unavailable", "Speech recognition failed.")

    def _schedule_edit(self) -> None:
        if self._edit_task and not self._edit_task.done():
            self._edit_pending = True  # picked up by the running loop when its edit lands
            return
        self._edit_task = asyncio.create_task(self._edit_loop())

    async def _edit_loop(self) -> None:
        while True:
            self._edit_pending = False
            await self._edit(is_final=False)
            if not self._edit_pending:
                return

    async def _cancel_edit(self) -> None:
        self._edit_pending = False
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
            language=self._language.current,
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
        self._last_edit = (result.model_name, result.prompt_version, result.latency_ms)
        self._llm_input_tokens += result.input_tokens or 0
        self._llm_output_tokens += result.output_tokens or 0
        self._log.info(
            "edit_done",
            revision=self._revision,
            is_final=is_final,
            through_index=through_index,
            latency_ms=result.latency_ms,
            input_tokens=result.input_tokens,
            output_tokens=result.output_tokens,
        )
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
