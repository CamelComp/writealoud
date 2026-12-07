"""Anthropic editor (Claude Haiku 5.5 by default), through the Messages API.

Thinking is switched off (Haiku 5.5 thinks by default, which adds seconds to every edit);
`disabled` is accepted at effort `high` or below, and `low` keeps the answer short.
API: https://platform.claude.com/docs/en/about-claude/models/overview
"""

import time

import anthropic
from anthropic import AsyncAnthropic

from app.services.llm.base import EditRequest, EditResult, LLMError
from app.services.llm.prompts import prompt_for, user_message

MAX_OUTPUT_TOKENS = 4_000
"""A 10-minute session is about 1,500 words (~2,000 tokens); room for that, not for runaway."""


class AnthropicLLMEditor:
    def __init__(
        self,
        api_key: str,
        *,
        model: str = "claude-haiku-5-5",
        prompt_version: str = "v2",
        timeout_s: float = 20.0,
        client: AsyncAnthropic | None = None,
    ) -> None:
        self.model_name = model
        self._prompt_version = prompt_version
        self._client = client or AsyncAnthropic(api_key=api_key, timeout=timeout_s, max_retries=1)

    async def edit(self, request: EditRequest) -> EditResult:
        prompt = prompt_for(request, self._prompt_version)
        started = time.perf_counter()
        try:
            response = await self._client.messages.create(
                model=self.model_name,
                max_tokens=MAX_OUTPUT_TOKENS,
                system=prompt.system,
                messages=[{"role": "user", "content": user_message(request)}],
                thinking={"type": "disabled"},
                output_config={"effort": "low"},
            )
        except anthropic.AnthropicError as exc:
            raise LLMError(f"Anthropic request failed: {exc}") from exc
        if response.stop_reason != "end_turn":
            raise LLMError(f"Anthropic stopped with '{response.stop_reason}'.")
        text = "".join(b.text for b in response.content if b.type == "text").strip()
        if not text:
            raise LLMError("Anthropic returned an empty edit.")
        return EditResult(
            text=text,
            model_name=self.model_name,
            prompt_version=prompt.version,
            latency_ms=round((time.perf_counter() - started) * 1000),
            input_tokens=response.usage.input_tokens,
            output_tokens=response.usage.output_tokens,
        )
