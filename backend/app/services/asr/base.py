"""Speech recognition (ASR) interface. No implementation yet.

Audio is processed in memory and discarded: it is never persisted anywhere.
"""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class TranscriptChunk:
    text: str
    is_final: bool
    """False for partial (live) hypotheses; True once the segment is finalized."""
    duration_ms: int | None = None
    latency_ms: int | None = None


class ASRService(Protocol):
    model_name: str

    def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        """Consumes audio chunks and yields partial and final transcripts."""
        ...
