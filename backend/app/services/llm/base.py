"""LLM editor interface. No implementation yet.

Invariant at every level: the meaning of the text never changes.
"""

from dataclasses import dataclass
from enum import IntEnum
from typing import Protocol


class EditLevel(IntEnum):
    LIGHT = 1
    """Punctuation and capitalization only."""
    MEDIUM = 2
    """Grammar and word choice, keeping the structure."""
    HEAVY = 3
    """May restructure sentences and paragraphs."""


@dataclass(frozen=True, slots=True)
class EditRequest:
    text: str
    level: EditLevel
    language: str = "en"
    style: str | None = None
    context: str | None = None
    """Preceding document text, to keep segments coherent."""


@dataclass(frozen=True, slots=True)
class EditResult:
    text: str
    model_name: str
    prompt_version: str
    latency_ms: int


class LLMEditor(Protocol):
    async def edit(self, request: EditRequest) -> EditResult: ...
