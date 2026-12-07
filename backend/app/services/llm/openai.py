"""OpenAI editor (GPT-6 Luna by default), through the Responses API.

Reasoning effort is set per level. Minimal and Medium run with reasoning off (`none`, ~1 s per
edit). Maximum uses `low` (~2.5 s): without reasoning it broke the rules on the speaker's "we" and
on the unfinished last sentence in most test runs (task 26, 07/12/2026). Nothing is stored on
OpenAI's side (`store: false`).
API: https://developers.openai.com/api/docs/models/gpt-6-luna
"""

import time

import openai
from openai import AsyncOpenAI

from app.services.llm.base import EditLevel, EditRequest, EditResult, LLMError
from app.services.llm.prompts import prompt_for, user_message

MAX_OUTPUT_TOKENS = 4_000
"""A 10-minute session is about 1,500 words (~2,000 tokens); room for that and for low reasoning,
not for runaway."""

REASONING_EFFORTS = ("none", "low", "medium", "high", "xhigh", "max")
DEFAULT_EFFORT = {EditLevel.MINIMAL: "none", EditLevel.MEDIUM: "none", EditLevel.MAXIMUM: "low"}


class OpenAILLMEditor:
    def __init__(
        self,
        api_key: str,
        *,
        model: str = "gpt-6-luna",
        prompt_version: str = "v2",
        reasoning_effort: dict[EditLevel, str] | None = None,
        timeout_s: float = 20.0,
        client: AsyncOpenAI | None = None,
    ) -> None:
        self.model_name = model
        self._prompt_version = prompt_version
        self._effort = {**DEFAULT_EFFORT, **(reasoning_effort or {})}
        if bad := set(self._effort.values()) - set(REASONING_EFFORTS):
            raise ValueError(f"Unknown reasoning effort: {', '.join(sorted(bad))}")
        self._client = client or AsyncOpenAI(api_key=api_key, timeout=timeout_s, max_retries=1)

    async def edit(self, request: EditRequest) -> EditResult:
        prompt = prompt_for(request, self._prompt_version)
        started = time.perf_counter()
        try:
            response = await self._client.responses.create(
                model=self.model_name,
                instructions=prompt.system,
                input=user_message(request),
                reasoning={"effort": self._effort[request.level]},
                max_output_tokens=MAX_OUTPUT_TOKENS,
                store=False,
            )
        except openai.OpenAIError as exc:
            raise LLMError(f"OpenAI request failed: {exc}") from exc
        if response.status != "completed":
            reason = response.incomplete_details.reason if response.incomplete_details else None
            raise LLMError(f"OpenAI response {response.status} ({reason}).")
        text = response.output_text.strip()
        if not text:
            raise LLMError("OpenAI returned an empty edit.")
        usage = response.usage
        return EditResult(
            text=text,
            model_name=self.model_name,
            prompt_version=prompt.version,
            latency_ms=round((time.perf_counter() - started) * 1000),
            input_tokens=usage.input_tokens if usage else None,
            output_tokens=usage.output_tokens if usage else None,
        )
