"""Optional LLM judge: asks a model whether an edit kept the meaning of the transcript.

The judge is a second opinion next to the automatic checks, never ground truth: a model can miss
problems and invent others, and a judge from the same family as the editor shares its blind
spots. The judge prompt is versioned like the editing prompts (`judge_prompt.v1.md`).

Implementations: `FakeJudge` (no model call, placeholder verdicts, for tests) and judges over the
OpenAI and Anthropic SDKs the backend already depends on. They read the API keys from the same
settings as the server and are never called in tests.
"""

import json
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Protocol

import anthropic
import openai
from anthropic import AsyncAnthropic
from openai import AsyncOpenAI

JUDGE_PROMPT_VERSION = "judge.v1"
JUDGE_PROMPT = (Path(__file__).parent / "judge_prompt.v1.md").read_text(encoding="utf-8").strip()
MAX_OUTPUT_TOKENS = 1_000


@dataclass(frozen=True, slots=True)
class JudgeVerdict:
    faithful: bool | None
    """None when the judge failed or is the fake."""
    additions: list[str] = field(default_factory=list)
    omissions: list[str] = field(default_factory=list)
    meaning_changes: list[str] = field(default_factory=list)
    error: str | None = None
    latency_ms: int = 0


class FidelityJudge(Protocol):
    model_name: str

    async def judge(self, transcript: str, edited: str, level: int) -> JudgeVerdict: ...


def judge_message(transcript: str, edited: str, level: int) -> str:
    return (
        f"Level: {level}\n\n<transcript>\n{transcript.strip()}\n</transcript>\n\n"
        f"<edited>\n{edited.strip()}\n</edited>"
    )


def parse_verdict(raw: str, latency_ms: int = 0) -> JudgeVerdict:
    """Reads the judge's JSON; anything malformed becomes a verdict with an error."""
    match = re.search(r"\{.*\}", raw, re.DOTALL)
    try:
        data = json.loads(match.group(0) if match else raw)
        lists = {k: data.get(k, []) for k in ("additions", "omissions", "meaning_changes")}
        if not isinstance(data.get("faithful"), bool) or not all(
            isinstance(v, list) and all(isinstance(i, str) for i in v) for v in lists.values()
        ):
            raise ValueError("unexpected shape")
    except (ValueError, AttributeError) as exc:
        return JudgeVerdict(None, error=f"unreadable judge answer ({exc})", latency_ms=latency_ms)
    faithful = data["faithful"] and not any(lists.values())
    return JudgeVerdict(faithful, latency_ms=latency_ms, **lists)


class FakeJudge:
    """Placeholder verdicts without a model call. Exercises the tool, measures nothing."""

    model_name = "fake"

    async def judge(self, transcript: str, edited: str, level: int) -> JudgeVerdict:
        return JudgeVerdict(None, error="fake judge: no model was asked")


class OpenAIJudge:
    def __init__(self, api_key: str, *, model: str, timeout_s: float = 60.0, client: Any = None):
        self.model_name = model
        self._client = client or AsyncOpenAI(api_key=api_key, timeout=timeout_s, max_retries=1)

    async def judge(self, transcript: str, edited: str, level: int) -> JudgeVerdict:
        started = time.perf_counter()
        try:
            response = await self._client.responses.create(
                model=self.model_name,
                instructions=JUDGE_PROMPT,
                input=judge_message(transcript, edited, level),
                max_output_tokens=MAX_OUTPUT_TOKENS,
                store=False,
            )
        except openai.OpenAIError as exc:
            return JudgeVerdict(None, error=f"OpenAI request failed: {exc}")
        return parse_verdict(response.output_text, _ms(started))


class AnthropicJudge:
    def __init__(self, api_key: str, *, model: str, timeout_s: float = 60.0, client: Any = None):
        self.model_name = model
        self._client = client or AsyncAnthropic(api_key=api_key, timeout=timeout_s, max_retries=1)

    async def judge(self, transcript: str, edited: str, level: int) -> JudgeVerdict:
        started = time.perf_counter()
        try:
            response = await self._client.messages.create(
                model=self.model_name,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=JUDGE_PROMPT,
                messages=[{"role": "user", "content": judge_message(transcript, edited, level)}],
            )
        except anthropic.AnthropicError as exc:
            return JudgeVerdict(None, error=f"Anthropic request failed: {exc}")
        text = "".join(b.text for b in response.content if b.type == "text")
        return parse_verdict(text, _ms(started))


def _ms(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)
