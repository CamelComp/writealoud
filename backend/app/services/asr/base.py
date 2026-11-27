"""Interface de reconhecimento de fala (ASR). Nenhuma implementação ainda.

O áudio é processado em memória e descartado: não é persistido em lugar nenhum.
"""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True, slots=True)
class TranscriptChunk:
    text: str
    is_final: bool
    """False para hipóteses parciais (ao vivo); True quando o trecho foi fechado."""
    duration_ms: int | None = None
    latency_ms: int | None = None


class ASRService(Protocol):
    model_name: str

    def transcribe_stream(
        self, audio: AsyncIterator[bytes], *, language: str = "en"
    ) -> AsyncIterator[TranscriptChunk]:
        """Recebe blocos de áudio e emite transcrições parciais e finais."""
        ...
