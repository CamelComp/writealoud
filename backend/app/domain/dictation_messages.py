"""Messages of the dictation WebSocket protocol (docs/dictation-protocol.md, version 1).

Client messages are parsed from JSON text frames; server messages are serialized with
`model_dump_json()`. Audio travels in binary frames and has no model here.
"""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

from app.services.llm.base import EditLevel

PROTOCOL_VERSION = 1

AUDIO_SAMPLE_RATE = 16_000
AUDIO_BYTES_PER_SECOND = AUDIO_SAMPLE_RATE * 2  # pcm_s16le, mono
MAX_AUDIO_CHUNK_BYTES = 32 * 1024


# --- client → server ---------------------------------------------------------------------


class _ClientMessage(BaseModel):
    # Unknown fields are ignored, so the protocol can grow without a version bump.
    model_config = ConfigDict(extra="ignore", frozen=True)


class AudioFormat(_ClientMessage):
    encoding: Literal["pcm_s16le"]
    sample_rate: Literal[16_000]
    channels: Literal[1]


class StartMessage(_ClientMessage):
    type: Literal["start"]
    protocol: int
    token: str | None = None
    document_id: UUID | None = None
    segment_id: UUID | None = None
    """Id for the segment this recording creates, chosen by the client so a later save of the
    same recording (PUT /documents/{id}/content) cannot duplicate it. Null = the server picks."""
    language: str = Field(min_length=2, max_length=8)
    """The language spoken, or `auto` to have it detected."""
    fallback_language: str | None = Field(default=None, max_length=8)
    """With `auto`, the language to use until one is detected: the person's last one."""
    level: EditLevel
    style: str | None = Field(default=None, max_length=100)
    asr: str | None = Field(default=None, max_length=40)
    """ASR provider id from `GET /asr/providers`; null = the server's default."""
    llm: str | None = Field(default=None, max_length=40)
    """LLM provider id from `GET /llm/providers`; null = the server's default."""
    audio: dict[str, object]
    """Validated separately against `AudioFormat`, to report `unsupported_audio`."""


class StopMessage(_ClientMessage):
    type: Literal["stop"]


class CancelMessage(_ClientMessage):
    type: Literal["cancel"]


ClientMessage = Annotated[StartMessage | StopMessage | CancelMessage, Field(discriminator="type")]
client_message_adapter: TypeAdapter[ClientMessage] = TypeAdapter(ClientMessage)


# --- server → client ---------------------------------------------------------------------


class _ServerMessage(BaseModel):
    model_config = ConfigDict(frozen=True)


class ReadyMessage(_ServerMessage):
    type: Literal["ready"] = "ready"
    session_id: UUID
    segment_position: int | None
    asr: str
    asr_model: str
    llm: str
    llm_model: str
    max_duration_s: int


class TranscriptPartialMessage(_ServerMessage):
    type: Literal["transcript.partial"] = "transcript.partial"
    text: str


class TranscriptFinalMessage(_ServerMessage):
    type: Literal["transcript.final"] = "transcript.final"
    index: int
    text: str
    language: str
    """The recording's language so far, which its text is edited in."""
    start_ms: int | None
    end_ms: int | None


class EditMessage(_ServerMessage):
    type: Literal["edit"] = "edit"
    revision: int
    text: str
    through_index: int
    is_final: bool
    model: str
    prompt_version: str
    latency_ms: int


ErrorCode = Literal[
    "bad_message",
    "unsupported_protocol",
    "unsupported_audio",
    "unauthorized",
    "forbidden",
    "save_failed",
    "limit_exceeded",
    "asr_unavailable",
    "llm_unavailable",
    "internal",
]


class ErrorMessage(_ServerMessage):
    type: Literal["error"] = "error"
    code: ErrorCode
    message: str
    fatal: bool


class DoneMessage(_ServerMessage):
    type: Literal["done"] = "done"
    cancelled: bool
    segment_position: int | None
    raw_transcript: str
    ai_text: str
    speech_duration_ms: int
    segment_id: UUID | None = None
    """The segment written to the document; null when nothing was persisted."""
    document_revision: int | None = None
    """The document's revision after the segment was written; null when nothing was."""


ServerMessage = (
    ReadyMessage
    | TranscriptPartialMessage
    | TranscriptFinalMessage
    | EditMessage
    | ErrorMessage
    | DoneMessage
)
