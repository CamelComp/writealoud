"""Speech recognition (ASR) interface.

Audio is processed in memory and discarded: it is never persisted anywhere.
"""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Protocol

SAMPLE_RATE = 16_000
"""Every adapter receives pcm_s16le, 16 kHz, mono (docs/dictation-protocol.md §3)."""


@dataclass(frozen=True, slots=True)
class TranscriptChunk:
    text: str
    is_final: bool
    """False for partial (live) hypotheses; True once the stretch of speech is finalized."""
    start_ms: int | None = None
    """Offset from the start of the audio stream. Set on final chunks when the provider knows it."""
    end_ms: int | None = None
    latency_ms: int | None = None
    language: str | None = None
    """On final chunks of an `auto` session: the language detected, as the provider writes it."""


class ASRError(Exception):
    """The provider refused the session or failed during it (bad key, quota, outage...)."""


class ASRService(Protocol):
    model_name: str

    def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        """Consumes PCM 16 kHz mono chunks and yields partial and final transcripts.

        `language` is the code of the language spoken, or `auto` to have it detected; each final
        then says which one it was, when the provider knows.

        The stream ends when `audio` is exhausted and every pending final has been yielded.
        """
        ...
