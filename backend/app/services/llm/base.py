"""Interface do editor por LLM. Nenhuma implementação ainda.

Regra invariável em qualquer nível: o sentido do texto nunca muda.
"""

from dataclasses import dataclass
from enum import IntEnum
from typing import Protocol


class EditLevel(IntEnum):
    LIGHT = 1
    """Só pontuação e capitalização."""
    MEDIUM = 2
    """Gramática e escolha de palavras, mantendo a estrutura."""
    HEAVY = 3
    """Pode reestruturar frases e parágrafos."""


@dataclass(frozen=True, slots=True)
class EditRequest:
    text: str
    level: EditLevel
    language: str = "en"
    style: str | None = None
    context: str | None = None
    """Texto anterior do documento, para manter coerência entre segmentos."""


@dataclass(frozen=True, slots=True)
class EditResult:
    text: str
    model_name: str
    prompt_version: str
    latency_ms: int


class LLMEditor(Protocol):
    async def edit(self, request: EditRequest) -> EditResult: ...
