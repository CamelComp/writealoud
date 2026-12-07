"""LLM editor interface.

Invariant at every level: the meaning of the text never changes. Nothing is added (no facts,
ideas, examples or opinions) and nothing the person said only once is dropped. The levels are
described in task 25.5 and written out in `backend/prompts/<language>/level-N.vX.md`.
"""

from dataclasses import dataclass
from enum import IntEnum
from typing import Protocol


class EditLevel(IntEnum):
    MINIMAL = 1
    """Fixes the speech: fillers, self-corrections, grammar and L2 errors, punctuation.
    Keeps the person's words and sentence order."""
    MEDIUM = 2
    """Also makes sentences read naturally (split, join, rephrase clumsy wording),
    keeping the order of ideas and paragraphs."""
    MAXIMUM = 3
    """Free to reorganize ideas, paragraphs, vocabulary and register."""


@dataclass(frozen=True, slots=True)
class EditRequest:
    text: str
    """The raw transcript to edit. One ASR final per line: a line break is a pause in the
    speech, not necessarily the end of a sentence."""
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
    input_tokens: int | None = None
    output_tokens: int | None = None


class LLMError(Exception):
    """The provider refused or failed the request (bad key, quota, outage, cut-off answer...)."""


class LLMEditor(Protocol):
    model_name: str

    async def edit(self, request: EditRequest) -> EditResult: ...
