"""Interface de síntese de fala (TTS), para ler o texto de volta. Nenhuma implementação ainda."""

from collections.abc import AsyncIterator
from typing import Protocol


class TTSService(Protocol):
    model_name: str

    def synthesize_stream(
        self, text: str, *, language: str = "en", voice: str | None = None
    ) -> AsyncIterator[bytes]:
        """Emite blocos de áudio do texto sintetizado."""
        ...
