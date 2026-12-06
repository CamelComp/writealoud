"""Fake LLM editor for development and tests: a few mechanical fixes, no API call.

Removes filler words and immediate repetitions, capitalizes and ends each line with a period.
It does not depend on the level; it only stands in until a real model is plugged in (task 25).
"""

import asyncio
import re
import time

from app.services.llm.base import EditRequest, EditResult

# Takes the commas around the filler too: "and, uh, it" -> "and it".
_FILLERS = re.compile(r",?\s*\b(uh|um|er|ah)\b,?", re.IGNORECASE)
_REPEATED_WORD = re.compile(r"\b(\w+)(\s+\1\b)+", re.IGNORECASE)


def _fix_sentence(sentence: str) -> str:
    s = _FILLERS.sub("", sentence)
    s = _REPEATED_WORD.sub(r"\1", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\bi\b", "I", s)
    if not s:
        return ""
    s = s[0].upper() + s[1:]
    return s if s[-1] in ".!?" else s + "."


class FakeLLMEditor:
    model_name = "fake"

    def __init__(self, delay_s: float = 0.0) -> None:
        self._delay_s = delay_s

    async def edit(self, request: EditRequest) -> EditResult:
        started = time.perf_counter()
        if self._delay_s:
            await asyncio.sleep(self._delay_s)
        sentences = (_fix_sentence(line) for line in request.text.split("\n"))
        text = " ".join(s for s in sentences if s)
        return EditResult(
            text=text,
            model_name=self.model_name,
            prompt_version=f"{request.language}/level-{int(request.level)}.fake",
            latency_ms=round((time.perf_counter() - started) * 1000),
        )
