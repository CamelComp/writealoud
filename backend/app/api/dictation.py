"""WS /ws/dictation: live dictation (docs/dictation-protocol.md, version 1).

Thin layer: handles the WebSocket, validates frames and drives a `DictationSession`.
"""

import asyncio
import contextlib
from functools import partial
from typing import Annotated

from fastapi import APIRouter, Depends, WebSocket
from pydantic import ValidationError
from starlette.websockets import WebSocketState

from app.api.access import OptionalProfiles, may_choose_providers
from app.api.documents import get_documents
from app.api.events import DictationEvents, OptionalEvents
from app.api.usage import OptionalUsage, meter
from app.core.auth import (
    AuthUnavailable,
    InvalidToken,
    TokenVerifier,
    User,
    get_verifier,
    user_for_token,
)
from app.core.config import Settings, get_settings
from app.core.db import DatabaseUnavailable
from app.core.logging import get_logger
from app.domain.dictation_messages import (
    MAX_AUDIO_CHUNK_BYTES,
    PROTOCOL_VERSION,
    AudioFormat,
    CancelMessage,
    ClientMessage,
    ErrorCode,
    ErrorMessage,
    ServerMessage,
    StartMessage,
    StopMessage,
    client_message_adapter,
)
from app.domain.dictation_session import DictationSession, Persist
from app.domain.documents import DocumentStore
from app.domain.events import DictationOutcome
from app.domain.profiles import ProfileStore
from app.services.asr.registry import ASRRegistry
from app.services.factory import get_asr_registry, get_llm_registry
from app.services.llm.registry import LLMRegistry
from app.services.registry import ProviderUnavailable

router = APIRouter(tags=["dictation"])
log = get_logger(__name__)

CLOSE_NORMAL = 1000
CLOSE_POLICY = 1008
CLOSE_INTERNAL = 1011


class ProtocolError(Exception):
    def __init__(self, code: ErrorCode, message: str, close_code: int = CLOSE_POLICY) -> None:
        super().__init__(message)
        self.code: ErrorCode = code
        self.message = message
        self.close_code = close_code


class Connection:
    """The WebSocket plus a lock, so the session's tasks never send concurrently."""

    def __init__(self, websocket: WebSocket) -> None:
        self.ws = websocket
        self._lock = asyncio.Lock()
        self.lost = False
        """The client left while something was being sent to it."""

    async def send(self, message: ServerMessage) -> None:
        async with self._lock:
            if self.ws.application_state == WebSocketState.CONNECTED:
                try:
                    await self.ws.send_text(message.model_dump_json())
                except Exception:
                    self.lost = True
                    raise

    async def close(self, code: int) -> None:
        with contextlib.suppress(RuntimeError):
            if self.ws.application_state == WebSocketState.CONNECTED:
                await self.ws.close(code)

    async def fail(self, error: ProtocolError) -> None:
        await self.send(ErrorMessage(code=error.code, message=error.message, fatal=True))
        await self.close(error.close_code)


def parse_client_message(text: str) -> ClientMessage:
    try:
        return client_message_adapter.validate_json(text)
    except ValidationError as exc:
        raise ProtocolError("bad_message", f"Invalid message: {_first_error(exc)}") from exc


def validate_start(message: ClientMessage) -> StartMessage:
    if not isinstance(message, StartMessage):
        raise ProtocolError("bad_message", "The first message must be 'start'.")
    if message.protocol != PROTOCOL_VERSION:
        raise ProtocolError(
            "unsupported_protocol", f"Only protocol version {PROTOCOL_VERSION} is supported."
        )
    try:
        AudioFormat.model_validate(message.audio)
    except ValidationError as exc:
        raise ProtocolError(
            "unsupported_audio", "Audio must be pcm_s16le, 16000 Hz, mono."
        ) from exc
    return message


def validate_audio_chunk(chunk: bytes) -> None:
    if not chunk or len(chunk) % 2 or len(chunk) > MAX_AUDIO_CHUNK_BYTES:
        raise ProtocolError(
            "unsupported_audio",
            f"Audio chunks must be non-empty, 16-bit aligned and at most "
            f"{MAX_AUDIO_CHUNK_BYTES} bytes.",
        )


def _first_error(exc: ValidationError) -> str:
    err = exc.errors()[0]
    where = ".".join(str(p) for p in err["loc"])
    return f"{where}: {err['msg']}" if where else err["msg"]


