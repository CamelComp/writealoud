"""Text-to-speech (TTS) interface, to read the text back. No implementation yet."""

from collections.abc import AsyncIterator
from typing import Protocol


class TTSService(Protocol):
    model_name: str

    def synthesize_stream(
        self, text: str, *, language: str = "en", voice: str | None = None
    ) -> AsyncIterator[bytes]:
        """Yields audio chunks of the synthesized text."""
        ...