@router.websocket("/ws/dictation")
async def dictation(
    websocket: WebSocket,
    settings: Annotated[Settings, Depends(get_settings)],
    asr_registry: Annotated[ASRRegistry, Depends(get_asr_registry)],
    llm_registry: Annotated[LLMRegistry, Depends(get_llm_registry)],
    verifier: Annotated[TokenVerifier | None, Depends(get_verifier)],
    documents: Annotated[DocumentStore | None, Depends(get_documents)],
    profiles: OptionalProfiles,
    events: OptionalEvents,
    service_usage: OptionalUsage,
) -> None:
    await websocket.accept()
    usage = DictationEvents(events)
    outcome: DictationOutcome = "failed"
    conn = Connection(websocket)
    session: DictationSession | None = None
    try:
        start = await _receive_start(conn, settings.dictation_start_timeout_s)
        if start is None:
            return
        user = await _check_token(verifier, start.token)
        await _check_choice(profiles, user, start)
        persist, position = await _open_document(documents, user, start)
        try:
            asr_provider, asr = asr_registry.create(start.asr)
            llm_provider, llm = llm_registry.create(start.llm)
        except ProviderUnavailable as exc:
            raise ProtocolError("bad_message", str(exc)) from exc
        measured = meter(service_usage, user, "dictation")
        session = DictationSession(
            params=start,
            asr=measured.asr(asr_provider, asr),
            asr_provider=asr_provider,
            llm=measured.llm(llm_provider, llm),
            llm_provider=llm_provider,
            send=conn.send,
            max_audio_s=settings.dictation_max_audio_s,
            persist=persist,
            segment_position=position,
        )
        await session.open()
        usage.started(user, start)
        outcome = await _run(conn, session)
    except ProtocolError as err:
        await conn.fail(err)
    except asyncio.CancelledError:
        outcome = "disconnected"  # the server cut it off, with the client gone or as it shuts down
        raise
    except Exception:
        log.exception("dictation_internal_error")
        await conn.fail(ProtocolError("internal", "Unexpected server error.", CLOSE_INTERNAL))
    finally:
        if session is not None:
            if outcome == "failed" and conn.lost:
                outcome = "disconnected"
            usage.ended(outcome, session.speech_duration_ms)
            await session.abort()


async def _check_token(verifier: TokenVerifier | None, token: str | None) -> User | None:
    """Guests may dictate; a token that is sent must be valid. It travels in `start`, not in the
    URL, so it never shows up in access logs."""
    try:
        return await user_for_token(verifier, token)
    except InvalidToken as exc:
        raise ProtocolError("unauthorized", "Sign in again.") from exc
    except AuthUnavailable as exc:
        raise ProtocolError("internal", "Sign-in cannot be checked.", CLOSE_INTERNAL) from exc


async def _check_choice(
    profiles: ProfileStore | None, user: User | None, start: StartMessage
) -> None:
    """On a server with accounts only the research team chooses the services. Without a choice
    nothing is asked of the database, so dictating never waits for it."""
    if start.asr is None and start.llm is None:
        return
    try:
        allowed = await may_choose_providers(profiles, user)
    except DatabaseUnavailable as exc:
        raise ProtocolError("internal", "Your role cannot be checked.", CLOSE_INTERNAL) from exc
    if not allowed:
        raise ProtocolError("bad_message", "Only the research team can choose the services.")


async def _open_document(
    documents: DocumentStore | None, user: User | None, start: StartMessage
) -> tuple[Persist | None, int | None]:
    """The document the recording is appended to: how to persist it and where it will go.

    No `document_id` = scratch session (nothing persisted). A document that does not exist or
    belongs to someone else, or any document for a guest or without a database, is `forbidden`."""
    if start.document_id is None:
        return None, None
    if documents is None or user is None:
        raise ProtocolError("forbidden", "Document not found.")
    persist = partial(documents.add_dictated_segment, user.id, start.document_id)
    try:
        position = await documents.next_position(user.id, start.document_id)
    except DatabaseUnavailable:
        # Dictating never waits for the database: it may be back by the time the recording stops,
        # and if not, `save_failed` tells the client to save the text itself.
        log.warning("dictation_database_unavailable")
        return persist, None
    if position is None:
        raise ProtocolError("forbidden", "Document not found.")
    return persist, position


async def _receive_start(conn: Connection, timeout_s: float) -> StartMessage | None:
    try:
        message = await asyncio.wait_for(conn.ws.receive(), timeout_s)
    except TimeoutError:
        await conn.close(CLOSE_POLICY)
        return None
    if message["type"] == "websocket.disconnect":
        return None
    if (text := message.get("text")) is None:
        raise ProtocolError("bad_message", "The first message must be 'start'.")
    return validate_start(parse_client_message(text))


async def _run(conn: Connection, session: DictationSession) -> DictationOutcome:
    """Receives frames until the session ends, the client leaves or the session fails: which."""
    failed = asyncio.create_task(session.failed.wait())
    try:
        while True:
            receive = asyncio.create_task(conn.ws.receive())
            await asyncio.wait({receive, failed}, return_when=asyncio.FIRST_COMPLETED)
            if failed.done():
                receive.cancel()
                await conn.close(CLOSE_INTERNAL)
                return "failed"
            message = receive.result()

            if message["type"] == "websocket.disconnect":
                return "disconnected"
            if (chunk := message.get("bytes")) is not None:
                validate_audio_chunk(chunk)
                if session.push_audio(chunk):
                    await _end(conn, session, limit_exceeded=True)
                    return "failed" if session.failed.is_set() else "limit"
                continue

            parsed = parse_client_message(message.get("text") or "")
            if isinstance(parsed, StopMessage):
                await _end(conn, session)
                return "failed" if session.failed.is_set() else "stopped"
            if isinstance(parsed, CancelMessage):
                await session.cancel()
                await conn.close(CLOSE_NORMAL)
                return "cancelled"
            raise ProtocolError("bad_message", "'start' can only be sent once.")
    finally:
        failed.cancel()


async def _end(
    conn: Connection, session: DictationSession, *, limit_exceeded: bool = False
) -> None:
    await session.finish(limit_exceeded=limit_exceeded)
    await conn.close(CLOSE_INTERNAL if session.failed.is_set() else CLOSE_NORMAL)
